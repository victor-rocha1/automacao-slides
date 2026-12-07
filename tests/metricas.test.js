'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Metricas = require('../apps-script/letras/Metricas.js');

const LOUVOR = { fonte: 'Verdana', larguraCaixaPt: 1084.3, alturaCaixaPt: 491.8, margem: 0.08 };
const MISSA = { fonte: 'Verdana', larguraCaixaPt: 1204.6, alturaCaixaPt: 563.0, margem: 0.08 };

test('largura de caracteres conhecidos (Verdana e Open Sans)', () => {
  assert.equal(Metricas.larguraCaractere('M', 'Verdana'), 843);
  assert.equal(Metricas.larguraCaractere(' ', 'Verdana'), 352);
  assert.equal(Metricas.larguraCaractere('m', 'Open Sans'), 930);
  assert.ok(Metricas.larguraCaractere('W', 'Verdana') > Metricas.larguraCaractere('i', 'Verdana'));
});

test('acentuadas têm a largura da letra-base', () => {
  assert.equal(Metricas.larguraCaractere('ã', 'Verdana'), Metricas.larguraCaractere('a', 'Verdana'));
  assert.equal(Metricas.larguraCaractere('Ç', 'Open Sans'), Metricas.larguraCaractere('C', 'Open Sans'));
  assert.equal(Metricas.larguraTexto('Mãe', 'Verdana', 80), Metricas.larguraTexto('Mae', 'Verdana', 80));
});

test('fonte desconhecida usa a tabela da Verdana (conservadora)', () => {
  assert.equal(Metricas.fonteConhecida('Comic Sans MS'), false);
  assert.equal(Metricas.larguraTexto('abc', 'Comic Sans MS', 10), Metricas.larguraTexto('abc', 'Verdana', 10));
});

test('largura proporcional ao tamanho', () => {
  const a = Metricas.larguraTexto('Senhor', 'Verdana', 40);
  const b = Metricas.larguraTexto('Senhor', 'Verdana', 80);
  assert.ok(Math.abs(b - 2 * a) < 1e-9);
});

test('quebra de parágrafo por palavras', () => {
  const linhas = Metricas.quebrarParagrafo('um dois tres quatro', 'Verdana', 10, 60);
  assert.ok(linhas.length > 1);
  assert.equal(linhas.join(' '), 'um dois tres quatro');
  linhas.forEach((l) => assert.ok(Metricas.larguraTexto(l, 'Verdana', 10) <= 60 || !l.includes(' ')));
});

test('palavra maior que a linha é quebrada por caractere', () => {
  const linhas = Metricas.quebrarParagrafo('Supercalifragilistico', 'Verdana', 10, 30);
  assert.ok(linhas.length > 1);
  assert.equal(linhas.join(''), 'Supercalifragilistico');
});

test('capacidade de linhas: Louvor 80 pt e Missa 70 pt', () => {
  // Louvor: 491,8 pt de altura → 4 linhas de Verdana 80 pt (1,215 em).
  assert.equal(Metricas.capacidadeLinhas(LOUVOR, 80, 10), 4);
  assert.equal(Metricas.capacidadeLinhas(LOUVOR, 80, 4), 4);
  // Missa: 563 pt → 6 linhas a 70 pt; limitado por maxLinhas.
  assert.equal(Metricas.capacidadeLinhas(MISSA, 70, 10), 6);
  assert.equal(Metricas.capacidadeLinhas(MISSA, 70, 4), 4);
});

test('linhas visuais: verso curto ocupa 1 linha; verso de 71 caracteres ocupa mais de 1', () => {
  const opts = { fonte: 'Verdana', tamanho: 80, larguraPt: Metricas.larguraUtil(LOUVOR) };
  assert.equal(Metricas.linhasVisuais('Eu me consagro a ti', opts), 1);
  const longo = 'Tu és o Deus que me criou, que me sustenta e que me guarda todo o dia';
  assert.equal(longo.length, 69);
  assert.ok(Metricas.linhasVisuais(longo, opts) >= 3);
  assert.equal(Metricas.linhasVisuais('a\nb\nc', opts), 3);
});

test('alturaParaLinhas é o inverso de capacidadeLinhas', () => {
  const M = require('../apps-script/letras/Metricas.js');
  for (const fonte of ['Verdana', 'Open Sans']) {
    for (const tamanho of [60, 70, 80]) {
      for (const n of [1, 2, 4]) {
        const perfil = { fonte, margem: 0.08, alturaCaixaPt: 0 };
        perfil.alturaCaixaPt = M.alturaParaLinhas(perfil, tamanho, n);
        assert.equal(M.capacidadeLinhas(perfil, tamanho, 10), n, fonte + ' ' + tamanho + ' ' + n);
      }
    }
  }
});

test('caixa de 201 pt (modelo atual) só comporta 1 linha em 80 pt; a altura ampliada comporta 4', () => {
  const M = require('../apps-script/letras/Metricas.js');
  const perfil = { fonte: 'Verdana', margem: 0.08, alturaCaixaPt: 201.2 };
  assert.equal(M.capacidadeLinhas(perfil, 80, 4), 1);
  perfil.alturaCaixaPt = M.alturaParaLinhas(perfil, 80, 4);
  assert.equal(M.capacidadeLinhas(perfil, 80, 4), 4);
});
