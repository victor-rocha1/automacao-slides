/**
 * ApiLouvor — geração da Noite de Louvor em lotes coordenados pelo cliente:
 * apiLouvorIniciar → apiLouvorLote (2–3 músicas por chamada) → apiLouvorFinalizar.
 * Em caso de falha, apiLouvorCancelar envia a cópia parcial para a lixeira.
 */

/** Pré-visualização dos slides, na ordem do array recebido. */
function apiLouvorPrever(musicaIds) {
  return Util.responder('louvorPrever', function () {
    return GeradorLouvor.prever((musicaIds || []).map(String));
  });
}

/** @param {{titulo?:string, data?:string, musicaIds:string[]}} pedido */
function apiLouvorIniciar(pedido) {
  return Util.responder('louvorIniciar', function () {
    Config.garantirEstrutura();
    return GeradorLouvor.iniciar(pedido);
  });
}

function apiLouvorLote(trabalhoId, quantidade) {
  return Util.responder('louvorLote', function () {
    return GeradorLouvor.gerarLote(String(trabalhoId), quantidade);
  });
}

function apiLouvorFinalizar(trabalhoId) {
  return Util.responder('louvorFinalizar', function () {
    return GeradorLouvor.finalizar(String(trabalhoId));
  });
}

function apiLouvorCancelar(trabalhoId) {
  return Util.responder('louvorCancelar', function () {
    return GeradorLouvor.cancelar(String(trabalhoId));
  });
}
