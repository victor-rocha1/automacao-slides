'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Normalizador = require('../apps-script/letras/Normalizador.js');

test('texto: NFC, quebras \\r\\n, espaços e linhas em branco repetidas', () => {
  const entrada = '﻿  Ó, Mãe  \r\n\r\n\r\n\tminh’alma canta  \r\n\r\n';
  const saida = Normalizador.texto(entrada);
  assert.equal(saida, 'Ó, Mãe\n\nminh’alma canta');
  assert.equal(saida, saida.normalize('NFC'));
});

test('texto: preserva aspas tipográficas, travessões e "Ê, ê"', () => {
  const s = '“Yeshua – José”\nÊ, ê, ê';
  assert.equal(Normalizador.texto(s), s);
});

test('texto: entrada vazia ou nula', () => {
  assert.equal(Normalizador.texto(null), '');
  assert.equal(Normalizador.texto('   \n\n  '), '');
});

test('chave: sem acentos, pontuação e maiúsculas', () => {
  assert.equal(Normalizador.chave('Só quero ver Você!'), 'so quero ver voce');
  assert.equal(Normalizador.chave('Yeshua - José Jr'), 'yeshua jose jr');
  assert.equal(Normalizador.chave('1ª Leitura'), '1a leitura');
  assert.equal(Normalizador.chave('Coração de Mãe'), 'coracao de mae');
});

test('chave: texto decomposto (NFD) gera a mesma chave do composto (NFC)', () => {
  const nfd = 'Coração'; // ç e ã decompostos
  assert.equal(Normalizador.chave(nfd), Normalizador.chave('Coração'));
});

test('hashLetra: igual para NFD/NFC, pontuação, espaços e divisões em slides', () => {
  const a = 'Vem, Senhor!\nEncher a casa\n---\nCom a luz';
  const b = 'vem senhor   encher a  casa\n\ncom a LUZ';
  const c = 'Vem, Senhor!\nEncher a casa\nCom a luz'.normalize('NFD');
  assert.equal(Normalizador.hashLetra(a), Normalizador.hashLetra(b));
  assert.equal(Normalizador.hashLetra(a), Normalizador.hashLetra(c));
  assert.match(Normalizador.hashLetra(a), /^[0-9a-f]{28}$/);
  assert.notEqual(Normalizador.hashLetra(a), Normalizador.hashLetra('Outra letra'));
});

test('distancia: Levenshtein', () => {
  assert.equal(Normalizador.distancia('yeshua jose', 'yeshua jose'), 0);
  assert.equal(Normalizador.distancia('so quero ver voce', 'so quero ver vc'), 2);
  assert.equal(Normalizador.distancia('', 'abc'), 3);
});

test('marcadores de repetição', () => {
  assert.equal(Normalizador.marcadorLinha('(2x)'), 2);
  assert.equal(Normalizador.marcadorLinha('x3'), 3);
  assert.equal(Normalizador.marcadorLinha('Bis'), 2);
  assert.equal(Normalizador.marcadorLinha('(8X)'), 8);
  assert.equal(Normalizador.marcadorLinha('Senhor'), 0);
  assert.deepEqual(Normalizador.marcadorFim('Sabe o valor do colo de mãe (2x)'),
    { texto: 'Sabe o valor do colo de mãe', vezes: 2 });
  assert.deepEqual(Normalizador.marcadorFim('Aleluia (bis)'), { texto: 'Aleluia', vezes: 2 });
  assert.equal(Normalizador.marcadorFim('Sem marcador').vezes, 0);
});
