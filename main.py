import csv
from pptx import Presentation

# Função para ler o csv com o caminho definido internamente
def ler_csv():
    caminho_csv = "./info_slides.csv"  # Defina o caminho do CSV aqui
    musicas = []
    
    with open(caminho_csv, "r", encoding="utf-8") as file:
        csv_reader = csv.DictReader(file)  # Interpreta cada linha do arquivo como um dicionário.
        for row in csv_reader:
            musicas.append(row)  # Adiciona cada linha à lista de músicas selecionadas.
    return musicas

# Selecionar quais músicas vão ser escolhidas
def selecionar_musicas(musicas):
    print("Selecione as músicas que deseja copiar (digite os nomes separados por vírgula):")
    for musica in musicas:
        print(f"- {musica['Nome']}")
    
    selecionadas = input("Digite os nomes das músicas desejadas:\n")
    selecionadas = [nome.strip() for nome in selecionadas.split(',')]
    musicas_selecionadas = [musica for musica in musicas if musica['Nome'] in selecionadas]
    
    if not musicas_selecionadas:
        print("Nenhuma música válida selecionada")
    return musicas_selecionadas

def main():
    musicas = ler_csv()  # Chama a função ler_csv sem argumentos
    musicas_selecionadas = selecionar_musicas(musicas)
    print("Músicas selecionadas:")
    for musica in musicas_selecionadas:
        print(musica)

main()