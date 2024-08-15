import csv
from pptx import Presentation

# Função para ler o CSV com o caminho definido internamente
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
    nomes_validos = [musica['Nome'] for musica in musicas]  # Cria uma lista com os nomes das músicas válidas
    
    print("Selecione as músicas que deseja copiar (digite os números ou nomes separados por vírgula):")
    for i, musica in enumerate(musicas, start=1):
        print(f"{i}. {musica['Nome']}")
    
    while True:
        selecionadas = input("Digite os números ou nomes das músicas desejadas:\n")
        selecionadas = [sel.strip() for sel in selecionadas.split(',')]
        
        # Verifica se os números/nome digitados são válidos
        validas = []
        for sel in selecionadas:
            if sel.isdigit() and 1 <= int(sel) <= len(musicas):
                validas.append(musicas[int(sel) - 1]['Nome'])
            elif sel in nomes_validos:
                validas.append(sel)
            else:
                print(f"Entrada inválida: {sel}. Tente novamente.")
                validas = []
                break
        
        if validas:
            break

    musicas_selecionadas = [musica for musica in musicas if musica['Nome'] in validas]
    return musicas_selecionadas

# Função principal que une a leitura do CSV e a seleção das músicas
def main():
    musicas = ler_csv()  # Chama a função ler_csv sem argumentos
    musicas_selecionadas = selecionar_musicas(musicas)
    print("Músicas selecionadas:")
    for musica in musicas_selecionadas:
        print(musica)

if __name__ == "__main__":
    main()