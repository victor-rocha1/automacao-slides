/**
 * Metricas — estimativa determinística do espaço ocupado pelo texto. Função PURA.
 *
 * O Google Slides não oferece API para medir texto renderizado, então a
 * largura é estimada por tabelas de avanço de caractere (unidades por 1000 em)
 * e a quebra de linha é simulada palavra a palavra dentro da largura útil da
 * caixa do modelo, descontadas as margens internas e a margem de segurança.
 */
var Metricas = (function () {
  'use strict';

  /** Recuo interno padrão de uma caixa de texto do Google Slides (0,1 pol.). */
  var RECUO_PADRAO_PT = 7.2;

  // Larguras de avanço para os códigos 32 (espaço) a 126 (~), em 1/1000 em.
  var ASCII = {
    'verdana': [
      352, 394, 459, 818, 636, 1076, 727, 269, 454, 454, 636, 818, 364, 454, 364, 454,
      636, 636, 636, 636, 636, 636, 636, 636, 636, 636, 454, 454, 818, 818, 818, 545,
      1000, 684, 686, 698, 771, 632, 575, 775, 751, 421, 455, 693, 557, 843, 748, 787,
      603, 787, 695, 684, 616, 732, 684, 989, 685, 615, 685, 454, 454, 454, 818, 636,
      636, 601, 623, 521, 623, 596, 352, 623, 633, 274, 344, 592, 274, 973, 633, 607,
      623, 623, 427, 521, 394, 633, 592, 818, 592, 592, 525, 635, 454, 635, 818
    ],
    'open sans': [
      260, 267, 401, 646, 572, 823, 730, 221, 296, 296, 552, 572, 245, 322, 266, 367,
      572, 572, 572, 572, 572, 572, 572, 572, 572, 572, 266, 266, 572, 572, 572, 429,
      899, 633, 648, 631, 729, 556, 516, 728, 738, 279, 267, 614, 519, 903, 754, 779,
      602, 779, 618, 549, 553, 728, 595, 925, 577, 560, 571, 329, 367, 329, 542, 448,
      577, 556, 613, 476, 613, 561, 339, 548, 614, 253, 253, 525, 253, 930, 614, 604,
      613, 613, 408, 477, 353, 614, 501, 778, 524, 501, 457, 379, 551, 379, 572
    ]
  };

  // Caracteres fora do ASCII que não se decompõem em letra-base + acento.
  var EXTRAS = {
    'verdana': {
      'ª': 545, 'º': 545, '–': 636, '—': 1000, '‘': 269, '’': 269,
      '‚': 269, '“': 459, '”': 459, '„': 459, '…': 818, '•': 545,
      '«': 644, '»': 644, '¡': 394, '¿': 545, '×': 818, '°': 542,
      'æ': 955, 'Æ': 984, 'œ': 1028, 'Œ': 1068, 'ß': 620, 'ø': 607
    },
    'open sans': {
      'ª': 345, 'º': 375, '–': 500, '—': 1000, '‘': 164, '’': 164,
      '‚': 164, '“': 350, '”': 350, '„': 350, '…': 800, '•': 376,
      '«': 497, '»': 497, '¡': 267, '¿': 429, '×': 572, '°': 457,
      'æ': 866, 'Æ': 881, 'œ': 950, 'Œ': 1043, 'ß': 637, 'ø': 604
    }
  };

  /** Altura de linha (ascendente + descendente) em em, com espaçamento de 100 %. */
  var ALTURA_LINHA = { 'verdana': 1.215, 'open sans': 1.362 };
  var ALTURA_LINHA_PADRAO = 1.2;
  var LARGURA_DESCONHECIDA = 620;

  var cacheCaracteres = {};

  function chaveFonte(fonte) {
    var f = String(fonte || '').toLowerCase().trim();
    return ASCII[f] ? f : 'verdana'; // Verdana é larga: estimativa conservadora para fontes sem tabela
  }

  function fonteConhecida(fonte) {
    return !!ASCII[String(fonte || '').toLowerCase().trim()];
  }

  /** Largura de um caractere em 1/1000 em. */
  function larguraCaractere(ch, fonte) {
    var f = chaveFonte(fonte);
    var chaveCache = f + '|' + ch;
    if (cacheCaracteres[chaveCache] !== undefined) return cacheCaracteres[chaveCache];
    var tabela = ASCII[f];
    var codigo = ch.charCodeAt(0);
    var largura;
    if (codigo >= 32 && codigo <= 126) {
      largura = tabela[codigo - 32];
    } else if (EXTRAS[f][ch] !== undefined) {
      largura = EXTRAS[f][ch];
    } else {
      var base = (typeof ch.normalize === 'function') ? ch.normalize('NFD').charAt(0) : ch;
      var cb = base.charCodeAt(0);
      largura = (cb >= 32 && cb <= 126) ? tabela[cb - 32] : LARGURA_DESCONHECIDA;
    }
    cacheCaracteres[chaveCache] = largura;
    return largura;
  }

  /** Largura de um texto de uma linha, em pontos. */
  function larguraTexto(texto, fonte, tamanhoPt) {
    var s = String(texto || '');
    if (typeof s.normalize === 'function') s = s.normalize('NFC');
    var soma = 0;
    for (var i = 0; i < s.length; i++) soma += larguraCaractere(s.charAt(i), fonte);
    return soma / 1000 * tamanhoPt;
  }

  function alturaLinha(fonte) {
    var f = String(fonte || '').toLowerCase().trim();
    return ALTURA_LINHA[f] || ALTURA_LINHA_PADRAO;
  }

  /**
   * Quebra um parágrafo em linhas visuais (quebra por palavras, como o Slides).
   * Palavras maiores que a largura são quebradas por caractere.
   * @return {string[]}
   */
  function quebrarParagrafo(paragrafo, fonte, tamanhoPt, larguraPt) {
    var palavras = String(paragrafo || '').split(' ').filter(function (p) { return p !== ''; });
    if (!palavras.length) return [''];
    var espaco = larguraTexto(' ', fonte, tamanhoPt);
    var linhas = [];
    var atual = '';
    var larguraAtual = 0;
    palavras.forEach(function (palavra) {
      var lp = larguraTexto(palavra, fonte, tamanhoPt);
      if (atual === '') {
        if (lp <= larguraPt) {
          atual = palavra;
          larguraAtual = lp;
          return;
        }
      } else if (larguraAtual + espaco + lp <= larguraPt) {
        atual += ' ' + palavra;
        larguraAtual += espaco + lp;
        return;
      } else {
        linhas.push(atual);
        atual = '';
        larguraAtual = 0;
        if (lp <= larguraPt) {
          atual = palavra;
          larguraAtual = lp;
          return;
        }
      }
      // Palavra mais larga que a linha: quebra por caractere.
      var pedaco = '';
      var lpedaco = 0;
      for (var i = 0; i < palavra.length; i++) {
        var c = palavra.charAt(i);
        var lc = larguraCaractere(c, fonte) / 1000 * tamanhoPt;
        if (pedaco !== '' && lpedaco + lc > larguraPt) {
          linhas.push(pedaco);
          pedaco = '';
          lpedaco = 0;
        }
        pedaco += c;
        lpedaco += lc;
      }
      atual = pedaco;
      larguraAtual = lpedaco;
    });
    if (atual !== '') linhas.push(atual);
    return linhas;
  }

  /** Largura útil da caixa (pt): largura − recuos, menos a margem de segurança. */
  function larguraUtil(perfil) {
    var recuo = perfil.recuoPt !== undefined ? perfil.recuoPt : RECUO_PADRAO_PT;
    var margem = perfil.margem !== undefined ? perfil.margem : 0.08;
    return Math.max(1, (perfil.larguraCaixaPt - 2 * recuo) * (1 - margem));
  }

  /** Altura útil da caixa (pt): altura − recuos verticais (metade do horizontal), menos a margem. */
  function alturaUtil(perfil) {
    var recuo = perfil.recuoPt !== undefined ? perfil.recuoPt : RECUO_PADRAO_PT;
    var margem = perfil.margem !== undefined ? perfil.margem : 0.08;
    return Math.max(1, (perfil.alturaCaixaPt - recuo) * (1 - margem));
  }

  /**
   * Linhas visuais de um texto com várias linhas digitadas ("\n" = parágrafo).
   * @param {string} texto
   * @param {{fonte:string, tamanho:number, larguraPt:number}} opcoes
   */
  function linhasVisuais(texto, opcoes) {
    var paragrafos = String(texto || '').split('\n');
    var total = 0;
    for (var i = 0; i < paragrafos.length; i++) {
      total += quebrarParagrafo(paragrafos[i], opcoes.fonte, opcoes.tamanho, opcoes.larguraPt).length;
    }
    return total;
  }

  /** Quantas linhas cabem na altura da caixa nesse tamanho, limitado a maxLinhas. */
  /**
   * Altura de caixa (pt) necessária para `linhas` linhas visuais em `tamanhoPt`:
   * o inverso de alturaUtil, com o mesmo recuo e a mesma margem de segurança.
   */
  function alturaParaLinhas(perfil, tamanhoPt, linhas) {
    var recuo = perfil.recuoPt !== undefined ? perfil.recuoPt : RECUO_PADRAO_PT;
    var margem = perfil.margem !== undefined ? perfil.margem : 0.08;
    return linhas * tamanhoPt * alturaLinha(perfil.fonte) / (1 - margem) + recuo;
  }

  function capacidadeLinhas(perfil, tamanhoPt, maxLinhas) {
    var porAltura = Math.floor(alturaUtil(perfil) / (tamanhoPt * alturaLinha(perfil.fonte)) + 1e-9);
    return Math.max(1, Math.min(maxLinhas, porAltura));
  }

  /** Mede um texto num perfil: { linhas, capacidade, cabe }. */
  function medir(texto, perfil, tamanhoPt, maxLinhas) {
    var linhas = linhasVisuais(texto, {
      fonte: perfil.fonte,
      tamanho: tamanhoPt,
      larguraPt: larguraUtil(perfil)
    });
    var cap = capacidadeLinhas(perfil, tamanhoPt, maxLinhas);
    return { linhas: linhas, capacidade: cap, cabe: linhas <= cap };
  }

  return {
    RECUO_PADRAO_PT: RECUO_PADRAO_PT,
    fonteConhecida: fonteConhecida,
    larguraCaractere: larguraCaractere,
    larguraTexto: larguraTexto,
    alturaLinha: alturaLinha,
    quebrarParagrafo: quebrarParagrafo,
    larguraUtil: larguraUtil,
    alturaUtil: alturaUtil,
    alturaParaLinhas: alturaParaLinhas,
    linhasVisuais: linhasVisuais,
    capacidadeLinhas: capacidadeLinhas,
    medir: medir
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Metricas;
