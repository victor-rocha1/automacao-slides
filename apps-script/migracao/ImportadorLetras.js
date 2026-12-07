/**
 * ImportadorLetras — importa o arquivo "Letras Músicas" (Google Slides) para a biblioteca.
 *
 * Estrutura do arquivo:
 *   slide 1            capa
 *   slides 2…7         índices: "Colo de Deus" (artista) e as categorias
 *                      Marianas / Animadas / Oração (podem ter Parte 1 e 2)
 *   depois             [logotipo] [letra…] [logotipo] [letra…] …
 *
 * Regras:
 *  - a letra de um slide é a caixa de texto com a MAIOR fonte; linhas que
 *    começam com "@" (identificação do ministério) são ignoradas;
 *  - slide sem texto (o logotipo) separa as músicas;
 *  - os títulos vêm de MAPA_LETRAS (não estão nos slides de letra): por ordem
 *    quando o número de músicas bate, senão pela faixa de slides;
 *  - a categoria vem dos índices; o artista, do índice "Colo de Deus" ou do mapa;
 *  - músicas repetidas no arquivo: só a primeira ocorrência é importada.
 *
 * As funções de análise são puras (testadas no Node); lerSlides/analisar/importar
 * usam a Slides API e a planilha.
 */
var ImportadorLetras = (function () {
  'use strict';

  function N() { return typeof Normalizador !== 'undefined' ? Normalizador : require('../letras/Normalizador.js'); }
  function D() { return typeof Divisor !== 'undefined' ? Divisor : require('../letras/Divisor.js'); }
  function MAPA() { return typeof MAPA_LETRAS !== 'undefined' ? MAPA_LETRAS : require('./MapaLetras.js'); }

  var CAMPOS_TEXTO = 'text(textElements(textRun(content,style(fontSize))))';
  var CAMPOS_API = 'slides(objectId,pageElements(shape(' + CAMPOS_TEXTO + '),elementGroup(children(shape(' +
    CAMPOS_TEXTO + ')))))';
  var QUEBRA_SUAVE = new RegExp(String.fromCharCode(11), 'g'); // \v: quebra de linha dentro do parágrafo
  var ORIGEM_ANTIGA = 'Migrado de "letras músicas.pptx" (commit f53ca00)';
  var ABA_RELATORIO = 'Importacao';

  var CABECALHOS = [
    { padrao: /^marianas?\b/, categoria: 'Mariana' },
    { padrao: /^animadas?\b/, categoria: 'Animada' },
    { padrao: /^oracao\b|^oracoes\b/, categoria: 'Oração' },
    { padrao: /^colo de deus\b/, artista: 'Colo de Deus' }
  ];

  // ------------------------------------------------------------------
  // Leitura de um slide (JSON da Slides API) → textos com o tamanho da fonte
  // ------------------------------------------------------------------

  function formasDe(elementos, saida) {
    (elementos || []).forEach(function (el) {
      if (el.shape && el.shape.text) saida.push(el.shape);
      if (el.elementGroup) formasDe(el.elementGroup.children, saida);
    });
    return saida;
  }

  /** @return {{objectId:string, textos:Array<{texto:string, tamanho:number}>}} */
  function resumirSlide(slide) {
    var textos = [];
    formasDe(slide.pageElements, []).forEach(function (forma) {
      var conteudo = '';
      var tamanho = 0;
      (forma.text.textElements || []).forEach(function (te) {
        if (!te.textRun) return;
        conteudo += te.textRun.content || '';
        var fs = te.textRun.style && te.textRun.style.fontSize;
        if (fs && fs.magnitude > tamanho && /\S/.test(te.textRun.content || '')) tamanho = fs.magnitude;
      });
      var linhas = N().texto(conteudo.replace(QUEBRA_SUAVE, '\n')).split('\n')
        .map(function (l) { return l.trim(); })
        .filter(function (l) { return l.charAt(0) !== '@'; });
      var texto = N().texto(linhas.join('\n'));
      if (texto) textos.push({ texto: texto, tamanho: tamanho });
    });
    return { objectId: slide.objectId, textos: textos };
  }

  /** Texto da letra: maior fonte; empate ou fonte desconhecida → texto mais longo. */
  function textoPrincipal(resumo) {
    var melhor = null;
    resumo.textos.forEach(function (t) {
      if (!melhor || t.tamanho > melhor.tamanho ||
          (t.tamanho === melhor.tamanho && t.texto.length > melhor.texto.length)) melhor = t;
    });
    return melhor ? melhor.texto : '';
  }

  // ------------------------------------------------------------------
  // Índices (slides antes do primeiro separador)
  // ------------------------------------------------------------------

  function chaveTitulo(s) {
    return N().chave(String(s || '')
      .replace(/\([^)]*\)/g, ' ')        // "(Existe uma Rainha Aqui)", "(José Jr)"
      .replace(/\s[-–—]\s.*$/, ' '));    // "Yeshua - José Jr"
  }

  function lerIndices(resumos, ate) {
    var indice = { categorias: {}, artistas: {}, entradas: [] };
    for (var i = 0; i < ate; i++) {
      var linhas = [];
      resumos[i].textos.forEach(function (t) { linhas = linhas.concat(t.texto.split('\n')); });
      var cab = null;
      var titulos = [];
      linhas.forEach(function (l) {
        if (!l.trim()) return;
        var k = N().chave(l);
        var achado = !cab && CABECALHOS.filter(function (c) { return c.padrao.test(k); })[0];
        if (achado) cab = achado;
        else titulos.push(l.trim());
      });
      if (!cab) continue; // capa ou slide sem cabeçalho conhecido
      titulos.forEach(function (t) {
        indice.entradas.push({ titulo: t, chave: chaveTitulo(t), categoria: cab.categoria || null,
          artista: cab.artista || null, slide: i + 1, usada: false });
      });
    }
    return indice;
  }

  function parecido(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    var curto = a.length < b.length ? a : b;
    var longo = a.length < b.length ? b : a;
    if (curto.length >= 5 && longo.indexOf(curto) === 0) return true;
    return curto.length >= 6 && N().distancia(a, b) <= 2;
  }

  // ------------------------------------------------------------------
  // Montagem do acervo (pura)
  // ------------------------------------------------------------------

  /**
   * @param {Array<{objectId:string, textos:Array}>} resumos um por slide, na ordem
   * @param {{musicas:Array}} mapa MAPA_LETRAS
   */
  function montar(resumos, mapa) {
    mapa = mapa || MAPA();
    var avisos = [];
    var principais = resumos.map(textoPrincipal);

    var primeiroVazio = principais.indexOf('');
    if (primeiroVazio < 0) primeiroVazio = 0;
    var indice = lerIndices(resumos, primeiroVazio);
    if (!indice.entradas.length) avisos.push('Nenhum slide de índice reconhecido antes do primeiro separador.');

    // Blocos de slides com letra, separados por slides sem texto.
    var blocos = [];
    var atual = null;
    for (var i = primeiroVazio; i < principais.length; i++) {
      if (principais[i]) {
        if (!atual) { atual = { inicio: i + 1, fim: i + 1, slides: [] }; blocos.push(atual); }
        atual.fim = i + 1;
        atual.slides.push(principais[i]);
      } else {
        atual = null;
      }
    }

    // Títulos: por ordem quando a contagem bate; senão pela faixa de slides.
    var refs = mapa.musicas || [];
    var porOrdem = blocos.length === refs.length;
    if (!porOrdem) {
      avisos.push('O arquivo tem ' + blocos.length + ' músicas e o mapa de referência tem ' + refs.length +
        ': os títulos foram associados pela faixa de slides. Confira a lista.');
    }
    var refUsada = {};
    var musicas = blocos.map(function (b, k) {
      var ref = null;
      if (porOrdem) ref = refs[k];
      else {
        var melhor = 0;
        var escolhida = -1;
        refs.forEach(function (r, j) {
          if (refUsada[j]) return;
          var sobre = Math.min(b.fim, r.fim) - Math.max(b.inicio, r.inicio) + 1;
          if (sobre > melhor) { melhor = sobre; escolhida = j; }
        });
        if (escolhida >= 0) { ref = refs[escolhida]; refUsada[escolhida] = true; }
      }
      var m = {
        ordem: k + 1,
        titulo: ref ? ref.titulo : 'Sem título (slides ' + b.inicio + '–' + b.fim + ')',
        artista: ref && ref.artista ? ref.artista : '',
        categoria: '',
        inicio: b.inicio,
        fim: b.fim,
        slides: b.slides,
        situacao: 'importar',
        avisos: []
      };
      if (!ref) m.avisos.push('Sem título no mapa de referência.');
      else {
        if (ref.inicio !== b.inicio || ref.fim !== b.fim) {
          m.avisos.push('No mapa a letra ocupa os slides ' + ref.inicio + '–' + ref.fim + '; no arquivo, ' +
            b.inicio + '–' + b.fim + '.');
        }
        if (ref.observacao) m.avisos.push(ref.observacao);
        if (ref.repetida) m.situacao = 'repetida';
      }
      return m;
    });

    // Categoria e artista pelos índices.
    musicas.forEach(function (m) {
      var k = chaveTitulo(m.titulo);
      var cats = [];
      // Título exato primeiro; semelhança (plural, acento, prefixo) só se não houver exato.
      var exatas = indice.entradas.filter(function (e) { return e.chave === k; });
      var candidatas = exatas.length ? exatas : indice.entradas.filter(function (e) { return parecido(k, e.chave); });
      candidatas.forEach(function (e) {
        e.usada = true;
        if (e.categoria && cats.indexOf(e.categoria) < 0) cats.push(e.categoria);
        if (e.artista && !m.artista) m.artista = e.artista;
      });
      if (cats.length) m.categoria = cats[0];
      if (cats.length > 1) m.avisos.push('Aparece em mais de um índice: ' + cats.join(', ') + '.');
      if (!cats.length && m.situacao !== 'repetida') m.avisos.push('Não aparece em nenhum índice de categoria.');
      if (m.situacao === 'importar' && m.avisos.length) m.situacao = 'revisar';
    });

    // Repetidas: só a primeira ocorrência entra (também por título, além do mapa).
    var vistos = {};
    musicas.forEach(function (m) {
      var k = N().chave(m.titulo) + '|' + N().chave(m.artista);
      if (vistos[k] && m.situacao !== 'repetida') { m.situacao = 'repetida'; }
      if (m.situacao === 'repetida') m.avisos.unshift('Repetida no arquivo: só a primeira ocorrência é importada.');
      vistos[k] = true;
    });

    var semLetra = indice.entradas.filter(function (e) { return !e.usada && e.categoria; })
      .map(function (e) { return e.titulo; });
    if (semLetra.length) avisos.push('No índice, mas sem letra no arquivo: ' + semLetra.join(', ') + '.');

    var contagem = {};
    musicas.forEach(function (m) {
      if (m.situacao === 'repetida') return;
      var c = m.categoria || 'sem categoria';
      contagem[c] = (contagem[c] || 0) + 1;
    });
    return {
      totalSlides: resumos.length,
      musicas: musicas,
      aImportar: musicas.filter(function (m) { return m.situacao !== 'repetida'; }).length,
      repetidas: musicas.filter(function (m) { return m.situacao === 'repetida'; }).length,
      porCategoria: contagem,
      indice: indice.entradas.length,
      avisos: avisos
    };
  }

  /** Converte o resultado em linhas da aba Musicas (pula as repetidas). */
  function registros(resultado, nomeArquivo) {
    return resultado.musicas.filter(function (m) { return m.situacao !== 'repetida'; }).map(function (m) {
      var obs = 'Importado de "' + (nomeArquivo || 'Letras Músicas') + '" (Google Slides), slides ' +
        m.inicio + '–' + m.fim + '.';
      if (m.avisos.length) obs += ' Avisos: ' + m.avisos.join(' ');
      return {
        titulo: m.titulo,
        artista: m.artista,
        categoria: m.categoria,
        letra_original: m.slides.join('\n\n'),
        slides: D().serializar(m.slides),
        status: m.situacao === 'revisar' ? 'revisar' : 'ativa',
        observacoes: obs
      };
    });
  }

  // ------------------------------------------------------------------
  // Apps Script
  // ------------------------------------------------------------------

  function idDo(link) {
    var id = Modelos.extrairId(link || MAPA().presentationId);
    Util.exigir(id, 'Informe o link ou o ID da apresentação de letras.');
    return id;
  }

  function lerSlides(id) {
    var json;
    try {
      json = Slides.Presentations.get(id, { fields: CAMPOS_API });
    } catch (e) {
      Log.aviso('Leitura com campos selecionados falhou; lendo os slides completos.', e.message);
      json = Slides.Presentations.get(id, { fields: 'slides(objectId,pageElements)' });
    }
    return (json.slides || []).map(resumirSlide);
  }

  function nomeDoArquivo(id) {
    try { return DriveApp.getFileById(id).getName(); } catch (e) { return ''; }
  }

  /** Grava a análise na aba "Importacao" da planilha, para conferência. */
  function gravarRelatorio(resultado) {
    var ss = Config.planilha();
    var aba = ss.getSheetByName(ABA_RELATORIO) || ss.insertSheet(ABA_RELATORIO);
    aba.clear();
    var linhas = [['ordem', 'titulo', 'artista', 'categoria', 'slides_no_arquivo', 'qtd_slides', 'situacao',
      'avisos', 'primeira_linha']];
    resultado.musicas.forEach(function (m) {
      linhas.push([m.ordem, Util.celulaSegura(m.titulo), Util.celulaSegura(m.artista), m.categoria,
        m.inicio + '–' + m.fim, m.slides.length, m.situacao, m.avisos.join(' '),
        Util.celulaSegura((m.slides[0] || '').split('\n')[0])]);
    });
    aba.getRange(1, 1, linhas.length, linhas[0].length).setValues(linhas);
    aba.getRange(1, 1, 1, linhas[0].length).setFontWeight('bold').setBackground('#e8eaed');
    aba.setFrozenRows(1);
    return ss.getUrl() + '#gid=' + aba.getSheetId();
  }

  function resumoParaCliente(resultado, extra) {
    return Object.assign({
      totalSlides: resultado.totalSlides,
      aImportar: resultado.aImportar,
      repetidas: resultado.repetidas,
      porCategoria: resultado.porCategoria,
      indice: resultado.indice,
      avisos: resultado.avisos,
      musicas: resultado.musicas.map(function (m) {
        return { ordem: m.ordem, titulo: m.titulo, artista: m.artista, categoria: m.categoria,
          inicio: m.inicio, fim: m.fim, qtdSlides: m.slides.length, situacao: m.situacao, avisos: m.avisos,
          primeiraLinha: (m.slides[0] || '').split('\n')[0] };
      })
    }, extra || {});
  }

  /** Lê a apresentação e mostra o que seria importado (não grava músicas). */
  function analisar(link) {
    var id = idDo(link);
    var nome = nomeDoArquivo(id);
    var resultado = montar(lerSlides(id), MAPA());
    var url = gravarRelatorio(resultado);
    return resumoParaCliente(resultado, { presentationId: id, nome: nome, relatorioUrl: url });
  }

  /** Importa para a biblioteca e arquiva as músicas da migração antiga (25, versão 2024). */
  function importar(link) {
    var id = idDo(link);
    var nome = nomeDoArquivo(id);
    var resultado = montar(lerSlides(id), MAPA());
    Util.exigir(resultado.aImportar > 0, 'Nenhuma música encontrada na apresentação.');
    var arquivadas = Biblioteca.arquivarPorOrigem(ORIGEM_ANTIGA);
    var r = Biblioteca.inserirEmLote(registros(resultado, nome));
    gravarRelatorio(resultado);
    PropertiesService.getScriptProperties().setProperty('ACERVO_IMPORTADO', new Date().toISOString());
    Log.info('[importação de letras]', { inseridas: r.inseridas, puladas: r.puladas.length, arquivadas: arquivadas });
    return {
      inseridas: r.inseridas,
      puladas: r.puladas,
      repetidas: resultado.repetidas,
      arquivadas: arquivadas,
      nome: nome
    };
  }

  return {
    CAMPOS_API: CAMPOS_API,
    resumirSlide: resumirSlide,
    textoPrincipal: textoPrincipal,
    montar: montar,
    registros: registros,
    analisar: analisar,
    importar: importar
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ImportadorLetras;
