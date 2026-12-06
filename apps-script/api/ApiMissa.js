/**
 * ApiMissa — tela "Nova Missa" e geração em lotes:
 * apiMissaEstrutura → apiMissaIniciar → apiMissaLote (2–3 momentos por chamada)
 * → apiMissaFinalizar (verificação e reparo dos links internos).
 */

/** Momentos do modelo, na ordem do modelo, para montar o formulário. */
function apiMissaEstrutura() {
  return Util.responder('missaEstrutura', function () {
    Config.garantirEstrutura();
    var est = GeradorMissa.estruturaDoModelo();
    return {
      momentos: est.momentos,
      avisos: est.avisos,
      categorias: Biblioteca.CATEGORIAS_MISSA,
      perfil: perfilParaCliente_(Config.perfil('missa'))
    };
  });
}

/**
 * @param {{titulo?:string, data?:string,
 *          momentos:Object<string,{musicaIds?:string[], texto?:string, numero?:string, refrao?:string, titulo?:string}>}} pedido
 */
function apiMissaIniciar(pedido) {
  return Util.responder('missaIniciar', function () {
    Config.garantirEstrutura();
    return GeradorMissa.iniciar(pedido);
  });
}

function apiMissaLote(trabalhoId, quantidade) {
  return Util.responder('missaLote', function () {
    return GeradorMissa.gerarLote(String(trabalhoId), quantidade);
  });
}

function apiMissaFinalizar(trabalhoId) {
  return Util.responder('missaFinalizar', function () {
    return GeradorMissa.finalizar(String(trabalhoId));
  });
}

function apiMissaCancelar(trabalhoId) {
  return Util.responder('missaCancelar', function () {
    return GeradorMissa.cancelar(String(trabalhoId));
  });
}
