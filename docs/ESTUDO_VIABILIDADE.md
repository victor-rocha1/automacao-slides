# Estudo de Viabilidade e Auditoria Técnica — Automação de Slides

> **Data:** 06/12/2026
> **Escopo:** auditoria do repositório `automacao-slides` e estudo de viabilidade de um sistema baseado em Google Sheets + Apps Script + Google Slides.
> **Natureza:** somente análise. Nenhuma funcionalidade foi implementada, nenhum arquivo existente foi alterado e o histórico Git não foi modificado.

### Convenção de marcação

| Marca | Significado |
|---|---|
| **[FATO]** | Verificado diretamente no repositório, no histórico Git, no conteúdo dos arquivos ou na documentação oficial do Google. |
| **[HIPÓTESE]** | Inferência plausível, ainda não verificada. Precisa de confirmação. |
| **[RECOMENDAÇÃO]** | Proposta técnica deste estudo. |

### Limitações desta auditoria

1. **[FATO]** O **modelo de Missas não está no repositório**. O usuário enviou o link durante a auditoria (apresentação `13ldmUsD…FfU`). Ela está acessível por link e foi baixada **somente para leitura**, por exportação `.pptx`, numa pasta temporária fora do repositório. O diagnóstico está em 2.6 e na seção "Modelo de Missas" do roadmap.
2. **[FATO]** O usuário também enviou o link `12cr8ld8…U5c`, que **não pôde ser lido**: a exportação retornou HTTP 401, ou seja, o arquivo não está compartilhado por link. **[HIPÓTESE]** Trata-se do original das letras ou do modelo da Noite de Louvor. Por isso, a análise da biblioteca de letras usou o arquivo `letras músicas.pptx`, que foi removido do working tree mas continua no histórico (commit `f53ca00`). Ele foi extraído para uma pasta temporária, fora do repositório, e lido com a biblioteca padrão do Python, sem instalar dependências.
3. **[HIPÓTESE]** O arquivo "original" das letras e o modelo da Noite de Louvor existem no Google Drive como apresentações Google Slides. O `.pptx` analisado foi exportado do Google Slides (ver 2.4). Fora as exportações citadas, o Drive não foi acessado.
4. Não foi possível executar o código Python antigo: `python-pptx` não está instalado e a regra 5 proíbe instalar dependências. O comportamento descrito vem da leitura do código e do formato dos dados.

---

## 1. Resumo executivo

**Viabilidade:** o sistema inteiro **é viável** no ecossistema Google Sheets + Apps Script + Google Slides + Drive + GitHub/clasp, sem servidor próprio nem tecnologia adicional. Todos os requisitos têm suporte nativo: menu, janelas HTML com checkboxes e reordenação, leitura e gravação da biblioteca, cópia do modelo, inserção de slides e link de volta na planilha. O limite que exige mais cuidado é o tempo de execução de **6 minutos por chamada** **[FATO]**. Ele é contornado com geração em lotes, coordenada pela interface.

**Estado do repositório:** o projeto atual é um **protótipo de linha de comando em Python** (`python-pptx`), e o código está **vazio no `HEAD`**: o último commit (`e786fad`, mensagem ".") apagou as 119 linhas de `src/main.py`. A versão mais completa, de `2971c1a`/`f28a636`, **não roda até o fim**: lê a coluna `Inicio`, mas o CSV usa `Início`, o que gera `KeyError`. Mesmo corrigida, ela **perde a formatação** por defeitos estruturais na cópia de slides.

**Causa provável das "letras pequenas":** está identificada e comprovada pelos dados. No arquivo de letras, o tamanho de 80 pt está definido **só no nível do trecho de texto (run)**. O código antigo copiava `paragraph.font.size`, que lê o padrão do **parágrafo**. Esse valor é `None` em **282 de 282 slides** **[FATO]**, então o texto voltava ao tamanho padrão (18 pt). Além disso, a cópia ia para uma apresentação 4:3 de 10 pol. de largura, quando a original tem 16:9 e 20 pol. A solução proposta não copia formas: duplica o modelo no Drive e preenche uma caixa de texto marcada, com tamanho de fonte explícito e regras próprias de divisão.

**Reaproveitamento:** o código Python deve ser **substituído**, porque não roda no Apps Script e a abordagem de cópia está errada. Os **dados devem ser aproveitados integralmente**: o CSV com 25 músicas e as categorias, e os 282 slides com as letras já divididas (251 slides de letra, 155 distintos).

**Recomendação para a v1:**
- divisão das letras por **regras com pontuação** (abordagens A + B), sem IA;
- **biblioteca de músicas em uma aba do Sheets**, uma linha por música;
- interface em **janela modal HTML**, com a seleção mantida no navegador;
- geração a partir de uma **cópia do modelo**.

**Modelo de Missas:** analisado a partir do link enviado (2.6). Ele tem uma parte variável (cantos, referências das leituras, preces, oração especial) e uma parte fixa com 14 Orações Eucarísticas ligadas por **links internos**. É automatizável com a mesma técnica, desde que o gerador **preserve os slides que são destino de links**.

**Primeiro módulo:** a **biblioteca central**, com modelo de dados e migração, junto com uma **prova de conceito de formatação** no modelo real, que é o maior risco técnico.

---

## 2. Diagnóstico do repositório

### 2.1 Estrutura atual (`HEAD` = `e786fad`)

```
automacao-slides/
├── .gitattributes            (68 B)   normalização de fim de linha
├── .gitignore                (3,2 KB) modelo padrão para Python
├── README.md                 (151 B)  descreve funcionalidades antigas
├── requirements.txt          (0 B)    VAZIO
└── src/
    ├── main.py               (0 B)    VAZIO, esvaziado no último commit
    ├── credenciais/
    │   └── credenciais.json  (0 B)    VAZIO
    ├── dados/
    │   └── info_slides.csv   (1 KB)   índice das 25 músicas
    └── utils/
        ├── google_slides.py  (0 B)    VAZIO, só um marcador
        └── planilha.py       (0 B)    VAZIO, só um marcador
```

**[FATO]** Dos 9 arquivos, 5 têm 0 bytes. O único conteúdo funcional no `HEAD` é o CSV.

### 2.2 Histórico Git

| Commit | Data | Mensagem | O que mudou |
|---|---|---|---|
| `bab0adf` | 19/07/2024 | Initial commit | `.gitignore` (Python), README |
| `f53ca00` | 19/07/2024 | Configuração Inicial dos Arquivos | `info_slides.csv`, `letras músicas.pptx` (3,98 MB), `main.py` vazio |
| `8c23890` | 19/07/2024 | Função de Leitura do Arquivo CSV | `ler_csv`; renomeia o pptx para `letras_músicas.pptx` |
| `e6f8787` | 19/07/2024 | Função Copiar Slides | importa `python-pptx`; cabeçalho do CSV muda para `Nome` |
| `79b4506` | 20/07/2024 | Função para selecionar as músicas | seleção por nomes no terminal |
| `e213465` | 15/08/2024 | Verificação na função ler_csv | validação de entrada (números ou nomes) |
| `db97127` | 15/08/2024 | Ler e selecionar o intervalo de slides | seleção por números; intervalo de slides |
| `f28a636` | 15/08/2024 | Função de copiar e salvar o novo slide | `copiar_slide_completo`, salvamento `.pptx` (**versão mais completa**) |
| `2971c1a` | 05/01/2025 | mudança na estrutura do projeto | move arquivos para `src/`; **remove o pptx**; cria arquivos vazios |
| `e786fad` | 05/01/2025 | . | **esvazia `src/main.py`** (−119 linhas) |

**[HIPÓTESE]** A reestruturação de jan/2025 parece o começo de uma migração para a API do Google (`google_slides.py`, `planilha.py`, `credenciais/`) que não foi concluída. O esvaziamento de `main.py` pode ter sido intencional ou acidental. O código continua recuperável com `git show 2971c1a:src/main.py`, sem alterar o histórico.

### 2.3 Linguagens, dependências e integrações

- **[FATO]** Linguagem: Python. A única dependência é `python-pptx`, que **não está declarada** porque `requirements.txt` está vazio.
- **[FATO]** **Não existe nenhuma integração com APIs do Google.** Tudo era local: lia um `.pptx` e gravava outro `.pptx`.
- **[FATO]** `src/credenciais/credenciais.json` está vazio e **nunca teve conteúdo no histórico** (foi criado com 0 bytes em `2971c1a`). Nenhuma credencial vazou.
- **[FATO]** O `.gitignore` **não ignora** `credenciais/` nem `*.json`. Se uma chave real for salva nesse caminho, ela será versionada. **[RECOMENDAÇÃO]** Corrigir isso na etapa 1 do roadmap. Na arquitetura proposta, o Apps Script usa a identidade do usuário logado e não precisa de arquivo de credenciais.

### 2.4 O arquivo de letras (`letras músicas.pptx`, no histórico)

| Característica | Valor medido **[FATO]** |
|---|---|
| Origem | Exportado do **Google Slides**: todas as formas se chamam `Google Shape;NNNN;...` |
| Tamanho da página | 20 × 11,25 pol. (16:9) |
| Total de slides | 282 |
| Masters / layouts | 9 masters / 153 layouts (efeito acumulado de importações sucessivas) |
| Slides 1–5 | Capa ("Letras de Músicas"), um repertório ("Colo de Deus") e 3 índices por categoria (Marianas, Animadas, Oração) |
| Separadores | 26 slides **sem letra** (6, 13, 23, 31, 39, 50, …, 282), um entre cada música |
| Slides com letra | 251, dos quais **155 têm texto distinto**: refrões repetidos aparecem como slides duplicados na ordem em que são cantados |
| Marcadores de repetição | 54 ocorrências de "(2x)", "(3x)", "(4x)", "(8x)" no texto exibido |
| Título da música no slide | **Não existe.** Os slides de letra não trazem o nome da música; a associação depende do CSV |
| Caixa da letra | Caixa de texto comum (não é placeholder), 15,06 × 6,83 pol., posição (2,47; 2,21), `spAutoFit` |
| Fonte da letra | **Verdana 80 pt**, centralizada, cor de tema `dk1`, espaçamento 100 %, sem espaço antes/depois |
| Identificação | "@espiritoeemverdade" em Arial 36 pt branco, centralizado no rodapé (y = 10,26 pol.) |
| Fundo e decoração | **Não são imagens (`p:pic`) nem fundo de slide.** São ~32 formas por slide com **preenchimento de imagem** (`blipFill`), incluindo uma de página inteira |
| Linhas por caixa | 1 a 7 linhas digitadas; maioria entre 2 e 5 |
| Caracteres por linha (512 linhas distintas) | máx. 71; p90 = 34; **250 linhas passam de 23 caracteres**, 123 de 30 e 43 de 40 |
| Anomalias | Slide 243 tem um "1" perdido (Lustria 18 pt) na forma de fundo. Os títulos nos índices diferem do CSV ("Yeshua - José Jr" × "Yeshua - Jose"; "Só quero ver Você" × "Só quero ver você") |

**[HIPÓTESE]** Na largura da caixa, Verdana 80 pt cabe em torno de **22 a 25 caracteres por linha** (largura média estimada de 0,55 a 0,6 em). Ou seja, quase metade das linhas já quebra em duas linhas visuais. A altura da caixa comporta **cerca de 5 linhas renderizadas**: altura de linha ≈ 1,2 × 80 pt ≈ 1,33 pol., e 6,83 ÷ 1,33 ≈ 5,1. Os slides com 6 ou 7 linhas digitadas, ou com 5 linhas longas, provavelmente transbordam até o rodapé no próprio arquivo atual. Confirmar visualmente no Google Slides.

### 2.5 O índice `info_slides.csv`

**[FATO]** O arquivo tem as colunas `Tipo, Nome, Início, Fim` e 25 músicas em 3 categorias: 3 Marianas, 9 Animadas e 13 de Oração.

| Problema | Detalhe **[FATO]** |
|---|---|
| Limites inconsistentes | Algumas faixas incluem o separador inicial (Acaso Não Sabeis 6–13, Ave Maria 31–39, Coração de Mãe 157–169); outras começam no slide seguinte a ele (Desperta 14–23) |
| Sobreposições | Magnificat (24–31) e Ave Maria (31–39) compartilham o slide 31; Deus Grandão (150–157) e Coração de Mãe (157–169) compartilham o 157. **Os dois são separadores vazios**, então o efeito é apenas um slide em branco duplicado |
| Cobertura | Todos os slides de 6 a 282 pertencem a alguma faixa; nenhuma letra ficou de fora |
| Identificador | Não há ID; a música é identificada só pelo nome |
| Dependência frágil | Os números de slide só valem para aquela versão exata do `.pptx`. Inserir um slide no meio quebra todas as faixas seguintes |

### 2.6 O modelo de Missas (apresentação `13ldmUsD…FfU`)

| Característica | Valor medido **[FATO]** |
|---|---|
| Tamanho da página | 20 × 11,25 pol. (16:9), igual ao do acervo do Louvor |
| Total de slides | 204, num único master e num único layout. É muito mais limpo que o acervo do Louvor |
| Identidade visual | **Fundo claro, texto preto**: o inverso do Louvor. Identificação "@paroquiaverbodivino" em Verdana 26,5 pt, no canto inferior esquerdo |
| Título da parte | Caixa superior (9,93 × 0,9 pol.) em **Open Sans 53,7 pt**, centralizada; às vezes na cor `9F3334` (vinho). Exemplos: "Procissão de Entrada", "Ato Penitencial", "Santo", "Final" |
| Corpo | Caixa de **16,73 × 7,82 pol.** em **Verdana 70 pt**, centralizada, **sem ajuste automático** (`noAutofit`) |
| Separadores | 24 slides vazios, um entre cada parte |
| Tamanhos fora do padrão | Aparecem 67,4, 61, 57 e 68 pt em slides isolados: **indício de redução manual da fonte** para o texto caber |
| Transbordo provável | **[HIPÓTESE]** Pela estimativa da seção 11.2 (~29 caracteres por linha a 70 pt nessa caixa), 9 slides passam da altura da caixa (3, 10, 32, 34, 38, 40, 41, 44, 52). Dois deles (3 e 38) já tiveram a fonte reduzida à mão. Confirmar visualmente |

**Estrutura em duas partes [FATO]:**

**Parte variável (slides 1 a 54):** muda a cada missa.

| Slides | Conteúdo |
|---|---|
| 1 | Aviso fixo: "Pedimos sua colaboração, mantenha silêncio!" |
| 2–6 | Canto de **Procissão de Entrada**. O refrão se repete nos slides 2, 4 e 6 |
| 8–10 | **Ato Penitencial** (cantado) |
| 12–16 | **Liturgia da Palavra, só as referências**: 1ª Leitura (Gênesis 12,1-4), Salmo (nº e refrão), 2ª Leitura, Aclamação ao Evangelho e Evangelho (Mateus 17,1-9). **Os textos das leituras não aparecem** |
| 18 | **Preces**, só o refrão de resposta ("Transfigurai-nos, Senhor") |
| 20–22 | **Santo** |
| 24–27 | **Índice das Orações Eucarísticas**: I a V, Diversas Circunstâncias I a IV, Reconciliação I e II, Missa com Crianças I a III |
| 29–30 | **Cordeiro** |
| 32–35 | **Comunhão** |
| 37–42 | **Oração especial** ("Oração por Juiz de Fora"), em parágrafos longos (até 202 caracteres por linha digitada) |
| 44–53 | Canto **Final**. O título "Final" se repete em todos os slides |

**Parte fixa (slides 55 a 203):** uma biblioteca de **14 Orações Eucarísticas**, cada uma só com as respostas da assembleia ("Enviai o vosso Espírito Santo!", "Amém!" etc.).

**Navegação interna por links [FATO]:**
- Os slides de índice (24 a 27) têm links que pulam para o início de cada oração (55, 68, 79, 90, 103, 113, 125, 136, 149, 162, 171, 181, 189 e 196).
- Cada slide "Mistério da Fé" tem links para uma das três aclamações memoriais (o slide seguinte, +2 ou +3).
- O último slide de cada oração ("Amém! / Voltar") volta para o **slide 28**, um separador vazio logo antes do Cordeiro.

**Inconsistências [FATO]:** em alguns cantos o título da parte aparece em todos os slides (Final); em outros, só no primeiro e nos refrões (Procissão de Entrada). Há erro de digitação em conteúdo fixo: "O Espírito nos **uma**" no slide 106, Oração Eucarística V.

---

## 3. Funcionalidades existentes

Avaliação da versão mais completa (`2971c1a:src/main.py`, igual a `f28a636`):

| Função | Situação | Evidência |
|---|---|---|
| `ler_csv` | ✅ **Funciona** | Usa `csv.DictReader` com `utf-8` |
| `selecionar_musicas` | ✅ **Funciona** (terminal) | Aceita números separados por vírgula e **preserva a ordem digitada**. A versão anterior (`e213465`) não preservava, porque filtrava a lista original |
| `obter_caminho_ppt_novo` | ✅ Funciona | Valida o nome e pede confirmação antes de sobrescrever |
| `selecionar_intervalo_slides` | ⚠️ Parcial | Funciona, mas inclui separadores e depende de faixas inconsistentes |
| `main` (fluxo completo) | ❌ **Quebrado** | Lê `musica['Inicio']`, mas a coluna se chama `Início` → `KeyError` antes de copiar qualquer slide |
| `copiar_slide_completo` | ❌ **Defeituoso** | Ver seção 4 |
| `copiar_slides_para_novo_ppt` | ❌ Defeituoso | Usa `slide_layouts[5]`, que no modelo padrão do python-pptx é *Title Only*, não o layout em branco (índice 6). O novo slide herda um título vazio |
| `salvar_apresentacao` | ✅ Funciona | Grava o `.pptx` local |
| Integração com Google | ❌ Inexistente | Arquivos `google_slides.py` e `planilha.py` vazios |

**[HIPÓTESE]** Como o usuário relata ter visto "letras pequenas", alguma execução deve ter chegado ao fim, talvez com o nome da coluna corrigido localmente sem commit.

---

## 4. Problemas encontrados

### 4.1 Defeitos que explicam a formatação ruim (prioridade máxima)

1. **[FATO] O tamanho da fonte era perdido.** `new_paragraph.font.size = paragraph.font.size` lê as propriedades padrão do parágrafo (`a:pPr/a:defRPr`). No arquivo, o tamanho está em cada trecho de texto (`a:r/a:rPr sz="8000"`), e nenhum dos 282 slides tem `defRPr` com tamanho. O valor copiado era `None` e o texto ficava no padrão de 18 pt. **Esta é a causa principal das letras pequenas.**
2. **[FATO] Tamanho de página incompatível.** `Presentation()` cria uma apresentação 4:3 de 10 × 7,5 pol., e as posições foram copiadas de uma página de 20 × 11,25 pol. A caixa de letra (x = 2,47, largura 15,06) ficava quase toda fora da página.
3. **[FATO] Fonte, cor, negrito e alinhamento não eram copiados**, só o texto e o tamanho (que, como visto, também se perdia). A cor da letra vem do tema (`schemeClr dk1`); numa apresentação com outro tema, a cor muda.
4. **[FATO] O fundo e a decoração eram perdidos.** Eles são formas com preenchimento de imagem, não figuras. Como essas formas têm `txBody`, `shape.has_text_frame` é verdadeiro e o código as recriava como **caixas de texto vazias**, sem a imagem. O ramo `shape_type == 13` (figura) nunca era acionado nesses slides.
5. **[FATO] Linha vazia extra no início.** `add_paragraph()` acrescenta um parágrafo depois do parágrafo vazio que toda caixa nova já tem.
6. **[FATO] Sem quebra de linha nem ajuste de tamanho.** `add_textbox` cria a caixa sem `word_wrap` nem regra de ajuste.

### 4.2 Problemas de dados

- **[FATO]** O vínculo música ↔ slides é posicional, pelos números de slide no CSV, e por isso frágil.
- **[FATO]** As faixas são inconsistentes e se sobrepõem (2.5).
- **[FATO]** Os títulos aparecem com grafias diferentes no índice visual e no CSV, o que mostra a necessidade de **normalizar títulos** para evitar duplicidades.
- **[FATO]** As letras não têm rótulos de seção (refrão, ponte etc.); a estrutura está implícita nos slides.

### 4.3 Problemas arquiteturais

- **[FATO]** O código está num único arquivo, mistura entrada e saída de terminal com lógica de negócio, usa caminhos relativos fixos e não tem testes.
- **[FATO]** A arquitetura é incompatível com a meta: Python local não roda dentro do Google Sheets, e `python-pptx` manipula arquivos `.pptx`, não apresentações Google Slides.
- **[FATO]** Há código duplicado ao longo do histórico (várias versões de `selecionar_musicas`), mas não dentro da versão final.
- **[FATO]** O `README.md` descreve funcionalidades que o `HEAD` não tem mais.

---

## 5. Viabilidade técnica

### 5.1 Respostas às 12 perguntas de viabilidade

| # | Pergunta | Resposta |
|---|---|---|
| 1 | O Apps Script basta para toda a aplicação? | **Sim.** Menu, interface HTML, leitura e gravação no Sheets, cópia no Drive e montagem dos slides são nativos **[FATO]**. Não é preciso servidor, banco de dados nem hospedagem. |
| 2 | Quais APIs são necessárias? | `SpreadsheetApp` (biblioteca e configuração), `SlidesApp` (montar slides), `DriveApp` (copiar o modelo e organizar pastas), `HtmlService` (interface), `LockService` (gravação concorrente), `PropertiesService` e `CacheService` (estado e cache). **Opcional:** o serviço avançado *Slides API* (`Slides.Presentations.batchUpdate`), se o desempenho do `SlidesApp` não for suficiente **[RECOMENDAÇÃO]**. |
| 3 | Como manipular os modelos existentes? | Marcar no modelo a "caixa da letra" com um token, por exemplo `{{LETRA}}`, ou pelo texto alternativo (título) da forma. O código encontra a forma pela marca, nunca por posição. |
| 4 | Como duplicar apresentações? | `DriveApp.getFileById(modeloId).makeCopy(nome, pasta)` **[FATO]**. O modelo original nunca é alterado. |
| 5 | Como ler a biblioteca? | Uma única chamada `getDataRange().getValues()` na aba `Musicas`. A interface recebe só o índice (id, título, artista, categoria); a letra é carregada quando necessária. |
| 6 | Como salvar novas músicas? | `appendRow`, ou `setValues` numa linha, protegido por `LockService.getDocumentLock()`, com verificação de duplicidade **dentro** do bloqueio. |
| 7 | Como evitar duplicidades? | Ver seção 7.4: ID estável, título normalizado e hash da letra. |
| 8 | Como controlar permissões? | Script vinculado à planilha, que executa com a identidade de quem usa. Quem edita a planilha usa o sistema. O modelo fica em pasta com acesso de leitura; as apresentações vão para uma pasta compartilhada. Abas de configuração podem usar **proteção de intervalo**. |
| 9 | Quotas e limites | **[FATO]** (documentação oficial): **6 min por execução**; 30 execuções simultâneas por usuário; gatilhos com 90 min/dia (conta pessoal) ou 6 h/dia (Workspace); valor de Property até 9 KB; até 10 chamadas `google.script.run` concorrentes. **[FATO]** Limites do Sheets: 10 milhões de células por planilha e 50.000 caracteres por célula. |
| 10 | Desempenho com bibliotecas maiores | Ler 2.000 linhas numa chamada leva menos de 1 segundo **[HIPÓTESE, ordem de grandeza]**. Enviar só o índice à interface (cerca de 100 bytes por música, ~200 KB para 2.000 músicas) mantém a lista leve. A pesquisa roda no navegador, sem idas ao servidor. |
| 11 | Tratamento de erros | `try/catch` no servidor com resultado estruturado (`{ok, dados, erro}`); `withFailureHandler` no cliente; registro com `console.error` (aparece em "Execuções"); limpeza de cópias parciais quando a geração falha. |
| 12 | Limitações do HTML Service | **[FATO]** Barras laterais **não podem ser redimensionadas**, e a largura é estreita. A comunicação é **assíncrona** e não aceita `Date`, funções nem elementos DOM como parâmetro. Uma janela fecha só por `google.script.host.close()`. **[FATO]** Diálogos e barras laterais **não suspendem** o script do servidor. Abrir uma nova janela modal substitui a atual **[HIPÓTESE, comportamento conhecido]**: por isso o cadastro deve acontecer **dentro da mesma janela**. |

### 5.2 O limite de 6 minutos

**[HIPÓTESE]** Uma Noite de Louvor típica tem de 8 a 12 músicas, com 10 a 15 slides cada, ou seja, de 80 a 180 slides. Com `SlidesApp`, duplicar um slide e escrever o texto custa de algumas centenas de milissegundos a pouco mais de 1 segundo por slide, o que dá de 1 a 3 minutos no total, dentro do limite, mas sem muita folga.

**[RECOMENDAÇÃO]** Desde o início, projetar a geração **em lotes coordenados pela interface**:

1. `iniciarGeracao(...)` copia o modelo e devolve o `presentationId`.
2. A interface chama `gerarLote(presentationId, musicas[i..j])` para cada grupo de 2 ou 3 músicas, em sequência, e mostra o progresso.
3. `finalizarGeracao(...)` remove o slide-modelo, registra o link na planilha e devolve a URL.

Assim nenhuma execução chega perto de 6 minutos, o usuário acompanha o progresso e, em caso de falha, a geração pode ser retomada do lote que falhou. Se ficar lento, cada lote pode ser trocado por uma única chamada `batchUpdate` da API avançada, com duplicação, inserção de texto e estilo de muitos slides numa só requisição.

---

## 6. Análise das tecnologias

| Tecnologia | Papel | Avaliação |
|---|---|---|
| **Google Sheets** | Interface (menu e janelas), biblioteca, configuração, histórico | ✅ Adequado. A edição manual direta numa aba é uma vantagem: corrigir uma letra não exige tela própria. |
| **Apps Script (V8)** | Toda a lógica | ✅ Suficiente. JavaScript moderno (classes, `let`/`const`, arrow functions). Não há módulos ES nem `npm` em tempo de execução **[FATO]**: os arquivos dividem um escopo global. |
| **Google Slides** | Saída | ✅ Adequado. `appendSlide`/`insertSlide` aceitam slides de **outra** apresentação e copiam o master e o layout quando necessário **[FATO]**. |
| **Google Drive** | Modelos e saídas | ✅ `makeCopy`, pastas de destino, compartilhamento herdado da pasta. |
| **GitHub** | Versionamento | ✅ Com clasp, o código vive como arquivos `.js`/`.html` normais. |
| **clasp** | Sincronização local ↔ Apps Script | ✅ `clasp clone <scriptId>` ou `clasp create --type sheets`; `clasp push`/`pull`. O `.clasp.json` (contém o `scriptId`, que não é segredo) pode ser versionado. O **`~/.clasprc.json` (tokens OAuth) nunca deve ser versionado** **[FATO]**. **[HIPÓTESE]** A versão atual do clasp não converte TypeScript automaticamente. **[RECOMENDAÇÃO]** Usar JavaScript puro para evitar etapa de build. |

**Tecnologias adicionais (não recomendadas na v1):**
- *Framework de interface (React, Vue):* desnecessário. A interface tem 3 ou 4 telas e HTML/CSS/JS puros resolvem; um framework exigiria build e empacotamento.
- *Bibliotecas por CDN (ex.: SortableJS):* opcionais. O arrastar-e-soltar nativo do HTML5 mais botões ↑/↓ resolve sem dependências, com melhor acessibilidade e uso em tela de toque.
- *Node.js:* **opcional e só para desenvolvimento**, para rodar testes das funções puras (parser e divisor) com `node:test`, sem instalar pacotes. Não é necessário em produção.
- *IA externa:* não recomendada na v1 (seção 10.4).

---

## 7. Biblioteca central de músicas

### 7.1 Onde as músicas estão hoje **[FATO]**

- **As letras** estão em uma apresentação de slides: o `.pptx` exportado do Google Slides, removido do repositório e presente no histórico. **[HIPÓTESE]** O original editável é uma apresentação Google Slides no Drive.
- **O índice** (nome, categoria e faixa de slides) está em `src/dados/info_slides.csv`.
- **Organização:** cada música é uma sequência de slides entre dois separadores vazios; cada slide é um bloco já dividido, e as repetições aparecem por extenso.
- **Identificação:** só pelo nome no CSV; o slide não tem título.
- **Recuperação da letra:** o texto da caixa de letra (Verdana 80 pt), ignorando a caixa "@espiritoeemverdade" e as formas decorativas.
- **Divisões:** a divisão em slides **já é a divisão desejada**, feita à mão, e deve ser preservada 1:1 na migração.

### 7.2 Modelo de dados proposto **[RECOMENDAÇÃO]**

**Aba `Musicas`**, uma linha por música:

| Coluna | Exemplo | Finalidade |
|---|---|---|
| `id` | `mus_7f3a9c` | Identificador estável e imutável. Nunca reutilizado. |
| `titulo` | `Acaso Não Sabeis` | Exibição |
| `titulo_normalizado` | `acaso nao sabeis` | Busca e detecção de duplicidade (minúsculas, sem acentos nem pontuação, espaços únicos) |
| `artista` | `Colo de Deus` | Desambigua músicas homônimas |
| `categoria` | `Mariana` / `Animada` / `Oração` | Vem do `Tipo` do CSV; serve de filtro |
| `letra_original` | texto | Letra colada, exatamente como veio (auditoria e reprocessamento) |
| `slides` | texto, com blocos separados por uma linha `---` | **Divisão aprovada**, usada na geração |
| `hash_letra` | `a91c…` | Detecta a mesma letra cadastrada com outro título |
| `status` | `ativa` / `revisar` / `arquivada` | Músicas migradas começam em `revisar`; arquivar substitui excluir |
| `versao` | `3` | Aumenta a cada edição |
| `criado_em`, `atualizado_em`, `atualizado_por` | | Rastreabilidade |
| `observacoes` | | Livre |

**Por que uma linha por música, com os slides num campo de texto?**
- A edição manual no Sheets é direta: basta abrir a célula da música e ajustar o texto entre os `---`.
- Cadastrar ou atualizar é uma operação **atômica sobre uma linha**, sem vários registros para manter em sincronia.
- O tamanho cabe: a maior música do acervo tem menos de 3 KB de texto, contra o limite de 50.000 caracteres por célula **[FATO]**.
- *Alternativa considerada:* uma aba `Slides` com uma linha por slide (`musica_id`, `ordem`, `secao`, `texto`). Ela é mais estruturada, mas torna a edição manual e a gravação mais complexas. Fica para depois, se houver necessidade real, como estatísticas por seção.

**Outras abas:**
- `Repertorios`: histórico das apresentações geradas (`id`, `data`, `tipo`, `titulo`, `musica_ids` em JSON **na ordem escolhida**, `link`, `criado_por`).
- `Config`: pares chave/valor (seção 11.3).
- `Modelos`: `tipo` (louvor/missa), `template_id`, `pasta_destino_id`, `marcador_caixa`.

### 7.3 Leitura automática

Ao abrir a janela "Nova Noite de Louvor", o servidor executa `listarMusicas()`: lê a aba `Musicas` numa chamada, filtra `status != arquivada` e devolve `[{id, titulo, artista, categoria}]`. O resultado pode ficar no `CacheService` por alguns minutos, e o cache é invalidado a cada gravação. Não existe "importação a cada apresentação": a aba é a fonte da verdade.

### 7.4 Evitar duplicidades **[RECOMENDAÇÃO]**

1. **Bloqueio exato:** `titulo_normalizado + artista_normalizado` já existe → não cadastra; oferece "usar a existente" ou "atualizar a letra".
2. **Aviso por semelhança:** títulos parecidos (distância de edição pequena, ou um contido no outro, como "Yeshua - Jose" × "Yeshua - José Jr") → aviso, com a decisão do usuário.
3. **Mesma letra:** `hash_letra` igual (calculado sobre a letra normalizada) → aviso de que a letra já existe com outro título.
4. **Concorrência:** a verificação e a gravação acontecem **dentro** de `LockService.getDocumentLock()`, o que evita que duas pessoas cadastrem a mesma música ao mesmo tempo.
5. **Validação na planilha (opcional):** formatação condicional que destaca `titulo_normalizado` repetido, para quem edita a aba à mão.

### 7.5 Atualizar e cadastrar

- **Atualizar:** localizar pelo `id`, nunca pelo título; gravar `letra_original` e `slides`; aumentar `versao`. Apresentações já geradas não mudam, porque são cópias independentes.
- **Cadastrar:** fluxo da seção 9. O `id` é gerado no servidor (`Utilities.getUuid()`, encurtado).

### 7.6 Migração do acervo existente (planejada, **não executada**)

**[RECOMENDAÇÃO]** Escrever uma função de uso único, `migrarAcervoDeSlides()`, executada uma vez pelo editor do Apps Script:

1. **Entrada:** o ID da apresentação Google Slides original. Se só existir o `.pptx`, enviá-lo ao Drive e abri-lo como Google Slides, que faz a conversão.
2. **Divisão em músicas:** detectar os separadores (slides sem caixa de letra) e cruzar com o CSV para atribuir os nomes. A ordem dos blocos no CSV coincide com a ordem física (2.5), e a verificação compara a contagem de slides por música com o CSV.
3. **Texto de cada slide:** escolher a forma de texto com o maior tamanho de fonte ou a maior área, ignorando textos que começam com "@" e formas sem texto. Juntar os parágrafos com `\n` e os slides com `\n---\n`.
4. **Preservar:** os marcadores "(2x)" e a ordem de repetição, exatamente como estão.
5. **Gravar** na aba `Musicas` com `status = revisar`, categoria vinda do `Tipo` e `letra_original` = blocos separados por linha em branco.
6. **Relatório de validação:** 25 músicas, 251 slides de letra, nenhum slide órfão, títulos normalizados sem colisão.
7. **Revisão humana:** conferir as músicas e trocar o status para `ativa`.

Resultado esperado **[FATO, pelos números medidos]**: 25 músicas com a divisão manual existente preservada 1:1, sem nenhuma redigitação.

---

## 8. Fluxo de seleção por checkboxes

### 8.1 Experiência de uso proposta **[RECOMENDAÇÃO]**

Menu **"⛪ Apresentações"** na planilha:

```
⛪ Apresentações
 ├─ Nova Noite de Louvor…
 ├─ Nova Missa…
 ├─ ──────────
 ├─ Biblioteca de músicas
 │   ├─ Cadastrar música…
 │   ├─ Consultar biblioteca (abre a aba)
 │   └─ Verificar duplicidades
 ├─ ──────────
 └─ Configurações…
```

"Criar apresentação" vira duas entradas diretas, porque os fluxos são distintos e isso economiza um clique.

**Janela modal (~1000 × 650 px)** em vez de barra lateral: a barra lateral é estreita e não pode ser redimensionada **[FATO]**, o que prejudica uma lista com pesquisa, uma lista ordenada e uma pré-visualização lado a lado.

```
┌─ Nova Noite de Louvor ─────────────────────────────────────────────────┐
│ Título: [Noite de Louvor – 13/12/2026      ]                           │
├──────────────────────────────┬─────────────────────────────────────────┤
│ 🔍 [ressu...           ]      │  Selecionadas (3)                       │
│ Categoria: [Todas ▾]          │  1. Desperta              [↑][↓][✕] ⠿  │
│                               │  2. Queima de Novo        [↑][↓][✕] ⠿  │
│ ☑ Desperta        Animada     │  3. Ave Maria             [↑][↓][✕] ⠿  │
│ ☐ Deus Grandão    Animada     │                                         │
│ ☑ Queima de Novo  Oração      │                                         │
│ ...                           │                                         │
│ Nenhum resultado para "xyz".  │                                         │
│ [+ Cadastrar "xyz"]           │                                         │
├──────────────────────────────┴─────────────────────────────────────────┤
│                     [Cancelar]   [Pré-visualizar]   [Gerar apresentação]│
└────────────────────────────────────────────────────────────────────────┘
```

- **Coluna esquerda:** a biblioteca inteira, com pesquisa instantânea no navegador (ignora acentos e maiúsculas e procura em título e artista), filtro por categoria e checkboxes.
- **Coluna direita:** a seleção **na ordem escolhida**, com contador, reordenação por arrastar (⠿) ou pelos botões ↑/↓, e remoção (✕).
- **Marcar** um checkbox acrescenta a música ao **final** da lista; **desmarcar** remove. A posição nunca é recalculada por ordem alfabética.
- A mensagem "nenhum resultado" oferece o atalho para cadastrar a música (seção 9).

### 8.2 Como preservar a ordem selecionada **[RECOMENDAÇÃO]**

- **Fonte única de verdade:** um array JavaScript no navegador, `selecao = ['mus_a', 'mus_b', …]`. Os checkboxes **refletem** o array, mas não o determinam.
- **Envio ao servidor:** o próprio array de IDs, porque arrays preservam a ordem na serialização do `google.script.run` **[FATO]**.
- **No servidor:** percorrer o array com `for…of` e **buscar** cada letra num mapa `id → música`. **Nunca** filtrar a lista da biblioteca pelos IDs selecionados: esse foi exatamente o erro da versão `e213465` do Python, que devolvia as músicas na ordem do CSV.
- **Persistência:** a ordem fica gravada em `Repertorios.musica_ids` (JSON), para auditoria e para regerar a apresentação.
- **Teste obrigatório:** a ordem dos títulos na apresentação gerada deve ser igual ao array enviado (seção 14).

### 8.3 Robustez do estado

A seleção também é salva no `sessionStorage` do navegador a cada mudança. Se a janela recarregar, a seleção volta. Opcional: salvar um rascunho em `PropertiesService.getUserProperties()`, já que uma lista de IDs ocupa muito menos que 9 KB, para retomar mesmo depois de fechar a janela.

---

## 9. Cadastro de novas músicas sem interromper o fluxo

### 9.1 Princípio **[RECOMENDAÇÃO]**

O cadastro é **uma outra tela dentro da mesma janela** (troca de painel no mesmo HTML), não uma nova janela. A janela é uma página só, com três painéis: Seleção, Cadastro e Pré-visualização. Como o array `selecao` continua em memória, **nada se perde**. Abrir outra janela modal fecharia a atual e descartaria o estado.

### 9.2 Fluxo

1. Na pesquisa, o usuário digita "Ressuscitou" e não encontra resultado → **[+ Cadastrar "Ressuscitou"]**.
2. O painel de Cadastro abre com o título já preenchido, mais os campos artista e categoria.
3. Ao sair do campo de título, uma chamada ao servidor (`verificarDuplicidade(titulo, artista)`) informa: "já existe", "parecida com: …" ou "livre".
4. O usuário cola a letra completa.
5. **[Processar]** → `processarLetra(texto, config)` no servidor (função pura; seção 10) devolve as seções detectadas e a divisão sugerida em slides.
6. **Pré-visualização:** cada slide aparece como um cartão em escala, com a fonte e a largura do modelo e um alerta visual quando passa do limite de linhas. O usuário pode:
   - mover uma linha para o slide anterior ou o seguinte;
   - dividir um slide em dois, ou juntar dois slides;
   - editar o texto do cartão diretamente.
7. **[Salvar e adicionar à seleção]** → `salvarMusica(...)` grava sob bloqueio, verifica duplicidade de novo e devolve o `id`.
8. O cliente acrescenta a música ao índice local, insere o `id` no **final** de `selecao` e volta ao painel de Seleção, com a nova música já marcada e todas as escolhas anteriores na mesma ordem.
9. A música fica na aba `Musicas` e aparece em todas as próximas apresentações.

**Casos de borda:**
- *Falha ao salvar:* o painel continua aberto com o texto preservado e a mensagem de erro.
- *Cancelar:* volta à Seleção sem alterações.
- *Duplicidade detectada no passo 7*, por exemplo porque outra pessoa cadastrou a mesma música nesse meio-tempo: oferecer "usar a existente", que também a insere na seleção.

---

## 10. Estratégia de divisão das letras

### 10.1 Formato típico da entrada **[HIPÓTESE]**

Letras copiadas do Letras.mus.br costumam vir com estrofes separadas por linha em branco, uma linha de verso por linha de texto, **sem rótulos** de seção e com o refrão repetido por extenso a cada ocorrência, às vezes com "(2x)". Outros sites às vezes trazem rótulos ("Refrão:", "[Ponte]"). O parser precisa aceitar os dois formatos.

### 10.2 Comparação das abordagens

| Critério | A. Regras | B. Pontuação | C. IA |
|---|---|---|---|
| Complexidade de implementação | Baixa | Média: programação dinâmica simples, O(n²) por estrofe | Média/alta: integração externa, *prompt*, validação da resposta |
| Confiabilidade | Alta e **determinística** | Alta e determinística | Variável; a mesma letra pode gerar divisões diferentes |
| Qualidade em casos difíceis (estrofes longas, versos extensos) | Média: cortes "secos" | **Boa**: escolhe o melhor corte entre todos | Boa para semântica, sem garantia de respeitar o limite de linhas |
| Custo | Zero | Zero | Custo por uso, chave de API para guardar e quota de `UrlFetch` |
| Dependência externa | Nenhuma | Nenhuma | Serviço de terceiros; envia letras para fora do Google |
| Manutenção | Simples | Simples: pesos na aba `Config` | Mudanças de modelo ou API exigem revalidação |
| Testabilidade | Ótima | Ótima | Difícil (não determinística) |
| Conflito com as regras | — | — | Exige "integração externa", vetada nesta etapa e desnecessária na v1 |

### 10.3 Recomendação para a v1: **A + B (híbrido)**

**Etapa A — regras de estrutura (parser):**
1. Normalizar o texto: Unicode NFC (texto colado pode vir decomposto, com acentos separados), quebras `\r\n` → `\n`, espaços duplicados e no fim das linhas, aspas "tipográficas" mantidas.
2. Separar **estrofes** por uma ou mais linhas em branco.
3. Reconhecer **rótulos** como linha isolada ("Refrão", "Refrão:", "[Refrão]", "Coro", "Ponte", "Pré-refrão", "Intro", "Final", com variações de grafia). O rótulo vira o tipo da estrofe e **não é exibido**.
4. Detectar **refrões sem rótulo:** uma estrofe que se repete idêntica (após normalização) duas ou mais vezes é marcada como `refrão`.
5. Tratar **marcadores de repetição** ("(2x)", "2x", "x2", "bis"): por padrão são mantidos no slide, como no acervo atual, que tem 54 ocorrências. Uma opção em `Config` permite expandir a repetição.
6. **Sem linhas em branco:** cair no modo "sem estrutura" e dividir só pela capacidade, sempre com a pré-visualização obrigatória.

**Etapa B — divisão com pontuação (para cada estrofe):**
1. Calcular quantas **linhas visuais** cada verso ocupa, com a medição estimada da seção 11.2.
2. Se a estrofe cabe num slide (linhas visuais ≤ `max_linhas`), ela vira **um slide**: a estrofe é a unidade preferida.
3. Se não cabe, examinar **todas as formas de cortá-la** em k slides (programação dinâmica) e escolher a de menor custo:
   - **Inviável:** um slide passa de `max_linhas`.
   - **Penalidade alta:** slide com uma única linha (órfã), ou corte no meio de uma frase (verso sem pontuação final seguido de verso começando em minúscula).
   - **Penalidade média:** desequilíbrio entre slides (diferença de linhas visuais), ou separar um par de versos que formam dístico ou rima.
   - **Penalidade baixa:** quantidade de slides (prefere menos slides, desde que legíveis).
4. **Versos muito longos** (sozinhos ocupam mais de 2 linhas visuais): quebrar o verso em vírgula, ponto e vírgula ou conjunção ("e", "que", "mas", "pois") mais perto do meio. É a quebra manual que já aparece no acervo, por exemplo no slide 274.
5. Estrofes curtas consecutivas podem ser **unidas** num slide se a configuração permitir e a soma couber (ex.: duas estrofes de 2 linhas).

Todos os pesos e limites ficam na aba `Config`, e o mesmo texto com a mesma configuração **sempre gera o mesmo resultado** (requisito de previsibilidade).

### 10.4 É necessário IA?

**Não.** O acervo e o formato das letras coladas têm estrutura explícita (linhas em branco e repetições) que regras e pontuação tratam bem, de forma determinística e sem custo. Além disso, o usuário **sempre** revisa a divisão na pré-visualização antes de salvar. **[RECOMENDAÇÃO]** Reavaliar IA só depois da v1, como **sugestão opcional** (botão "sugerir com IA"), se os testes mostrarem uma classe de letras em que as regras falham com frequência.

---

## 11. Estratégia de formatação e legibilidade

### 11.1 O que a API oferece e o que não oferece

- **[FATO]** **Não existe API que meça a altura ou a largura renderizada de um texto** no Google Slides: nem no `SlidesApp` nem na Slides API (guia de estilos verificado).
- **[FATO]** O ajuste automático do Google Slides ("reduzir texto ao transbordar") **não é confiável por API**. A classe `Autofit` do Apps Script só permite `disableAutofit()` e leitura (`getAutofitType`, `getFontScale`, `getLineSpacingReduction`). Quando o texto muda de um jeito que afeta o encaixe, o ajuste automático é **desativado** (`AutofitType.NONE`) e a redução de fonte é "aplicada" de forma fixa. Ou seja: **o servidor não recalcula o ajuste depois que o script insere o texto**.
- **Consequência:** a solução **não pode depender do ajuste automático** (o que o requisito já antecipava) e precisa **estimar** o tamanho do texto no próprio código.

### 11.2 Medição estimada e determinística **[RECOMENDAÇÃO]**

1. Guardar no código uma **tabela de larguras de caracteres** da fonte do modelo (Verdana): a largura de avanço de cada caractere em unidades do *em*, para o alfabeto latino, os acentos do português e a pontuação. É um dado fixo, de algumas centenas de valores.
2. Largura de um verso = soma das larguras × tamanho da fonte. Simular a quebra por palavras dentro da **largura útil** da caixa (largura menos as margens internas, lidas do próprio modelo) e contar as **linhas visuais**.
3. Altura = linhas visuais × tamanho × fator de altura de linha (≈ 1,2 para Verdana com espaçamento de 100 %), mais o espaço entre parágrafos. Comparar com a altura útil da caixa.
4. Aplicar **margem de segurança** (ex.: 8 %) para cobrir diferenças de *kerning* e de renderização.
5. **Calibrar** na etapa de prova de conceito: gerar slides de teste com frases de largura conhecida, conferir as miniaturas (a Slides API tem `pages.getThumbnail` **[FATO]**) e ajustar o fator e a margem.

**[HIPÓTESE]** A estimativa por tabela de larguras costuma errar menos que 5–10 % em relação à renderização real, o que é suficiente com margem de segurança e limite de linhas conservador. A prova de conceito existe para confirmar isso.

### 11.3 Parâmetros configuráveis (aba `Config`, valores iniciais sugeridos)

| Chave | Valor sugerido | Justificativa |
|---|---|---|
| `fonte` | `Verdana` | Fonte do modelo atual |
| `tamanho_padrao_pt` | `80` | Padrão do acervo atual (comprovadamente legível) |
| `tamanho_minimo_pt` | `68` | No máximo −15 %; **nunca menor que isso** |
| `max_linhas_visuais` | `4` | O modelo comporta ~5 linhas; 4 deixa folga e leitura confortável |
| `max_linhas_visuais_absoluto` | `5` | Usado só quando reduzir a fonte evita um slide órfão |
| `margem_seguranca` | `0.08` | Compensa a imprecisão da estimativa |
| `alinhamento` | `CENTER` | Padrão do acervo |
| `espacamento_linhas_pct` | `100` | Padrão do acervo |
| `espaco_entre_paragrafos_pt` | `0` | Padrão do acervo |
| `quebrar_versos_longos` | `true` | Ver 10.3, item B4 |
| `manter_marcadores_repeticao` | `true` | Compatível com o acervo |
| `unir_estrofes_curtas` | `false` | Conservador na v1 |

### 11.4 Regra de decisão (garante "mais slides em vez de fonte minúscula")

```
para cada bloco proposto:
  se cabe em tamanho_padrao com ≤ max_linhas_visuais        → usa tamanho_padrao
  senão, se dividir o bloco cria um slide com 1 linha só
         e o bloco cabe em tamanho_minimo                  → usa o menor tamanho ≥ tamanho_minimo que caiba
  senão                                                     → divide em mais slides (etapa B)
```

A fonte **nunca** fica abaixo de `tamanho_minimo_pt`. Todo o resto vira slide adicional.

### 11.5 Aplicação no slide

- **Desativar o ajuste automático** na caixa de letra (`getAutofit().disableAutofit()`) e **definir explicitamente** fonte, tamanho, cor, alinhamento e espaçamento em todo o texto inserido. Nada herdado "por acaso", o que corrige a causa raiz 4.1.1.
- **Posição e tamanho da caixa:** vêm do **modelo** (a caixa marcada), e o código não os altera. Opção: centralizar verticalmente com o alinhamento vertical da caixa ("meio"), para que blocos curtos não fiquem colados no topo.
- **Fontes e cores:** como o slide é duplicado de dentro da própria cópia do modelo, master, tema, fundo, decoração e rodapé "@espiritoeemverdade" ficam preservados sem nenhuma cópia manual de formas. Isso corrige 4.1.2 a 4.1.4.

---

## 12. Arquitetura recomendada

### 12.1 Visão geral

```
┌──────────────────────── Google Sheets (planilha "Automação de Slides") ────────────────────────┐
│  Abas: Musicas │ Repertorios │ Config │ Modelos │ (Missa_*)                                     │
│  Menu "⛪ Apresentações"  ──►  HtmlService (janela modal: Seleção │ Cadastro │ Pré-visualização) │
└───────────────────────────────────────────────┬─────────────────────────────────────────────────┘
                                                │ google.script.run (assíncrono, JSON)
┌───────────────────────────────────────────────▼─────────────────────────────────────────────────┐
│ Apps Script (servidor)                                                                          │
│                                                                                                 │
│  ui/Menu ─► api/  (fachada: funções chamadas pela interface, validam entrada e tratam erros)    │
│               │                                                                                 │
│   ┌───────────┼──────────────┬──────────────────────┬──────────────────────┐                    │
│   ▼           ▼              ▼                      ▼                      ▼                    │
│ Biblioteca  Repertorio   Letras (puro)          Apresentacao           Missa                    │
│ (CRUD aba   (histórico,  ├ Normalizador         ├ Modelos (localiza    (fluxo próprio,          │
│  Musicas,    ordem)      ├ Parser (A)           │  caixas marcadas)     regras próprias)        │
│  duplic.)                ├ Divisor (B)          ├ GeradorLouvor        reutiliza Letras e       │
│                          └ Metricas (larguras)  ├ Formatador           Apresentacao             │
│                                                 └ Drive (cópia/pasta)                           │
│  comum/: Config, Lock, Log, Util (normalizar texto, ids, hash)                                  │
└───────────────────────────────────────────────┬─────────────────────────────────────────────────┘
                                                │ DriveApp / SlidesApp (opcional: Slides API avançada)
                              ┌─────────────────▼──────────────────┐
                              │ Google Drive                        │
                              │  /Modelos (somente leitura)         │
                              │  /Apresentações geradas/AAAA-MM     │
                              └─────────────────────────────────────┘
```

### 12.2 Responsabilidades e regras de separação

| Módulo | Responsabilidade | Depende de serviços Google? |
|---|---|---|
| `Letras/*` | Normalizar, interpretar estrutura, medir, dividir | **Não.** Funções puras, testáveis fora do Apps Script |
| `Biblioteca` | Ler, buscar, cadastrar e atualizar músicas; duplicidade | Sheets, Lock, Cache |
| `Repertorio` | Registrar apresentações geradas (ordem e link) | Sheets |
| `Apresentacao/Modelos` | Localizar o slide-modelo e a caixa marcada em uma cópia | Slides |
| `Apresentacao/Formatador` | Aplicar estilo explícito, desativar ajuste automático | Slides |
| `Apresentacao/GeradorLouvor` | Orquestrar a geração em lotes da Noite de Louvor | Slides, Drive |
| `Missa/*` | Fluxo e regras das missas; **não importa regras do Louvor** | Usa `Letras`, `Modelos`, `Formatador` |
| `api/*` | Única superfície chamada pela interface; respostas `{ok, dados, erro}` | — |
| `comum/Config` | Ler a aba `Config` com valores padrão no código | Sheets |

**Fronteira Louvor × Missa:** o que é compartilhado (biblioteca, parser, divisor, formatador e cópia de modelo) fica em módulos comuns. O que é específico (sequência de partes, títulos, slides fixos) fica em `GeradorLouvor` ou em `Missa/*`. Cada fluxo tem sua entrada no menu, sua tela e seu modelo.

### 12.3 Estratégia de geração (Noite de Louvor) **[RECOMENDAÇÃO]**

1. **Preparar o modelo uma vez, à mão:**
   - capa (com o token `{{TITULO}}`, opcional);
   - **um slide-modelo de letra** com a caixa de texto marcada (`{{LETRA}}` no texto, ou no título do texto alternativo);
   - um **slide separador** (opcional), igual ao padrão atual.
2. `makeCopy` do modelo para a pasta de destino, com nome "Noite de Louvor – AAAA-MM-DD".
3. Para cada música, **na ordem do array**, e para cada slide da divisão: `slideModelo.duplicate()`, mover para o fim, escrever o texto na caixa marcada e aplicar o `Formatador`. Inserir o separador entre músicas, se configurado.
4. Remover o slide-modelo e o token, salvar e fechar (`saveAndClose`).
5. Gravar em `Repertorios` e escrever o link **na planilha** (célula ou aba de histórico com `=HYPERLINK()`). A interface mostra o botão "Abrir apresentação".

*Por que duplicar dentro da cópia, e não usar `appendSlide` do acervo antigo?* Porque a divisão passa a ser **gerada a partir do texto** (garantindo formatação e regras), e não mais copiada slide a slide. Isso também elimina a dependência dos 9 masters e 153 layouts acumulados no arquivo antigo.

---

## 13. Estrutura de diretórios recomendada

**[RECOMENDAÇÃO]** Para não exigir mover nada agora (regra 3), o código Apps Script novo nasce numa pasta **nova**, e o legado Python permanece onde está até uma decisão explícita.

```
automacao-slides/
├── apps-script/                 ← rootDir do clasp (tudo que vai para o Apps Script)
│   ├── appsscript.json          ← manifesto: runtime V8, fuso, escopos OAuth explícitos
│   ├── api/
│   │   ├── ApiBiblioteca.js
│   │   ├── ApiLouvor.js
│   │   └── ApiMissa.js
│   ├── biblioteca/
│   │   ├── Biblioteca.js
│   │   └── Repertorio.js
│   ├── letras/                  ← funções puras (sem SpreadsheetApp/SlidesApp)
│   │   ├── Normalizador.js
│   │   ├── Parser.js
│   │   ├── Divisor.js
│   │   └── Metricas.js          ← tabela de larguras da fonte
│   ├── apresentacao/
│   │   ├── Modelos.js
│   │   ├── Formatador.js
│   │   ├── GeradorLouvor.js
│   │   └── Drive.js
│   ├── missa/
│   │   └── GeradorMissa.js
│   ├── comum/
│   │   ├── Config.js
│   │   ├── Log.js
│   │   └── Util.js
│   ├── ui/
│   │   ├── Menu.js              ← onOpen()
│   │   ├── JanelaLouvor.html
│   │   ├── JanelaMissa.html
│   │   ├── Configuracoes.html
│   │   ├── _estilos.html        ← CSS incluído via <?!= include() ?>
│   │   └── _cliente.html        ← JS de estado (selecao[], painéis)
│   └── migracao/
│       └── MigrarAcervo.js      ← uso único (7.6)
├── tests/                       ← opcional: node:test para letras/*
│   ├── parser.test.js
│   ├── divisor.test.js
│   └── fixtures/                ← letras de exemplo (curta, longa, sem divisões…)
├── docs/
│   ├── ESTUDO_VIABILIDADE.md
│   └── MODELOS.md               ← como preparar e marcar os modelos (futuro)
├── src/                         ← legado Python (intocado nesta etapa)
├── .clasp.json                  ← scriptId + rootDir "apps-script"
├── .claspignore
└── README.md
```

**Observações técnicas:**
- **[FATO]** O clasp envia subpastas como nomes de arquivo com `/` (ex.: `letras/Parser`). No Apps Script, todos os arquivos dividem o escopo global. **[RECOMENDAÇÃO]** Evitar código executado no carregamento do arquivo (ordem de carga) e usar objetos-namespace (`const Parser = {...}`) para não haver colisão de nomes.
- **[RECOMENDAÇÃO]** Para testar `letras/*` no Node sem *bundler*, terminar cada arquivo puro com `if (typeof module !== 'undefined') module.exports = Parser;`. No Apps Script a linha é ignorada.
- **[RECOMENDAÇÃO]** Declarar escopos explícitos no `appsscript.json`, como `spreadsheets.currentonly`, `presentations` e `drive`. **[FATO]** `drive.file` só dá acesso a arquivos criados ou abertos pelo app; copiar um modelo criado à mão exige o escopo `drive` (ou o modelo precisa ser selecionado pelo Picker). Contas pessoais verão o aviso de "app não verificado" na primeira autorização, o que é normal para uso interno.
- **Destino do legado:** depois que a v1 estiver funcionando, decidir (em commit próprio) entre mover `src/` para `legado/python/` ou removê-lo. O `info_slides.csv` deve ser mantido como fonte da migração até ela ser validada.

---

## 14. Plano de testes

### 14.1 Testes de unidade (funções puras de `letras/*`)

| Caso | Entrada | Resultado esperado |
|---|---|---|
| Música curta | 2 estrofes de 4 versos curtos | 2 slides, 80 pt |
| Música longa | 10 ou mais estrofes | Divisão por estrofe; nenhum slide acima de `max_linhas` |
| Refrões repetidos | Estrofe idêntica 3× | Marcada como `refrão`; repetida na ordem original |
| Verso muito extenso | 71 caracteres (como o maior do acervo) | Quebra em vírgula ou conjunção perto do meio; ≤ 2 linhas visuais |
| Estrofes desiguais | 2, 7, 3 versos | A de 7 vira 2 slides equilibrados (4+3, nunca 6+1) |
| Divisões explícitas | Rótulos "[Refrão]", "Ponte:" | Rótulos removidos do texto e usados como tipo |
| Sem divisões | Texto corrido, sem linhas em branco | Divisão por capacidade; marcado para revisão |
| Acentuação e caracteres especiais | "Ó, Mãe", "minh’alma", "Ê, ê", "Yeshua – José" | Preservados; NFC; aspas e travessões intactos |
| Texto decomposto (NFD) | "ã" como "a" + til combinante | Normalizado; duplicidade detectada |
| Marcadores | "(2x)", "x2", "bis" | Mantidos ou expandidos conforme `Config` |
| Determinismo | Mesma entrada 2× | Saída idêntica |
| Regressão do acervo | As 25 músicas migradas | A divisão gerada a partir da `letra_original` deve ficar próxima da manual existente (métrica: % de slides idênticos) |

### 14.2 Testes de integração (no Apps Script, em planilha de teste)

| Caso | Verificação |
|---|---|
| Biblioteca com muitos registros | Gerar 2.000 músicas sintéticas e medir `listarMusicas()` (meta < 2 s) e a pesquisa no cliente (meta < 100 ms) |
| Cadastro com duplicidade | Mesmo título com/sem acento → bloqueado; título parecido → aviso |
| Cadastro concorrente | Duas execuções simultâneas do mesmo cadastro → apenas 1 linha criada |
| Música recém-cadastrada | Cadastrar durante a seleção → aparece no fim da lista selecionada; seleção anterior intacta; disponível ao reabrir a janela |
| Várias músicas | 12 músicas → apresentação com todos os slides esperados |
| Ordem | Selecionar A, B, C, mover C para o topo → apresentação C, A, B (comparar os primeiros slides de cada música) |
| Muitas músicas | 25 músicas (todo o acervo) → geração em lotes sem exceder 6 min por chamada; progresso exibido |
| Falha no meio | Forçar erro no 3º lote → mensagem clara; cópia parcial identificada ou enviada à lixeira; possível retomar |
| Independência | Gerar duas apresentações seguidas → arquivos distintos; o modelo original não muda (`getLastUpdated` inalterado) |

### 14.3 Testes visuais de legibilidade e consistência

1. **Calibração da medição:** um slide de teste por largura de linha (10, 15, 20, 25, 30 e 35 caracteres) e por quantidade de linhas (1 a 6). Conferir nas miniaturas (`getThumbnail`) se a previsão de linhas visuais coincide com a renderização real.
2. **Checklist por apresentação gerada**, com revisão humana:
   - nenhum texto toca o rodapé "@…" nem sai da área segura;
   - todos os slides de letra usam o mesmo tamanho, ou no máximo `tamanho_minimo`;
   - nenhum slide com uma única linha órfã;
   - fonte, cor e alinhamento iguais ao modelo;
   - fundo e decoração presentes em todos os slides.
3. **Teste de distância:** projetar no telão real e ler a 10 m ou mais (ou a distância da última fileira). Ajustar `tamanho_minimo` e `max_linhas` com base nisso.
4. **Folha de contato:** função de diagnóstico que gera uma aba com miniaturas de todos os slides de uma apresentação, para revisão rápida.

---

## 15. Riscos e limitações

| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| Estimativa de largura diverge da renderização real | Média | Alto | Margem de segurança, calibração na prova de conceito, `max_linhas` conservador, pré-visualização |
| Geração passa de 6 min | Baixa (com lotes) | Alto | Lotes coordenados pela interface; API avançada com `batchUpdate` |
| Modelo alterado à mão quebra o gerador (caixa sem marca, slide removido) | Média | Médio | Localizar por marca, não por posição; validar o modelo antes de gerar, com mensagem clara; documentar em `docs/MODELOS.md` |
| Edição manual da aba `Musicas` corrompe dados (ex.: apagar o `id`) | Média | Médio | Proteger colunas `id`/`hash`; função "Verificar biblioteca"; histórico de versões do Sheets |
| Fonte do modelo trocada (outra fonte que não Verdana) | Baixa | Médio | Tabela de larguras por fonte, com a fonte lida da `Config`; aviso se a fonte não tiver tabela |
| Links internos do modelo de Missas (índice → oração, "Voltar" → slide 28) quebram na geração | Média | **Alto** (navegação durante a missa) | Nunca apagar os slides que são destino de links; validar na prova de conceito; teste automático dos links após gerar |
| Regras de formatação diferentes entre os modelos (Louvor 80 pt/escuro × Missa 70 pt/claro) | Certa | Médio | Configuração separada por modelo (`louvor.*`, `missa.*`) |
| Original das letras / modelo do Louvor inacessível (link `12cr8…` privado) | Certa (hoje) | Médio | Compartilhar com acesso de leitor ou informar o ID para uso no Apps Script; enquanto isso, usar o `.pptx` do histórico |
| Aviso de "app não verificado" assusta usuários | Alta (contas pessoais) | Baixo | Instrução de primeiro uso; uso restrito a poucos editores |
| Escopo `drive` amplo | — | Baixo/Médio | Restringir a quem edita a planilha; avaliar Picker + `drive.file` numa versão futura |
| Perda do acervo original | Baixa | Alto | Migrar a partir de uma **cópia**; manter o `.pptx` no histórico e o original no Drive |
| HTML Service: um único usuário ativo por janela, sem tempo real | — | Baixo | Bloqueio na gravação; recarregar o índice ao reabrir |

---

## 16. Roadmap

| # | Etapa | Objetivo | Funcionalidades | Dependências | Complexidade | Critérios de conclusão |
|---|---|---|---|---|---|---|
| 1 | **Preparação e refatoração** | Ambiente de desenvolvimento pronto e seguro | Projeto Apps Script vinculado a uma planilha nova; `clasp clone`; pasta `apps-script/`; `.claspignore`; `.gitignore` cobrindo `credenciais/`, `.clasprc.json`; README atualizado; decisão registrada sobre o legado | — | Baixa | `clasp push` publica um `onOpen` que cria o menu vazio; nenhum segredo versionado |
| 2 | **Integração Sheets + Slides (prova de conceito)** | Eliminar o maior risco técnico **antes** de construir o resto | Modelo marcado com `{{LETRA}}`; `makeCopy`; duplicar o slide-modelo; escrever texto com estilo explícito; tabela de larguras Verdana; slides de calibração | 1; acesso ao modelo real no Drive | Média | Previsão de linhas visuais confere com a renderização em ≥ 95 % dos casos de calibração; fonte e cor idênticas ao modelo |
| 3 | **Biblioteca central** | Fonte única de músicas | Abas `Musicas`/`Config`/`Modelos`/`Repertorios`; `listarMusicas`, `buscar`, `salvarMusica`, `verificarDuplicidade` com Lock; **migração das 25 músicas** | 1 | Média | 25 músicas migradas com 251 slides; nenhuma colisão de título normalizado; cadastro concorrente cria 1 linha só |
| 4 | **Interface de seleção e cadastro** | Fluxo completo na janela | Janela modal; pesquisa; checkboxes; lista ordenada com ↑/↓/arrastar/remover; contador; painel de cadastro na mesma janela; `sessionStorage` | 3 | Média | Cadastrar no meio da seleção preserva as escolhas e a ordem; a música nova entra no fim da lista |
| 5 | **Motor de divisão** | Sugerir divisões boas e previsíveis | Normalizador; Parser (A); Divisor com pontuação (B); quebra de versos longos; testes de unidade | 2 (métricas) | Média/Alta | Todos os casos de 14.1 passam; saída determinística; regressão com o acervo ≥ 80 % de slides idênticos à divisão manual **[meta a validar]** |
| 6 | **Formatação e legibilidade** | Garantir a regra "slide extra em vez de fonte pequena" | Regra de decisão 11.4; `Config` editável; pré-visualização em escala na interface; alertas | 2, 5 | Média | Nenhum slide abaixo de `tamanho_minimo`; checklist visual 14.3 aprovado num teste em telão |
| 7 | **Geração da Noite de Louvor** | Produto final da v1 | Geração em lotes com progresso; separadores; capa com título; link na planilha; registro em `Repertorios`; limpeza em caso de falha | 3–6 | Média | 12 músicas geradas na ordem exata, < 6 min por chamada, link na planilha, modelo original intacto |
| 8 | **Modelo de Missas** | Segundo fluxo, independente | Preparar o "Modelo Missa – base" (seção 7); formulário por parte; referências e refrões; oração especial; preservação dos links internos; `GeradorMissa` reutilizando Letras e Formatador; `Config` com prefixo `missa.` | 7; modelo de Missas (**já analisado**, 2.6) | Média/Alta (por causa dos links) | Missa gerada com a identidade visual preservada; todos os links de índice e "Voltar" funcionam; nenhuma regra de missa no código do Louvor |
| 9 | **Testes e finalização** | Estabilidade e entrega | Bateria de integração 14.2; teste com 2.000 músicas sintéticas; documentação de uso e de modelos; treinamento | 1–8 | Baixa/Média | Todos os testes passam; um usuário não técnico gera uma Noite de Louvor sozinho, seguindo o guia |

**Paralelismo possível:** a etapa 5 (funções puras) pode avançar junto com as etapas 3 e 4, porque não depende do Sheets.

### 7 (do pedido). Modelo de Missas: análise e proposta

O diagnóstico está em 2.6. Esta seção traz as conclusões e a proposta de automação.

**Informações necessárias por missa** (formulário da tela "Nova Missa"):

| Campo | Tipo | Origem |
|---|---|---|
| Data e celebração (ex.: "2º Domingo da Quaresma") | texto | usuário |
| Canto de Entrada, Ato Penitencial, Santo, Cordeiro, Comunhão (um ou mais), Final | seleção na **biblioteca** | mesma aba `Musicas`, com categoria litúrgica |
| Glória e Ofertório | seleção, **opcionais** | **[HIPÓTESE]** Não aparecem no modelo analisado, talvez por ser uma missa da Quaresma, sem Glória. Confirmar com o usuário |
| 1ª Leitura, 2ª Leitura (opcional), Evangelho | referência bíblica (texto curto) | usuário |
| Salmo | número + refrão | usuário |
| Aclamação ao Evangelho | seleção ou texto | biblioteca ou usuário |
| Refrão das Preces | texto curto | usuário |
| Oração especial (opcional) | título + texto longo | usuário. Usa a mesma divisão por capacidade, com parágrafos no lugar de versos |

**Elementos reutilizáveis (não gerados):**
- o slide de aviso (1);
- os índices de Orações Eucarísticas (24 a 27);
- a biblioteca fixa de 14 Orações Eucarísticas (55 a 203), com todos os links internos.

Esses slides **permanecem no modelo** e são preservados pela cópia.

**Regras específicas da Missa** (separadas das do Louvor):
1. **A ordem das partes é fixa** e definida pelo modelo; o usuário escolhe o conteúdo de cada parte, não a sequência. No Louvor é o contrário: a ordem é livre e definida pelo usuário.
2. **Título da parte** na caixa superior (Open Sans), com regra configurável: "em todos os slides" ou "só no primeiro". **[RECOMENDAÇÃO]** Usar "em todos os slides", para padronizar o que hoje é inconsistente (2.6).
3. **Fonte do corpo: 70 pt** (não 80 pt) e **caixa maior** (16,73 × 7,82 pol.). Os parâmetros de formatação (seção 11.3) precisam ser **separados por modelo**: aba `Config` com prefixo `missa.` e `louvor.`.
4. **Liturgia da Palavra:** só referências e refrões, em slides de texto curto, sem divisão de letra.
5. **Separador vazio** entre partes, como no modelo.

**Ponto técnico crítico: os links internos [RECOMENDAÇÃO]:**
- **[FATO]** Na Slides API, um link pode apontar para um slide pelo **ID do objeto** (`pageObjectId`) ou pelo índice (`slideIndex`).
- **[HIPÓTESE]** Os links do modelo apontam para IDs de slide e são preservados pelo `makeCopy`. Validar na prova de conceito (etapa 2).
- **Regra do gerador:** **nunca apagar nem recriar** os slides 24 a 28 nem a parte fixa (55 a 203). O slide 28 é o destino de todos os "Voltar". Os slides variáveis são **inseridos** antes deles ou entre eles, a partir de slides-modelo marcados (`{{PARTE}}`, `{{LETRA}}`). Os slides de exemplo da missa atual (2 a 22, 29 a 53) saem do modelo-base ou ficam como slides-modelo.
- **Teste obrigatório:** depois de gerar, cada link dos índices e cada "Voltar" deve apontar para o slide certo.

**Preparação do modelo (uma vez, à mão):**
1. Fazer uma cópia "Modelo Missa – base".
2. Manter só o aviso, a estrutura de partes (um slide-modelo marcado por tipo: canto, referência, refrão, oração), os índices, o separador 28 e a parte fixa.
3. Corrigir o erro de digitação do slide 106.

**Identidade visual:** a mesma técnica do Louvor (cópia do modelo + caixas marcadas + estilo explícito), com a paleta clara e as fontes Open Sans/Verdana da Missa, sem misturar com o modelo escuro do Louvor.

---

## 17. Recomendação final

**Construir o sistema em Google Sheets + Apps Script + Google Slides, com clasp e GitHub**, substituindo o código Python e aproveitando integralmente os dados existentes. O caminho de menor risco é:

1. Preparar o ambiente (etapa 1).
2. **Fazer imediatamente a prova de conceito de formatação no modelo real** (etapa 2), porque ela valida a premissa mais incerta: a medição estimada do texto.
3. Construir a **biblioteca** e migrar as 25 músicas (etapa 3).
4. Seguir com a interface, o motor de divisão, a formatação e a geração do Louvor; depois, a Missa.

### Pendências do usuário para iniciar

- O link `12cr8ld8…U5c` está **privado** (HTTP 401). Informar se ele é o acervo de letras ou o modelo da Noite de Louvor e liberar acesso de leitor, ou enviar o link que faltar. O modelo de Missas (`13ldmUsD…FfU`) já foi analisado.
- Confirmar se Glória e Ofertório entram na Missa, porque não aparecem no modelo analisado.
- Confirmar se a conta é pessoal (gmail.com) ou Google Workspace, o que afeta quotas e permissões.
- Definir a pasta do Drive onde ficarão as apresentações geradas e quem terá acesso.

---

## Respostas objetivas

| Pergunta | Resposta |
|---|---|
| **É viável desenvolver o sistema inteiro nesse ecossistema?** | **Sim.** Todos os requisitos têm suporte nativo. O único limite relevante (6 min por execução) é contornado com geração em lotes. Nenhuma tecnologia adicional é necessária. |
| **O projeto atual pode ser aproveitado?** | **O código, não. Os dados, sim.** O código Python está vazio no `HEAD`, quebrado na última versão (`KeyError: 'Inicio'`) e é incompatível com Apps Script. O CSV (25 músicas e categorias) e os 251 slides de letras já divididos são aproveitados por completo na migração. A lógica de "preservar a ordem digitada" e a validação de entrada servem de referência conceitual. |
| **Como ler automaticamente a biblioteca existente?** | Uma migração única converte a apresentação de letras numa aba `Musicas`: separadores e CSV delimitam as músicas, e o texto de cada caixa de 80 pt vira um bloco. A partir daí, a interface lê a aba sozinha a cada abertura, com uma chamada `getValues()` e cache opcional. |
| **Como implementar a seleção de músicas?** | Janela modal do HTML Service com a biblioteca à esquerda (pesquisa sem acentos, filtro por categoria, checkboxes) e a seleção ordenada à direita (contador, ↑/↓, arrastar, remover). |
| **Como preservar a ordem selecionada?** | Um array de IDs no navegador é a fonte única da verdade e vai como array ao servidor. O servidor percorre o array (sem filtrar a lista da biblioteca) e gera os slides nessa ordem. A ordem fica gravada em `Repertorios`, e um teste automatizado compara a ordem gerada com a enviada. |
| **Como cadastrar músicas novas sem interromper o fluxo?** | O cadastro é um painel dentro da mesma janela, não uma nova janela. A seleção fica em memória (e no `sessionStorage`). Ao salvar, a música entra no fim da seleção e na aba `Musicas`, disponível para sempre. |
| **Como evitar duplicidades?** | ID estável, título normalizado (sem acentos, maiúsculas nem pontuação) com artista como chave de bloqueio, aviso para títulos parecidos e letras com o mesmo hash, e verificação dentro de `LockService` no momento de gravar. |
| **Como resolver o problema das letras pequenas?** | A causa foi identificada: o tamanho estava no *run* e o código copiava o do parágrafo (`None` → 18 pt), numa página 4:3 menor. A solução é duplicar o slide-modelo dentro da cópia do modelo (preserva fundo, fonte e cor), desativar o ajuste automático, aplicar estilo explícito (Verdana 80 pt), estimar as linhas visuais com tabela de larguras e criar slides adicionais em vez de reduzir a fonte abaixo de um mínimo configurável (68 pt). |
| **É necessário utilizar IA?** | **Não.** Regras com pontuação (A + B) são determinísticas, gratuitas, testáveis e suficientes para o formato das letras. O usuário sempre revisa a divisão. IA pode ser avaliada depois como sugestão opcional. |
| **Qual módulo deve ser desenvolvido primeiro?** | **A biblioteca central** (modelo de dados e migração das 25 músicas), precedida de uma **prova de conceito de formatação** no modelo real, curta e focada em validar a medição de texto, que é o maior risco técnico. Todo o resto depende desses dois pontos. |
