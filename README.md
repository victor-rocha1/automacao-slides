# Automação de Slides — Noite de Louvor e Missa

Sistema em **Google Sheets + Apps Script (V8) + Google Slides + Drive** que monta apresentações a partir de uma
biblioteca central de músicas. Substitui o protótipo em Python (`src/`, mantido intacto por enquanto).
Análise completa em [docs/ESTUDO_VIABILIDADE.md](docs/ESTUDO_VIABILIDADE.md); preparo dos modelos em
[docs/MODELOS.md](docs/MODELOS.md).

## Funcionalidades

- **Menu "⛪ Apresentações"** na planilha: Nova Noite de Louvor, Nova Missa, biblioteca, configurações.
- **Noite de Louvor**: seleção por checkboxes com pesquisa sem acentos, ordem livre (arrastar ou ↑/↓),
  pré-visualização na escala da caixa do modelo. Cada slide nasce de uma duplicata do slide-molde.
- **Missa**: os momentos aparecem na ordem do modelo. Os cantos são trocados no lugar, e leituras, salmo, preces e
  oração especial são atualizados nos slides existentes. A parte fixa (14 Orações Eucarísticas) e os links internos
  são preservados e conferidos depois da geração.
- **Cadastro inline**: painel na mesma janela, sem perder a seleção. Verifica duplicidade (título + artista e hash da
  letra) sob `LockService`.
- **Divisão determinística (sem IA)**: estrofes, rótulos (`[Refrão]`, `Ponte:`), refrões repetidos e programação
  dinâmica que penaliza linhas órfãs e cortes no meio da frase. Usa uma tabela de larguras de Verdana e Open Sans e
  **gera slides extras em vez de reduzir a fonte** abaixo do mínimo.
- **Geração em lotes** coordenada pela janela (2–3 músicas ou momentos por chamada), com barra de progresso. Em caso
  de falha, dá para continuar de onde parou ou cancelar, e a cópia parcial vai para a lixeira.

## Estrutura

```
apps-script/              ← rootDir do clasp (tudo que vai para o Apps Script)
├── appsscript.json       V8, America/Sao_Paulo, escopos explícitos, serviço avançado Slides v1
├── api/                  fachada chamada pela interface; respostas { ok, dados, erro }
├── biblioteca/           Biblioteca.js (CRUD + cache + lock), Repertorio.js
├── letras/               funções PURAS: Normalizador, Parser, Divisor, Metricas (testadas no Node)
├── apresentacao/         Modelos, Formatador, GeradorLouvor, Drive
├── missa/                GeradorMissa (análise/plano/verificação puros + execução)
├── comum/                Config (abas e parâmetros), Log, Util
├── ui/                   Menu.js, JanelaLouvor, JanelaMissa, Configuracoes, _estilos, _cliente
└── migracao/             MigrarAcervo.js + AcervoHistorico.js (25 músicas, 251 slides)
ferramentas/              geradores dos dados de migração e da fixture do modelo de Missa (Python, só stdlib)
tests/                    node:test — normalização, parser, divisor, métricas, determinismo, acervo, Missa
```

## Testes

```bash
npm test          # = node --test "tests/*.test.js"  (Node 22+, sem dependências)
```

## Instalação (clasp)

1. Instale o clasp e faça login: `npm install -g @google/clasp` e `clasp login`.
   Ative a Apps Script API em <https://script.google.com/home/usersettings>.
2. Crie uma planilha nova no Google Sheets (ex.: "Automação de Slides") e copie o **ID do script**:
   *Extensões → Apps Script → Configurações do projeto → ID do script*.
3. Na raiz do repositório, vincule o projeto (o `.clasp.json` contém só o `scriptId` e pode ser versionado):
   ```bash
   clasp clone <SCRIPT_ID> --rootDir apps-script
   ```
   O `clone` baixa um `Code.gs` e um `appsscript.json` do projeto vazio. Apague o `Code.gs` e restaure o
   manifesto do repositório com `git checkout apps-script/appsscript.json`.
4. Envie o código: `clasp push` (confirme a substituição do manifesto).
5. Recarregue a planilha. Aparece o menu **⛪ Apresentações**. Na primeira ação, autorize os escopos
   (contas pessoais veem o aviso "app não verificado": *Avançado → Acessar*).
6. **⛪ Apresentações → Administração → Inicializar planilha**: cria as abas `Musicas`, `Repertorios`, `Config` e
   `Modelos`. A aba `Modelos` já vem com os IDs dos dois modelos oficiais.
7. **⛪ Apresentações → Configurações…**: confira os modelos e a pasta de destino e clique em
   **Validar modelo** para cada um.
8. **⛪ Apresentações → Administração → Migrar acervo histórico**: importa as 25 músicas com `status = revisar`.
   Revise na aba `Musicas` e troque para `ativa`.

Nunca versione `~/.clasprc.json` (tokens OAuth). O `.gitignore` já cobre credenciais e tokens.
