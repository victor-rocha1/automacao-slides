/**
 * MigrarAcervo — rotina de USO ÚNICO que importa o acervo histórico para a aba "Musicas".
 *
 * Fonte: ACERVO_HISTORICO (migracao/AcervoHistorico.js), gerado por
 * ferramentas/gerar_acervo.py a partir de `letras músicas.pptx` (commit f53ca00)
 * e de src/dados/info_slides.csv. A divisão manual existente é preservada 1:1.
 *
 * SUBSTITUÍDO por ImportadorLetras (lê a versão atual do arquivo de letras no
 * Google Slides). Mantido só como referência e para o editor do Apps Script: a
 * versão de 2024 tem 25 músicas e está desatualizada. É idempotente: músicas já
 * cadastradas (mesmo título + artista, ou mesma letra) são puladas.
 */

/**
 * Ponto de entrada do menu e do editor: migra e mostra o relatório num alerta.
 * @return {{inseridas:number, puladas:Array, musicas:number, slides:number, colisoes:string[], linhas:string[]}}
 */
function migrarAcervo() {
  var relatorio = executarMigracaoAcervo_();
  try {
    SpreadsheetApp.getUi().alert('Migração do acervo histórico', relatorio.linhas.join('\n'),
      SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    // Executado pelo editor ou pelo app web, sem interface da planilha: o relatório fica no log.
  }
  return relatorio;
}

/** Faz a migração e devolve o relatório (usado também pelo app web). */
function executarMigracaoAcervo_() {
  Config.garantirEstrutura();
  var acervo = ACERVO_HISTORICO;

  // 1. Validação da fonte (números medidos no estudo de viabilidade).
  var totalSlides = acervo.musicas.reduce(function (s, m) { return s + m.slides.length; }, 0);
  if (acervo.musicas.length !== 25 || totalSlides !== 251) {
    throw new Error('Acervo inconsistente: ' + acervo.musicas.length + ' músicas e ' + totalSlides +
      ' slides (esperado 25 e 251). Gere de novo com ferramentas/gerar_acervo.py.');
  }
  var chaves = {};
  var colisoes = [];
  acervo.musicas.forEach(function (m) {
    var k = Normalizador.chave(m.titulo) + '|' + Normalizador.chave(m.artista);
    if (chaves[k]) colisoes.push(m.titulo);
    chaves[k] = true;
  });
  if (colisoes.length) throw new Error('Títulos normalizados repetidos no acervo: ' + colisoes.join(', '));

  // 2. Conversão para linhas da aba Musicas.
  var registros = acervo.musicas.map(function (m) {
    var obs = ['Migrado de "letras músicas.pptx" (commit f53ca00), slides ' + m.slidesOrigem[0] + '–' +
      m.slidesOrigem[m.slidesOrigem.length - 1] + ' (faixa no CSV: ' + m.faixaCsv[0] + '–' + m.faixaCsv[1] + ').'];
    if (m.tituloNoIndice) obs.push('Título no índice visual do acervo: "' + m.tituloNoIndice + '".');
    if (m.artista) obs.push('Artista conforme o slide de repertório (slide 2 do acervo).');
    return {
      titulo: m.titulo,
      artista: m.artista || '',
      categoria: m.categoria,
      letra_original: m.slides.join('\n\n'),
      slides: Divisor.serializar(m.slides),
      status: 'revisar',
      observacoes: obs.join(' ')
    };
  });

  // 3. Gravação em lote, sob bloqueio, pulando duplicidades.
  var resultado = Biblioteca.inserirEmLote(registros);

  // 4. Relatório.
  var relatorio = {
    musicas: acervo.musicas.length,
    slides: totalSlides,
    inseridas: resultado.inseridas,
    puladas: resultado.puladas,
    colisoes: colisoes
  };
  Log.info('[migração]', relatorio);

  relatorio.linhas = [
    'Fonte: ' + relatorio.musicas + ' músicas, ' + relatorio.slides + ' slides de letra.',
    'Inseridas agora: ' + relatorio.inseridas + '.',
    'Puladas: ' + relatorio.puladas.length + (relatorio.puladas.length
      ? ' (' + relatorio.puladas.map(function (p) { return p.titulo + ': ' + p.motivo; }).join('; ') + ')' : '') + '.',
    'As músicas entram com status "revisar" e já aparecem para seleção. Revise a divisão na aba "Musicas" ' +
      'da planilha da biblioteca e troque para "ativa".'
  ];
  return relatorio;
}

