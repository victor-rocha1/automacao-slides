'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Divisor = require('../apps-script/letras/Divisor.js');
const Metricas = require('../apps-script/letras/Metricas.js');

const fixture = (nome) => fs.readFileSync(path.join(__dirname, 'fixtures', nome), 'utf8');

// Geometrias reais medidas (seções 2.4 e 2.6 do estudo).
const LOUVOR = { fonte: 'Verdana', tamanhoPadrao: 80, tamanhoMinimo: 68, maxLinhas: 4,
  larguraCaixaPt: 1084.3, alturaCaixaPt: 491.8, margem: 0.08 };
const MISSA = { fonte: 'Verdana', tamanhoPadrao: 70, tamanhoMinimo: 60, maxLinhas: 4, maxLinhasProsa: 6,
  larguraCaixaPt: 1204.6, alturaCaixaPt: 563.0, margem: 0.08 };
// Caixa larga: cada verso curto ocupa 1 linha visual, isolando a lógica de divisão.
const LARGA = Object.assign({}, LOUVOR, { larguraCaixaPt: 4000 });

function linhasDigitadas(slides) {
  return slides.map((s) => s.texto.split('\n').length);
}

function verificarRestricoes(slides, perfil) {
  const p = Divisor.perfilCompleto(perfil);
  slides.forEach((s, i) => {
    assert.ok(s.tamanho >= p.tamanhoMinimo, `slide ${i + 1}: ${s.tamanho} pt abaixo do mínimo`);
    assert.ok(s.tamanho <= p.tamanhoPadrao, `slide ${i + 1}: acima do padrão`);
    if (!s.alerta) {
      const cap = Metricas.capacidadeLinhas(p, s.tamanho, p.maxLinhas);
      assert.ok(s.linhasVisuais <= cap, `slide ${i + 1}: ${s.linhasVisuais} linhas > ${cap}`);
    }
  });
}

test('música curta: 2 estrofes de 4 versos → 2 slides no tamanho padrão', () => {
  const r = Divisor.dividir(fixture('curta.txt'), LARGA);
  assert.equal(r.slides.length, 2);
  assert.deepEqual(r.slides.map((s) => s.tamanho), [80, 80]);
  assert.deepEqual(linhasDigitadas(r.slides), [4, 4]);
});

test('estrofes desiguais (2, 7, 3): a de 7 vira 4 + 3, nunca 6 + 1', () => {
  const r = Divisor.dividir(fixture('desiguais.txt'), LARGA);
  assert.deepEqual(linhasDigitadas(r.slides), [2, 4, 3, 3]);
});

test('sem estrutura: divisão só pela capacidade, com aviso', () => {
  const r = Divisor.dividir(fixture('sem_estrutura.txt'), LARGA);
  assert.equal(r.semEstrutura, true);
  assert.deepEqual(linhasDigitadas(r.slides), [4, 4]);
  assert.ok(r.avisos.length > 0);
});

test('rótulos: removidos do texto e usados como tipo dos slides', () => {
  const r = Divisor.dividir(fixture('rotulos.txt'), LARGA);
  assert.deepEqual(r.slides.map((s) => s.tipo), ['intro', 'estrofe', 'refrao', 'estrofe', 'refrao', 'ponte']);
  assert.ok(r.slides.every((s) => !/Refrão|Ponte:|\[/.test(s.texto)));
});

test('verso muito extenso: quebra em vírgula ou conjunção perto do meio', () => {
  const verso = 'Tu és o Deus que me criou, que me sustenta e que me guarda todo o dia';
  const partes = Divisor.quebrarVerso(verso, LOUVOR, 80);
  assert.ok(partes.length >= 2);
  assert.equal(partes.join(' '), verso);
  const larg = Metricas.larguraUtil(Divisor.perfilCompleto(LOUVOR));
  partes.forEach((p) => {
    assert.ok(Metricas.linhasVisuais(p, { fonte: 'Verdana', tamanho: 80, larguraPt: larg }) <= 2);
  });
  // O primeiro corte é na vírgula; cada metade que ainda passa de 1 linha é quebrada de novo.
  const prefixos = partes.map((_, i) => partes.slice(0, i + 1).join(' '));
  assert.ok(prefixos.includes('Tu és o Deus que me criou,'), 'primeiro corte na vírgula mais próxima do meio');
});

test('verso extenso numa caixa larga: um único corte, na vírgula', () => {
  const verso = 'Tu és o Deus que me criou, que me sustenta e que me guarda todo o dia';
  const larga = Object.assign({}, LOUVOR, { larguraCaixaPt: 2200 });
  assert.deepEqual(Divisor.quebrarVerso(verso, larga, 80),
    ['Tu és o Deus que me criou,', 'que me sustenta e que me guarda todo o dia']);
});

test('verso curto não é quebrado', () => {
  assert.deepEqual(Divisor.quebrarVerso('Aleluia', LOUVOR, 80), ['Aleluia']);
});

test('nenhum slide acima da capacidade nem abaixo do tamanho mínimo (geometria real)', () => {
  ['curta.txt', 'rotulos.txt', 'sem_estrutura.txt', 'desiguais.txt'].forEach((f) => {
    verificarRestricoes(Divisor.dividir(fixture(f), LOUVOR).slides, LOUVOR);
    verificarRestricoes(Divisor.dividir(fixture(f), MISSA).slides, MISSA);
  });
});

test('reduz a fonte só para evitar linha órfã, e nunca abaixo do mínimo', () => {
  // Procura uma largura em que o verso longo ocupa 4 linhas a 80 pt e cabe em 3
  // num tamanho >= 68 pt. Com "Fim" (1 linha), dividir criaria um slide órfão.
  const verso = 'Aaaa bbbb cccc dddd ffff gggg hhhh iiii jjjj kkkk llll';
  const base = Object.assign({}, LOUVOR, { quebrarVersosLongos: false });
  let perfil = null;
  for (let w = 300; w <= 2000 && !perfil; w += 5) {
    const p = Divisor.perfilCompleto(Object.assign({}, base, { larguraCaixaPt: w }));
    const larg = Metricas.larguraUtil(p);
    const a80 = Metricas.linhasVisuais(verso, { fonte: 'Verdana', tamanho: 80, larguraPt: larg });
    const a68 = Metricas.linhasVisuais(verso, { fonte: 'Verdana', tamanho: 68, larguraPt: larg });
    if (a80 === 4 && a68 <= 3) perfil = p;
  }
  assert.ok(perfil, 'largura de teste encontrada');
  const slides = Divisor.ajustarBlocos([verso + '\nFim'], perfil);
  assert.equal(slides.length, 1);
  assert.ok(slides[0].tamanho < 80 && slides[0].tamanho >= 68, `tamanho ${slides[0].tamanho}`);
});

test('sem órfã em jogo: gera slides adicionais em vez de reduzir a fonte', () => {
  const bloco = ['Primeiro verso aqui', 'Segundo verso aqui', 'Terceiro verso aqui',
    'Quarto verso aqui', 'Quinto verso aqui', 'Sexto verso aqui'].join('\n');
  const slides = Divisor.ajustarBlocos([bloco], LARGA);
  assert.equal(slides.length, 2);
  assert.ok(slides.every((s) => s.tamanho === 80));
});

test('texto impossível de caber: tamanho mínimo e alerta', () => {
  const gigante = 'Pneumoultramicroscopicossilicovulcanoconiose'.repeat(3);
  const slides = Divisor.ajustarBlocos([gigante], LOUVOR);
  assert.equal(slides.length, 1);
  assert.equal(slides[0].tamanho, 68);
  assert.ok(slides[0].alerta);
});

test('ajustarBlocos: blocos que cabem ficam idênticos', () => {
  const blocos = ['Aleluia\nAmém', 'Santo\n(2x)'];
  const slides = Divisor.ajustarBlocos(blocos, LOUVOR);
  assert.deepEqual(slides.map((s) => s.texto), blocos);
  assert.deepEqual(slides.map((s) => s.origem), [0, 1]);
});

test('nunca separa um marcador "(2x)" do verso anterior', () => {
  const bloco = 'Linha um\nLinha dois\nLinha três\nLinha quatro\n(2x)';
  const slides = Divisor.ajustarBlocos([bloco], LARGA);
  slides.forEach((s) => assert.notEqual(s.texto.trim(), '(2x)'));
  assert.ok(slides[slides.length - 1].texto.endsWith('(2x)'));
});

test('prosa (Oração Especial): parágrafo longo dividido em frases; linhas curtas reunidas', () => {
  const slides = Divisor.dividirProsa(fixture('oracao.txt'), MISSA);
  assert.ok(slides.length >= 2);
  verificarRestricoes(slides, Object.assign({}, MISSA, { maxLinhas: 6 }));
  assert.equal(slides[slides.length - 1].texto, 'Pai Nosso...\nAve Maria...\nGlória ao Pai');
  const juntado = slides.slice(0, -1).map((s) => s.texto).join(' ');
  assert.equal(juntado, fixture('oracao.txt').split('\n')[0].trim());
});

test('serializar / desserializar (coluna slides)', () => {
  const blocos = ['Verso 1\nVerso 2', 'Refrão A\nRefrão B'];
  const s = Divisor.serializar(blocos);
  assert.equal(s, 'Verso 1\nVerso 2\n---\nRefrão A\nRefrão B');
  assert.deepEqual(Divisor.desserializar(s), blocos);
  assert.deepEqual(Divisor.desserializar('A\r\n --- \r\nB\n---\n\n---\nC'), ['A', 'B', 'C']);
  assert.deepEqual(Divisor.desserializar(''), []);
});

test('medirBlocos: informa se cabe e o tamanho sugerido', () => {
  const r = Divisor.medirBlocos(['Aleluia', 'a\nb\nc\nd\ne\nf'], LARGA);
  assert.equal(r[0].cabe, true);
  assert.equal(r[0].tamanho, 80);
  assert.equal(r[1].cabe, false);
  assert.ok(r[1].alerta);
});
