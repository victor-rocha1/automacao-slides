/**
 * Normalizador — funções PURAS de normalização de texto.
 *
 * Sem dependências de serviços Google: roda no Apps Script (escopo global)
 * e no Node (module.exports) para os testes em tests/.
 */
var Normalizador = (function () {
  'use strict';

  var RE_INVISIVEIS = /[​-‍⁠﻿­]/g;
  var RE_ESPACOS_ESPECIAIS = /[\t   -   　]/g;
  var RE_QUEBRAS_ESPECIAIS = /[\u000B\u000C\u0085\u2028\u2029]/g;
  var RE_DIACRITICOS = /[̀-ͯ᪰-᫿᷀-᷿⃐-⃿︠-︯]/g;

  // "(2x)", "2x", "x2", "(bis)", "bis", "2 x", "(3X)", "×2" — linha inteira.
  var RE_MARCADOR_LINHA = /^\s*[\(\[]?\s*(?:(\d{1,2})\s*[xX×]|[xX×]\s*(\d{1,2})|(bis))\s*[\)\]]?\s*[.!]?\s*$/i;
  // Marcador no fim de um verso: "... colo de mãe (2x)" / "... (bis)" / "... 2x".
  var RE_MARCADOR_FIM = /\s+(?:[\(\[]\s*(?:(\d{1,2})\s*[xX×]|[xX×]\s*(\d{1,2})|(bis))\s*[\)\]]|(\d{1,2})\s*[xX×])\s*[.!]?\s*$/i;

  function nfc(s) {
    return (typeof s.normalize === 'function') ? s.normalize('NFC') : s;
  }

  /**
   * Normaliza uma letra colada: Unicode NFC, quebras de linha, espaços,
   * caracteres invisíveis e linhas em branco repetidas. Mantém aspas
   * tipográficas, travessões e a pontuação original.
   * @param {*} s
   * @return {string}
   */
  function texto(s) {
    if (s === null || s === undefined) return '';
    var t = nfc(String(s))
      .replace(/\r\n?/g, '\n')
      .replace(RE_QUEBRAS_ESPECIAIS, '\n')
      .replace(RE_INVISIVEIS, '')
      .replace(RE_ESPACOS_ESPECIAIS, ' ');
    var saida = [];
    var ultimaEmBranco = true; // descarta linhas em branco iniciais
    t.split('\n').forEach(function (linha) {
      var l = linha.replace(/ {2,}/g, ' ').trim();
      if (l === '') {
        if (!ultimaEmBranco) saida.push('');
        ultimaEmBranco = true;
      } else {
        saida.push(l);
        ultimaEmBranco = false;
      }
    });
    while (saida.length && saida[saida.length - 1] === '') saida.pop();
    return saida.join('\n');
  }

  /**
   * Chave de comparação: minúsculas, sem acentos nem pontuação, espaços únicos.
   * "Só quero ver Você!" → "so quero ver voce"; "1ª Leitura" → "1a leitura".
   * @param {*} s
   * @return {string}
   */
  function chave(s) {
    if (s === null || s === undefined) return '';
    var t = String(s);
    if (typeof t.normalize === 'function') t = t.normalize('NFKD');
    return t
      .replace(RE_DIACRITICOS, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /** Divide em linhas já normalizadas (sem linhas vazias). */
  function linhas(s) {
    return texto(s).split('\n').filter(function (l) { return l !== ''; });
  }

  /**
   * Hash não criptográfico, determinístico (cyrb53), em hexadecimal.
   */
  function cyrb53(str, semente) {
    var h1 = 0xdeadbeef ^ semente;
    var h2 = 0x41c6ce57 ^ semente;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    var n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    var hex = n.toString(16);
    while (hex.length < 14) hex = '0' + hex;
    return hex;
  }

  /**
   * Hash da letra para detectar a mesma letra com outro título.
   * Ignora acentuação, pontuação, maiúsculas, espaços e divisões em slides.
   * @param {string} letra
   * @return {string} 28 caracteres hexadecimais
   */
  function hashLetra(letra) {
    var base = chave(String(letra || '').replace(/^\s*---\s*$/gm, ' '));
    return cyrb53(base, 0) + cyrb53(base, 7919);
  }

  /** Distância de edição (Levenshtein), usada no aviso de títulos parecidos. */
  function distancia(a, b) {
    a = String(a || '');
    b = String(b || '');
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var anterior = [];
    var atual = [];
    var j;
    for (j = 0; j <= b.length; j++) anterior[j] = j;
    for (var i = 1; i <= a.length; i++) {
      atual = [i];
      for (j = 1; j <= b.length; j++) {
        var custo = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + custo);
      }
      anterior = atual;
    }
    return anterior[b.length];
  }

  /**
   * Se a linha inteira é um marcador de repetição, devolve o número de vezes.
   * "(2x)" → 2; "bis" → 2; "Senhor" → 0.
   */
  function marcadorLinha(linha) {
    var m = RE_MARCADOR_LINHA.exec(String(linha || ''));
    if (!m) return 0;
    if (m[3]) return 2;
    return parseInt(m[1] || m[2], 10) || 0;
  }

  /**
   * Marcador no fim do verso. Devolve { texto, vezes } com o texto sem o marcador,
   * ou vezes = 0 quando não há marcador.
   */
  function marcadorFim(linha) {
    var s = String(linha || '');
    var m = RE_MARCADOR_FIM.exec(s);
    if (!m) return { texto: s, vezes: 0 };
    var vezes = m[3] ? 2 : parseInt(m[1] || m[2] || m[4], 10) || 0;
    return { texto: s.slice(0, m.index).trim(), vezes: vezes };
  }

  return {
    texto: texto,
    chave: chave,
    linhas: linhas,
    hashLetra: hashLetra,
    distancia: distancia,
    marcadorLinha: marcadorLinha,
    marcadorFim: marcadorFim
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Normalizador;
