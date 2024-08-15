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

def main():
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

    # Ler e selecionar músicas
    caminho_csv = "./info_slides.csv"    # Caminho do arquivo CSV
    musicas = ler_csv(caminho_csv)  
    musicas_selecionadas = selecionar_musicas(musicas)
    
    # Abrir PPT principal e criar um novo
    prs_geral = Presentation(caminho_ppt_geral)  # Abre o arquivo PPT principal e cria o objeto Presentation
    prs_novo = Presentation()  # Cria um novo arquivo PPT
    
if __name__ == "__main__":
    main()