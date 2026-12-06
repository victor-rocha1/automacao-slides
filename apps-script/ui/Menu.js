/**
 * Menu — entrada do sistema na planilha ("⛪ Apresentações") e abertura das janelas.
 */

function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('⛪ Apresentações')
    .addItem('Nova Noite de Louvor…', 'abrirJanelaLouvor')
    .addItem('Nova Missa…', 'abrirJanelaMissa')
    .addSeparator()
    .addSubMenu(ui.createMenu('Biblioteca de músicas')
      .addItem('Cadastrar música…', 'abrirCadastroMusica')
      .addItem('Consultar biblioteca (abre a aba)', 'abrirAbaMusicas')
      .addItem('Verificar duplicidades', 'verificarDuplicidades'))
    .addSeparator()
    .addItem('Configurações…', 'abrirConfiguracoes')
    .addSubMenu(ui.createMenu('Administração')
      .addItem('Inicializar planilha (criar abas)', 'inicializarPlanilha')
      .addItem('Migrar acervo histórico (uso único)', 'migrarAcervo'))
    .addToUi();
}

function onInstall() {
  onOpen();
}

/** Inclui um arquivo HTML parcial num template: <?!= include('ui/_estilos'); ?> */
function include(nome) {
  return HtmlService.createHtmlOutputFromFile(nome).getContent();
}

function abrirJanela_(arquivo, titulo, largura, altura, dados) {
  Config.garantirEstrutura();
  var modelo = HtmlService.createTemplateFromFile(arquivo);
  modelo.dadosJson = JSON.stringify(dados || {}).replace(/</g, '\\u003c');
  var html = modelo.evaluate().setWidth(largura).setHeight(altura);
  SpreadsheetApp.getUi().showModalDialog(html, titulo);
}

function abrirJanelaLouvor() {
  abrirJanela_('ui/JanelaLouvor', 'Nova Noite de Louvor', 1000, 650, { modo: 'louvor' });
}

function abrirCadastroMusica() {
  abrirJanela_('ui/JanelaLouvor', 'Cadastrar música', 1000, 650, { modo: 'cadastro' });
}

function abrirJanelaMissa() {
  abrirJanela_('ui/JanelaMissa', 'Nova Missa', 1000, 650, {});
}

function abrirConfiguracoes() {
  abrirJanela_('ui/Configuracoes', 'Configurações', 820, 620, {});
}

function abrirAbaMusicas() {
  Config.garantirEstrutura();
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(Biblioteca.ABA);
  SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(aba);
}

function inicializarPlanilha() {
  var criadas = Config.garantirEstrutura() || [];
  SpreadsheetApp.getUi().alert('Planilha pronta',
    criadas.length ? 'Abas criadas: ' + criadas.join(', ') + '.' : 'Todas as abas já existiam.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function verificarDuplicidades() {
  var grupos = Biblioteca.relatorioDuplicidades();
  var texto = grupos.length
    ? grupos.map(function (g) {
      return '• ' + g.motivo + ': ' + g.musicas.map(function (m) {
        return '"' + m.titulo + '"' + (m.artista ? ' (' + m.artista + ')' : '') + ' [' + m.id + ']';
      }).join(', ');
    }).join('\n')
    : 'Nenhuma duplicidade encontrada.';
  SpreadsheetApp.getUi().alert('Verificar duplicidades', texto, SpreadsheetApp.getUi().ButtonSet.OK);
}
