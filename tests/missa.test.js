'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GeradorMissa = require('../apps-script/missa/GeradorMissa.js');
const MODELO = require('./fixtures/modelo_missa.json');

const PERFIL = { fonte: 'Verdana', tamanhoPadrao: 70, tamanhoMinimo: 60, maxLinhas: 4, maxLinhasProsa: 6,
  margem: 0.08, larguraCaixaPt: 1204.6, alturaCaixaPt: 563 };

const clonar = (x) => JSON.parse(JSON.stringify(x));
const analise = GeradorMissa.analisarEstrutura(MODELO);
const variaveis = analise.momentos.filter((m) => !['aviso', 'indice_oracoes'].includes(m.chave));
const idDoSlide = (n) => MODELO.slides[n - 1].objectId; // n = número do slide (1-based)

const MUSICAS = {
  m1: { titulo: 'Canto A', blocos: ['Verso um\nVerso dois', 'Refrão\n(2x)'] },
  m2: { titulo: 'Canto B', blocos: ['Linha única'] },
  m3: { titulo: 'Canto C', blocos: ['Primeira\nSegunda\nTerceira'] }
};

function pedidoCompleto(extra) {
  return { momentos: Object.assign({
    entrada: { musicaIds: ['m1'] },
    ato_penitencial: { musicaIds: ['m2'] },
    primeira_leitura: { texto: 'Gênesis 12,1-4' },
    salmo: { numero: '33', refrao: 'Sobre nós venha, Senhor, a vossa graça!' },
    segunda_leitura: { texto: '' },
    aclamacao: { texto: 'Louvor a vós, ó Cristo' },
    evangelho: { texto: 'Mateus 17,1-9' },
    preces: { texto: 'Transfigurai-nos, Senhor' },
    santo: { musicaIds: ['m3'] },
    cordeiro: { musicaIds: ['m2'] },
    comunhao: { musicaIds: ['m1', 'm3'] },
    oracao_especial: { titulo: '', texto: '' },
    final: { musicaIds: ['m1'] }
  }, extra || {}) };
}

test('estrutura: 204 slides, parte fixa a partir do slide 55', () => {
  assert.equal(analise.slides.length, 204);
  assert.equal(analise.inicioFixo, 54);
  assert.equal(analise.fixosIds.length, 150);
  assert.equal(analise.primeiroId, idDoSlide(1));
  assert.deepEqual(analise.avisos, []);
});

test('estrutura: momentos na ordem do modelo, com a quantidade de slides de cada um', () => {
  assert.deepEqual(variaveis.map((m) => [m.chave, m.slideIds.length]), [
    ['entrada', 5], ['ato_penitencial', 3], ['primeira_leitura', 1], ['salmo', 1], ['segunda_leitura', 1],
    ['aclamacao', 1], ['evangelho', 1], ['preces', 1], ['santo', 3], ['cordeiro', 2], ['comunhao', 4],
    ['oracao_especial', 6], ['final', 10]
  ]);
  const oracao = variaveis.find((m) => m.chave === 'oracao_especial');
  assert.equal(oracao.titulo, 'Oração por Juiz de Fora', 'identificada pela posição, com título livre');
  assert.equal(oracao.slideIds[0], idDoSlide(37));
});

test('estrutura: aviso, índices, separador de retorno e parte fixa protegidos', () => {
  const p = analise.protegidos;
  assert.ok(p[idDoSlide(1)], 'aviso');
  [24, 25, 26, 27].forEach((n) => assert.ok(p[idDoSlide(n)], 'índice ' + n));
  assert.ok(p[idDoSlide(28)], 'separador de retorno (destino dos "Voltar")');
  for (let n = 55; n <= 204; n++) assert.ok(p[idDoSlide(n)], 'parte fixa ' + n);
  variaveis.forEach((m) => m.slideIds.forEach((id) => assert.ok(!p[id], 'variável não protegido: ' + id)));
});

test('links: índices apontam para as 14 orações e todos os "Voltar" para o slide 28', () => {
  const indices = analise.links.filter((l) => [24, 25, 26, 27].map(idDoSlide).includes(l.slideId));
  assert.equal(indices.length, 14);
  const alvos = indices.map((l) => MODELO.slides.findIndex((s) => s.objectId === l.alvo) + 1);
  assert.deepEqual(alvos, [55, 68, 79, 90, 103, 113, 125, 136, 149, 162, 171, 181, 189, 196]);
  const voltar = analise.links.filter((l) => l.rotulo === 'Voltar');
  assert.equal(voltar.length, 14);
  voltar.forEach((l) => assert.equal(l.alvo, idDoSlide(28)));
});

test('formulário: momentos na ordem do modelo, com Glória e Ofertório inseríveis', () => {
  const campos = GeradorMissa.formulario(analise);
  assert.deepEqual(campos.map((c) => c.chave), ['entrada', 'ato_penitencial', 'gloria', 'primeira_leitura', 'salmo',
    'segunda_leitura', 'aclamacao', 'evangelho', 'preces', 'ofertorio', 'santo', 'cordeiro', 'comunhao',
    'oracao_especial', 'final']);
  const gloria = campos.find((c) => c.chave === 'gloria');
  assert.equal(gloria.noModelo, false);
  assert.equal(campos.find((c) => c.chave === 'comunhao').multiplo, true);
  assert.equal(campos.find((c) => c.chave === 'primeira_leitura').exemplo !== undefined, true);
});

test('validação: obrigatórios ausentes geram mensagens claras', () => {
  const erros = GeradorMissa.validarPedido({ momentos: {} }, analise);
  assert.ok(erros.some((e) => e.includes('Santo')));
  assert.ok(erros.some((e) => e.includes('Salmo')));
  assert.ok(!erros.some((e) => e.includes('Glória')), 'Glória é opcional');
  assert.ok(!erros.some((e) => e.includes('2ª Leitura')), '2ª Leitura é opcional');
  assert.deepEqual(GeradorMissa.validarPedido(pedidoCompleto(), analise), []);
});

test('plano: cantos substituídos, textos trocados, opcionais vazios removidos', () => {
  const { tarefas } = GeradorMissa.planejar(pedidoCompleto(), analise, MUSICAS, PERFIL);
  const porChave = Object.fromEntries(tarefas.map((t) => [t.chave, t]));
  assert.equal(porChave.entrada.tipo, 'substituir');
  assert.equal(porChave.entrada.moldeId, idDoSlide(2));
  assert.equal(porChave.entrada.slideIds.length, 5);
  assert.deepEqual(porChave.comunhao.blocos.map((b) => b.texto),
    ['Verso um\nVerso dois', 'Refrão\n(2x)', 'Primeira\nSegunda\nTerceira'], 'Comunhão com 2 cantos em sequência');
  assert.equal(porChave.salmo.tipo, 'texto');
  assert.equal(porChave.salmo.texto, 'Salmo 33\nSobre nós venha, Senhor, a vossa graça!');
  assert.equal(porChave.segunda_leitura.tipo, 'remover');
  assert.deepEqual(porChave.segunda_leitura.slideIds, [idDoSlide(14)], 'só o slide, sem separador');
  assert.equal(porChave.oracao_especial.tipo, 'remover');
  assert.deepEqual(porChave.oracao_especial.slideIds,
    [37, 38, 39, 40, 41, 42, 43].map(idDoSlide), 'bloco inteiro + o separador seguinte');
  assert.ok(tarefas.every((t) => t.blocos === undefined || t.blocos.every((b) => b.tamanho >= 60 && b.tamanho <= 70)));
});

test('plano: Glória e Ofertório inseridos depois dos separadores corretos, antes das demais tarefas', () => {
  const { tarefas } = GeradorMissa.planejar(pedidoCompleto({
    gloria: { musicaIds: ['m3'] }, ofertorio: { musicaIds: ['m2'] }
  }), analise, MUSICAS, PERFIL);
  assert.deepEqual(tarefas.slice(0, 2).map((t) => [t.tipo, t.chave]), [['inserir', 'gloria'], ['inserir', 'ofertorio']]);
  assert.equal(tarefas[0].ancoraId, idDoSlide(11), 'separador depois do Ato Penitencial');
  assert.equal(tarefas[0].moldeId, idDoSlide(8), 'molde: 1º slide do Ato Penitencial');
  assert.equal(tarefas[0].novoTitulo, 'Glória');
  assert.equal(tarefas[1].ancoraId, idDoSlide(19), 'separador depois das Preces');
  assert.equal(tarefas[1].moldeId, idDoSlide(20), 'molde: 1º slide do Santo');
});

test('plano: Oração Especial dividida por parágrafos, com título novo', () => {
  const texto = 'Senhor, olhai por nossa cidade e por todas as famílias que nela vivem, especialmente as que sofrem. ' +
    'Dai-lhes coragem, esperança e a certeza do vosso amor.\nPai Nosso...\nAve Maria...';
  const { tarefas } = GeradorMissa.planejar(pedidoCompleto({ oracao_especial: { titulo: 'Oração pela Cidade', texto } }),
    analise, MUSICAS, PERFIL);
  const t = tarefas.find((x) => x.chave === 'oracao_especial');
  assert.equal(t.tipo, 'substituir');
  assert.equal(t.novoTitulo, 'Oração pela Cidade');
  assert.ok(t.blocos.length >= 2);
  assert.equal(t.blocos[t.blocos.length - 1].texto, 'Pai Nosso...\nAve Maria...');
});

test('plano: nenhuma tarefa apaga slide protegido', () => {
  const { tarefas } = GeradorMissa.planejar(pedidoCompleto({ gloria: { musicaIds: ['m1'] } }), analise, MUSICAS, PERFIL);
  tarefas.forEach((t) => (t.slideIds || []).concat(t.extras || []).forEach((id) => {
    assert.ok(!analise.protegidos[id], `${t.chave} tocaria ${id}`);
  }));
});

test('plano: música inexistente gera erro', () => {
  assert.throws(() => GeradorMissa.planejar(pedidoCompleto({ santo: { musicaIds: ['nao_existe'] } }),
    analise, MUSICAS, PERFIL), /não encontrada/);
});

function retrato() {
  return { primeiroId: analise.primeiroId, fixosIds: analise.fixosIds,
    protegidosIds: Object.keys(analise.protegidos), links: analise.links };
}

test('verificação: geração simulada (slides variáveis trocados) mantém todos os links válidos', () => {
  const gerado = clonar(MODELO);
  const remover = new Set([2, 3, 4, 5, 6, 14, 37, 38, 39, 40, 41, 42, 43].map(idDoSlide));
  gerado.slides = gerado.slides.filter((s) => !remover.has(s.objectId));
  const novo = clonar(MODELO.slides[1]);
  novo.objectId = 'novo1';
  novo.pageElements.forEach((e, i) => { e.objectId = 'novo1_e' + i; });
  gerado.slides.splice(1, 0, novo);
  const v = GeradorMissa.verificar(gerado, retrato());
  assert.deepEqual(v.problemas, []);
  assert.equal(v.reparos.length, 0);
  assert.equal(v.linksVerificados, analise.links.length);
});

test('verificação: link por índice que mudou de destino é reapontado pelo ID do slide', () => {
  // Modelo em que o "Voltar" da Oração I usa slideIndex (27 = slide 28).
  const modelo = clonar(MODELO);
  const voltar = modelo.slides[65].pageElements.find((e) => (e.shape.text?.textElements || [])
    .some((t) => t.textRun?.content === 'Voltar'));
  const run = voltar.shape.text.textElements.find((t) => t.textRun?.content === 'Voltar');
  run.textRun.style.link = { slideIndex: 27 };
  const a = GeradorMissa.analisarEstrutura(modelo);
  const l = a.links.find((x) => x.elementId === voltar.objectId);
  assert.equal(l.modo, 'slideIndex');
  assert.equal(l.alvo, idDoSlide(28));

  // Depois da geração: 4 slides a menos antes do slide 28 → o índice 27 aponta para outro slide.
  const gerado = clonar(modelo);
  const remover = new Set([3, 4, 5, 6].map(idDoSlide));
  gerado.slides = gerado.slides.filter((s) => !remover.has(s.objectId));
  const v = GeradorMissa.verificar(gerado, { primeiroId: a.primeiroId, fixosIds: a.fixosIds,
    protegidosIds: Object.keys(a.protegidos), links: a.links });
  assert.equal(v.linksReparados, 1);
  assert.deepEqual(v.reparos[0].updateTextStyle.style.link, { pageObjectId: idDoSlide(28) });
  assert.equal(v.reparos[0].updateTextStyle.objectId, voltar.objectId);
});

test('verificação: detecta slide protegido removido e parte fixa alterada', () => {
  const gerado = clonar(MODELO);
  gerado.slides = gerado.slides.filter((s) => s.objectId !== idDoSlide(28) && s.objectId !== idDoSlide(100));
  const v = GeradorMissa.verificar(gerado, retrato());
  assert.ok(v.problemas.some((p) => p.includes('protegido')));
  assert.ok(v.problemas.some((p) => p.includes('Orações Eucarísticas')));
  assert.ok(v.problemas.some((p) => p.includes('slide removido')));
});
