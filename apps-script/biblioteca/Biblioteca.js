/**
 * Biblioteca — CRUD da aba "Musicas" (uma linha por música).
 *
 *  - leitura em uma única chamada getValues(), índice leve em CacheService;
 *  - gravações sob LockService (Util.trava()), com a verificação de
 *    duplicidade feita DENTRO do bloqueio;
 *  - colunas localizadas pelo nome do cabeçalho (a ordem pode mudar à mão);
 *  - linhas digitadas à mão sem id/hash são completadas automaticamente.
 */
var Biblioteca = (function () {
  'use strict';

  var ABA = 'Musicas';
  var COLUNAS = ['id', 'titulo', 'titulo_normalizado', 'artista', 'categoria', 'letra_original', 'slides',
    'hash_letra', 'status', 'versao', 'criado_em', 'atualizado_em', 'atualizado_por', 'observacoes'];
  var CATEGORIAS_LOUVOR = ['Mariana', 'Animada', 'Oração'];
  var CATEGORIAS_MISSA = ['Entrada', 'Ato Penitencial', 'Glória', 'Aclamação', 'Ofertório', 'Santo',
    'Cordeiro', 'Comunhão', 'Final'];
  var CATEGORIAS = CATEGORIAS_LOUVOR.concat(CATEGORIAS_MISSA);
  var STATUS = ['ativa', 'revisar', 'arquivada'];
  var CHAVE_CACHE = 'biblioteca:indice:v1';
  var VALIDADE_CACHE_S = 600;

  function abaMusicas() {
    Config.garantirEstrutura();
    return Config.planilha().getSheetByName(ABA);
  }

  function perfilDaCategoria(categoria) {
    return CATEGORIAS_MISSA.indexOf(categoria) >= 0 ? 'missa' : 'louvor';
  }

  function lerTudo() {
    var aba = abaMusicas();
    var valores = aba.getDataRange().getValues();
    var cabecalho = (valores[0] || []).map(function (c) { return String(c).trim(); });
    var col = {};
    cabecalho.forEach(function (nome, i) { if (nome) col[nome] = i; });
    ['id', 'titulo', 'slides'].forEach(function (obrig) {
      if (col[obrig] === undefined) Util.falhar('A aba "' + ABA + '" está sem a coluna obrigatória "' + obrig + '".');
    });
    var linhas = [];
    for (var i = 1; i < valores.length; i++) {
      var v = valores[i];
      var r = { _linha: i + 1 };
      COLUNAS.forEach(function (nome) { r[nome] = col[nome] !== undefined ? v[col[nome]] : ''; });
      r.id = String(r.id || '').trim();
      r.titulo = String(r.titulo || '').trim();
      r.artista = String(r.artista || '').trim();
      r.categoria = String(r.categoria || '').trim();
      r.status = String(r.status || '').trim().toLowerCase() || 'ativa';
      if (r.id || r.titulo) linhas.push(r);
    }
    return { aba: aba, col: col, largura: cabecalho.length, linhas: linhas };
  }

  function paraIndice(r) {
    var slides = Divisor.desserializar(r.slides);
    return {
      id: r.id,
      titulo: r.titulo,
      artista: r.artista,
      categoria: r.categoria,
      status: r.status,
      slides: slides.length,
      versao: Number(r.versao) || 1
    };
  }

  function linhaParaValores(r, col, largura) {
    var saida = [];
    for (var i = 0; i < largura; i++) saida.push('');
    COLUNAS.forEach(function (nome) {
      if (col[nome] === undefined) return;
      var valor = r[nome] === undefined || r[nome] === null ? '' : r[nome];
      saida[col[nome]] = (nome === 'criado_em' || nome === 'atualizado_em' || nome === 'versao')
        ? valor : Util.celulaSegura(valor);
    });
    return saida;
  }

  /** Completa id, título normalizado, hash, status e versão de linhas digitadas à mão. */
  function completarLinhasManuais(dados) {
    var pendentes = dados.linhas.filter(function (r) {
      return !r.id || !r.titulo_normalizado || !r.hash_letra || !r.versao;
    });
    if (!pendentes.length) return false;
    var lock = Util.trava();
    if (!lock.tryLock(5000)) return false;
    try {
      pendentes.forEach(function (r) {
        if (!r.id) r.id = Util.gerarId('mus');
        r.titulo_normalizado = Normalizador.chave(r.titulo);
        r.hash_letra = Normalizador.hashLetra(r.letra_original || r.slides);
        if (!r.versao) r.versao = 1;
        if (!r.criado_em) r.criado_em = new Date();
        dados.aba.getRange(r._linha, 1, 1, dados.largura).setValues([linhaParaValores(r, dados.col, dados.largura)]);
      });
      Log.info('Linhas completadas automaticamente na aba Musicas:', pendentes.length);
      return true;
    } finally {
      lock.releaseLock();
    }
  }

  function invalidarCache() {
    Util.cacheRemover(Util.cacheCompartilhado(), CHAVE_CACHE);
  }

  /**
   * Índice leve (sem letras) das músicas não arquivadas, para a interface.
   * @return {Array<{id, titulo, artista, categoria, status, slides, versao}>}
   */
  function listar() {
    var cache = Util.cacheCompartilhado();
    var emCache = Util.cacheLer(cache, CHAVE_CACHE);
    if (emCache) return emCache;
    var dados = lerTudo();
    if (completarLinhasManuais(dados)) dados = lerTudo();
    var indice = dados.linhas
      .filter(function (r) { return r.id && r.status !== 'arquivada'; })
      .map(paraIndice)
      .sort(function (a, b) { return a.titulo.localeCompare(b.titulo, 'pt-BR'); });
    Util.cacheGravar(cache, CHAVE_CACHE, indice, VALIDADE_CACHE_S);
    return indice;
  }

  function completa(r) {
    var m = paraIndice(r);
    m.letraOriginal = String(r.letra_original || '');
    m.blocos = Divisor.desserializar(r.slides);
    m.observacoes = String(r.observacoes || '');
    return m;
  }

  /** Música completa (com os blocos de slides) pelo id. */
  function obter(id) {
    var r = lerTudo().linhas.filter(function (x) { return x.id === id; })[0];
    if (!r) Util.falhar('Música não encontrada (id ' + id + '). Ela pode ter sido apagada da planilha.');
    return completa(r);
  }

  /** Mapa id → música completa, numa única leitura. Ids inexistentes ficam de fora. */
  function obterVarios(ids) {
    var procurados = {};
    (ids || []).forEach(function (id) { procurados[id] = true; });
    var mapa = {};
    lerTudo().linhas.forEach(function (r) {
      if (procurados[r.id]) mapa[r.id] = completa(r);
    });
    return mapa;
  }

  function analisarDuplicidade(linhas, dados) {
    var chaveTitulo = Normalizador.chave(dados.titulo);
    var chaveArtista = Normalizador.chave(dados.artista);
    var hash = (dados.letra || (dados.slides && dados.slides.length))
      ? Normalizador.hashLetra(dados.letra || (dados.slides || []).join('\n')) : '';
    var resultado = { exata: null, mesmaLetra: null, parecidas: [] };
    linhas.forEach(function (r) {
      if (!r.id || r.id === dados.ignorarId || r.status === 'arquivada') return;
      var tituloR = r.titulo_normalizado || Normalizador.chave(r.titulo);
      if (tituloR === chaveTitulo && Normalizador.chave(r.artista) === chaveArtista) {
        resultado.exata = resultado.exata || paraIndice(r);
        return;
      }
      if (hash && (r.hash_letra || Normalizador.hashLetra(r.letra_original || r.slides)) === hash) {
        resultado.mesmaLetra = resultado.mesmaLetra || paraIndice(r);
      }
      var parecida = tituloR === chaveTitulo ||
        (chaveTitulo.length >= 6 && Normalizador.distancia(tituloR, chaveTitulo) <= 2) ||
        (chaveTitulo.length >= 5 && tituloR.length >= 5 &&
          (tituloR.indexOf(chaveTitulo) === 0 || chaveTitulo.indexOf(tituloR) === 0));
      if (parecida && resultado.parecidas.length < 5) resultado.parecidas.push(paraIndice(r));
    });
    return resultado;
  }

  /**
   * @param {{titulo:string, artista?:string, letra?:string, slides?:string[], ignorarId?:string}} dados
   * @return {{exata: Object|null, mesmaLetra: Object|null, parecidas: Object[]}}
   */
  function verificarDuplicidade(dados) {
    Util.exigir(dados && String(dados.titulo || '').trim(), 'Informe o título.');
    return analisarDuplicidade(lerTudo().linhas, dados);
  }

  function validarEntrada(dados) {
    Util.exigir(dados, 'Dados da música ausentes.');
    var titulo = Normalizador.texto(dados.titulo).replace(/\n/g, ' ');
    Util.exigir(titulo, 'Informe o título da música.');
    Util.exigir(titulo.length <= 200, 'O título passa de 200 caracteres.');
    var categoria = String(dados.categoria || '').trim();
    Util.exigir(CATEGORIAS.indexOf(categoria) >= 0, 'Escolha uma categoria válida.');
    var letra = Normalizador.texto(dados.letra);
    var slides = (dados.slides || []).map(Normalizador.texto).filter(function (s) { return s; });
    Util.exigir(letra || slides.length, 'Cole a letra da música.');
    Util.exigir(letra.length <= 45000, 'A letra passa do limite de uma célula da planilha.');
    if (!slides.length) {
      slides = Divisor.dividir(letra, Config.perfil(perfilDaCategoria(categoria))).slides
        .map(function (s) { return s.texto; });
    }
    return {
      titulo: titulo,
      artista: Normalizador.texto(dados.artista).replace(/\n/g, ' '),
      categoria: categoria,
      letra: letra || slides.join('\n\n'),
      slides: slides,
      observacoes: String(dados.observacoes || '').trim()
    };
  }

  /**
   * Cadastra uma música. Verifica duplicidade dentro do bloqueio.
   * @return {{status:'criada'|'duplicada'|'mesma_letra', musica?:Object, existente?:Object}}
   */
  function cadastrar(dados) {
    var d = validarEntrada(dados);
    var lock = Util.trava();
    lock.waitLock(20000);
    try {
      var tudo = lerTudo();
      var dup = analisarDuplicidade(tudo.linhas, d);
      if (dup.exata) return { status: 'duplicada', existente: dup.exata };
      if (dup.mesmaLetra && !dados.confirmarMesmaLetra) return { status: 'mesma_letra', existente: dup.mesmaLetra };
      var agora = new Date();
      var r = {
        id: Util.gerarId('mus'),
        titulo: d.titulo,
        titulo_normalizado: Normalizador.chave(d.titulo),
        artista: d.artista,
        categoria: d.categoria,
        letra_original: d.letra,
        slides: Divisor.serializar(d.slides),
        hash_letra: Normalizador.hashLetra(d.letra),
        status: dados.status && STATUS.indexOf(dados.status) >= 0 ? dados.status : 'ativa',
        versao: 1,
        criado_em: agora,
        atualizado_em: agora,
        atualizado_por: Util.emailUsuario(),
        observacoes: d.observacoes
      };
      tudo.aba.appendRow(linhaParaValores(r, tudo.col, tudo.largura));
      SpreadsheetApp.flush();
      invalidarCache();
      return { status: 'criada', musica: paraIndice(r) };
    } finally {
      lock.releaseLock();
    }
  }

  /** Atualiza a letra/divisão de uma música pelo id e incrementa a versão. */
  function atualizar(id, dados) {
    var d = validarEntrada(dados);
    var lock = Util.trava();
    lock.waitLock(20000);
    try {
      var tudo = lerTudo();
      var r = tudo.linhas.filter(function (x) { return x.id === id; })[0];
      if (!r) Util.falhar('Música não encontrada (id ' + id + ').');
      d.ignorarId = id;
      var dup = analisarDuplicidade(tudo.linhas, d);
      if (dup.exata) return { status: 'duplicada', existente: dup.exata };
      r.titulo = d.titulo;
      r.titulo_normalizado = Normalizador.chave(d.titulo);
      r.artista = d.artista;
      r.categoria = d.categoria;
      r.letra_original = d.letra;
      r.slides = Divisor.serializar(d.slides);
      r.hash_letra = Normalizador.hashLetra(d.letra);
      r.versao = (Number(r.versao) || 1) + 1;
      r.atualizado_em = new Date();
      r.atualizado_por = Util.emailUsuario();
      if (d.observacoes) r.observacoes = d.observacoes;
      tudo.aba.getRange(r._linha, 1, 1, tudo.largura).setValues([linhaParaValores(r, tudo.col, tudo.largura)]);
      SpreadsheetApp.flush();
      invalidarCache();
      return { status: 'atualizada', musica: paraIndice(r) };
    } finally {
      lock.releaseLock();
    }
  }

  /**
   * Insere várias linhas de uma vez (migração), pulando duplicidades.
   * @return {{inseridas: number, puladas: Array<{titulo, motivo}>}}
   */
  function inserirEmLote(registros) {
    var lock = Util.trava();
    lock.waitLock(30000);
    try {
      var tudo = lerTudo();
      var existentes = tudo.linhas.slice();
      var novas = [];
      var puladas = [];
      registros.forEach(function (reg) {
        var dup = analisarDuplicidade(existentes, { titulo: reg.titulo, artista: reg.artista, letra: reg.letra_original });
        if (dup.exata) { puladas.push({ titulo: reg.titulo, motivo: 'já existe' }); return; }
        if (dup.mesmaLetra) { puladas.push({ titulo: reg.titulo, motivo: 'mesma letra de "' + dup.mesmaLetra.titulo + '"' }); return; }
        var agora = new Date();
        var r = Object.assign({
          id: Util.gerarId('mus'),
          titulo_normalizado: Normalizador.chave(reg.titulo),
          hash_letra: Normalizador.hashLetra(reg.letra_original),
          versao: 1,
          criado_em: agora,
          atualizado_em: agora,
          atualizado_por: Util.emailUsuario()
        }, reg);
        existentes.push(r);
        novas.push(linhaParaValores(r, tudo.col, tudo.largura));
      });
      if (novas.length) {
        tudo.aba.getRange(tudo.aba.getLastRow() + 1, 1, novas.length, tudo.largura).setValues(novas);
        SpreadsheetApp.flush();
        invalidarCache();
      }
      return { inseridas: novas.length, puladas: puladas };
    } finally {
      lock.releaseLock();
    }
  }

  /**
   * Arquiva (status "arquivada") as músicas cujas observações começam com `prefixo`.
   * Usado para tirar de circulação uma importação antiga. @return {number} quantas
   */
  function arquivarPorOrigem(prefixo) {
    var lock = Util.trava();
    lock.waitLock(30000);
    try {
      var tudo = lerTudo();
      var n = 0;
      tudo.linhas.forEach(function (r) {
        if (!r.id || r.status === 'arquivada' || String(r.observacoes || '').indexOf(prefixo) !== 0) return;
        r.status = 'arquivada';
        r.atualizado_em = new Date();
        r.atualizado_por = Util.emailUsuario();
        tudo.aba.getRange(r._linha, 1, 1, tudo.largura).setValues([linhaParaValores(r, tudo.col, tudo.largura)]);
        n++;
      });
      if (n) { SpreadsheetApp.flush(); invalidarCache(); }
      return n;
    } finally {
      lock.releaseLock();
    }
  }

  /** Grupos de possíveis duplicidades (mesmo título normalizado ou mesma letra). */
  function relatorioDuplicidades() {
    var linhas = lerTudo().linhas.filter(function (r) { return r.id && r.status !== 'arquivada'; });
    var porTitulo = {};
    var porHash = {};
    linhas.forEach(function (r) {
      var t = r.titulo_normalizado || Normalizador.chave(r.titulo);
      var h = r.hash_letra || Normalizador.hashLetra(r.letra_original || r.slides);
      (porTitulo[t] = porTitulo[t] || []).push(paraIndice(r));
      (porHash[h] = porHash[h] || []).push(paraIndice(r));
    });
    var grupos = [];
    Object.keys(porTitulo).forEach(function (k) {
      if (porTitulo[k].length > 1) grupos.push({ motivo: 'Mesmo título', musicas: porTitulo[k] });
    });
    Object.keys(porHash).forEach(function (k) {
      if (porHash[k].length > 1) grupos.push({ motivo: 'Mesma letra', musicas: porHash[k] });
    });
    return grupos;
  }

  return {
    ABA: ABA,
    COLUNAS: COLUNAS,
    CATEGORIAS: CATEGORIAS,
    CATEGORIAS_LOUVOR: CATEGORIAS_LOUVOR,
    CATEGORIAS_MISSA: CATEGORIAS_MISSA,
    STATUS: STATUS,
    perfilDaCategoria: perfilDaCategoria,
    listar: listar,
    obter: obter,
    obterVarios: obterVarios,
    verificarDuplicidade: verificarDuplicidade,
    cadastrar: cadastrar,
    atualizar: atualizar,
    inserirEmLote: inserirEmLote,
    relatorioDuplicidades: relatorioDuplicidades,
    invalidarCache: invalidarCache,
    arquivarPorOrigem: arquivarPorOrigem
  };
})();
