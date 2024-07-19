import csv
from pptx import Presentation


#Funçaõ para ler o csv
def ler_csv(caminho_csv):
    musicas = []
    
    with open(caminho_csv, "r", encoding="utf-8") as file:
        csv_reader = csv.DictReader(file) #interpreta cada linha do arquivo como um dicionário. 
        for row in csv_reader:
            musicas.append(row)  #Adiciona cada linha a lista de musicas selecionadas 
        return musicas  

def copiar_slides(caminho_ppt_geral, musicas, caminho_ppt_novo):
    ppt_geral = Presentation(caminho_ppt_geral) #Abrir o arquivo principal
    ppt_novo = Presentation() #Criar um novo arquivo vazio
    
    for musica in musicas: #Extrai o numero do slide e converte para INT
        nome_musica = musica['Nome']
        slide_inicial = int(musica['Início'])
        slide_final = int(musica['Fim'])
        
    for i in range(slide_inicial - 1, slide_final):
        slide = ppt_geral.slides[i]
        slide_novo = ppt_novo.slides.add_slide(ppt_novo.slide_layout[5]) #Layout em Branco


def main():
    ler_csv("./info_slides.csv")
    
main()