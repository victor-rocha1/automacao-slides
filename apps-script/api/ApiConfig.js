/**
 * ApiConfig — tela de Configurações (parâmetros e modelos).
 */

function apiConfigObter() {
  return Util.responder('configObter', function () {
    Config.garantirEstrutura();
    return {
      parametros: Config.listar(),
      modelos: Modelos.listarRegistros(),
      planilhaUrl: Config.urlPlanilha(),
      totalMusicas: Biblioteca.listar().length,
      letrasPadrao: MAPA_LETRAS.presentationId
    };
  });
}

/**
 * @param {{parametros?: Object<string,*>, modelos?: Array<{tipo, templateId, pastaDestinoId, marcador}>}} dados
 */
function apiConfigSalvar(dados) {
  return Util.responder('configSalvar', function () {
    dados = dados || {};
    if (dados.parametros) Config.salvar(dados.parametros);
    if (dados.modelos) Modelos.salvarRegistros(dados.modelos);
    return { parametros: Config.listar(), modelos: Modelos.listarRegistros() };
  });
}

/** Abre o modelo (somente leitura) e confere a estrutura esperada. */
function apiValidarModelo(tipo) {
  return Util.responder('validarModelo', function () {
    Util.exigir(tipo === 'louvor' || tipo === 'missa', 'Tipo de modelo inválido.');
    return Modelos.validar(tipo);
  });
}

/** Lê o arquivo de letras (Google Slides) e mostra o que seria importado. */
function apiLetrasAnalisar(link) {
  return Util.responder('letrasAnalisar', function () {
    Config.garantirEstrutura();
    return ImportadorLetras.analisar(String(link || ''));
  });
}

/** Importa o arquivo de letras para a biblioteca (só a 1ª ocorrência das repetidas). */
function apiLetrasImportar(link) {
  return Util.responder('letrasImportar', function () {
    Config.garantirEstrutura();
    return ImportadorLetras.importar(String(link || ''));
  });
}
