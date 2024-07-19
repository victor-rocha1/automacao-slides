import csv

def ler_csv(caminho_csv):
    musicas = []
    
    with open(caminho_csv, "r", encoding="utf-8") as file:
        csv_reader = csv.DictReader(file) #interpreta cada linha do arquivo como um dicionário. 
        for row in csv_reader:
            musicas.append(row)  #Adiciona cada linha a lista de musicas selecionadas 
        return musicas  

ler_csv("./info_slides.csv")            