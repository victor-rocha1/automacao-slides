/**
 * Modelos — registro dos modelos (aba "Modelos") e localização das caixas
 * marcadas dentro de uma apresentação. A caixa é encontrada por marca, nunca
 * por posição: texto alternativo (título), texto "{{LETRA}}", o placeholder
 * conhecido ("Teste") ou, em último caso, a maior caixa de texto.
 */
var Modelos = (function () {
  'use strict';

  var ABA = 'Modelos';
  var COLUNAS = ['tipo', 'template_id', 'pasta_destino_id', 'marcador_caixa'];
  var PADROES = [
    ['louvor', '1BYsxm9SqSyk2d36hGJ0z0WjjI8SK8H9gQtIcrq1k71k', '', '{{LETRA}}'],
    ['missa', '13ldmUsDsqQuTCmvRZJ0I4kL5Z6Lp27eGU7MrkOkzFfU', '', '']
  ];
  var MARCADOR_PADRAO = '{{LETRA}}';
  var PLACEHOLDERS = ['{{letra}}', 'teste', 'letra', 'letra aqui'];

  /** Aceita o ID puro ou um link do Drive/Slides e devolve só o ID. */
  function extrairId(valor) {
    var s = String(valor || '').trim();
    var m = /\/d\/([a-zA-Z0-9_-]{15,})/.exec(s) || /[?&]id=([a-zA-Z0-9_-]{15,})/.exec(s) ||
      /\/folders\/([a-zA-Z0-9_-]{15,})/.exec(s);
    return m ? m[1] : s;
  }

  function aba() {
    Config.garantirEstrutura();
    return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA);
  }

  function listarRegistros() {
    var a = aba();
    var ultima = a.getLastRow();
    if (ultima < 2) return [];
    return a.getRange(2, 1, ultima - 1, COLUNAS.length).getValues()
      .filter(function (l) { return String(l[0]).trim(); })
      .map(function (l) {
        return {
          tipo: String(l[0]).trim().toLowerCase(),
          templateId: extrairId(l[1]),
          pastaDestinoId: extrairId(l[2]),
          marcador: String(l[3] || '').trim()
        };
      });
  }

  /** @return {{tipo:string, templateId:string, pastaDestinoId:string, marcador:string}} */
  function obterRegistro(tipo) {
    var r = listarRegistros().filter(function (x) { return x.tipo === tipo; })[0];
    Util.exigir(r && r.templateId, 'Informe o ID do modelo de "' + tipo + '" na aba "Modelos" (coluna template_id).');
    if (tipo === 'louvor' && !r.marcador) r.marcador = MARCADOR_PADRAO;
    return r;
  }

  function salvarRegistros(lista) {
    var lock = LockService.getDocumentLock();
    lock.waitLock(20000);
    try {
      var a = aba();
      var atuais = listarRegistros();
      (lista || []).forEach(function (novo) {
        var tipo = String(novo.tipo || '').toLowerCase();
        if (tipo !== 'louvor' && tipo !== 'missa') return;
        var valores = [tipo, extrairId(novo.templateId), extrairId(novo.pastaDestinoId), String(novo.marcador || '').trim()];
        var idx = -1;
        atuais.forEach(function (x, i) { if (x.tipo === tipo) idx = i; });
        if (idx >= 0) a.getRange(idx + 2, 1, 1, COLUNAS.length).setValues([valores]);
        else a.appendRow(valores);
      });
    } finally {
      lock.releaseLock();
    }
  }

  // ------------------------------------------------------------------
  // Formas dentro dos slides
  // ------------------------------------------------------------------

  function textoDe(forma) {
    try {
      return forma.getText().asString().replace(/\n$/, '');
    } catch (e) {
      return null; // a forma não aceita texto
    }
  }

  function area(forma) {
    return forma.getWidth() * forma.getHeight();
  }

  /** Forma marcada pelo texto alternativo (título), ou null. */
  function formaPorTitulo(slide, titulo) {
    var alvo = String(titulo || '').toLowerCase();
    var formas = slide.getShapes();
    for (var i = 0; i < formas.length; i++) {
      var t = '';
      try { t = String(formas[i].getTitle() || '').toLowerCase(); } catch (e) { t = ''; }
      if (t && t === alvo) return formas[i];
    }
    return null;
  }

  /**
   * Localiza a caixa de letra num slide.
   * @return {{forma: GoogleAppsScript.Slides.Shape, criterio: string}|null}
   */
  function localizarCaixa(slide, marcador) {
    var marca = String(marcador || MARCADOR_PADRAO);
    var formas = slide.getShapes();
    var comTexto = [];
    var i;
    for (i = 0; i < formas.length; i++) {
      var f = formas[i];
      var titulo = '';
      var descricao = '';
      try { titulo = String(f.getTitle() || ''); descricao = String(f.getDescription() || ''); } catch (e) { /* sem alt */ }
      if (titulo.toLowerCase() === marca.toLowerCase() || descricao.toLowerCase() === marca.toLowerCase()) {
        return { forma: f, criterio: 'texto alternativo "' + marca + '"' };
      }
      var texto = textoDe(f);
      if (texto !== null) comTexto.push({ forma: f, texto: texto });
    }
    for (i = 0; i < comTexto.length; i++) {
      if (comTexto[i].texto.indexOf(marca) >= 0) return { forma: comTexto[i].forma, criterio: 'texto "' + marca + '"' };
    }
    for (i = 0; i < comTexto.length; i++) {
      if (PLACEHOLDERS.indexOf(Normalizador.chave(comTexto[i].texto)) >= 0 ||
          PLACEHOLDERS.indexOf(comTexto[i].texto.trim().toLowerCase()) >= 0) {
        return { forma: comTexto[i].forma, criterio: 'texto de exemplo "' + comTexto[i].texto.trim() + '"' };
      }
    }
    return null;
  }

  /** Maior caixa de texto que não é identificação ("@..."). */
  function maiorCaixa(slide) {
    var melhor = null;
    slide.getShapes().forEach(function (f) {
      var texto = textoDe(f);
      if (texto === null || /^\s*@/.test(texto)) return;
      if (!melhor || area(f) > area(melhor)) melhor = f;
    });
    return melhor;
  }

  /**
   * Estrutura do modelo da Noite de Louvor: slides antes do slide-molde (capa),
   * o slide-molde com a caixa de letra e os slides depois dele (encerramento).
   */
  function analisarLouvor(apresentacao, marcador) {
    var slides = apresentacao.getSlides();
    Util.exigir(slides.length >= 1, 'O modelo da Noite de Louvor está vazio.');
    var avisos = [];
    var indice = -1;
    var achado = null;
    for (var i = 0; i < slides.length && indice < 0; i++) {
      achado = localizarCaixa(slides[i], marcador);
      if (achado) indice = i;
    }
    if (indice < 0) {
      indice = slides.length >= 3 ? 1 : 0;
      var forma = maiorCaixa(slides[indice]);
      Util.exigir(forma, 'Não encontrei a caixa da letra no modelo. Escreva ' + MARCADOR_PADRAO +
        ' na caixa (ou no texto alternativo dela) no slide-modelo.');
      achado = { forma: forma, criterio: 'maior caixa de texto do slide ' + (indice + 1) };
      avisos.push('Caixa da letra sem marca: usei a ' + achado.criterio + '. Marque-a com ' + MARCADOR_PADRAO + '.');
    }
    return {
      molde: slides[indice],
      moldeIndice: indice,
      caixa: achado.forma,
      criterio: achado.criterio,
      capaIds: slides.slice(0, indice).map(function (s) { return s.getObjectId(); }),
      encerramentoIds: slides.slice(indice + 1).map(function (s) { return s.getObjectId(); }),
      avisos: avisos
    };
  }

  /** Relatório de validação para a tela de Configurações. */
  function validar(tipo) {
    var r = obterRegistro(tipo);
    var arquivo = DriveApp.getFileById(r.templateId);
    var relatorio = { tipo: tipo, nome: arquivo.getName(), url: arquivo.getUrl(), detalhes: [], avisos: [] };
    if (arquivo.getMimeType() !== MimeType.GOOGLE_SLIDES) {
      relatorio.avisos.push('O arquivo não é uma apresentação Google Slides (é ' + arquivo.getMimeType() + ').');
      relatorio.ok = false;
      return relatorio;
    }
    if (r.pastaDestinoId) {
      try {
        relatorio.detalhes.push('Pasta de destino: ' + DriveApp.getFolderById(r.pastaDestinoId).getName());
      } catch (e) {
        relatorio.avisos.push('A pasta de destino não foi encontrada ou está sem acesso.');
      }
    } else {
      relatorio.detalhes.push('Pasta de destino: "Apresentações geradas" no Meu Drive (padrão).');
    }
    if (tipo === 'louvor') {
      var apres = SlidesApp.openById(r.templateId);
      var a = analisarLouvor(apres, r.marcador);
      var estilo = Formatador.lerEstilo(a.caixa);
      relatorio.detalhes.push(apres.getSlides().length + ' slides; slide-modelo da letra: ' + (a.moldeIndice + 1) +
        ' (' + a.criterio + ').');
      relatorio.detalhes.push('Capa: ' + a.capaIds.length + ' slide(s); encerramento: ' + a.encerramentoIds.length + ' slide(s).');
      relatorio.detalhes.push('Caixa: ' + Math.round(estilo.larguraPt) + ' × ' + Math.round(estilo.alturaPt) + ' pt; fonte ' +
        (estilo.fonte || '?') + ' ' + (estilo.tamanho || '?') + ' pt.');
      relatorio.avisos = relatorio.avisos.concat(a.avisos);
      if (estilo.fonte && !Metricas.fonteConhecida(Config.obter('louvor.fonte'))) {
        relatorio.avisos.push('Sem tabela de larguras para a fonte ' + Config.obter('louvor.fonte') + ': estimativa conservadora.');
      }
    } else {
      var est = GeradorMissa.estruturaDoModelo(r.templateId, true);
      relatorio.detalhes = relatorio.detalhes.concat(est.resumo);
      relatorio.avisos = relatorio.avisos.concat(est.avisos);
    }
    relatorio.ok = relatorio.avisos.length === 0;
    return relatorio;
  }

  return {
    ABA: ABA,
    COLUNAS: COLUNAS,
    PADROES: PADROES,
    MARCADOR_PADRAO: MARCADOR_PADRAO,
    extrairId: extrairId,
    listarRegistros: listarRegistros,
    obterRegistro: obterRegistro,
    salvarRegistros: salvarRegistros,
    textoDe: textoDe,
    formaPorTitulo: formaPorTitulo,
    localizarCaixa: localizarCaixa,
    maiorCaixa: maiorCaixa,
    analisarLouvor: analisarLouvor,
    validar: validar
  };
})();
