"""Gera apps-script/migracao/AcervoHistorico.js a partir do histórico Git.

Fontes (somente leitura):
  - `letras músicas.pptx` do commit f53ca00 (lido com `git show`, sem alterar o histórico);
  - src/dados/info_slides.csv (nome, categoria e faixa de slides de cada música).

Usa apenas a biblioteca padrão do Python. Uso, na raiz do repositório:

    python ferramentas/gerar_acervo.py

Regras (seção 7.6 do docs/ESTUDO_VIABILIDADE.md):
  - a letra de cada slide é a forma de texto com a maior fonte, ignorando textos
    que começam com "@" (identificação) e formas sem texto;
  - slides sem letra são separadores;
  - cada slide é atribuído a uma única música (as faixas do CSV se sobrepõem em
    separadores vazios);
  - a divisão manual existente é preservada 1:1, inclusive os marcadores "(2x)".
"""

import csv
import io
import json
import subprocess
import sys
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

COMMIT = "f53ca00"
PPTX = "letras músicas.pptx"
RAIZ = Path(__file__).resolve().parent.parent
CSV = RAIZ / "src" / "dados" / "info_slides.csv"
SAIDA = RAIZ / "apps-script" / "migracao" / "AcervoHistorico.js"

NS = {
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
R_ID = "{%s}id" % NS["r"]


def chave(s):
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return " ".join("".join(c if c.isalnum() else " " for c in s).split())


def ler_pptx():
    dados = subprocess.run(
        ["git", "show", f"{COMMIT}:{PPTX}"], cwd=RAIZ, capture_output=True, check=True
    ).stdout
    z = zipfile.ZipFile(io.BytesIO(dados))
    pres = ET.fromstring(z.read("ppt/presentation.xml"))
    rels = ET.fromstring(z.read("ppt/_rels/presentation.xml.rels"))
    alvo = {r.get("Id"): r.get("Target") for r in rels}
    slides = []
    for sid in pres.find("p:sldIdLst", NS):
        xml = ET.fromstring(z.read("ppt/" + alvo[sid.get(R_ID)]))
        formas = []
        for sp in xml.iter("{%s}sp" % NS["p"]):
            corpo = sp.find("p:txBody", NS)
            if corpo is None:
                continue
            paragrafos, maior = [], 0
            for p in corpo.findall("a:p", NS):
                texto = ""
                for no in p:
                    tag = no.tag.split("}")[1]
                    if tag == "r":
                        rpr = no.find("a:rPr", NS)
                        if rpr is not None and rpr.get("sz"):
                            maior = max(maior, int(rpr.get("sz")))
                        t = no.find("a:t", NS)
                        texto += (t.text or "") if t is not None else ""
                    elif tag == "br":
                        texto += "\n"
                paragrafos.append(texto)
            texto = unicodedata.normalize("NFC", "\n".join(paragrafos)).strip()
            if texto:
                formas.append({"pt": maior / 100, "texto": texto})
        slides.append(formas)
    return slides


def letra_do_slide(formas):
    candidatas = [f for f in formas if not f["texto"].startswith("@")]
    if not candidatas:
        return None
    candidatas.sort(key=lambda f: (-f["pt"], -len(f["texto"])))
    return candidatas[0]


def main():
    slides = ler_pptx()
    linhas = list(csv.DictReader(CSV.open(encoding="utf-8")))
    linhas.sort(key=lambda r: int(r["Início"]))

    # Slide de repertório de artista (ex.: slide 2, "Colo de Deus" / "@colodedeus").
    artista_por_chave = {}
    titulo_no_indice = {}
    for n, formas in enumerate(slides[:5], start=1):
        maior = letra_do_slide(formas)
        listas = [f["texto"] for f in formas if f["pt"] == 40]
        handles = [f["texto"] for f in formas if f["texto"].startswith("@")]
        eh_artista = handles and handles[0] != "@espiritoeemverdade"
        for lista in listas:
            for titulo in lista.split("\n"):
                k = chave(titulo)
                if eh_artista and maior:
                    artista_por_chave[k] = maior["texto"]
                elif not eh_artista:
                    titulo_no_indice[k] = titulo

    musicas, usados, total = [], set(), 0
    for r in linhas:
        ini, fim = int(r["Início"]), int(r["Fim"])
        blocos, origem = [], []
        for n in range(ini, fim + 1):
            letra = letra_do_slide(slides[n - 1])
            if letra and n not in usados:
                usados.add(n)
                blocos.append(letra["texto"])
                origem.append(n)
        total += len(blocos)
        k = chave(r["Nome"])
        alternativo = next(
            (t for kk, t in titulo_no_indice.items() if (kk == k or kk.startswith(k + " ")) and t != r["Nome"]),
            None,
        )
        musicas.append({
            "titulo": r["Nome"],
            "categoria": r["Tipo"],
            "artista": artista_por_chave.get(k, ""),
            "faixaCsv": [ini, fim],
            "slidesOrigem": origem,
            "tituloNoIndice": alternativo,
            "slides": blocos,
        })

    if len(musicas) != 25 or total != 251:
        sys.exit(f"Validação falhou: {len(musicas)} músicas, {total} slides (esperado 25 e 251).")

    corpo = json.dumps(musicas, ensure_ascii=False, indent=2)
    SAIDA.write_text(
        "/**\n"
        " * Acervo histórico — GERADO por ferramentas/gerar_acervo.py. Não editar à mão.\n"
        f" * Fonte: `{PPTX}` (commit {COMMIT}) + src/dados/info_slides.csv.\n"
        f" * {len(musicas)} músicas, {total} slides de letra, divisão manual preservada 1:1.\n"
        " */\n"
        "var ACERVO_HISTORICO = {\n"
        f"  origem: 'git {COMMIT}: {PPTX} + src/dados/info_slides.csv',\n"
        f"  totalMusicas: {len(musicas)},\n"
        f"  totalSlides: {total},\n"
        f"  musicas: {corpo.replace(chr(10), chr(10) + '  ')}\n"
        "};\n\n"
        "if (typeof module !== 'undefined' && module.exports) module.exports = ACERVO_HISTORICO;\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"OK: {len(musicas)} músicas, {total} slides -> {SAIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
