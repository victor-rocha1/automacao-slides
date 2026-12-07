/**
 * GeradorMissa — substitui letras e textos nos momentos JÁ MONTADOS do modelo
 * de Missa, preservando integralmente a parte fixa e os links internos.
 *
 * Regras (modelo "1º Domingo Março", 204 slides):
 *  - o modelo é duplicado com DriveApp.makeCopy();
 *  - ficam intactos: o aviso (slide 1), os separadores vazios, os índices das
 *    Orações Eucarísticas, o separador de retorno (destino dos "Voltar") e toda a
 *    parte fixa (14 Orações Eucarísticas). Nenhum desses slides é apagado nem
 *    recriado: qualquer tentativa de apagar um slide protegido interrompe a geração;
 *  - cantos: o 1º slide do bloco do momento é o molde (título da parte + caixa
 *    do corpo); é duplicado N vezes, preenchido, e só os slides antigos daquele
 *    canto são apagados;
 *  - textos litúrgicos são trocados nos slides existentes (2ª Leitura e Oração
 *    Especial são removidas quando vazias);
 *  - Glória e Ofertório são inseridos (molde + separador) quando escolhidos e
 *    ausentes do modelo;
 *  - ao final, os links dos índices, "Mistério da Fé" e "Voltar" são conferidos
 *    pela Slides API e reapontados por ID de slide, se preciso.
 *
 * As funções de análise, planejamento e verificação são PURAS (operam sobre o
 * JSON de Slides.Presentations.get) e são testadas no Node (tests/missa.test.js).
 */
var GeradorMissa = (function () {
  'use strict';

  function D() { return (typeof Divisor !== 'undefined') ? Divisor : require('../letras/Divisor.js'); }
  function N() { return (typeof Normalizador !== 'undefined') ? Normalizador : require('../letras/Normalizador.js'); }

  var EMU_POR_PT = 12700;
  var MARCA_CORPO = '{{CORPO}}';
  var MARCA_TITULO = '{{TITULO_PARTE}}';
  var CAMPOS_API = 'pageSize,slides(objectId,pageElements(objectId,title,description,size,transform,' +
    'shape(shapeType,shapeProperties(link),text(textElements(startIndex,endIndex,textRun(content,style(link,fontSize)))))))';

  /**
   * Momentos da celebração, na ordem canônica.
   * tipo: canto | canto_multiplo | canto_ou_texto | referencia | salmo | texto | prosa
   */
  var MOMENTOS = [
    { chave: 'entrada', rotulo: 'Procissão de Entrada', tipo: 'canto', categoria: 'Entrada',
      padroes: ['procissao de entrada', 'entrada', 'canto de entrada'] },
    { chave: 'ato_penitencial', rotulo: 'Ato Penitencial', tipo: 'canto', categoria: 'Ato Penitencial',
      padroes: ['ato penitencial', 'kyrie', 'senhor tende piedade'] },
    { chave: 'gloria', rotulo: 'Glória', tipo: 'canto', categoria: 'Glória', opcional: true, inserivel: true,
      padroes: ['gloria', 'hino de louvor'] },
    { chave: 'primeira_leitura', rotulo: '1ª Leitura', tipo: 'referencia', padroes: ['1a leitura', 'primeira leitura'] },
    { chave: 'salmo', rotulo: 'Salmo', tipo: 'salmo', padroes: ['salmo', 'salmo responsorial'] },
    { chave: 'segunda_leitura', rotulo: '2ª Leitura', tipo: 'referencia', opcional: true,
      padroes: ['2a leitura', 'segunda leitura'] },
    { chave: 'aclamacao', rotulo: 'Aclamação ao Evangelho', tipo: 'canto_ou_texto', categoria: 'Aclamação',
      padroes: ['aclamacao ao evangelho', 'aclamacao'] },
    { chave: 'evangelho', rotulo: 'Evangelho', tipo: 'referencia', padroes: ['evangelho'] },
    { chave: 'preces', rotulo: 'Preces', tipo: 'texto', padroes: ['preces', 'oracao dos fieis', 'oracao da comunidade'] },
    { chave: 'ofertorio', rotulo: 'Ofertório', tipo: 'canto', categoria: 'Ofertório', opcional: true, inserivel: true,
      padroes: ['ofertorio', 'apresentacao das oferendas'] },
    { chave: 'santo', rotulo: 'Santo', tipo: 'canto', categoria: 'Santo', padroes: ['santo'] },
    { chave: 'cordeiro', rotulo: 'Cordeiro', tipo: 'canto', categoria: 'Cordeiro', padroes: ['cordeiro', 'cordeiro de deus'] },
    { chave: 'comunhao', rotulo: 'Comunhão', tipo: 'canto_multiplo', categoria: 'Comunhão', padroes: ['comunhao'] },
    { chave: 'oracao_especial', rotulo: 'Oração Especial', tipo: 'prosa', opcional: true, padroes: ['oracao especial'] },
    { chave: 'final', rotulo: 'Final', tipo: 'canto', categoria: 'Final', padroes: ['final', 'canto final'] }
  ];
  var POR_CHAVE = {};
  MOMENTOS.forEach(function (m) { POR_CHAVE[m.chave] = m; });

  /** Chaves internas de slides que nunca são alterados. */
  var FIXOS = { aviso: true, indice_oracoes: true, desconhecido: true, sem_titulo: true, fixo: true };

  // ------------------------------------------------------------------
  // Leitura do JSON da Slides API (puro)
  // ------------------------------------------------------------------

  function emPt(dimensao) {
    if (!dimensao || dimensao.magnitude === undefined) return 0;
    return dimensao.unit === 'PT' ? dimensao.magnitude : dimensao.magnitude / EMU_POR_PT;
  }

  function geometria(el) {
    var t = el.transform || {};
    var fator = t.unit === 'PT' ? 1 : 1 / EMU_POR_PT;
    var largura = el.size ? emPt(el.size.width) * (t.scaleX === undefined ? 1 : Math.abs(t.scaleX)) : 0;
    var altura = el.size ? emPt(el.size.height) * (t.scaleY === undefined ? 1 : Math.abs(t.scaleY)) : 0;
    var topo = (t.translateY || 0) * fator;
    var esquerda = (t.translateX || 0) * fator;
    return { larguraPt: largura, alturaPt: altura, topoPt: topo, esquerdaPt: esquerda, centroYPt: topo + altura / 2 };
  }

  function textoDoElemento(el) {
    var elementos = el.shape && el.shape.text ? el.shape.text.textElements || [] : [];
    return elementos.map(function (e) { return e.textRun ? e.textRun.content : ''; }).join('').replace(/\n+$/, '');
  }

  function resolverAlvo(link, ids) {
    if (!link) return null;
    if (link.pageObjectId) return { alvo: link.pageObjectId, modo: 'pageObjectId' };
    if (link.slideIndex !== undefined && link.slideIndex !== null) {
      return { alvo: ids[link.slideIndex] || null, modo: 'slideIndex' };
    }
    return null; // relativeLink (próximo/anterior) ou URL: não depende de IDs
  }

  /** Todos os links absolutos (por ID ou índice de slide) da apresentação. */
  function coletarLinks(json) {
    var ids = (json.slides || []).map(function (s) { return s.objectId; });
    var links = [];
    (json.slides || []).forEach(function (s) {
      (s.pageElements || []).forEach(function (el) {
        if (!el.shape) return;
        var r = resolverAlvo(el.shape.shapeProperties && el.shape.shapeProperties.link, ids);
        if (r) links.push({ slideId: s.objectId, elementId: el.objectId, tipo: 'forma', alvo: r.alvo, modo: r.modo });
        ((el.shape.text && el.shape.text.textElements) || []).forEach(function (te) {
          if (!te.textRun || !te.textRun.style) return;
          var rt = resolverAlvo(te.textRun.style.link, ids);
          if (!rt) return;
          links.push({
            slideId: s.objectId, elementId: el.objectId, tipo: 'texto',
            inicio: te.startIndex || 0, fim: te.endIndex, alvo: rt.alvo, modo: rt.modo,
            rotulo: te.textRun.content.replace(/\n/g, ' ').trim()
          });
        });
      });
    });
    return links;
  }

  function identificar(tituloChave) {
    if (!tituloChave) return null;
    if (/^oracoes eucaristicas/.test(tituloChave)) return 'indice_oracoes';
    if (/^oracao eucaristica/.test(tituloChave) || /^aclamacao memorial/.test(tituloChave)) return 'fixo';
    for (var i = 0; i < MOMENTOS.length; i++) {
      if (MOMENTOS[i].padroes.indexOf(tituloChave) >= 0) return MOMENTOS[i].chave;
    }
    return null;
  }

  function descreverSlide(slide, indice, alturaPagina) {
    var textuais = [];
    var caixas = [];
    (slide.pageElements || []).forEach(function (el) {
      if (!el.shape) return;
      var g = geometria(el);
      var texto = textoDoElemento(el);
      var temLink = !!(el.shape.shapeProperties && el.shape.shapeProperties.link) ||
        ((el.shape.text && el.shape.text.textElements) || []).some(function (te) {
          return te.textRun && te.textRun.style && te.textRun.style.link;
        });
      var item = { el: el, g: g, texto: texto, rodape: /^\s*@/.test(texto), temLink: temLink };
      caixas.push(item);
      if (texto.trim()) textuais.push(item);
    });
    var principais = textuais.filter(function (x) { return !x.rodape; });
    var titulo = null;
    principais.forEach(function (x) {
      if (x.g.centroYPt < alturaPagina * 0.2 && !x.temLink && (!titulo || x.g.topoPt < titulo.g.topoPt)) titulo = x;
    });
    var corpo = null;
    principais.forEach(function (x) {
      if (x === titulo) return;
      if (!corpo || x.g.larguraPt * x.g.alturaPt > corpo.g.larguraPt * corpo.g.alturaPt) corpo = x;
    });
    if (!corpo) { // caixa do corpo vazia: maior caixa de texto restante
      caixas.forEach(function (x) {
        if (x === titulo || x.rodape || x.el.shape.shapeType !== 'TEXT_BOX') return;
        if (!corpo || x.g.larguraPt * x.g.alturaPt > corpo.g.larguraPt * corpo.g.alturaPt) corpo = x;
      });
    }
    var tituloTexto = titulo ? titulo.texto.replace(/\s*\n\s*/g, ' ').trim() : '';
    return {
      id: slide.objectId,
      indice: indice,
      vazio: principais.length === 0,
      titulo: tituloTexto,
      tituloChave: N().chave(tituloTexto),
      tituloId: titulo ? titulo.el.objectId : null,
      corpoId: corpo ? corpo.el.objectId : null,
      corpoTexto: corpo ? corpo.texto : '',
      corpoGeo: corpo ? { larguraPt: corpo.g.larguraPt, alturaPt: corpo.g.alturaPt } : null,
      temLinks: textuais.some(function (x) { return x.temLink; })
    };
  }

  /**
   * Analisa a estrutura do modelo (ou da cópia).
   * @param {Object} json resultado de Slides.Presentations.get(id, { fields: CAMPOS_API })
   */
  function analisarEstrutura(json) {
    var alturaPagina = json.pageSize ? emPt(json.pageSize.height) : 810;
    var slides = (json.slides || []).map(function (s, i) { return descreverSlide(s, i, alturaPagina); });
    var avisos = [];

    // Blocos: sequências de slides não vazios entre separadores vazios.
    var blocos = [];
    var atual = null;
    slides.forEach(function (s) {
      if (s.vazio) {
        if (atual) { blocos.push(atual); atual = null; }
      } else {
        if (!atual) atual = { inicio: s.indice, slides: [] };
        atual.slides.push(s);
      }
    });
    if (atual) blocos.push(atual);
    blocos.forEach(function (b, i) {
      b.indice = i;
      b.fim = b.slides[b.slides.length - 1].indice;
      var depois = slides[b.fim + 1];
      var antes = slides[b.inicio - 1];
      b.separadorDepoisId = depois && depois.vazio ? depois.id : null;
      b.separadorAntesId = antes && antes.vazio ? antes.id : null;
    });

    // Chave de cada slide e início da parte fixa (o bloco seguinte ao "Final").
    var inicioFixo = slides.length;
    var achouFinal = false;
    for (var bi = 0; bi < blocos.length; bi++) {
      var b = blocos[bi];
      if (achouFinal) { inicioFixo = b.inicio; break; }
      var anterior = null;
      var fixoAqui = false;
      b.slides.forEach(function (s) {
        var k = identificar(s.tituloChave);
        if (!k) k = s.titulo ? 'desconhecido' : (anterior || 'sem_titulo');
        if (k === 'fixo') fixoAqui = true;
        s.chave = k;
        anterior = k;
      });
      if (fixoAqui) { inicioFixo = b.inicio; break; }
      if (b.slides.some(function (s) { return s.chave === 'final'; })) achouFinal = true;
    }
    if (!achouFinal) avisos.push('Não encontrei o momento "Final" no modelo.');
    if (inicioFixo >= slides.length) avisos.push('Não encontrei a parte fixa (Orações Eucarísticas) no modelo.');

    // Slides sem título no início da apresentação (antes do primeiro título) = aviso fixo.
    // No modelo, o aviso de silêncio fica no mesmo bloco da Procissão de Entrada.
    for (var si = 0; si < inicioFixo; si++) {
      if (slides[si].vazio) continue;
      if (slides[si].chave !== 'sem_titulo') break;
      slides[si].chave = 'aviso';
    }

    var variaveis = blocos.filter(function (bl) { return bl.inicio < inicioFixo; });
    // Blocos sem título reconhecido entre a Comunhão e o Final = Oração Especial
    // (o título dela é livre, ex.: "Oração por Juiz de Fora").
    var viuComunhao = false;
    variaveis.forEach(function (bl) {
      var chaves = bl.slides.map(function (s) { return s.chave; });
      if (chaves.every(function (k) { return k === 'aviso'; })) return;
      if (chaves.indexOf('comunhao') >= 0) viuComunhao = true;
      var desconhecido = chaves.every(function (k) { return k === 'desconhecido' || k === 'sem_titulo'; });
      if (desconhecido && viuComunhao && chaves.indexOf('final') < 0) {
        bl.slides.forEach(function (s) { s.chave = 'oracao_especial'; });
      } else if (desconhecido) {
        avisos.push('Bloco sem título reconhecido nos slides ' + (bl.inicio + 1) + '–' + (bl.fim + 1) + ': será mantido como está.');
      }
    });

    // Momentos: slides contíguos com a mesma chave dentro de um bloco.
    var momentos = [];
    variaveis.forEach(function (bl) {
      var corrente = null;
      bl.slides.forEach(function (s) {
        if (!corrente || corrente.chave !== s.chave) {
          corrente = {
            chave: s.chave, blocoIndice: bl.indice, slideIds: [], titulo: s.titulo,
            tituloId: s.tituloId, corpoId: s.corpoId, corpoTexto: s.corpoTexto, corpoGeo: s.corpoGeo,
            inicio: s.indice
          };
          momentos.push(corrente);
        }
        corrente.slideIds.push(s.id);
        corrente.fim = s.indice;
      });
    });
    momentos.forEach(function (m) {
      var bl = blocos[m.blocoIndice];
      m.blocoInteiro = m.inicio === bl.inicio && m.fim === bl.fim;
    });

    // Slides protegidos.
    var links = coletarLinks(json);
    var protegidos = {};
    slides.forEach(function (s) {
      if (s.indice >= inicioFixo || s.temLinks) protegidos[s.id] = 'parte fixa ou slide com links';
    });
    momentos.forEach(function (m) {
      if (FIXOS[m.chave]) m.slideIds.forEach(function (id) { protegidos[id] = 'slide fixo (' + m.chave + ')'; });
    });
    links.forEach(function (l) { if (l.alvo) protegidos[l.alvo] = 'destino de link'; });

    var repetidos = {};
    momentos.forEach(function (m) {
      if (FIXOS[m.chave]) return;
      if (repetidos[m.chave]) avisos.push('O momento "' + m.chave + '" aparece mais de uma vez; só o primeiro será usado.');
      repetidos[m.chave] = true;
    });

    return {
      slides: slides,
      blocos: blocos,
      momentos: momentos,
      inicioFixo: inicioFixo,
      fixosIds: slides.slice(inicioFixo).map(function (s) { return s.id; }),
      primeiroId: slides.length ? slides[0].id : null,
      protegidos: protegidos,
      links: links,
      avisos: avisos
    };
  }

  function momentoDoModelo(analise, chave) {
    return analise.momentos.filter(function (m) { return m.chave === chave; })[0] || null;
  }

  /** Lista de campos da tela "Nova Missa", na ordem do modelo. */
  function formulario(analise) {
    var presentes = [];
    var vistos = {};
    analise.momentos.forEach(function (m) {
      if (FIXOS[m.chave] || vistos[m.chave] || !POR_CHAVE[m.chave]) return;
      vistos[m.chave] = true;
      presentes.push(m.chave);
    });
    // Glória depois do Ato Penitencial (ou da Entrada); Ofertório depois das Preces (ou antes do Santo).
    function inserirDepois(chave, depoisDe) {
      if (vistos[chave]) return;
      for (var i = 0; i < depoisDe.length; i++) {
        var pos = presentes.indexOf(depoisDe[i]);
        if (pos >= 0) { presentes.splice(pos + 1, 0, chave); return; }
      }
    }
    inserirDepois('gloria', ['ato_penitencial', 'entrada']);
    inserirDepois('ofertorio', ['preces', 'evangelho']);
    return presentes.map(function (chave) {
      var def = POR_CHAVE[chave];
      var m = momentoDoModelo(analise, chave);
      return {
        chave: chave,
        rotulo: def.rotulo,
        tipo: def.tipo,
        categoria: def.categoria || null,
        opcional: !!def.opcional,
        multiplo: def.tipo === 'canto_multiplo',
        noModelo: !!m,
        tituloNoModelo: m ? m.titulo : null,
        slidesNoModelo: m ? m.slideIds.length : 0,
        exemplo: m && (def.tipo === 'referencia' || def.tipo === 'salmo' || def.tipo === 'texto')
          ? m.corpoTexto.slice(0, 160) : ''
      };
    });
  }

  // ------------------------------------------------------------------
  // Validação e planejamento (puros)
  // ------------------------------------------------------------------

  function idsDe(entrada) {
    return ((entrada && entrada.musicaIds) || []).map(String).filter(function (x) { return x; });
  }

  function textoDe(entrada, campo) {
    return N().texto(entrada && entrada[campo] !== undefined ? entrada[campo] : '');
  }

  /** @return {string[]} mensagens de erro (vazio = pedido válido) */
  function validarPedido(pedido, analise) {
    return validarCampos(pedido, formulario(analise));
  }

  /** Valida o pedido contra a lista de campos de formulario(). */
  function validarCampos(pedido, campos) {
    var erros = [];
    var momentos = (pedido && pedido.momentos) || {};
    campos.forEach(function (campo) {
      var e = momentos[campo.chave] || {};
      var ids = idsDe(e);
      switch (campo.tipo) {
        case 'canto':
        case 'canto_multiplo':
          if (!campo.opcional && !ids.length) erros.push('Escolha o canto de "' + campo.rotulo + '".');
          break;
        case 'canto_ou_texto':
          if (!ids.length && !textoDe(e, 'texto')) erros.push('Escolha um canto ou digite o texto de "' + campo.rotulo + '".');
          break;
        case 'referencia':
        case 'texto':
          if (!campo.opcional && !textoDe(e, 'texto')) erros.push('Preencha "' + campo.rotulo + '".');
          break;
        case 'salmo':
          if (!textoDe(e, 'refrao') && !textoDe(e, 'numero')) erros.push('Preencha o número e o refrão do Salmo.');
          break;
        case 'prosa':
          if (textoDe(e, 'texto') && !textoDe(e, 'titulo')) erros.push('Informe o título da Oração Especial.');
          break;
      }
    });
    return erros;
  }

  function perfilDoCorpo(perfilBase, geo) {
    return Object.assign({}, perfilBase, geo ? { larguraCaixaPt: geo.larguraPt, alturaCaixaPt: geo.alturaPt } : {});
  }

  function blocosDeCanto(ids, musicas, perfil, avisos, rotulo) {
    var saida = [];
    ids.forEach(function (id) {
      var m = musicas[id];
      if (!m) throw new Error('Música não encontrada na biblioteca (id ' + id + ').');
      if (!m.blocos.length) throw new Error('A música "' + m.titulo + '" não tem slides.');
      D().ajustarBlocos(m.blocos, perfil).forEach(function (s) {
        if (s.alerta) avisos.push(rotulo + ' — ' + m.titulo + ': ' + s.alerta);
        saida.push({ texto: s.texto, tamanho: s.tamanho });
      });
    });
    return saida;
  }

  /** Slides a apagar ao remover um momento opcional (com um separador, se o bloco inteiro sair). */
  function slidesParaRemover(m, analise) {
    var ids = m.slideIds.slice();
    if (m.blocoInteiro) {
      var bl = analise.blocos[m.blocoIndice];
      if (bl.separadorDepoisId && !analise.protegidos[bl.separadorDepoisId]) ids.push(bl.separadorDepoisId);
      else if (bl.separadorAntesId && !analise.protegidos[bl.separadorAntesId]) ids.push(bl.separadorAntesId);
    }
    return ids;
  }

  function primeiroMomento(analise, chaves) {
    for (var i = 0; i < chaves.length; i++) {
      var m = momentoDoModelo(analise, chaves[i]);
      if (m) return m;
    }
    return null;
  }

  /**
   * Monta a lista de tarefas. As inserções (Glória/Ofertório) vêm primeiro,
   * porque usam como molde slides de outros momentos que serão substituídos.
   * @param {Object} pedido { momentos: { chave: { musicaIds?, texto?, numero?, refrao?, titulo? } } }
   * @param {Object} analise analisarEstrutura(...)
   * @param {Object} musicas mapa id → { titulo, blocos }
   * @param {Object} perfilBase Config.perfil('missa')
   */
  function planejar(pedido, analise, musicas, perfilBase) {
    var momentos = (pedido && pedido.momentos) || {};
    var insercoes = [];
    var tarefas = [];
    var avisos = [];
    var perfilProsa = Object.assign({}, perfilBase, { maxLinhas: perfilBase.maxLinhasProsa || perfilBase.maxLinhas });

    formulario(analise).forEach(function (campo) {
      var def = POR_CHAVE[campo.chave];
      var e = momentos[campo.chave] || {};
      var ids = idsDe(e);
      var m = momentoDoModelo(analise, campo.chave);

      if (!m) { // Glória/Ofertório ausentes do modelo
        if (!def.inserivel || !ids.length) return;
        var depois = campo.chave === 'gloria'
          ? primeiroMomento(analise, ['ato_penitencial', 'entrada'])
          : primeiroMomento(analise, ['preces', 'evangelho']);
        var molde = campo.chave === 'gloria'
          ? primeiroMomento(analise, ['ato_penitencial', 'entrada', 'santo'])
          : primeiroMomento(analise, ['santo', 'cordeiro', 'entrada']);
        if (!depois || !molde) throw new Error('Não há onde inserir "' + def.rotulo + '" neste modelo.');
        var ancora = analise.blocos[depois.blocoIndice].separadorDepoisId;
        if (!ancora) throw new Error('Falta um slide separador vazio depois de "' + depois.titulo + '" para inserir "' + def.rotulo + '".');
        insercoes.push({
          tipo: 'inserir', chave: campo.chave, rotulo: def.rotulo, descricao: def.rotulo + ' (novo)',
          moldeId: molde.slideIds[0], corpoId: molde.corpoId, tituloId: molde.tituloId, ancoraId: ancora,
          novoTitulo: def.rotulo,
          blocos: blocosDeCanto(ids, musicas, perfilDoCorpo(perfilBase, molde.corpoGeo), avisos, def.rotulo)
        });
        return;
      }

      var base = { chave: m.chave, rotulo: def.rotulo, descricao: def.rotulo, slideIds: m.slideIds.slice() };
      var perfil = perfilDoCorpo(perfilBase, m.corpoGeo);
      var texto;
      switch (def.tipo) {
        case 'canto':
        case 'canto_multiplo':
          if (ids.length) {
            tarefas.push(Object.assign(base, {
              tipo: 'substituir', moldeId: m.slideIds[0], corpoId: m.corpoId, tituloId: m.tituloId, novoTitulo: null,
              blocos: blocosDeCanto(ids, musicas, perfil, avisos, def.rotulo)
            }));
          } else if (def.opcional) {
            tarefas.push(Object.assign(base, { tipo: 'remover', slideIds: slidesParaRemover(m, analise) }));
          }
          return;
        case 'canto_ou_texto':
          if (ids.length) {
            tarefas.push(Object.assign(base, {
              tipo: 'substituir', moldeId: m.slideIds[0], corpoId: m.corpoId, tituloId: m.tituloId, novoTitulo: null,
              blocos: blocosDeCanto(ids, musicas, perfil, avisos, def.rotulo)
            }));
            return;
          }
          texto = textoDe(e, 'texto');
          break;
        case 'referencia':
        case 'texto':
          texto = textoDe(e, 'texto');
          break;
        case 'salmo':
          var numero = textoDe(e, 'numero');
          texto = [numero ? (/^\d/.test(numero) ? 'Salmo ' + numero : numero) : '', textoDe(e, 'refrao')]
            .filter(function (x) { return x; }).join('\n');
          break;
        case 'prosa':
          texto = textoDe(e, 'texto');
          if (texto) {
            var slides = D().dividirProsa(texto, perfilDoCorpo(perfilProsa, m.corpoGeo));
            slides.forEach(function (s) { if (s.alerta) avisos.push(def.rotulo + ': ' + s.alerta); });
            tarefas.push(Object.assign(base, {
              tipo: 'substituir', moldeId: m.slideIds[0], corpoId: m.corpoId, tituloId: m.tituloId,
              novoTitulo: textoDe(e, 'titulo').replace(/\n/g, ' ') || def.rotulo,
              blocos: slides.map(function (s) { return { texto: s.texto, tamanho: s.tamanho }; })
            }));
          } else {
            tarefas.push(Object.assign(base, { tipo: 'remover', slideIds: slidesParaRemover(m, analise) }));
          }
          return;
      }
      if (!texto) {
        if (def.opcional) tarefas.push(Object.assign(base, { tipo: 'remover', slideIds: slidesParaRemover(m, analise) }));
        return;
      }
      var perfilTexto = Object.assign({}, perfil, { maxLinhas: perfilBase.maxLinhasProsa || perfil.maxLinhas });
      var tamanho = D().maiorTamanhoQueCabe(texto, D().perfilCompleto(perfilTexto), perfilTexto.maxLinhas);
      if (tamanho === null) {
        tamanho = perfilBase.tamanhoMinimo;
        avisos.push(def.rotulo + ': o texto não cabe num slide nem em ' + tamanho + ' pt. Encurte-o.');
      }
      tarefas.push(Object.assign(base, {
        tipo: 'texto', slideId: m.slideIds[0], corpoId: m.corpoId, texto: texto, tamanho: tamanho,
        extras: m.slideIds.slice(1)
      }));
    });

    var todas = insercoes.concat(tarefas);
    todas.forEach(function (t) {
      (t.tipo === 'remover' ? t.slideIds : (t.extras || []).concat(t.tipo === 'substituir' ? t.slideIds : []))
        .forEach(function (id) {
          if (analise.protegidos[id]) {
            throw new Error('Tentativa de apagar um slide protegido (' + analise.protegidos[id] + ') em "' + t.rotulo + '".');
          }
        });
    });
    return { tarefas: todas, avisos: avisos };
  }

  // ------------------------------------------------------------------
  // Verificação pós-geração (pura)
  // ------------------------------------------------------------------

  function linkAtual(el, l) {
    if (!el || !el.shape) return null;
    if (l.tipo === 'forma') return el.shape.shapeProperties ? el.shape.shapeProperties.link || null : null;
    var achado = null;
    ((el.shape.text && el.shape.text.textElements) || []).forEach(function (te) {
      if (achado || !te.textRun || !te.textRun.style || !te.textRun.style.link) return;
      var ini = te.startIndex || 0;
      if (ini <= l.inicio && te.endIndex >= l.fim) achado = te.textRun.style.link;
    });
    return achado;
  }

  /**
   * Compara a apresentação gerada com o retrato tirado da cópia antes das mudanças.
   * @return {{problemas:string[], reparos:Object[], linksVerificados:number, linksReparados:number}}
   */
  function verificar(json, retrato) {
    var ids = (json.slides || []).map(function (s) { return s.objectId; });
    var existe = {};
    ids.forEach(function (id) { existe[id] = true; });
    var elementos = {};
    (json.slides || []).forEach(function (s) {
      (s.pageElements || []).forEach(function (el) { elementos[el.objectId] = el; });
    });
    var problemas = [];
    var reparos = [];

    if (retrato.primeiroId && ids[0] !== retrato.primeiroId) problemas.push('O slide 1 (aviso) não está mais na primeira posição.');
    var faltando = retrato.protegidosIds.filter(function (id) { return !existe[id]; });
    if (faltando.length) problemas.push(faltando.length + ' slide(s) protegido(s) desapareceram: ' + faltando.join(', ') + '.');
    if (retrato.fixosIds.length) {
      var p = ids.indexOf(retrato.fixosIds[0]);
      var trecho = p >= 0 ? ids.slice(p, p + retrato.fixosIds.length) : [];
      if (trecho.join('|') !== retrato.fixosIds.join('|')) problemas.push('A sequência das Orações Eucarísticas foi alterada.');
    }

    var reparados = 0;
    retrato.links.forEach(function (l) {
      if (!existe[l.alvo]) {
        problemas.push('Link "' + (l.rotulo || l.tipo) + '" aponta para um slide removido.');
        return;
      }
      var el = elementos[l.elementId];
      if (!el) { problemas.push('A caixa com o link "' + (l.rotulo || l.tipo) + '" foi removida.'); return; }
      var atual = resolverAlvo(linkAtual(el, l), ids);
      if (atual && atual.alvo === l.alvo && atual.modo === 'pageObjectId') return;
      reparados++;
      if (l.tipo === 'forma') {
        reparos.push({ updateShapeProperties: { objectId: l.elementId, shapeProperties: { link: { pageObjectId: l.alvo } }, fields: 'link' } });
      } else {
        reparos.push({ updateTextStyle: {
          objectId: l.elementId,
          textRange: { type: 'FIXED_RANGE', startIndex: l.inicio, endIndex: l.fim },
          style: { link: { pageObjectId: l.alvo } },
          fields: 'link'
        } });
      }
    });
    return { problemas: problemas, reparos: reparos, linksVerificados: retrato.links.length, linksReparados: reparados };
  }

  // ------------------------------------------------------------------
  // Execução no Apps Script
  // ------------------------------------------------------------------

  function lerJson(presentationId) {
    return Slides.Presentations.get(presentationId, { fields: CAMPOS_API });
  }

  function porLote() {
    var n = Math.round(Number(Config.obter('geral.itens_por_lote')) || 3);
    return Math.max(1, Math.min(3, n));
  }

  /** Estrutura do modelo para a tela "Nova Missa" (em cache até o modelo mudar). */
  function estruturaDoModelo(templateId, semCache) {
    var id = templateId || Modelos.obterRegistro('missa').templateId;
    var chaveCache = 'missa:estrutura:v1:' + id + ':' + DriveUtil.ultimaAtualizacao(id);
    var cache = Util.cacheCompartilhado();
    if (!semCache) {
      var emCache = Util.cacheLer(cache, chaveCache);
      if (emCache) return emCache;
    }
    var analise = analisarEstrutura(lerJson(id));
    var fixos = analise.slides.length - analise.inicioFixo;
    var resultado = {
      templateId: id,
      momentos: formulario(analise),
      resumo: [
        analise.slides.length + ' slides; ' + analise.momentos.filter(function (m) { return !FIXOS[m.chave]; }).length +
          ' momentos variáveis; parte fixa a partir do slide ' + (analise.inicioFixo + 1) + ' (' + fixos + ' slides).',
        analise.links.length + ' links internos; ' + Object.keys(analise.protegidos).length + ' slides protegidos.',
        'Momentos: ' + analise.momentos.filter(function (m) { return !FIXOS[m.chave]; })
          .map(function (m) { return (POR_CHAVE[m.chave] ? POR_CHAVE[m.chave].rotulo : m.chave) + ' (' + m.slideIds.length + ')'; })
          .join(', ') + '.'
      ],
      avisos: analise.avisos
    };
    Util.cacheGravar(cache, chaveCache, resultado, 6 * 60 * 60);
    return resultado;
  }

  function forma(slide, id) {
    var el = id ? slide.getPageElementById(id) : null;
    return el ? el.asShape() : null;
  }

  function idsEmOrdem(apres) {
    return apres.getSlides().map(function (s) { return s.getObjectId(); });
  }

  /**
   * Copia um slide para a posição `indice` (insertSlide). Se a cópia direta não
   * estiver disponível, duplica e move, conferindo a posição final.
   */
  function inserirCopia(apres, origem, indice) {
    try {
      return apres.insertSlide(indice, origem);
    } catch (e) {
      Log.aviso('insertSlide indisponível, usando duplicate + move:', e.message);
    }
    var proximoId = idsEmOrdem(apres)[indice] || null;
    var copia = origem.duplicate();
    var copiaId = copia.getObjectId();
    function posicionada() {
      var ids = idsEmOrdem(apres);
      var p = ids.indexOf(copiaId);
      return proximoId ? ids[p + 1] === proximoId : p === ids.length - 1;
    }
    if (posicionada()) return copia;
    var ids = idsEmOrdem(apres);
    var alvo = proximoId ? ids.indexOf(proximoId) : ids.length - 1;
    var candidatos = [alvo, alvo - 1, alvo + 1];
    for (var i = 0; i < candidatos.length; i++) {
      if (candidatos[i] < 0 || candidatos[i] > ids.length - 1) continue;
      copia.move(candidatos[i]);
      if (posicionada()) return copia;
    }
    copia.remove();
    throw new Error('Não foi possível posicionar a cópia do slide.');
  }

  function preencher(slide, tarefa, bloco, k, estiloModelo, contexto) {
    var corpo = Modelos.formaPorTitulo(slide, MARCA_CORPO);
    Util.exigir(corpo, 'Caixa do corpo não encontrada na cópia do molde de "' + tarefa.rotulo + '".');
    Formatador.aplicar(corpo, bloco.texto, Formatador.estiloDoSlide(estiloModelo, contexto.perfil, bloco.tamanho));
    corpo.setTitle('');
    var titulo = Modelos.formaPorTitulo(slide, MARCA_TITULO);
    if (titulo) {
      if (tarefa.novoTitulo) Formatador.trocarTexto(titulo, tarefa.novoTitulo);
      if (!contexto.tituloEmTodos && k > 0) titulo.getText().setText('');
      titulo.setTitle('');
    }
  }

  function apagar(apres, ids, contexto, rotulo) {
    ids.forEach(function (id) {
      if (contexto.protegidos[id]) {
        throw new Error('Bloqueado: o slide ' + id + ' é protegido (' + contexto.protegidos[id] + ') e não pode ser apagado (' + rotulo + ').');
      }
    });
    ids.forEach(function (id) {
      var s = apres.getSlideById(id);
      if (s) s.remove();
    });
  }

  function executarTarefa(apres, tarefa, contexto) {
    var criados = [];
    var marcados = [];
    try {
      if (tarefa.tipo === 'remover') {
        apagar(apres, tarefa.slideIds, contexto, tarefa.rotulo);
        return;
      }
      if (tarefa.tipo === 'texto') {
        var slide = apres.getSlideById(tarefa.slideId);
        Util.exigir(slide, 'Slide de "' + tarefa.rotulo + '" não encontrado na cópia.');
        var corpo = forma(slide, tarefa.corpoId);
        Util.exigir(corpo, 'Caixa de texto de "' + tarefa.rotulo + '" não encontrada.');
        Formatador.aplicar(corpo, tarefa.texto,
          Formatador.estiloDoSlide(Formatador.lerEstilo(corpo), contexto.perfil, tarefa.tamanho));
        apagar(apres, tarefa.extras || [], contexto, tarefa.rotulo);
        return;
      }

      // substituir / inserir: marca as caixas do molde e copia o slide N vezes.
      var molde = apres.getSlideById(tarefa.moldeId);
      Util.exigir(molde, 'Slide-molde de "' + tarefa.rotulo + '" não encontrado na cópia.');
      var corpoMolde = forma(molde, tarefa.corpoId);
      Util.exigir(corpoMolde, 'Caixa do corpo do molde de "' + tarefa.rotulo + '" não encontrada.');
      var tituloMolde = forma(molde, tarefa.tituloId);
      var estiloModelo = Formatador.lerEstilo(corpoMolde);
      marcados.push({ forma: corpoMolde, titulo: corpoMolde.getTitle() });
      corpoMolde.setTitle(MARCA_CORPO);
      if (tituloMolde) {
        marcados.push({ forma: tituloMolde, titulo: tituloMolde.getTitle() });
        tituloMolde.setTitle(MARCA_TITULO);
      }

      if (tarefa.tipo === 'substituir') {
        // Cada cópia entra logo depois do molde: percorrer de trás para frente mantém a ordem.
        for (var k = tarefa.blocos.length - 1; k >= 0; k--) {
          var novo = molde.duplicate();
          criados.unshift(novo);
          preencher(novo, tarefa, tarefa.blocos[k], k, estiloModelo, contexto);
        }
        apagar(apres, tarefa.slideIds, contexto, tarefa.rotulo);
        marcados = []; // o molde foi apagado junto com os slides antigos
      } else if (tarefa.tipo === 'inserir') {
        var ancora = apres.getSlideById(tarefa.ancoraId);
        Util.exigir(ancora, 'Separador de referência para "' + tarefa.rotulo + '" não encontrado.');
        var a = idsEmOrdem(apres).indexOf(tarefa.ancoraId);
        tarefa.blocos.forEach(function (bloco, i) {
          var copia = inserirCopia(apres, molde, a + 1 + i);
          criados.push(copia);
          preencher(copia, tarefa, bloco, i, estiloModelo, contexto);
        });
        criados.push(inserirCopia(apres, ancora, a + 1 + tarefa.blocos.length)); // novo separador
      }
      marcados.forEach(function (m) { m.forma.setTitle(m.titulo || ''); });
      tarefa.novosIds = criados.map(function (s) { return s.getObjectId(); });
    } catch (e) {
      criados.forEach(function (s) { try { s.remove(); } catch (x) { /* já removido */ } });
      marcados.forEach(function (m) { try { m.forma.setTitle(m.titulo || ''); } catch (x) { /* ignorado */ } });
      throw e;
    }
  }

  function carregarMusicas(pedido) {
    var ids = [];
    Object.keys((pedido && pedido.momentos) || {}).forEach(function (k) {
      ids = ids.concat(idsDe(pedido.momentos[k]));
    });
    return ids.length ? Biblioteca.obterVarios(ids) : {};
  }

  /**
   * @param {{titulo?:string, data?:string, momentos:Object}} pedido
   */
  function iniciar(pedido) {
    pedido = pedido || {};
    var registro = Modelos.obterRegistro('missa');
    // Validação antes de copiar, com a estrutura (em cache) do modelo.
    var estrutura = estruturaDoModelo(registro.templateId);
    var erros = validarCampos(pedido, estrutura.momentos);
    Util.exigir(!erros.length, erros.join('\n'));

    var musicas = carregarMusicas(pedido);
    var data = Util.lerDataIso(pedido.data);
    var titulo = String(pedido.titulo || '').trim() || ('Missa – ' + Util.formatarData(data));
    var perfilBase = Config.perfil('missa');

    var copia = DriveUtil.copiarModelo(registro.templateId, titulo, registro.pastaDestinoId);
    try {
      var analise = analisarEstrutura(lerJson(copia.id));
      var erros2 = validarPedido(pedido, analise);
      Util.exigir(!erros2.length, erros2.join('\n'));
      var plano;
      try {
        plano = planejar(pedido, analise, musicas, perfilBase);
      } catch (e) {
        throw Util.ErroUsuario(e.message);
      }
      var corpoEntrada = primeiroMomento(analise, ['entrada', 'comunhao', 'final']);
      if (corpoEntrada && corpoEntrada.corpoGeo) {
        Config.registrarGeometria('missa', corpoEntrada.corpoGeo.larguraPt, corpoEntrada.corpoGeo.alturaPt);
      }
      var trabalho = {
        id: Util.gerarId('ger'),
        tipo: 'missa',
        presentationId: copia.id,
        url: copia.url,
        titulo: titulo,
        data: data.getTime(),
        tarefas: plano.tarefas,
        proxima: 0,
        perfil: { fonte: perfilBase.fonte, corTexto: perfilBase.corTexto, alinhamentoHorizontal: perfilBase.alinhamentoHorizontal,
          alinhamentoVertical: perfilBase.alinhamentoVertical },
        tituloEmTodos: !!Config.obter('missa.titulo_em_todos_slides'),
        protegidos: analise.protegidos,
        retrato: {
          primeiroId: analise.primeiroId,
          fixosIds: analise.fixosIds,
          protegidosIds: Object.keys(analise.protegidos),
          links: analise.links
        },
        itens: Object.keys(pedido.momentos || {}).map(function (k) {
          var e = pedido.momentos[k];
          return { momento: k, musicas: idsDe(e).map(function (id) { return { id: id, titulo: musicas[id] ? musicas[id].titulo : id }; }),
            texto: e && (e.texto || e.refrao) ? String(e.texto || e.refrao).slice(0, 200) : undefined };
        }),
        avisos: analise.avisos.concat(plano.avisos)
      };
      Util.Trabalhos.salvar(trabalho);
      return {
        trabalhoId: trabalho.id,
        feitos: 0,
        total: plano.tarefas.length,
        concluido: plano.tarefas.length === 0,
        atual: plano.tarefas.length ? plano.tarefas[0].descricao : null,
        porLote: porLote(),
        url: copia.url,
        presentationId: copia.id,
        avisos: trabalho.avisos
      };
    } catch (e) {
      DriveUtil.lixeira(copia.id);
      throw e;
    }
  }

  function resumo(t) {
    return {
      trabalhoId: t.id,
      feitos: t.proxima,
      total: t.tarefas.length,
      concluido: t.proxima >= t.tarefas.length,
      atual: t.proxima < t.tarefas.length ? t.tarefas[t.proxima].descricao : null
    };
  }

  function gerarLote(trabalhoId, quantidade) {
    var t = Util.Trabalhos.obter(trabalhoId);
    if (t.proxima >= t.tarefas.length) return resumo(t);
    var n = Math.max(1, Math.min(3, Number(quantidade) || porLote()));
    var apres = SlidesApp.openById(t.presentationId);
    var contexto = { perfil: t.perfil, tituloEmTodos: t.tituloEmTodos, protegidos: t.protegidos };
    var fim = Math.min(t.tarefas.length, t.proxima + n);
    for (var i = t.proxima; i < fim; i++) {
      try {
        executarTarefa(apres, t.tarefas[i], contexto);
      } catch (e) {
        apres.saveAndClose();
        Util.Trabalhos.salvar(t);
        throw Util.ErroUsuario('Falha em "' + t.tarefas[i].rotulo + '": ' + (e.message || e) +
          '. As alterações deste momento foram desfeitas.');
      }
      t.proxima = i + 1;
    }
    apres.saveAndClose();
    Util.Trabalhos.salvar(t);
    return resumo(t);
  }

  /** Verifica e repara os links internos e a parte fixa; registra o repertório. */
  function finalizar(trabalhoId) {
    var t = Util.Trabalhos.obter(trabalhoId);
    Util.exigir(t.proxima >= t.tarefas.length, 'A geração ainda não terminou.');
    var json = lerJson(t.presentationId);
    var v = verificar(json, t.retrato);
    if (v.reparos.length) {
      Slides.Presentations.batchUpdate({ requests: v.reparos }, t.presentationId);
      var v2 = verificar(lerJson(t.presentationId), t.retrato);
      v.problemas = v2.problemas;
      if (v2.reparos.length) v.problemas.push(v2.reparos.length + ' link(s) não puderam ser reparados.');
    }
    var repertorioId = Repertorio.registrar({ tipo: 'missa', titulo: t.titulo, data: new Date(t.data), itens: t.itens, url: t.url });
    Util.Trabalhos.remover(t.id);
    var avisos = t.avisos.slice();
    if (v.problemas.length) avisos.unshift('ATENÇÃO — verificação pós-geração: ' + v.problemas.join(' '));
    return {
      url: t.url,
      titulo: t.titulo,
      slidesTotal: (json.slides || []).length,
      linksVerificados: v.linksVerificados,
      linksReparados: v.linksReparados,
      verificacaoOk: v.problemas.length === 0,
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
    MOMENTOS: MOMENTOS,
    CAMPOS_API: CAMPOS_API,
    analisarEstrutura: analisarEstrutura,
    coletarLinks: coletarLinks,
    formulario: formulario,
    validarPedido: validarPedido,
    validarCampos: validarCampos,
    planejar: planejar,
    verificar: verificar,
    estruturaDoModelo: estruturaDoModelo,
    iniciar: iniciar,
    gerarLote: gerarLote,
    finalizar: finalizar,
    cancelar: cancelar
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = GeradorMissa;
