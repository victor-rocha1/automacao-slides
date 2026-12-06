"""Gera tests/fixtures/modelo_missa.json: a ESTRUTURA do modelo de Missas no
formato devolvido por Slides.Presentations.get (subconjunto usado pelo gerador).

Só a estrutura é preservada: títulos das partes, posições e tamanhos das caixas,
slides vazios, texto alternativo e links internos. O texto dos corpos é trocado
por um texto genérico ("Texto do slide N"), exceto nos slides com links, cujos
rótulos ("Oração I", "Voltar"...) são mantidos.

Uso (o .pptx é a exportação do modelo, baixada fora do repositório):

    python ferramentas/gerar_fixture_missa.py caminho/do/modelo_missa.pptx
"""

import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
R_ID = "{%s}id" % NS["r"]
SAIDA = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "modelo_missa.json"


def main(caminho):
    z = zipfile.ZipFile(caminho)
    pres = ET.fromstring(z.read("ppt/presentation.xml"))
    rels = ET.fromstring(z.read("ppt/_rels/presentation.xml.rels"))
    alvo = {r.get("Id"): r.get("Target") for r in rels}
    arquivos = [alvo[s.get(R_ID)] for s in pres.find("p:sldIdLst", NS)]
    tam = pres.find("p:sldSz", NS)

    # Id de cada slide: o sufixo "pNN" do nome das formas exportadas pelo Google.
    ids = []
    for i, arq in enumerate(arquivos):
        xml = ET.fromstring(z.read("ppt/" + arq))
        nomes = [c.get("name") for c in xml.iter("{%s}cNvPr" % NS["p"])]
        m = next((re.search(r";(p\d+)$", n or "") for n in nomes if re.search(r";(p\d+)$", n or "")), None)
        ids.append(m.group(1) if m else "s%d" % (i + 1))
    por_arquivo = {arq.split("/")[-1]: ids[i] for i, arq in enumerate(arquivos)}

    slides = []
    for i, arq in enumerate(arquivos):
        xml = ET.fromstring(z.read("ppt/" + arq))
        srels = ET.fromstring(z.read("ppt/slides/_rels/" + arq.split("/")[-1] + ".rels"))
        destino = {r.get("Id"): r.get("Target") for r in srels}

        def link_de(h):
            if h is None:
                return None
            if h.get("action", "").endswith("nextslide"):
                return {"relativeLink": "NEXT_SLIDE"}
            t = destino.get(h.get(R_ID), "")
            return {"pageObjectId": por_arquivo[t.split("/")[-1]]} if t else None

        elementos = []
        for k, sp in enumerate(xml.iter("{%s}sp" % NS["p"])):
            off, ext = sp.find(".//a:off", NS), sp.find(".//a:ext", NS)
            if off is None or ext is None:
                continue
            nvpr = sp.find("p:nvSpPr/p:cNvPr", NS)
            forma = {"shapeType": "TEXT_BOX", "shapeProperties": {}}
            hl_forma = nvpr.find("a:hlinkClick", NS) if nvpr is not None else None
            if link_de(hl_forma):
                forma["shapeProperties"]["link"] = link_de(hl_forma)
            corpo = sp.find("p:txBody", NS)
            paragrafos = []
            if corpo is not None:
                for p in corpo.findall("a:p", NS):
                    runs = []
                    for r in p.findall("a:r", NS):
                        t = r.find("a:t", NS)
                        rpr = r.find("a:rPr", NS)
                        link = link_de(rpr.find("a:hlinkClick", NS) if rpr is not None else None)
                        sz = int(rpr.get("sz")) / 100 if rpr is not None and rpr.get("sz") else None
                        runs.append({"texto": (t.text or "") if t is not None else "", "link": link, "pt": sz})
                    paragrafos.append(runs)
            texto_total = "".join(r["texto"] for p in paragrafos for r in p).strip()
            eh_titulo = int(off.get("y")) < 914400 and int(ext.get("cy")) < 2000000
            tem_link = any(r["link"] for p in paragrafos for r in p)
            elementos_texto = []
            if texto_total:
                indice = 0
                generico = not (eh_titulo or tem_link or texto_total.startswith("@"))
                for n, runs in enumerate(paragrafos):
                    if generico:
                        runs = [{"texto": ("Texto do slide %d" % (i + 1)) if n == 0 else "linha %d" % (n + 1),
                                 "link": None, "pt": (runs[0]["pt"] if runs else None)}]
                    elementos_texto.append({"startIndex": indice, "endIndex": indice, "paragraphMarker": {}})
                    for r in runs:
                        estilo = {}
                        if r["link"]:
                            estilo["link"] = r["link"]
                        if r["pt"]:
                            estilo["fontSize"] = {"magnitude": r["pt"], "unit": "PT"}
                        fim = indice + len(r["texto"])
                        elementos_texto.append({"startIndex": indice, "endIndex": fim,
                                                "textRun": {"content": r["texto"], "style": estilo}})
                        indice = fim
                    elementos_texto.append({"startIndex": indice, "endIndex": indice + 1,
                                            "textRun": {"content": "\n", "style": {}}})
                    indice += 1
                for e in elementos_texto:
                    if e["startIndex"] == 0:
                        del e["startIndex"]  # a API omite índices zero
                forma["text"] = {"textElements": elementos_texto}
            elementos.append({
                "objectId": "%s_e%d" % (ids[i], k),
                "size": {"width": {"magnitude": int(ext.get("cx")), "unit": "EMU"},
                         "height": {"magnitude": int(ext.get("cy")), "unit": "EMU"}},
                "transform": {"scaleX": 1, "scaleY": 1, "translateX": int(off.get("x")),
                              "translateY": int(off.get("y")), "unit": "EMU"},
                "shape": forma,
            })
        slides.append({"objectId": ids[i], "pageElements": elementos})

    dados = {
        "_origem": "Estrutura do modelo de Missas (1º Domingo Março, 204 slides) — textos dos corpos substituídos.",
        "pageSize": {"width": {"magnitude": int(tam.get("cx")), "unit": "EMU"},
                     "height": {"magnitude": int(tam.get("cy")), "unit": "EMU"}},
        "slides": slides,
    }
    SAIDA.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    print("OK:", len(slides), "slides ->", SAIDA)


if __name__ == "__main__":
    main(sys.argv[1])
