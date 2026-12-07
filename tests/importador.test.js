'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Importador = require('../apps-script/migracao/ImportadorLetras.js');
const MAPA = require('../apps-script/migracao/MapaLetras.js');

// Monta um slide no formato da Slides API: cada forma = [texto, tamanho da fonte].
function slide(id, ...formas) {
  return {
    objectId: id,
    pageElements: formas.map(([texto, tamanho]) => ({
      shape: { text: { textElements: [{ textRun: { content: texto + '\n', style: tamanho ? { fontSize: { magnitude: tamanho, unit: 'PT' } } : {} } }] } }
    }))
  };
}
const logo = (id) => ({ objectId: id, pageElements: [{ image: {} }] });
const VT = String.fromCharCode(11);

function apresentacao() {
  return [
    slide('capa', ['@espiritoeemverdade', 12], ['Letras\nde Músicas', 60]),
    slide('i1', ['@colodedeus', 12], ['Colo de Deus\nCanto Um\nCanto Três', 30]),
    slide('i2', ['@espiritoeemverdade', 12], ['Marianas\nCanto Um', 30]),
    slide('i3', ['@espiritoeemverdade', 12], ['Animadas\nCanto Dois (Subtítulo)\nCanto Fantasma', 30]),
    slide('i4', ['@espiritoeemverdade', 12], ['Oração\nCanto Três - Alguém', 30]),
    logo('s1'),
    slide('a1', ['@espiritoeemverdade', 14], ['Primeira linha' + VT + 'segunda linha', 80], ['rodapé', 20]),
    slide('a2', ['Outra estrofe', 80]),
    logo('s2'),
    slide('b1', ['Letra do dois', 80]),
    logo('s3'),
    slide('c1', ['Letra do três', 80]),
    logo('s4'),
    slide('d1', ['Letra repetida', 80])
  ];
}

const mapa = {
  musicas: [
    { ordem: 1, titulo: 'Canto Um', inicio: 7, fim: 8 },
    { ordem: 2, titulo: 'Canto Dois', inicio: 10, fim: 10, observacao: 'Atenção a este.' },
    { ordem: 3, titulo: 'Canto Três', inicio: 12, fim: 12 },
    { ordem: 4, titulo: 'Canto Um', inicio: 14, fim: 14, repetida: true }
  ]
};

test('resumirSlide ignora "@", converte quebra suave e mede a fonte', () => {
  const r = Importador.resumirSlide(apresentacao()[6]);
  assert.equal(Importador.textoPrincipal(r), 'Primeira linha\nsegunda linha');
  assert.equal(r.textos.length, 2);
});

test('logotipo (sem texto) separa as músicas e as faixas batem com o mapa', () => {
  const r = Importador.montar(apresentacao().map(Importador.resumirSlide), mapa);
  assert.equal(r.totalSlides, 14);
  assert.deepEqual(r.musicas.map((m) => [m.titulo, m.inicio, m.fim, m.slides.length]),
    [['Canto Um', 7, 8, 2], ['Canto Dois', 10, 10, 1], ['Canto Três', 12, 12, 1], ['Canto Um', 14, 14, 1]]);
  assert.deepEqual(r.musicas[0].slides, ['Primeira linha\nsegunda linha', 'Outra estrofe']);
});

test('categorias e artista vêm dos índices; repetida não entra; índice sem letra vira aviso', () => {
  const r = Importador.montar(apresentacao().map(Importador.resumirSlide), mapa);
  const [um, dois, tres, rep] = r.musicas;
  assert.equal(um.categoria, 'Mariana');
  assert.equal(um.artista, 'Colo de Deus');
  assert.equal(dois.categoria, 'Animada');           // "Canto Dois (Subtítulo)" no índice
  assert.equal(dois.situacao, 'revisar');             // tem observação do mapa
  assert.equal(tres.categoria, 'Oração');             // "Canto Três - Alguém" no índice
  assert.equal(tres.artista, 'Colo de Deus');
  assert.equal(tres.situacao, 'importar');
  assert.equal(rep.situacao, 'repetida');
  assert.equal(r.aImportar, 3);
  assert.equal(r.repetidas, 1);
  assert.deepEqual(r.porCategoria, { Mariana: 1, Animada: 1, 'Oração': 1 });
  assert.ok(r.avisos.some((a) => a.includes('Canto Fantasma')));
});

test('contagem diferente do mapa: associa pela faixa de slides e avisa', () => {
  const curto = { musicas: mapa.musicas.slice(0, 3) };
  const r = Importador.montar(apresentacao().map(Importador.resumirSlide), curto);
  assert.ok(r.avisos.some((a) => a.includes('faixa de slides')));
  assert.equal(r.musicas[3].titulo, 'Sem título (slides 14–14)');
  assert.equal(r.musicas[2].titulo, 'Canto Três');
});

test('registros: só as não repetidas, com slides serializados e status', () => {
  const r = Importador.montar(apresentacao().map(Importador.resumirSlide), mapa);
  const regs = Importador.registros(r, 'Letras Músicas');
  assert.equal(regs.length, 3);
  assert.equal(regs[0].slides, 'Primeira linha\nsegunda linha\n---\nOutra estrofe');
  assert.equal(regs[0].status, 'ativa');
  assert.equal(regs[1].status, 'revisar');
  assert.match(regs[0].observacoes, /slides 7–8/);
});

test('MAPA_LETRAS: 98 músicas contíguas até o slide 1053, 3 repetidas', () => {
  assert.equal(MAPA.musicas.length, 98);
  let anterior = 7;
  for (const m of MAPA.musicas) {
    assert.equal(m.separador, anterior + 1, m.titulo);
    assert.ok(m.inicio > m.separador && m.fim >= m.inicio, m.titulo);
    anterior = m.fim;
  }
  assert.equal(anterior, 1053);
  assert.deepEqual(MAPA.musicas.filter((m) => m.repetida).map((m) => m.titulo), ['Filho Amado', 'Coração de Mãe', 'Ele Vem']);
});

test('título exato tem prioridade sobre prefixo ("A Alegria" × "A Alegria Está no Coração")', () => {
  const slides = [
    slide('capa', ['Letras', 60]),
    slide('i1', ['Animadas\nA Alegria', 30]),
    slide('i2', ['Oração\nA Alegria Está no Coração', 30]),
    logo('s1'), slide('a', ['x', 80]), logo('s2'), slide('b', ['y', 80])
  ];
  const r = Importador.montar(slides.map(Importador.resumirSlide), { musicas: [
    { titulo: 'A Alegria (Quando a noite fria cair)', inicio: 5, fim: 5 },
    { titulo: 'A Alegria Está no Coração', inicio: 7, fim: 7 }] });
  assert.equal(r.musicas[0].categoria, 'Animada');
  assert.equal(r.musicas[1].categoria, 'Oração');
  assert.deepEqual(r.musicas.map((m) => m.situacao), ['importar', 'importar']);
});
