/**
 * Config — parâmetros na aba "Config" (pares chave/valor) com valores padrão
 * no código, e a rotina que cria as abas da planilha quando não existem.
 *
 * Prefixos: louvor.* (modelo escuro, 80 pt), missa.* (modelo claro, 70 pt), geral.*.
 */
var Config = (function () {
  'use strict';

  var ABA = 'Config';

  var DEFINICOES = [
    ['louvor.fonte', 'Verdana', 'Fonte da letra no modelo da Noite de Louvor.'],
    ['louvor.tamanho_padrao_pt', 80, 'Tamanho padrão da letra (pt).'],
    ['louvor.tamanho_minimo_pt', 68, 'A fonte nunca fica abaixo deste tamanho: o sistema gera slides adicionais.'],
    ['louvor.max_linhas_visuais', 4, 'Máximo de linhas renderizadas por slide.'],
    ['louvor.margem_seguranca', 0.08, 'Fração da caixa reservada para compensar a estimativa de largura (0,08 = 8 %).'],
    ['louvor.quebrar_versos_longos', true, 'Quebrar versos extensos em vírgulas ou conjunções perto do meio.'],
    ['louvor.manter_marcadores_repeticao', true, 'Manter "(2x)", "bis"... no slide (false = repetir o trecho).'],
    ['louvor.unir_estrofes_curtas', false, 'Unir estrofes curtas consecutivas num mesmo slide quando couberem.'],
    ['louvor.separador_entre_musicas', true, 'Inserir um slide sem letra entre as músicas.'],
    ['louvor.alinhamento_horizontal', 'CENTER', 'CENTER (centro), START (esquerda), END (direita), JUSTIFIED ou MODELO (manter o do modelo).'],
    ['louvor.alinhamento_vertical', 'MIDDLE', 'MIDDLE (centro), TOP, BOTTOM ou MODELO (manter o do modelo).'],
    ['louvor.cor_texto', '', 'Vazio = cor do modelo; ou #RRGGBB.'],
    ['louvor.caixa_largura_pt', 1084.3, 'Largura da caixa da letra (pt). Atualizada automaticamente a cada geração.'],
    ['louvor.caixa_altura_pt', 491.8, 'Altura da caixa da letra (pt). Atualizada automaticamente a cada geração.'],

    ['missa.fonte', 'Verdana', 'Fonte do corpo no modelo de Missa.'],
    ['missa.tamanho_padrao_pt', 70, 'Tamanho padrão do corpo (pt).'],
    ['missa.tamanho_minimo_pt', 60, 'A fonte nunca fica abaixo deste tamanho: o sistema gera slides adicionais.'],
    ['missa.max_linhas_visuais', 4, 'Máximo de linhas renderizadas por slide de canto.'],
    ['missa.max_linhas_prosa', 6, 'Máximo de linhas renderizadas por slide na Oração Especial.'],
    ['missa.margem_seguranca', 0.08, 'Fração da caixa reservada para compensar a estimativa de largura.'],
    ['missa.quebrar_versos_longos', true, 'Quebrar versos extensos em vírgulas ou conjunções perto do meio.'],
    ['missa.manter_marcadores_repeticao', true, 'Manter "(2x)", "bis"... no slide.'],
    ['missa.unir_estrofes_curtas', false, 'Unir estrofes curtas consecutivas num mesmo slide quando couberem.'],
    ['missa.titulo_em_todos_slides', true, 'Repetir o título da parte (ex.: "Comunhão") em todos os slides do canto.'],
    ['missa.alinhamento_horizontal', 'CENTER', 'CENTER (centro), START (esquerda), END (direita), JUSTIFIED ou MODELO (manter o do modelo).'],
    ['missa.alinhamento_vertical', 'MIDDLE', 'MIDDLE (centro), TOP, BOTTOM ou MODELO (manter o do modelo).'],
    ['missa.cor_texto', '', 'Vazio = cor do modelo; ou #RRGGBB.'],
    ['missa.caixa_largura_pt', 1204.6, 'Largura da caixa do corpo (pt). Atualizada automaticamente a cada geração.'],
    ['missa.caixa_altura_pt', 563.0, 'Altura da caixa do corpo (pt). Atualizada automaticamente a cada geração.'],

    ['geral.itens_por_lote', 3, 'Músicas ou momentos processados por chamada (2 ou 3), para nunca chegar a 6 min.'],
    ['geral.subpasta_por_mes', true, 'Criar subpasta AAAA-MM na pasta de destino das apresentações.']
  ];

  var PADROES = {};
  var DESCRICOES = {};
  DEFINICOES.forEach(function (d) { PADROES[d[0]] = d[1]; DESCRICOES[d[0]] = d[2]; });

  var memoria = null;       // valores lidos nesta execução
  var estruturaOk = false;  // estrutura conferida nesta execução

  var PROP_PLANILHA = 'PLANILHA_ID';
  var NOME_PLANILHA = 'Apresentações — Biblioteca de músicas';
  var planilhaAtual = null;

  /**
   * Planilha que guarda a biblioteca. Script vinculado a uma planilha: a própria.
   * App web (script independente): a planilha cujo ID está nas propriedades do
   * script; na primeira execução ela é criada no Meu Drive e o ID é guardado.
   */
  function planilha() {
    if (planilhaAtual) return planilhaAtual;
    var ss = null;
    try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
    if (!ss) {
      var props = PropertiesService.getScriptProperties();
      ss = abrirPorId(props.getProperty(PROP_PLANILHA));
      if (!ss) {
        var lock = LockService.getScriptLock();
        lock.waitLock(30000);
        try {
          ss = abrirPorId(props.getProperty(PROP_PLANILHA));
          if (!ss) {
            ss = SpreadsheetApp.create(NOME_PLANILHA);
            ss.setSpreadsheetTimeZone(Session.getScriptTimeZone());
            props.setProperty(PROP_PLANILHA, ss.getId());
            Log.info('Planilha da biblioteca criada:', ss.getUrl());
          }
        } finally {
          lock.releaseLock();
        }
      }
    }
    planilhaAtual = ss;
    return ss;
  }

  function abrirPorId(id) {
    if (!id) return null;
    try {
      var ss = SpreadsheetApp.openById(id);
      return DriveApp.getFileById(id).isTrashed() ? null : ss;
    } catch (e) {
      return null;
    }
  }

  function urlPlanilha() {
    return planilha().getUrl();
  }

  function tipar(valor, padrao) {
    if (valor === '' || valor === null || valor === undefined) return padrao;
    if (typeof padrao === 'boolean') {
      if (typeof valor === 'boolean') return valor;
      return /^(true|verdadeiro|sim|1|s)$/i.test(String(valor).trim());
    }
    if (typeof padrao === 'number') {
      var n = Number(String(valor).replace(',', '.'));
      return isNaN(n) ? padrao : n;
    }
    return String(valor).trim();
  }

  function ler() {
    if (memoria) return memoria;
    memoria = {};
    var aba = planilha().getSheetByName(ABA);
    if (aba && aba.getLastRow() > 1) {
      aba.getRange(2, 1, aba.getLastRow() - 1, 2).getValues().forEach(function (l) {
        var chave = String(l[0] || '').trim();
        if (chave) memoria[chave] = l[1];
      });
    }
    return memoria;
  }

  /** Valor tipado: o da planilha ou, se vazio, o padrão do código. */
  function obter(chave) {
    var valores = ler();
    var padrao = PADROES[chave];
    return tipar(valores[chave], padrao === undefined ? '' : padrao);
  }

  /** Perfil de formatação e divisão (formato esperado por letras/Divisor.js). */
  function perfil(tipo) {
    var p = tipo === 'missa' ? 'missa.' : 'louvor.';
    var r = {
      tipo: tipo,
      fonte: obter(p + 'fonte'),
      tamanhoPadrao: obter(p + 'tamanho_padrao_pt'),
      tamanhoMinimo: obter(p + 'tamanho_minimo_pt'),
      maxLinhas: obter(p + 'max_linhas_visuais'),
      maxLinhasProsa: tipo === 'missa' ? obter('missa.max_linhas_prosa') : obter(p + 'max_linhas_visuais'),
      margem: obter(p + 'margem_seguranca'),
      larguraCaixaPt: obter(p + 'caixa_largura_pt'),
      alturaCaixaPt: obter(p + 'caixa_altura_pt'),
      quebrarVersosLongos: obter(p + 'quebrar_versos_longos'),
      manterMarcadores: obter(p + 'manter_marcadores_repeticao'),
      unirEstrofesCurtas: obter(p + 'unir_estrofes_curtas'),
      alinhamentoHorizontal: obter(p + 'alinhamento_horizontal'),
      alinhamentoVertical: obter(p + 'alinhamento_vertical'),
      corTexto: obter(p + 'cor_texto')
    };
    // Louvor: a geração amplia a caixa do modelo até caberem max_linhas no tamanho padrão
    // (GeradorLouvor.ajustarAlturaDaCaixa); a prévia calcula com a mesma altura.
    if (tipo !== 'missa') {
      r.alturaCaixaPt = Math.max(r.alturaCaixaPt, Metricas.alturaParaLinhas(r, r.tamanhoPadrao, r.maxLinhas));
    }
    return r;
  }

  /** Lista para a tela de Configurações. */
  function listar() {
    var valores = ler();
    return DEFINICOES.map(function (d) {
      return {
        chave: d[0],
        valor: tipar(valores[d[0]], d[1]),
        padrao: d[1],
        tipo: typeof d[1],
        descricao: d[2]
      };
    });
  }

  /** Grava pares { chave: valor } (só chaves conhecidas), sob bloqueio. */
  function salvar(pares) {
    garantirEstrutura();
    var lock = Util.trava();
    lock.waitLock(20000);
    try {
      var aba = planilha().getSheetByName(ABA);
      var ultima = aba.getLastRow();
      var linhas = ultima > 1 ? aba.getRange(2, 1, ultima - 1, 1).getValues() : [];
      var indice = {};
      linhas.forEach(function (l, i) { indice[String(l[0]).trim()] = i + 2; });
      Object.keys(pares || {}).forEach(function (chave) {
        if (PADROES[chave] === undefined) return;
        var valor = tipar(pares[chave], PADROES[chave]);
        if (indice[chave]) {
          aba.getRange(indice[chave], 2).setValue(valor);
        } else {
          aba.appendRow([chave, valor, DESCRICOES[chave]]);
          indice[chave] = aba.getLastRow();
        }
      });
      memoria = null;
    } finally {
      lock.releaseLock();
    }
  }

  /** Guarda a geometria real da caixa medida no modelo (usada na pré-visualização). */
  function registrarGeometria(tipo, larguraPt, alturaPt) {
    var p = tipo === 'missa' ? 'missa.' : 'louvor.';
    var largura = Math.round(larguraPt * 10) / 10;
    var altura = Math.round(alturaPt * 10) / 10;
    if (obter(p + 'caixa_largura_pt') === largura && obter(p + 'caixa_altura_pt') === altura) return;
    var pares = {};
    pares[p + 'caixa_largura_pt'] = largura;
    pares[p + 'caixa_altura_pt'] = altura;
    try { salvar(pares); } catch (e) { Log.aviso('Geometria não registrada:', e.message); }
  }

  // ------------------------------------------------------------------
  // Estrutura da planilha
  // ------------------------------------------------------------------

  function criarAba(nome, cabecalho, larguras) {
    var aba = planilha().insertSheet(nome);
    aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho])
      .setFontWeight('bold').setBackground('#e8eaed');
    aba.setFrozenRows(1);
    (larguras || []).forEach(function (w, i) { if (w) aba.setColumnWidth(i + 1, w); });
    var extras = aba.getMaxColumns() - cabecalho.length;
    if (extras > 0) aba.deleteColumns(cabecalho.length + 1, extras);
    return aba;
  }

  function validacaoLista(aba, coluna, valores) {
    var regra = SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(true).build();
    aba.getRange(2, coluna, aba.getMaxRows() - 1, 1).setDataValidation(regra);
  }

  /**
   * Cria as abas Musicas, Repertorios, Config e Modelos quando não existem.
   * Seguro para chamar sempre: só escreve o que falta.
   */
  function garantirEstrutura() {
    if (estruturaOk) return;
    var ss = planilha();
    var criadas = [];

    if (!ss.getSheetByName(Biblioteca.ABA)) {
      var m = criarAba(Biblioteca.ABA, Biblioteca.COLUNAS,
        [130, 220, 200, 150, 120, 320, 320, 120, 90, 60, 140, 140, 180, 220]);
      m.getRange('F:G').setWrap(true);
      m.getRange('A:A').setFontColor('#5f6368');
      validacaoLista(m, Biblioteca.COLUNAS.indexOf('categoria') + 1, Biblioteca.CATEGORIAS);
      validacaoLista(m, Biblioteca.COLUNAS.indexOf('status') + 1, Biblioteca.STATUS);
      var protecao = m.getRange('A:A').protect().setDescription('IDs gerados pelo sistema: não editar.');
      protecao.setWarningOnly(true);
      criadas.push(Biblioteca.ABA);
    }

    if (!ss.getSheetByName(Repertorio.ABA)) {
      criarAba(Repertorio.ABA, Repertorio.COLUNAS, [130, 140, 80, 260, 360, 120, 200]);
      criadas.push(Repertorio.ABA);
    }

    if (!ss.getSheetByName(ABA)) {
      var c = criarAba(ABA, ['chave', 'valor', 'descricao'], [260, 120, 560]);
      c.getRange(2, 1, DEFINICOES.length, 3).setValues(DEFINICOES.map(function (d) { return [d[0], d[1], d[2]]; }));
      c.getRange('C:C').setFontColor('#5f6368');
      memoria = null;
      criadas.push(ABA);
    }

    if (!ss.getSheetByName(Modelos.ABA)) {
      var md = criarAba(Modelos.ABA, Modelos.COLUNAS, [90, 380, 380, 160]);
      md.getRange(2, 1, Modelos.PADROES.length, Modelos.COLUNAS.length).setValues(Modelos.PADROES);
      validacaoLista(md, 1, ['louvor', 'missa']);
      criadas.push(Modelos.ABA);
    }

    // Planilha criada pelo app: remove a aba vazia padrão ("Página1", "Sheet1"…).
    if (criadas.length) {
      ss.getSheets().forEach(function (aba) {
        if (/^(P[áa]gina|Planilha|Sheet|Folha)\s*1$/i.test(aba.getName()) && aba.getLastRow() === 0 &&
            ss.getSheets().length > 1) {
          ss.deleteSheet(aba);
        }
      });
      Log.info('Abas criadas:', criadas.join(', '));
    }
    estruturaOk = true;
    return criadas;
  }

  return {
    ABA: ABA,
    PADROES: PADROES,
    planilha: planilha,
    urlPlanilha: urlPlanilha,
    obter: obter,
    perfil: perfil,
    listar: listar,
    salvar: salvar,
    registrarGeometria: registrarGeometria,
    garantirEstrutura: garantirEstrutura
  };
})();
