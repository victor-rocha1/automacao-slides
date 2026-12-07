# Automação de Slides — Noite de Louvor e Missa

Aplicativo para montar as apresentações de **Noite de Louvor** e **Missa** a partir de uma biblioteca central de
músicas. Você abre o app pelo ícone na área de trabalho, escolhe as músicas e os textos, e a apresentação é criada no
**Google Slides** e salva no seu **Google Drive**. Por baixo, ele roda em Apps Script (V8), com a biblioteca numa
planilha do Google criada automaticamente. Substitui o protótipo em Python (`src/`, mantido intacto por enquanto).
Análise completa em [docs/ESTUDO_VIABILIDADE.md](docs/ESTUDO_VIABILIDADE.md); preparo dos modelos em
[docs/MODELOS.md](docs/MODELOS.md).

## Funcionalidades

- **App com janela própria** (atalho na área de trabalho): Noite de Louvor, Missa, Cadastrar música e Configurações.
  As mesmas telas também abrem pelo menu "⛪ Apresentações" se o script estiver vinculado a uma planilha.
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
├── ui/                   App.js (app web), Menu.js, JanelaLouvor, JanelaMissa, Configuracoes, _estilos, _cliente
└── migracao/             ImportadorLetras + MapaLetras (arquivo de letras no Google Slides); MigrarAcervo (legado)
ferramentas/              criar_atalho.ps1 (ícone do app) e geradores de dados de migração/fixture (Python)
tests/                    node:test — normalização, parser, divisor, métricas, determinismo, acervo, Missa
```

## Testes

```bash
npm test          # = node --test "tests/*.test.js"  (Node 22+, sem dependências)
```

## Instalação (uma vez)

1. Instale o clasp e entre na sua conta Google:
   ```bash
   npm install -g @google/clasp
   clasp login
   ```
   Ative a **Apps Script API** em <https://script.google.com/home/usersettings>.
2. Na raiz do repositório, crie o projeto e envie o código:
   ```bash
   clasp create --type standalone --title "Apresentações" --rootDir apps-script
   git checkout apps-script/appsscript.json   # o create sobrescreve o manifesto
   clasp push --force
   ```
3. Publique como app da web: `clasp deploy --description "app"`. O link do app é
   `https://script.google.com/macros/s/<ID_DA_IMPLANTAÇÃO>/exec`.
4. Abra esse link no navegador e autorize o acesso (contas pessoais veem "app não verificado": *Avançado → Acessar*).
   Na primeira abertura, a planilha **Apresentações — Biblioteca de músicas** é criada no seu Drive.
5. Crie o ícone na área de trabalho:
   ```powershell
   powershell -ExecutionPolicy Bypass -File ferramentas/criar_atalho.ps1 -Url "https://script.google.com/macros/s/<ID>/exec"
   ```
6. No app, em **Configurações → Administração**, clique em **Analisar arquivo de letras** (o link do Google Slides
   "Letras Músicas" já vem preenchido), confira a lista e clique em **Importar para a biblioteca**. Em **Validar
   modelo**, confira os modelos de Louvor e de Missa (os IDs oficiais já vêm preenchidos).

**Atualizar depois de mudar o código:** `clasp push` e depois `clasp deploy -i <ID_DA_IMPLANTAÇÃO>`. Com `-i` o link
continua o mesmo.

**Dica:** se o navegador tiver várias contas Google conectadas, o Apps Script pode abrir com a conta errada. Use o
navegador ou o perfil em que a conta dona do projeto é a única (ou a primeira) conectada.

Nunca versione `~/.clasprc.json` (tokens OAuth). O `.gitignore` já cobre credenciais e tokens.
