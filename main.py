import csv
from pptx import Presentation
import os

def ler_csv(caminho_csv):
    # Lê o arquivo CSV e retorna uma lista de músicas com informações de início e fim dos slides.
    musicas = []
    
    with open(caminho_csv, "r", encoding="utf-8") as file:
        csv_reader = csv.DictReader(file)  # Interpreta cada linha do arquivo como um dicionário.
        for row in csv_reader:
            musicas.append(row)  # Adiciona cada linha à lista de músicas.
    return musicas

def selecionar_musicas(musicas):
    # Permite ao usuário selecionar músicas a partir da lista e retorna as músicas selecionadas.
    print("Selecione as músicas que deseja copiar (digite os números separados por vírgula):")
    for i, musica in enumerate(musicas):
        print(f"{i + 1}. {musica['Nome']}")
    
    selecionadas = input("Digite os números das músicas desejadas:\n")
    selecionadas = [int(num.strip()) - 1 for num in selecionadas.split(',') if num.strip().isdigit()]
    
    musicas_selecionadas = [musicas[i] for i in selecionadas if 0 <= i < len(musicas)]
    
    if not musicas_selecionadas:
        print("Nenhuma música válida selecionada.")
    return musicas_selecionadas

def selecionar_intervalo_slides(prs_geral, inicio, fim):
    # Seleciona e retorna os slides do intervalo especificado do arquivo PPT principal.
    slides_selecionados = []
    for i in range(inicio - 1, fim):  # Subtrai 1 de 'inicio' porque os índices de slides começam em 0
        slides_selecionados.append(prs_geral.slides[i])
    return slides_selecionados

def copiar_slide_completo(slide_origem, slide_destino):
    # Copia todos os shapes de um slide de origem para um slide de destino.
    for shape in slide_origem.shapes:
        if shape.has_text_frame:
            # Copiar caixa de texto
            textbox = shape.text_frame
            new_shape = slide_destino.shapes.add_textbox(
                shape.left, shape.top, shape.width, shape.height
            )
            new_text_frame = new_shape.text_frame
            for paragraph in textbox.paragraphs:
                new_paragraph = new_text_frame.add_paragraph()
                new_paragraph.text = paragraph.text
                new_paragraph.font.size = paragraph.font.size
        elif shape.shape_type == 13:  # Tipo para imagens
            # Copiar imagens
            image_stream = shape.image.blob
            slide_destino.shapes.add_picture(
                image_stream, shape.left, shape.top, shape.width, shape.height
            )
        # Adicione aqui a lógica para copiar outros tipos de shapes, se necessário.

def copiar_slides_para_novo_ppt(prs_novo, slides_selecionados):
    # Copia uma lista de slides selecionados para o novo arquivo PPT.
    for slide in slides_selecionados:
        slide_novo = prs_novo.slides.add_slide(prs_novo.slide_layouts[5])  # Layout em branco
        copiar_slide_completo(slide, slide_novo)

def salvar_apresentacao(prs_novo, caminho_ppt_novo):
    # Salva o novo arquivo PPT no caminho especificado.
    prs_novo.save(caminho_ppt_novo)

def obter_caminho_ppt_novo():
    # Solicita ao usuário o nome da apresentação a ser criada e valida o nome do arquivo.
    caminho_ppt_geral = "./letras_músicas.pptx"  # Caminho do PPT principal
    
    while True:
        caminho = input("Digite o nome da apresentação a ser criada (sem extensão): ").strip()
        if not caminho:
            print("Nome inválido. O nome não pode ser vazio.")
            continue
        
        # Adiciona a extensão .pptx ao nome do arquivo
        caminho_ppt_novo = f"./{caminho}.pptx"
        
        if os.path.exists(caminho_ppt_novo):
            resposta = input(f"O arquivo '{caminho_ppt_novo}' já existe. Deseja sobrescrevê-lo? (s/n): ").strip().lower()
            if resposta != 's':
                print("Operação cancelada. Tente novamente com um nome diferente.")
                continue
        
        print(f"Arquivo a ser criado: {caminho_ppt_novo}")
        return caminho_ppt_geral, caminho_ppt_novo

def main():
    caminho_ppt_geral, caminho_ppt_novo = obter_caminho_ppt_novo()
    caminho_csv = "./info_slides.csv"  # Caminho do arquivo CSV
    
    # Ler e selecionar músicas
    musicas = ler_csv(caminho_csv)
    musicas_selecionadas = selecionar_musicas(musicas)
    
    print(f"Selecionou as músicas: {', '.join(musica['Nome'] for musica in musicas_selecionadas)}")

    # Abrir PPT principal e criar um novo
    print("Abrindo o arquivo PPT principal...")
    prs_geral = Presentation(caminho_ppt_geral)  # Abre o arquivo PPT principal e cria o objeto Presentation
    prs_novo = Presentation()  # Cria um novo arquivo PPT
    
    # Copiar slides das músicas selecionadas
    print("Copiando slides para o novo arquivo...")
    for musica in musicas_selecionadas:
        slide_inicio = int(musica['Inicio'])
        slide_fim = int(musica['Fim'])
        slides_selecionados = selecionar_intervalo_slides(prs_geral, slide_inicio, slide_fim)  # Usa o objeto prs_geral para obter slides
        copiar_slides_para_novo_ppt(prs_novo, slides_selecionados)
    
    # Salvar o novo arquivo PPT
    salvar_apresentacao(prs_novo, caminho_ppt_novo)
    print(f"Apresentação salva com sucesso em {caminho_ppt_novo}")

if __name__ == "__main__":
    main()