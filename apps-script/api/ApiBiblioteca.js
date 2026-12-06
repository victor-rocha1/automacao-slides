/**
 * ApiBiblioteca — funções chamadas pela interface (google.script.run).
 * Toda resposta tem o formato { ok, dados, erro }.
 */

function perfilParaCliente_(perfil) {
  return {
    tipo: perfil.tipo,
    fonte: perfil.fonte,
    tamanhoPadrao: perfil.tamanhoPadrao,
    tamanhoMinimo: perfil.tamanhoMinimo,
    maxLinhas: perfil.maxLinhas,
    margem: perfil.margem,
    larguraCaixaPt: perfil.larguraCaixaPt,
    alturaCaixaPt: perfil.alturaCaixaPt
  };
}

function tipoPerfil_(tipo) {
  return tipo === 'missa' ? 'missa' : 'louvor';
}

/** Índice da biblioteca (sem letras) e listas de categorias. */
function apiListarMusicas() {
  return Util.responder('listarMusicas', function () {
    Config.garantirEstrutura();
    return {
      musicas: Biblioteca.listar(),
      categorias: { louvor: Biblioteca.CATEGORIAS_LOUVOR, missa: Biblioteca.CATEGORIAS_MISSA }
    };
  });
}

function apiObterMusica(id) {
  return Util.responder('obterMusica', function () {
    return Biblioteca.obter(String(id));
  });
}

/** @param {{titulo:string, artista?:string, letra?:string, ignorarId?:string}} dados */
function apiVerificarDuplicidade(dados) {
  return Util.responder('verificarDuplicidade', function () {
    return Biblioteca.verificarDuplicidade(dados);
  });
}

/**
 * Divide a letra colada (determinístico, sem IA) para a pré-visualização.
 * @param {string} texto
 * @param {'louvor'|'missa'} tipo perfil de formatação
 */
function apiProcessarLetra(texto, tipo) {
  return Util.responder('processarLetra', function () {
    Util.exigir(String(texto || '').trim(), 'Cole a letra antes de processar.');
    var perfil = Config.perfil(tipoPerfil_(tipo));
    var r = Divisor.dividir(texto, perfil);
    r.perfil = perfilParaCliente_(perfil);
    return r;
  });
}

/** Mede blocos editados à mão (linhas visuais, se cabem, tamanho sugerido). */
function apiMedirBlocos(blocos, tipo) {
  return Util.responder('medirBlocos', function () {
    var perfil = Config.perfil(tipoPerfil_(tipo));
    return { medicoes: Divisor.medirBlocos(blocos || [], perfil), perfil: perfilParaCliente_(perfil) };
  });
}

/**
 * Cadastra uma música (duplicidade verificada sob bloqueio).
 * @param {{titulo, artista, categoria, letra, slides:string[], confirmarMesmaLetra?:boolean}} dados
 * @return {{status:'criada'|'duplicada'|'mesma_letra', musica?, existente?}}
 */
function apiSalvarMusica(dados) {
  return Util.responder('salvarMusica', function () {
    return Biblioteca.cadastrar(dados);
  });
}

function apiAtualizarMusica(id, dados) {
  return Util.responder('atualizarMusica', function () {
    return Biblioteca.atualizar(String(id), dados);
  });
}

function apiRelatorioDuplicidades() {
  return Util.responder('relatorioDuplicidades', function () {
    return Biblioteca.relatorioDuplicidades();
  });
}
