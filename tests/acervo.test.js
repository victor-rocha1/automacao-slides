'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ACERVO = require('../apps-script/migracao/AcervoHistorico.js');
const Divisor = require('../apps-script/letras/Divisor.js');
const Normalizador = require('../apps-script/letras/Normalizador.js');
const Metricas = require('../apps-script/letras/Metricas.js');

const LOUVOR = { fonte: 'Verdana', tamanhoPadrao: 80, tamanhoMinimo: 68, maxLinhas: 4,
  larguraCaixaPt: 1084.3, alturaCaixaPt: 491.8, margem: 0.08 };

test('acervo histórico: 25 músicas e 251 slides de letra', () => {
  assert.equal(ACERVO.musicas.length, 25);
  assert.equal(ACERVO.totalSlides, 251);
  assert.equal(ACERVO.musicas.reduce((s, m) => s + m.slides.length, 0), 251);
});

test('categorias do CSV: 3 Marianas, 9 Animadas, 13 de Oração', () => {
  const cont = {};
  ACERVO.musicas.forEach((m) => { cont[m.categoria] = (cont[m.categoria] || 0) + 1; });
  assert.deepEqual(cont, { 'Mariana': 3, 'Animada': 9, 'Oração': 13 });
});

test('títulos normalizados sem colisão; textos em NFC e sem blocos vazios', () => {
  const chaves = new Set(ACERVO.musicas.map((m) => Normalizador.chave(m.titulo) + '|' + Normalizador.chave(m.artista)));
  assert.equal(chaves.size, 25);
  ACERVO.musicas.forEach((m) => {
    m.slides.forEach((s) => {
      assert.ok(s.trim().length > 0);
      assert.equal(s, s.normalize('NFC'));
    });
  });
});

test('nenhum slide de letra órfão: cada slide de origem pertence a uma única música', () => {
  const vistos = new Set();
  ACERVO.musicas.forEach((m) => m.slidesOrigem.forEach((n) => {
    assert.ok(!vistos.has(n), `slide ${n} repetido`);
    vistos.add(n);
  }));
  assert.equal(vistos.size, 251);
});

test('serialização da coluna slides preserva a divisão manual 1:1', () => {
  ACERVO.musicas.forEach((m) => {
    assert.deepEqual(Divisor.desserializar(Divisor.serializar(m.slides)), m.slides.map(Normalizador.texto));
  });
});

test('regressão: ajuste do acervo para o modelo de Louvor respeita as restrições', () => {
  const p = Divisor.perfilCompleto(LOUVOR);
  let intactos = 0;
  let total = 0;
  let gerados = 0;
  ACERVO.musicas.forEach((m) => {
    const slides = Divisor.ajustarBlocos(m.slides, LOUVOR);
    gerados += slides.length;
    total += m.slides.length;
    slides.forEach((s) => {
      assert.ok(s.tamanho >= 68);
      if (!s.alerta) assert.ok(s.linhasVisuais <= Metricas.capacidadeLinhas(p, s.tamanho, 4));
    });
    m.slides.forEach((bloco, i) => {
      const daqui = slides.filter((s) => s.origem === i);
      if (daqui.length === 1 && daqui[0].texto === Normalizador.texto(bloco) && daqui[0].tamanho === 80) intactos++;
    });
  });
  // Métrica informativa: quantos slides manuais cabem como estão a 80 pt com no máximo 4 linhas visuais.
  console.log(`[acervo] ${intactos}/${total} slides manuais mantidos intactos a 80 pt; ` +
    `${gerados} slides após o ajuste.`);
});

test('regressão: divisão automática da letra original comparada à divisão manual', () => {
  let identicos = 0;
  let total = 0;
  ACERVO.musicas.forEach((m) => {
    const letra = m.slides.join('\n\n');
    const auto = new Set(Divisor.dividir(letra, Object.assign({}, LOUVOR, { larguraCaixaPt: 4000 }))
      .slides.map((s) => s.texto));
    m.slides.forEach((s) => { total++; if (auto.has(Normalizador.texto(s))) identicos++; });
  });
  const pct = Math.round((identicos / total) * 100);
  console.log(`[acervo] divisão automática (caixa larga) reproduz ${identicos}/${total} slides manuais (${pct}%).`);
  assert.ok(pct >= 80, `esperado ≥ 80 %, obtido ${pct} %`);
});
