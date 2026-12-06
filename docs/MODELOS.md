# Modelos de apresentação: como o sistema os lê

Os IDs ficam na aba **`Modelos`** (`tipo`, `template_id`, `pasta_destino_id`, `marcador_caixa`). Pode colar o link
inteiro: o sistema extrai o ID. O modelo original **nunca é alterado**, porque cada geração trabalha numa cópia
(`DriveApp.makeCopy`). Use **Configurações → Validar modelo** depois de qualquer mudança.

## Noite de Louvor — `Modelo Slide` (3 slides, tema escuro)

| Slide | Papel | Tratamento |
|---|---|---|
| 1 | Capa | Mantida. Os textos `{{TITULO}}` e `{{DATA}}` são substituídos, se existirem. |
| 2 | **Slide-molde da letra** | É duplicado para cada bloco de letra e removido no fim. |
| 3 | Encerramento | Mantido no fim. As letras entram antes dele. |

**Como a caixa da letra é encontrada (nesta ordem):**
1. texto alternativo (título ou descrição) igual ao `marcador_caixa` (padrão `{{LETRA}}`);
2. texto da caixa contendo `{{LETRA}}`;
3. texto de exemplo conhecido (`Teste`, `Letra`), como está hoje no modelo;
4. último recurso: a maior caixa de texto do slide 2 (a validação mostra um aviso).

**Recomendado:** no slide 2, clique com o botão direito na caixa da letra → *Texto alternativo* → Título
`{{LETRA}}`. A **largura e a altura dessa caixa** definem quantos caracteres cabem por linha, e o sistema as mede a
cada geração. A fonte e o tamanho vêm da aba `Config` (`louvor.fonte`, `louvor.tamanho_padrao_pt`). A cor e o
alinhamento horizontal vêm da própria caixa.

Separador entre músicas (`louvor.separador_entre_musicas`): é uma cópia do slide-molde sem texto, com o mesmo fundo.

## Missa — `1° Domingo Março` (204 slides, tema claro)

O gerador **não usa posições fixas**. Ele lê a estrutura pelos títulos das partes (caixa no topo, em Open Sans) e
pelos slides vazios que separam os blocos:

| Elemento | Como é reconhecido | Tratamento |
|---|---|---|
| Aviso de silêncio | slide(s) sem título no início | **Protegido** |
| Procissão de Entrada, Ato Penitencial, Santo, Cordeiro, Comunhão, Final | título da parte | Canto **substituído no lugar**: o 1º slide do momento é o molde (título + corpo em Verdana 70 pt) |
| 1ª Leitura, Salmo, 2ª Leitura, Aclamação ao Evangelho, Evangelho, Preces | título da parte (bloco da Liturgia) | Texto trocado no slide existente. A 2ª Leitura sai se ficar vazia |
| Oração Especial | bloco **sem título reconhecido entre a Comunhão e o Final** (o título é livre, ex.: "Oração por Juiz de Fora") | Substituída pelo novo texto dividido em parágrafos, ou removida com o separador seguinte |
| Índices "Orações Eucarísticas…" | título começa com "Orações Eucarísticas" | **Protegidos** |
| Separador antes do Cordeiro | destino dos botões "Voltar" | **Protegido** |
| Parte fixa (14 Orações Eucarísticas e aclamações) | todo bloco depois do "Final" | **Protegida**: nunca apagada nem recriada |
| Glória / Ofertório | título "Glória" / "Ofertório" | Se não existirem no modelo e forem escolhidos, são **inseridos** depois do Ato Penitencial ou das Preces, com um separador novo |

**Proteções:** qualquer slide que seja destino de link, que contenha links ou que esteja na parte fixa entra numa lista
de protegidos. Uma tentativa de apagá-lo **interrompe a geração** antes de alterar a cópia.

**Verificação pós-geração:** o sistema compara a cópia gerada com um retrato tirado antes das mudanças, usando a
Slides API:
- o slide 1 continua em primeiro lugar;
- nenhum slide protegido sumiu;
- a sequência das Orações Eucarísticas está intacta;
- cada link dos índices, do "Mistério da Fé" e dos "Voltar" aponta para o mesmo slide de antes. Links por índice de
  slide (que mudariam com inserções) são **reapontados pelo ID do slide**.

### Ao editar o modelo de Missa

- Mantenha **um slide vazio entre os momentos**: é assim que os blocos são separados.
- Mantenha os títulos das partes na caixa do topo, com os nomes reconhecidos (variações sem acento e "Canto de
  Entrada", "Kyrie", "Oração dos Fiéis" também valem).
- Para pôr Glória ou Ofertório fixos no modelo, basta criar o bloco com esse título. O sistema passa a substituí-lo
  no lugar.
- Corrigir o erro de digitação do slide 106 ("O Espírito nos **uma**") é seguro: a parte fixa não é reescrita.
