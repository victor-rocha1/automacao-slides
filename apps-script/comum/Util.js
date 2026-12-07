/**
 * Util — utilidades compartilhadas: erros de usuário, IDs, datas, cache em
 * partes, armazenamento dos trabalhos de geração e o envelope { ok, dados, erro }.
 */
var Util = (function () {
  'use strict';

  // Limite do CacheService: 100 KB por valor. Em UTF-8 um caractere acentuado
  // ocupa 2–3 bytes, então 30.000 caracteres ficam sempre abaixo do limite.
  var TAMANHO_PARTE_CACHE = 30000;
  var VALIDADE_TRABALHO_S = 6 * 60 * 60; // 6 h (máximo do CacheService)

  /** Erro com mensagem destinada ao usuário (mostrada como está na interface). */
  function ErroUsuario(mensagem) {
    var e = new Error(mensagem);
    e.name = 'ErroUsuario';
    e.paraUsuario = true;
    return e;
  }

  function falhar(mensagem) {
    throw ErroUsuario(mensagem);
  }

  function exigir(condicao, mensagem) {
    if (!condicao) falhar(mensagem);
  }

  function gerarId(prefixo) {
    return prefixo + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  }

  function emailUsuario() {
    try {
      return Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || '';
    } catch (e) {
      return '';
    }
  }

  function fusoHorario() {
    try {
      return Config.planilha().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
    } catch (e) {
      return Session.getScriptTimeZone();
    }
  }

  function formatarData(data, padrao) {
    return Utilities.formatDate(data || new Date(), fusoHorario(), padrao || 'dd/MM/yyyy');
  }

  /** "2026-12-13" → Date local (meio-dia, para evitar troca de dia por fuso). */
  function lerDataIso(texto) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto || ''));
    if (!m) return new Date();
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  }

  function emLotes(lista, tamanho) {
    var lotes = [];
    for (var i = 0; i < lista.length; i += tamanho) lotes.push(lista.slice(i, i + tamanho));
    return lotes;
  }

  /** Evita que um texto digitado seja interpretado como fórmula na planilha. */
  function celulaSegura(valor) {
    if (typeof valor !== 'string') return valor;
    return /^[=+@]/.test(valor) ? "'" + valor : valor;
  }

  function escaparFormula(texto) {
    return String(texto || '').replace(/"/g, '""');
  }

  /**
   * Bloqueio para gravações. getDocumentLock() só existe em script vinculado a
   * um documento; no app web (script independente) usa o bloqueio do script.
   */
  function trava() {
    return LockService.getDocumentLock() || LockService.getScriptLock();
  }

  /** Cache compartilhado entre usuários (do documento ou, no app web, do script). */
  function cacheCompartilhado() {
    return CacheService.getDocumentCache() || CacheService.getScriptCache();
  }

  // ------------------------------------------------------------------
  // Cache em partes (valores acima de 100 KB)
  // ------------------------------------------------------------------

  function cacheGravar(cache, chave, valor, segundos) {
    var json = JSON.stringify(valor);
    var partes = {};
    var n = Math.max(1, Math.ceil(json.length / TAMANHO_PARTE_CACHE));
    for (var i = 0; i < n; i++) {
      partes[chave + '#' + i] = json.slice(i * TAMANHO_PARTE_CACHE, (i + 1) * TAMANHO_PARTE_CACHE);
    }
    partes[chave] = String(n);
    cache.putAll(partes, segundos || 600);
  }

  function cacheLer(cache, chave) {
    var n = Number(cache.get(chave));
    if (!n) return null;
    var nomes = [];
    for (var i = 0; i < n; i++) nomes.push(chave + '#' + i);
    var partes = cache.getAll(nomes);
    var json = '';
    for (var j = 0; j < n; j++) {
      if (partes[nomes[j]] === undefined || partes[nomes[j]] === null) return null;
      json += partes[nomes[j]];
    }
    try { return JSON.parse(json); } catch (e) { return null; }
  }

  function cacheRemover(cache, chave) {
    var n = Number(cache.get(chave)) || 0;
    var nomes = [chave];
    for (var i = 0; i < n; i++) nomes.push(chave + '#' + i);
    cache.removeAll(nomes);
  }

  // ------------------------------------------------------------------
  // Trabalhos de geração em lotes (estado entre chamadas do cliente)
  // ------------------------------------------------------------------

  var Trabalhos = {
    salvar: function (trabalho) {
      cacheGravar(CacheService.getUserCache(), 'trabalho:' + trabalho.id, trabalho, VALIDADE_TRABALHO_S);
    },
    obter: function (id) {
      var t = cacheLer(CacheService.getUserCache(), 'trabalho:' + id);
      if (!t) falhar('A geração expirou ou não foi encontrada. Feche a janela e comece de novo.');
      return t;
    },
    remover: function (id) {
      cacheRemover(CacheService.getUserCache(), 'trabalho:' + id);
    }
  };

  // ------------------------------------------------------------------
  // Envelope das respostas da API
  // ------------------------------------------------------------------

  function mensagemDeErro(e) {
    if (e && e.paraUsuario) return e.message;
    var msg = (e && e.message) ? e.message : String(e);
    if (/Exception: (?:No item with the given ID|Requested entity was not found|File not found)/i.test(msg) ||
        /não foi possível encontrar|not found/i.test(msg)) {
      return 'Arquivo não encontrado ou sem permissão de acesso. Confira os IDs na aba "Modelos". (' + msg + ')';
    }
    if (/Lock timeout|bloqueio/i.test(msg)) {
      return 'Outra pessoa está gravando na planilha agora. Tente de novo em alguns segundos.';
    }
    return 'Erro inesperado: ' + msg;
  }

  /**
   * Executa fn e devolve { ok: true, dados } ou { ok: false, erro }.
   * Os dados passam por JSON para remover Date e tipos não serializáveis pelo
   * google.script.run.
   */
  function responder(nome, fn) {
    var c = Log.cronometro('api ' + nome);
    try {
      var dados = fn();
      c.fim();
      return { ok: true, dados: dados === undefined ? null : JSON.parse(JSON.stringify(dados)), erro: null };
    } catch (e) {
      Log.erro('[api ' + nome + ']', e);
      return { ok: false, dados: null, erro: mensagemDeErro(e) };
    }
  }

  return {
    ErroUsuario: ErroUsuario,
    falhar: falhar,
    exigir: exigir,
    gerarId: gerarId,
    emailUsuario: emailUsuario,
    fusoHorario: fusoHorario,
    formatarData: formatarData,
    lerDataIso: lerDataIso,
    emLotes: emLotes,
    celulaSegura: celulaSegura,
    escaparFormula: escaparFormula,
    trava: trava,
    cacheCompartilhado: cacheCompartilhado,
    cacheGravar: cacheGravar,
    cacheLer: cacheLer,
    cacheRemover: cacheRemover,
    Trabalhos: Trabalhos,
    responder: responder
  };
})();
