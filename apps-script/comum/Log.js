/**
 * Log — registro estruturado. As mensagens aparecem em "Execuções" no editor
 * do Apps Script (Cloud Logging, exceptionLogging = STACKDRIVER).
 */
var Log = (function () {
  'use strict';

  function formatar(args) {
    return Array.prototype.map.call(args, function (a) {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === 'object') {
        try { return JSON.stringify(a); } catch (e) { return String(a); }
      }
      return String(a);
    }).join(' ');
  }

  function info() { console.info(formatar(arguments)); }
  function aviso() { console.warn(formatar(arguments)); }
  function erro() { console.error(formatar(arguments)); }

  /** Mede a duração de um trecho: var c = Log.cronometro('lote'); ...; c.fim(). */
  function cronometro(rotulo) {
    var inicio = Date.now();
    return {
      decorrido: function () { return Date.now() - inicio; },
      fim: function (extra) {
        var ms = Date.now() - inicio;
        info('[tempo]', rotulo, ms + ' ms', extra || '');
        return ms;
      }
    };
  }

  return { info: info, aviso: aviso, erro: erro, cronometro: cronometro };
})();
