/**
 * ApiConfig — tela de Configurações (parâmetros e modelos).
 */

function apiConfigObter() {
  return Util.responder('configObter', function () {
    Config.garantirEstrutura();
    return {
      parametros: Config.listar(),
      modelos: Modelos.listarRegistros()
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
