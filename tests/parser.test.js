'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Parser = require('../apps-script/letras/Parser.js');

const fixture = (nome) => fs.readFileSync(path.join(__dirname, 'fixtures', nome), 'utf8');

test('estrofes separadas por linha em branco', () => {
  const r = Parser.analisar(fixture('curta.txt'));
  assert.equal(r.estrofes.length, 2);
  assert.equal(r.estrofes[0].linhas.length, 4);
  assert.equal(r.estrofes[0].tipo, 'estrofe');
  assert.equal(r.semEstrutura, false);
});

test('rótulos explícitos viram tipo e não aparecem no texto', () => {
  const r = Parser.analisar(fixture('rotulos.txt'));
  const tipos = r.estrofes.map((e) => e.tipo);
  assert.deepEqual(tipos, ['intro', 'estrofe', 'refrao', 'estrofe', 'refrao', 'ponte']);
  const textos = r.estrofes.map((e) => e.linhas.join(' ')).join(' ');
  assert.doesNotMatch(textos, /Refrão|\[|Ponte:|Intro/);
});

test('rótulo sozinho repete a última estrofe daquele tipo', () => {
  const r = Parser.analisar(fixture('rotulos.txt'));
  assert.deepEqual(r.estrofes[4].linhas, ['Aleluia, aleluia', 'Cantamos ao Rei']);
  assert.equal(r.estrofes[4].repetida, true);
});

test('rótulo inline com dois-pontos ou colchetes', () => {
  assert.deepEqual(Parser.lerRotulo('Refrão: Santo, santo'), { tipo: 'refrao', rotulo: 'Refrão', resto: 'Santo, santo' });
  assert.deepEqual(Parser.lerRotulo('[Pré-refrão]'), { tipo: 'pre_refrao', rotulo: 'Pré-refrão', resto: '' });
  assert.equal(Parser.lerRotulo('Coro de anjos a cantar'), null, 'texto comum não é rótulo');
  assert.equal(Parser.lerRotulo('(2x)'), null, 'marcador não é rótulo');
});

test('refrão sem rótulo detectado pela repetição', () => {
  const letra = 'Verso A\nVerso B\n\nGlória, glória\nAo Senhor\n\nVerso C\nVerso D\n\nGlória, glória\nAo Senhor';
  const r = Parser.analisar(letra);
  assert.deepEqual(r.estrofes.map((e) => e.tipo), ['estrofe', 'refrao', 'estrofe', 'refrao']);
  assert.deepEqual(r.estrofes.map((e) => e.repetida), [false, false, false, true]);
  assert.equal(r.estrofes.length, 4, 'o refrão continua repetido na ordem original');
});

test('marcadores mantidos por padrão', () => {
  const r = Parser.analisar('Aleluia\nAmém\n(2x)');
  assert.deepEqual(r.estrofes[0].linhas, ['Aleluia', 'Amém', '(2x)']);
});

test('marcadores expandidos quando manterMarcadores = false', () => {
  const r = Parser.analisar('Aleluia\nAmém\n(2x)\n\nSanto (3x)\nFim', { manterMarcadores: false });
  assert.equal(r.estrofes.length, 3);
  assert.deepEqual(r.estrofes[0].linhas, ['Aleluia', 'Amém']);
  assert.deepEqual(r.estrofes[1].linhas, ['Aleluia', 'Amém']);
  assert.deepEqual(r.estrofes[2].linhas, ['Santo', 'Santo', 'Santo', 'Fim']);
});

test('texto sem linhas em branco é marcado como sem estrutura', () => {
  const r = Parser.analisar(fixture('sem_estrutura.txt'));
  assert.equal(r.semEstrutura, true);
  assert.equal(r.estrofes.length, 1);
  assert.ok(r.avisos.length > 0);
});

test('letra vazia', () => {
  const r = Parser.analisar('   ');
  assert.equal(r.estrofes.length, 0);
  assert.ok(r.avisos.length > 0);
});
