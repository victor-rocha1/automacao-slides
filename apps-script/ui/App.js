/**
 * App — o sistema como aplicativo web (janela própria, sem a planilha à vista).
 *
 * Publicado como "App da Web" (appsscript.json → webapp). Cada página é uma das
 * janelas do sistema, servida em tela cheia com a barra de navegação:
 *   …/exec                  Noite de Louvor
 *   …/exec?pagina=missa     Missa
 *   …/exec?pagina=cadastro  Cadastrar música
 *   …/exec?pagina=config    Configurações e administração
 *
 * A biblioteca continua numa planilha do Google, criada automaticamente na
 * primeira abertura (ver Config.planilha).
 */

var PAGINAS_APP = {
  louvor: { arquivo: 'ui/JanelaLouvor', titulo: 'Noite de Louvor', dados: { modo: 'louvor' } },
  missa: { arquivo: 'ui/JanelaMissa', titulo: 'Missa', dados: {} },
  cadastro: { arquivo: 'ui/JanelaLouvor', titulo: 'Cadastrar música', dados: { modo: 'cadastro' } },
  config: { arquivo: 'ui/Configuracoes', titulo: 'Configurações', dados: {} }
};

function doGet(e) {
  var chave = e && e.parameter && PAGINAS_APP[e.parameter.pagina] ? e.parameter.pagina : 'louvor';
  var pagina = PAGINAS_APP[chave];
  Config.garantirEstrutura();
  var dados = Object.assign({}, pagina.dados, {
    app: true,
    pagina: chave,
    urlBase: ScriptApp.getService().getUrl()
  });
  var modelo = HtmlService.createTemplateFromFile(pagina.arquivo);
  modelo.dadosJson = JSON.stringify(dados).replace(/</g, '\\u003c');
  return modelo.evaluate()
    .setTitle('Apresentações — ' + pagina.titulo)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
