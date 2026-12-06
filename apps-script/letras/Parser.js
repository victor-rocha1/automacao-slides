/**
 * Parser — etapa A (regras de estrutura). Função PURA.
 *
 * Transforma a letra colada em estrofes:
 *  - estrofes separadas por linhas em branco;
 *  - rótulos ("[Refrão]", "Refrão:", "Ponte", "Pré-refrão"...) viram o tipo
 *    da estrofe e não são exibidos;
 *  - um rótulo sozinho ("[Refrão]") repete a última estrofe daquele tipo;
 *  - estrofes idênticas que se repetem são marcadas como refrão;
 *  - marcadores "(2x)", "bis"... são mantidos ou expandidos (opção).
 */
var Parser = (function () {
  'use strict';

  function N() {
    return (typeof Normalizador !== 'undefined') ? Normalizador : require('./Normalizador.js');
  }

  var TIPOS_ROTULO = {
    'refrao': 'refrao', 'refrao final': 'refrao', 'coro': 'refrao', 'chorus': 'refrao',
    'pre refrao': 'pre_refrao', 'prerefrao': 'pre_refrao', 'pre chorus': 'pre_refrao',
    'ponte': 'ponte', 'bridge': 'ponte',
    'intro': 'intro', 'introducao': 'intro',
    'final': 'final', 'outro': 'final', 'coda': 'final',
    'verso': 'estrofe', 'estrofe': 'estrofe', 'parte': 'estrofe', 'verse': 'estrofe', 'solo': 'estrofe',
    'interludio': 'interludio', 'tag': 'tag'
  };

  function tipoDoRotulo(rotulo) {
    var k = N().chave(rotulo)
      .replace(/\s+\d{1,2}$/, '')       // "Refrão 2"
      .replace(/^\d{1,2}a?\s+/, '')     // "2ª estrofe"
      .trim();
    return TIPOS_ROTULO[k] || null;
  }

  /**
   * Reconhece um rótulo no início da linha.
   * Linha inteira: "Refrão", "[Refrão]", "Refrão:", "(Ponte)".
   * Em linha com texto, só com colchetes/parênteses ou dois-pontos:
   * "[Refrão] Santo, santo" ou "Refrão: Santo, santo".
   * @return {{tipo:string, rotulo:string, resto:string}|null}
   */
  function lerRotulo(linha) {
    var s = String(linha || '').trim();
    if (!s) return null;
    var tipo;
    var m = /^[\[\(]\s*([^\]\)]{1,30}?)\s*[\]\)]\s*:?\s*(.*)$/.exec(s);
    if (m) {
      tipo = tipoDoRotulo(m[1]);
      return tipo ? { tipo: tipo, rotulo: m[1].trim(), resto: m[2].trim() } : null;
    }
    m = /^([^:]{1,30}?)\s*:\s*(.*)$/.exec(s);
    if (m) {
      tipo = tipoDoRotulo(m[1]);
      if (tipo) return { tipo: tipo, rotulo: m[1].trim(), resto: m[2].trim() };
    }
    tipo = tipoDoRotulo(s.replace(/[.:\-–]+$/, ''));
    return tipo ? { tipo: tipo, rotulo: s.replace(/[.:\-–]+$/, '').trim(), resto: '' } : null;
  }

  function copiar(estrofe) {
    return {
      tipo: estrofe.tipo,
      rotulo: estrofe.rotulo,
      linhas: estrofe.linhas.slice(),
      repetida: true
    };
  }

  function expandirMarcadores(estrofes) {
    var saida = [];
    estrofes.forEach(function (e) {
      var linhas = e.linhas.slice();
      var vezesEstrofe = 1;
      if (linhas.length > 1) {
        var n = N().marcadorLinha(linhas[linhas.length - 1]);
        if (n > 1) {
          vezesEstrofe = n;
          linhas.pop();
        }
      }
      var expandidas = [];
      linhas.forEach(function (l) {
        if (N().marcadorLinha(l) > 0) return; // marcador isolado no meio: descarta
        var r = N().marcadorFim(l);
        var vezes = r.vezes > 1 ? r.vezes : 1;
        for (var i = 0; i < vezes; i++) expandidas.push(r.vezes > 1 ? r.texto : l);
      });
      for (var k = 0; k < vezesEstrofe; k++) {
        saida.push({
          tipo: e.tipo,
          rotulo: e.rotulo,
          linhas: expandidas.slice(),
          repetida: e.repetida || k > 0
        });
      }
    });
    return saida;
  }

  /**
   * @param {string} texto letra colada
   * @param {{manterMarcadores?: boolean}} [opcoes]
   * @return {{estrofes: Array<{indice:number, tipo:string, rotulo:(string|null),
   *           linhas:string[], repetida:boolean}>, semEstrutura: boolean, avisos: string[]}}
   */
  function analisar(texto, opcoes) {
    opcoes = opcoes || {};
    var manter = opcoes.manterMarcadores !== false;
    var avisos = [];
    var t = N().texto(texto);
    if (!t) return { estrofes: [], semEstrutura: false, avisos: ['A letra está vazia.'] };

    var blocos = t.split(/\n\n+/);
    var brutas = [];
    blocos.forEach(function (bloco) {
      var atual = { tipo: null, rotulo: null, linhas: [], soRotulo: false };
      bloco.split('\n').forEach(function (linha) {
        var rot = lerRotulo(linha);
        if (rot) {
          if (atual.linhas.length || atual.rotulo) brutas.push(atual);
          atual = { tipo: rot.tipo, rotulo: rot.rotulo, linhas: rot.resto ? [rot.resto] : [] };
        } else {
          atual.linhas.push(linha);
        }
      });
      if (atual.linhas.length || atual.rotulo) brutas.push(atual);
    });

    // Rótulo sozinho = repetir a última estrofe com o mesmo tipo.
    var ultimaPorTipo = {};
    var estrofes = [];
    brutas.forEach(function (e) {
      if (!e.linhas.length) {
        var anterior = e.tipo ? ultimaPorTipo[e.tipo] : null;
        if (anterior) {
          estrofes.push(copiar(anterior));
        } else {
          avisos.push('Rótulo "' + e.rotulo + '" sem texto e sem ocorrência anterior: ignorado.');
        }
        return;
      }
      var nova = { tipo: e.tipo, rotulo: e.rotulo, linhas: e.linhas, repetida: false };
      if (e.tipo) ultimaPorTipo[e.tipo] = nova;
      estrofes.push(nova);
    });

    // Refrões sem rótulo: estrofes idênticas (após normalização) 2 ou mais vezes.
    var contagem = {};
    estrofes.forEach(function (e) {
      var k = N().chave(e.linhas.join(' '));
      contagem[k] = (contagem[k] || 0) + 1;
    });
    var vistas = {};
    estrofes.forEach(function (e) {
      var k = N().chave(e.linhas.join(' '));
      if (contagem[k] > 1) {
        if (!e.tipo) e.tipo = 'refrao';
        if (vistas[k]) e.repetida = true;
        vistas[k] = true;
      }
      if (!e.tipo) e.tipo = 'estrofe';
    });

    if (!manter) estrofes = expandirMarcadores(estrofes);

    var semEstrutura = blocos.length === 1 && estrofes.length === 1 && estrofes[0].linhas.length > 6;
    if (semEstrutura) {
      avisos.push('A letra não tem linhas em branco entre as estrofes: a divisão foi feita só pela ' +
        'capacidade do slide. Revise a pré-visualização.');
    }

    estrofes.forEach(function (e, i) { e.indice = i; });
    return { estrofes: estrofes, semEstrutura: semEstrutura, avisos: avisos };
  }

  return {
    analisar: analisar,
    lerRotulo: lerRotulo
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Parser;
