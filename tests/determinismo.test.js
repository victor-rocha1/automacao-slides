'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Divisor = require('../apps-script/letras/Divisor.js');
const Parser = require('../apps-script/letras/Parser.js');
const ACERVO = require('../apps-script/migracao/AcervoHistorico.js');

const LOUVOR = { fonte: 'Verdana', tamanhoPadrao: 80, tamanhoMinimo: 68, maxLinhas: 4,
  larguraCaixaPt: 1084.3, alturaCaixaPt: 491.8, margem: 0.08 };
const MISSA = { fonte: 'Verdana', tamanhoPadrao: 70, tamanhoMinimo: 60, maxLinhas: 4,
  larguraCaixaPt: 1204.6, alturaCaixaPt: 563.0, margem: 0.08 };

const fixtures = fs.readdirSync(path.join(__dirname, 'fixtures'))
  .map((f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'));

test('mesma entrada, mesma saída (dividir, parser e prosa)', () => {
  fixtures.forEach((texto) => {
    [LOUVOR, MISSA].forEach((perfil) => {
      assert.deepEqual(Divisor.dividir(texto, perfil), Divisor.dividir(texto, perfil));
      assert.deepEqual(Divisor.dividirProsa(texto, perfil), Divisor.dividirProsa(texto, perfil));
    });
    assert.deepEqual(Parser.analisar(texto), Parser.analisar(texto));
  });
});

test('mesma saída com texto equivalente em NFD, \\r\\n e espaços extras', () => {
  fixtures.forEach((texto) => {
    const variante = texto.normalize('NFD').replace(/\n/g, '\r\n').replace(/ /g, '  ');
    assert.deepEqual(Divisor.dividir(variante, LOUVOR).slides, Divisor.dividir(texto, LOUVOR).slides);
  });
});

test('acervo inteiro: ajuste determinístico para Louvor e Missa', () => {
  ACERVO.musicas.forEach((m) => {
    assert.deepEqual(Divisor.ajustarBlocos(m.slides, LOUVOR), Divisor.ajustarBlocos(m.slides, LOUVOR));
    assert.deepEqual(Divisor.ajustarBlocos(m.slides, MISSA), Divisor.ajustarBlocos(m.slides, MISSA));
  });
});
