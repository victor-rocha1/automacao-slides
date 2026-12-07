/**
 * GeradorLouvor — monta a Noite de Louvor a partir do slide-molde, em lotes.
 *
 *  iniciar     copia o modelo, lê a caixa da letra do slide-molde (dimensões e
 *              estilo), divide as músicas NA ORDEM ESCOLHIDA e guarda o plano;
 *  gerarLote   processa as próximas 2–3 músicas: duplica o último slide gerado
 *              (a cópia entra logo depois dele, antes do encerramento), escreve a
 *              letra com estilo explícito e insere o separador entre músicas;
 *  finalizar   remove o slide-molde, confere a ordem, registra em Repertorios;
 *  cancelar    envia a cópia parcial para a lixeira.
 *
 * Estrutura do modelo: [capa…] [slide-molde com a caixa da letra] [encerramento…].
 */
var GeradorLouvor = (function () {
  'use strict';

  var MARCA_CAIXA = '{{LETRA}}';
  var MAX_MUSICAS = 80;

  function porLote() {
    var n = Math.round(Number(Config.obter('geral.itens_por_lote')) || 3);
    return Math.max(1, Math.min(3, n));
  }

  function perfilComGeometria(base, estilo) {
    return Object.assign({}, base, {
      larguraCaixaPt: estilo.larguraPt,
      alturaCaixaPt: estilo.alturaPt,
      fonte: base.fonte || estilo.fonte
    });
  }

  /**
   * Caixa da letra baixa demais (ex.: dimensionada para uma linha de exemplo):
   * amplia a altura NA CÓPIA até caberem max_linhas linhas no tamanho padrão,
   * mantendo o centro e sem invadir 8 % do topo e do rodapé do slide.
   * @return {{de:number, para:number}|null}
   */
  function ajustarAlturaDaCaixa(caixa, perfil, alturaPagina) {
    var necessaria = Metricas.alturaParaLinhas(perfil, perfil.tamanhoPadrao, perfil.maxLinhas);
    var faixa = alturaPagina * 0.08;
    var alvo = Math.min(necessaria, alturaPagina - 2 * faixa);
    var atual = caixa.getHeight();
    if (atual >= alvo - 0.5) return null;
    var centro = caixa.getTop() + atual / 2;
    var topo = Math.max(faixa, Math.min(centro - alvo / 2, alturaPagina - faixa - alvo));
    caixa.setHeight(alvo);
    caixa.setTop(topo);
    return { de: atual, para: alvo };
  }

  function caixaDoSlide(slide) {
    var forma = Modelos.formaPorTitulo(slide, MARCA_CAIXA);
    Util.exigir(forma, 'Caixa da letra não encontrada no slide ' + slide.getObjectId() + '.');
    return forma;
  }

  function resumoTarefas(trabalho) {
    return {
      trabalhoId: trabalho.id,
      feitos: trabalho.proxima,
      total: trabalho.tarefas.length,
      concluido: trabalho.proxima >= trabalho.tarefas.length,
      atual: trabalho.proxima < trabalho.tarefas.length ? trabalho.tarefas[trabalho.proxima].titulo : null
    };
  }

  function carregarMusicas(ids) {
    Util.exigir(Array.isArray(ids) && ids.length, 'Selecione ao menos uma música.');
    Util.exigir(ids.length <= MAX_MUSICAS, 'Selecione no máximo ' + MAX_MUSICAS + ' músicas.');
    var mapa = Biblioteca.obterVarios(ids);
    var ausentes = ids.filter(function (id) { return !mapa[id]; });
    Util.exigir(!ausentes.length, 'Músicas não encontradas na biblioteca: ' + ausentes.join(', ') +
      '. Recarregue a janela.');
    var vazias = ids.filter(function (id) { return !mapa[id].blocos.length; })
      .map(function (id) { return mapa[id].titulo; });
    Util.exigir(!vazias.length, 'Músicas sem slides na biblioteca: ' + vazias.join(', ') + '.');
    return mapa;
  }

  /**
   * Pré-visualização com a geometria da última geração (aba Config).
   * A ordem do resultado é a ordem do array recebido.
   */
  function prever(ids) {
    var mapa = carregarMusicas(ids);
    var perfil = Config.perfil('louvor');
    return {
      perfil: { fonte: perfil.fonte, larguraCaixaPt: perfil.larguraCaixaPt, alturaCaixaPt: perfil.alturaCaixaPt,
        tamanhoPadrao: perfil.tamanhoPadrao, tamanhoMinimo: perfil.tamanhoMinimo, maxLinhas: perfil.maxLinhas },
      musicas: ids.map(function (id) {
        var m = mapa[id];
        return { id: id, titulo: m.titulo, slides: Divisor.ajustarBlocos(m.blocos, perfil) };
      })
    };
  }

  /**
   * @param {{titulo?:string, data?:string, musicaIds:string[]}} pedido
   */
  function iniciar(pedido) {
    pedido = pedido || {};
    var ids = (pedido.musicaIds || []).map(String);
    var mapa = carregarMusicas(ids);
    var registro = Modelos.obterRegistro('louvor');
    var base = Config.perfil('louvor');
    var data = Util.lerDataIso(pedido.data);
    var titulo = String(pedido.titulo || '').trim() || ('Noite de Louvor – ' + Util.formatarData(data));

    var copia = DriveUtil.copiarModelo(registro.templateId, titulo, registro.pastaDestinoId);
    try {
      var apres = SlidesApp.openById(copia.id);
      var analise = Modelos.analisarLouvor(apres, registro.marcador);
      var ampliada = ajustarAlturaDaCaixa(analise.caixa, base, apres.getPageHeight());
      var estilo = Formatador.lerEstilo(analise.caixa);
      var perfil = perfilComGeometria(base, estilo);

      analise.caixa.setTitle(MARCA_CAIXA); // as duplicatas herdam a marca
      Formatador.desativarAjusteAutomatico(analise.caixa);
      apres.replaceAllText('{{TITULO}}', titulo);
      apres.replaceAllText('{{DATA}}', Util.formatarData(data));

      var avisos = analise.avisos.slice();
      if (ampliada) {
        avisos.push('A caixa da letra do modelo tem ' + Math.round(ampliada.de) + ' pt de altura (cabe ' +
          'pouco texto); nesta apresentação ela foi ampliada para ' + Math.round(ampliada.para) + ' pt, para caberem ' +
          base.maxLinhas + ' linhas. Para não ver este aviso, aumente a caixa no slide 2 do modelo.');
      }
      if (!Metricas.fonteConhecida(perfil.fonte)) {
        avisos.push('Sem tabela de larguras para a fonte "' + perfil.fonte + '": a estimativa usa Verdana.');
      }
      // A ordem das tarefas é a ordem do array recebido: nunca filtrar a biblioteca pelos ids.
      var tarefas = ids.map(function (id) {
        var m = mapa[id];
        var blocos = Divisor.ajustarBlocos(m.blocos, perfil).map(function (s) {
          if (s.alerta) avisos.push(m.titulo + ': ' + s.alerta);
          return { texto: s.texto, tamanho: s.tamanho };
        });
        return { musicaId: id, titulo: m.titulo, blocos: blocos, primeiroSlideId: null };
      });
      var moldeId = analise.molde.getObjectId(); // ler antes de fechar a apresentação
      apres.saveAndClose();
      Config.registrarGeometria('louvor', estilo.larguraPt, estilo.alturaPt);

      var trabalho = {
        id: Util.gerarId('ger'),
        tipo: 'louvor',
        presentationId: copia.id,
        url: copia.url,
        titulo: titulo,
        data: data.getTime(),
        moldeId: moldeId,
        ultimoId: moldeId,
        separador: !!Config.obter('louvor.separador_entre_musicas'),
        perfil: { fonte: perfil.fonte, corTexto: perfil.corTexto, alinhamentoHorizontal: perfil.alinhamentoHorizontal,
          alinhamentoVertical: perfil.alinhamentoVertical },
        tarefas: tarefas,
        proxima: 0,
        avisos: avisos
      };
      Util.Trabalhos.salvar(trabalho);
      var resposta = resumoTarefas(trabalho);
      resposta.porLote = porLote();
      resposta.url = copia.url;
      resposta.presentationId = copia.id;
      resposta.totalSlides = tarefas.reduce(function (s, t) { return s + t.blocos.length; }, 0);
      resposta.avisos = avisos;
      return resposta;
    } catch (e) {
      DriveUtil.lixeira(copia.id);
      throw e;
    }
  }

  /** Processa as próximas `quantidade` músicas (2 a 3 por chamada). */
  function gerarLote(trabalhoId, quantidade) {
    var t = Util.Trabalhos.obter(trabalhoId);
    if (t.proxima >= t.tarefas.length) return resumoTarefas(t);
    var n = Math.max(1, Math.min(3, Number(quantidade) || porLote()));
    var apres = SlidesApp.openById(t.presentationId);
    var molde = apres.getSlideById(t.moldeId);
    Util.exigir(molde, 'O slide-molde foi removido da apresentação em geração.');
    var estiloModelo = Formatador.lerEstilo(caixaDoSlide(molde));
    var ultimo = apres.getSlideById(t.ultimoId) || molde;
    var fim = Math.min(t.tarefas.length, t.proxima + n);

    for (var i = t.proxima; i < fim; i++) {
      var tarefa = t.tarefas[i];
      var criados = [];
      var ultimoAntes = ultimo;
      try {
        if (i > 0 && t.separador) {
          var separador = ultimo.duplicate();
          criados.push(separador);
          caixaDoSlide(separador).getText().setText('');
          ultimo = separador;
        }
        tarefa.blocos.forEach(function (bloco, k) {
          var novo = ultimo.duplicate(); // a cópia entra logo depois do original
          criados.push(novo);
          Formatador.aplicar(caixaDoSlide(novo), bloco.texto,
            Formatador.estiloDoSlide(estiloModelo, t.perfil, bloco.tamanho));
          if (k === 0) tarefa.primeiroSlideId = novo.getObjectId();
          ultimo = novo;
        });
      } catch (e) {
        criados.forEach(function (s) { try { s.remove(); } catch (x) { /* já removido */ } });
        ultimo = ultimoAntes;
        t.ultimoId = ultimo.getObjectId();
        apres.saveAndClose();
        Util.Trabalhos.salvar(t);
        throw Util.ErroUsuario('Falha ao gerar "' + tarefa.titulo + '": ' + (e.message || e) +
          '. Os slides parciais desta música foram desfeitos; tente continuar.');
      }
      t.ultimoId = ultimo.getObjectId();
      t.proxima = i + 1;
    }
    apres.saveAndClose();
    Util.Trabalhos.salvar(t);
    return resumoTarefas(t);
  }

  /** Remove o slide-molde, confere a ordem gerada e registra o repertório. */
  function finalizar(trabalhoId) {
    var t = Util.Trabalhos.obter(trabalhoId);
    Util.exigir(t.proxima >= t.tarefas.length, 'A geração ainda não terminou.');
    var apres = SlidesApp.openById(t.presentationId);
    var molde = apres.getSlideById(t.moldeId);
    if (molde) molde.remove();

    var posicao = {};
    var slides = apres.getSlides();
    slides.forEach(function (s, i) { posicao[s.getObjectId()] = i; });
    var problemas = [];
    var anterior = -1;
    t.tarefas.forEach(function (tarefa, i) {
      var p = posicao[tarefa.primeiroSlideId];
      if (p === undefined) problemas.push('Música ' + (i + 1) + ' ("' + tarefa.titulo + '") não encontrada.');
      else if (p <= anterior) problemas.push('Música ' + (i + 1) + ' ("' + tarefa.titulo + '") fora de ordem.');
      else anterior = p;
    });
    var ultimo = apres.getSlideById(t.ultimoId);
    if (ultimo) {
      var caixa = Modelos.formaPorTitulo(ultimo, MARCA_CAIXA);
      if (caixa) caixa.setTitle('');
    }
    apres.saveAndClose();

    var total = t.tarefas.reduce(function (s, x) { return s + x.blocos.length; }, 0);
    var repertorioId = Repertorio.registrar({
      tipo: 'louvor',
      titulo: t.titulo,
      data: new Date(t.data),
      itens: t.tarefas.map(function (x) { return { id: x.musicaId, titulo: x.titulo, slides: x.blocos.length }; }),
      url: t.url
    });
    Util.Trabalhos.remover(t.id);
    var avisos = t.avisos.slice();
    if (problemas.length) avisos.unshift('ATENÇÃO — verificação da ordem: ' + problemas.join(' '));
    return {
      url: t.url,
      titulo: t.titulo,
      slidesTotal: slides.length,
      slidesLetra: total,
      musicas: t.tarefas.length,
      ordemConferida: problemas.length === 0,
      repertorioId: repertorioId,
      avisos: avisos
    };
  }

  function cancelar(trabalhoId) {
    var t = null;
    try { t = Util.Trabalhos.obter(trabalhoId); } catch (e) { return { cancelado: false }; }
    DriveUtil.lixeira(t.presentationId);
    Util.Trabalhos.remover(t.id);
    return { cancelado: true };
  }

  return {
    prever: prever,
    iniciar: iniciar,
    gerarLote: gerarLote,
    finalizar: finalizar,
    cancelar: cancelar
  };
})();
