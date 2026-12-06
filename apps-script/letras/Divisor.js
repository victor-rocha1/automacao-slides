/**
 * Divisor — etapa B (divisão com pontuação). Função PURA e determinística.
 *
 * Para cada estrofe (ou bloco já aprovado):
 *  1. mede as linhas visuais na largura útil da caixa (Metricas);
 *  2. se cabe em `maxLinhas` no tamanho padrão, vira um slide;
 *  3. senão, quebra versos extensos em vírgula/conjunção perto do meio e
 *     escolhe, por programação dinâmica, a divisão de menor custo:
 *       - inviável: slide acima da capacidade;
 *       - penalidade alta: slide de 1 linha (órfã), corte no meio da frase,
 *         corte antes de um marcador "(2x)";
 *       - penalidade média: desequilíbrio (folga²), separar dísticos;
 *       - penalidade baixa: cada slide adicional.
 *  4. a fonte só é reduzida (até `tamanhoMinimo`) quando a divisão criaria uma
 *     linha órfã e o bloco inteiro cabe num tamanho menor; em qualquer outro
 *     caso, gera slides adicionais. Nunca abaixo de `tamanhoMinimo`.
 *
 * O mesmo texto com o mesmo perfil gera sempre o mesmo resultado.
 */
var Divisor = (function () {
  'use strict';

  function M() { return (typeof Metricas !== 'undefined') ? Metricas : require('./Metricas.js'); }
  function P() { return (typeof Parser !== 'undefined') ? Parser : require('./Parser.js'); }
  function N() { return (typeof Normalizador !== 'undefined') ? Normalizador : require('./Normalizador.js'); }

  var SEPARADOR_SLIDES = '\n---\n';

  var PESOS = {
    slide: 10,
    folga: 2,
    orfa: 60,
    meioFrase: 40,
    semPontuacao: 8,
    virgula: 3,
    pontoEVirgula: 1,
    disticos: 12,
    antesMarcador: 200,
    unidadeGrande: 1000
  };

  var PERFIL_PADRAO = {
    fonte: 'Verdana',
    tamanhoPadrao: 80,
    tamanhoMinimo: 68,
    maxLinhas: 4,
    maxLinhasProsa: 6,
    margem: 0.08,
    larguraCaixaPt: 1084.3,
    alturaCaixaPt: 491.8,
    recuoPt: 7.2,
    quebrarVersosLongos: true,
    manterMarcadores: true,
    unirEstrofesCurtas: false
  };

  var CONJUNCOES = ['e', 'que', 'mas', 'pois', 'porque', 'quando', 'onde', 'pra', 'para', 'se',
    'nem', 'ou', 'como', 'porém', 'até', 'enquanto', 'sem', 'com'];
  var RE_CONJUNCAO = new RegExp('\\s(' + CONJUNCOES.join('|') + ')\\s', 'gi');

  /** Completa um perfil parcial com os valores padrão e corrige incoerências. */
  function perfilCompleto(perfil) {
    var r = {};
    Object.keys(PERFIL_PADRAO).forEach(function (k) {
      var v = perfil ? perfil[k] : undefined;
      r[k] = (v === undefined || v === null || v === '' || (typeof v === 'number' && isNaN(v))) ? PERFIL_PADRAO[k] : v;
    });
    ['tamanhoPadrao', 'tamanhoMinimo', 'maxLinhas', 'maxLinhasProsa', 'margem', 'larguraCaixaPt',
      'alturaCaixaPt', 'recuoPt'].forEach(function (k) { r[k] = Number(r[k]); });
    if (r.tamanhoMinimo > r.tamanhoPadrao) r.tamanhoMinimo = r.tamanhoPadrao;
    r.maxLinhas = Math.max(1, Math.floor(r.maxLinhas));
    r.maxLinhasProsa = Math.max(1, Math.floor(r.maxLinhasProsa));
    return r;
  }

  function contar(texto, perfil, tamanho) {
    return M().linhasVisuais(texto, {
      fonte: perfil.fonte,
      tamanho: tamanho,
      larguraPt: M().larguraUtil(perfil)
    });
  }

  function capacidade(perfil, tamanho, max) {
    return M().capacidadeLinhas(perfil, tamanho, max);
  }

  function novoSlide(texto, tamanho, linhasVisuais, alerta) {
    var s = { texto: texto, tamanho: tamanho, linhasVisuais: linhasVisuais };
    if (alerta) s.alerta = alerta;
    return s;
  }

  /** Maior tamanho entre o padrão e o mínimo (passo de 1 pt) em que o texto cabe; null se nenhum. */
  function maiorTamanhoQueCabe(texto, perfil, max) {
    var candidatos = [perfil.tamanhoPadrao];
    for (var t = Math.ceil(perfil.tamanhoPadrao) - 1; t >= perfil.tamanhoMinimo; t--) {
      if (t < perfil.tamanhoPadrao) candidatos.push(t);
    }
    for (var i = 0; i < candidatos.length; i++) {
      if (contar(texto, perfil, candidatos[i]) <= capacidade(perfil, candidatos[i], max)) return candidatos[i];
    }
    return null;
  }

  // ------------------------------------------------------------------
  // Quebra de versos extensos
  // ------------------------------------------------------------------

  function pontosDeQuebra(verso) {
    var pontos = [];
    var m;
    var rePontuacao = /[,;:](?=\s)/g;
    while ((m = rePontuacao.exec(verso)) !== null) {
      pontos.push({ corte: m.index + 1, peso: m[0] === ',' ? 0.02 : 0 });
    }
    var reTraco = /\s[–—-]\s/g;
    while ((m = reTraco.exec(verso)) !== null) {
      pontos.push({ corte: m.index, peso: 0.05 });
    }
    RE_CONJUNCAO.lastIndex = 0;
    while ((m = RE_CONJUNCAO.exec(verso)) !== null) {
      pontos.push({ corte: m.index + 1, peso: 0.1 });
      RE_CONJUNCAO.lastIndex = m.index + 1; // permite conjunções vizinhas
    }
    return pontos;
  }

  function corteNoEspacoDoMeio(verso) {
    var meio = verso.length / 2;
    var melhor = -1;
    for (var i = 0; i < verso.length; i++) {
      if (verso.charAt(i) === ' ' && (melhor < 0 || Math.abs(i - meio) < Math.abs(melhor - meio))) melhor = i;
    }
    return melhor > 0 ? melhor : -1;
  }

  /**
   * Quebra um verso que ocupa mais de uma linha visual em vírgula, ponto e
   * vírgula, travessão ou conjunção próximos ao meio. Sem bom ponto de quebra,
   * só quebra no espaço central se o verso ocupar mais de 2 linhas visuais.
   * @return {string[]}
   */
  function quebrarVerso(verso, perfil, tamanho, profundidade) {
    perfil = perfilCompleto(perfil);
    tamanho = tamanho || perfil.tamanhoPadrao;
    profundidade = profundidade || 0;
    var linhas = contar(verso, perfil, tamanho);
    if (linhas <= 1 || profundidade >= 3 || N().marcadorLinha(verso)) return [verso];

    var n = verso.length;
    var melhor = null;
    pontosDeQuebra(verso).forEach(function (p) {
      var fracao = p.corte / n;
      if (fracao < 0.25 || fracao > 0.75) return;
      var nota = Math.abs(fracao - 0.5) + p.peso;
      if (!melhor || nota < melhor.nota) melhor = { corte: p.corte, nota: nota };
    });
    var corte = melhor ? melhor.corte : (linhas > 2 ? corteNoEspacoDoMeio(verso) : -1);
    if (corte <= 0) return [verso];

    var a = verso.slice(0, corte).trim();
    var b = verso.slice(corte).trim();
    if (!a || !b) return [verso];
    return quebrarVerso(a, perfil, tamanho, profundidade + 1)
      .concat(quebrarVerso(b, perfil, tamanho, profundidade + 1));
  }

  // ------------------------------------------------------------------
  // Programação dinâmica
  // ------------------------------------------------------------------

  /** Custo de cortar o slide entre a unidade `a` e a unidade `b`. */
  function custoFronteira(a, b) {
    if (N().marcadorLinha(b)) return PESOS.antesMarcador;
    if (N().marcadorLinha(a) || N().marcadorFim(a).vezes) return 0;
    var fim = a.trim().slice(-1);
    if (/[.!?…)"”]/.test(fim)) return 0;
    if (/[;:]/.test(fim)) return PESOS.pontoEVirgula;
    if (fim === ',') return PESOS.virgula;
    var inicio = b.trim().charAt(0);
    if (inicio && inicio !== inicio.toUpperCase() && inicio === inicio.toLowerCase()) return PESOS.meioFrase;
    return PESOS.semPontuacao;
  }

  /**
   * Particiona unidades em slides de custo mínimo.
   * @param {string[]} unidades
   * @param {function(number, number): number} medir linhas visuais das unidades [i, j)
   * @param {number} max capacidade de linhas por slide
   * @param {boolean} versos aplica a penalidade de dísticos
   * @return {Array<number[]>} intervalos [i, j)
   */
  function particionar(unidades, medir, max, versos) {
    var n = unidades.length;
    if (!n) return [];
    var custo = [0];
    var anterior = [-1];
    for (var j = 1; j <= n; j++) {
      custo[j] = Infinity;
      anterior[j] = j - 1;
      for (var i = j - 1; i >= 0; i--) {
        var linhas = medir(i, j);
        var unica = (j - i === 1);
        if (linhas > max && !unica) break;
        var c = PESOS.slide;
        c += linhas > max ? PESOS.unidadeGrande : PESOS.folga * Math.pow(max - linhas, 2);
        if (linhas === 1 && n > 1) c += PESOS.orfa;
        if (j < n) {
          c += custoFronteira(unidades[j - 1], unidades[j]);
          if (versos && n > 2 && j % 2 === 1) c += PESOS.disticos;
        }
        if (custo[i] + c < custo[j]) {
          custo[j] = custo[i] + c;
          anterior[j] = i;
        }
      }
    }
    var intervalos = [];
    var k = n;
    while (k > 0) {
      intervalos.unshift([anterior[k], k]);
      k = anterior[k];
    }
    return intervalos;
  }

  /** Ajusta o tamanho de um slide já dividido; alerta se nem o mínimo resolver. */
  function finalizarParte(texto, perfil, max) {
    var pad = perfil.tamanhoPadrao;
    var n = contar(texto, perfil, pad);
    if (n <= capacidade(perfil, pad, max)) return novoSlide(texto, pad, n);
    var t = maiorTamanhoQueCabe(texto, perfil, max);
    if (t !== null) return novoSlide(texto, t, contar(texto, perfil, t));
    var min = perfil.tamanhoMinimo;
    return novoSlide(texto, min, contar(texto, perfil, min),
      'O texto não cabe na caixa nem no tamanho mínimo (' + min + ' pt). Divida este slide.');
  }

  /** Divide um bloco de versos (uma estrofe ou um slide aprovado). */
  function processarVersos(linhas, perfil, max) {
    linhas = linhas.filter(function (l) { return String(l).trim() !== ''; });
    if (!linhas.length) return [];
    var pad = perfil.tamanhoPadrao;
    var cap = capacidade(perfil, pad, max);
    var texto = linhas.join('\n');
    var n0 = contar(texto, perfil, pad);
    if (n0 <= cap) return [novoSlide(texto, pad, n0)];

    var unidades = linhas;
    if (perfil.quebrarVersosLongos) {
      unidades = [];
      linhas.forEach(function (l) { unidades = unidades.concat(quebrarVerso(l, perfil, pad)); });
    }
    var visuais = unidades.map(function (u) { return contar(u, perfil, pad); });
    var prefixo = [0];
    visuais.forEach(function (v, i) { prefixo[i + 1] = prefixo[i] + v; });
    if (prefixo[unidades.length] <= cap) {
      return [novoSlide(unidades.join('\n'), pad, prefixo[unidades.length])];
    }

    var intervalos = particionar(unidades, function (i, j) { return prefixo[j] - prefixo[i]; }, cap, true);
    var temOrfa = intervalos.length > 1 && intervalos.some(function (iv) {
      return prefixo[iv[1]] - prefixo[iv[0]] === 1;
    });
    if (temOrfa) {
      // Regra 11.4: reduzir a fonte só para evitar a linha órfã, e nunca abaixo do mínimo.
      var candidatos = [texto, unidades.join('\n')];
      for (var c = 0; c < candidatos.length; c++) {
        var t = maiorTamanhoQueCabe(candidatos[c], perfil, max);
        if (t !== null) return [novoSlide(candidatos[c], t, contar(candidatos[c], perfil, t))];
      }
    }
    return intervalos.map(function (iv) {
      return finalizarParte(unidades.slice(iv[0], iv[1]).join('\n'), perfil, max);
    });
  }

  function unirEstrofesCurtas(estrofes, perfil) {
    var grupos = [];
    var pad = perfil.tamanhoPadrao;
    var cap = capacidade(perfil, pad, perfil.maxLinhas);
    estrofes.forEach(function (e) {
      var ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.linhas.length <= 2 && e.linhas.length <= 2 && !ultimo.unido) {
        var juntas = ultimo.linhas.concat(e.linhas);
        if (contar(juntas.join('\n'), perfil, pad) <= cap) {
          ultimo.linhas = juntas;
          ultimo.unido = true;
          return;
        }
      }
      grupos.push({ tipo: e.tipo, linhas: e.linhas.slice(), unido: false });
    });
    return grupos;
  }

  function coletarAlertas(slides) {
    var avisos = [];
    slides.forEach(function (s, i) {
      if (s.alerta) avisos.push('Slide ' + (i + 1) + ': ' + s.alerta);
    });
    return avisos;
  }

  // ------------------------------------------------------------------
  // API pública
  // ------------------------------------------------------------------

  /**
   * Divide uma letra completa em slides.
   * @param {string} texto letra colada
   * @param {Object} perfil ver PERFIL_PADRAO
   * @return {{slides: Array<{texto:string, tamanho:number, linhasVisuais:number, tipo:string, alerta?:string}>,
   *           estrofes: Array, semEstrutura: boolean, avisos: string[]}}
   */
  function dividir(texto, perfil) {
    perfil = perfilCompleto(perfil);
    var analise = P().analisar(texto, { manterMarcadores: perfil.manterMarcadores });
    var grupos = perfil.unirEstrofesCurtas
      ? unirEstrofesCurtas(analise.estrofes, perfil)
      : analise.estrofes.map(function (e) { return { tipo: e.tipo, linhas: e.linhas }; });
    var slides = [];
    grupos.forEach(function (g) {
      processarVersos(g.linhas, perfil, perfil.maxLinhas).forEach(function (s) {
        s.tipo = g.tipo;
        slides.push(s);
      });
    });
    return {
      slides: slides,
      estrofes: analise.estrofes.map(function (e) {
        return { tipo: e.tipo, rotulo: e.rotulo, linhas: e.linhas.length, repetida: e.repetida };
      }),
      semEstrutura: analise.semEstrutura,
      avisos: analise.avisos.concat(coletarAlertas(slides))
    };
  }

  /**
   * Garante que blocos já divididos (ex.: a divisão aprovada da biblioteca)
   * caibam na caixa de um modelo específico, dividindo os que não cabem.
   * Blocos que cabem ficam exatamente como estão.
   * @param {string[]} blocos
   * @param {Object} perfil
   */
  function ajustarBlocos(blocos, perfil) {
    perfil = perfilCompleto(perfil);
    var slides = [];
    (blocos || []).forEach(function (bloco, origem) {
      processarVersos(N().linhas(bloco), perfil, perfil.maxLinhas).forEach(function (s) {
        s.origem = origem;
        slides.push(s);
      });
    });
    return slides;
  }

  function unidadesDeProsa(paragrafo, perfil, tamanho, cap) {
    var frases = paragrafo.match(/[^.!?;:]+[.!?;:]+["'”’)]*\s*|[^.!?;:]+$/g) || [paragrafo];
    var unidades = [];
    frases.forEach(function (frase) {
      frase = frase.trim();
      if (!frase) return;
      if (contar(frase, perfil, tamanho) <= cap) { unidades.push(frase); return; }
      (frase.match(/[^,]+,?\s*/g) || [frase]).forEach(function (pedaco) {
        pedaco = pedaco.trim();
        if (!pedaco) return;
        if (contar(pedaco, perfil, tamanho) <= cap) { unidades.push(pedaco); return; }
        // Último recurso: grupos de palavras de até 1 linha visual.
        var atual = '';
        pedaco.split(' ').forEach(function (palavra) {
          var teste = atual ? atual + ' ' + palavra : palavra;
          if (atual && contar(teste, perfil, tamanho) > 1) {
            unidades.push(atual);
            atual = palavra;
          } else {
            atual = teste;
          }
        });
        if (atual) unidades.push(atual);
      });
    });
    return unidades;
  }

  /**
   * Divide texto corrido (ex.: Oração Especial). Cada linha digitada é um
   * parágrafo; parágrafos longos são cortados de preferência no fim de frases.
   * Parágrafos curtos vizinhos são reunidos no mesmo slide quando cabem.
   */
  function dividirProsa(texto, perfil) {
    perfil = perfilCompleto(perfil);
    var max = perfil.maxLinhasProsa || perfil.maxLinhas;
    var pad = perfil.tamanhoPadrao;
    var cap = capacidade(perfil, pad, max);
    var slides = [];
    N().linhas(texto).forEach(function (paragrafo) {
      var n = contar(paragrafo, perfil, pad);
      if (n <= cap) { slides.push(novoSlide(paragrafo, pad, n)); return; }
      var unidades = unidadesDeProsa(paragrafo, perfil, pad, cap);
      var intervalos = particionar(unidades, function (i, j) {
        return contar(unidades.slice(i, j).join(' '), perfil, pad);
      }, cap, false);
      intervalos.forEach(function (iv) {
        slides.push(finalizarParte(unidades.slice(iv[0], iv[1]).join(' '), perfil, max));
      });
    });
    var unidos = [];
    slides.forEach(function (s) {
      var ultimo = unidos[unidos.length - 1];
      if (ultimo && ultimo.linhasVisuais <= 2 && s.linhasVisuais <= 2 &&
          ultimo.tamanho === pad && s.tamanho === pad) {
        var juntos = ultimo.texto + '\n' + s.texto;
        var nn = contar(juntos, perfil, pad);
        if (nn <= cap) { unidos[unidos.length - 1] = novoSlide(juntos, pad, nn); return; }
      }
      unidos.push(s);
    });
    return unidos;
  }

  /** Mede blocos editados à mão (pré-visualização): não altera o texto. */
  function medirBlocos(blocos, perfil) {
    perfil = perfilCompleto(perfil);
    return (blocos || []).map(function (bloco) {
      var texto = N().texto(bloco);
      var pad = perfil.tamanhoPadrao;
      var linhas = contar(texto, perfil, pad);
      var cap = capacidade(perfil, pad, perfil.maxLinhas);
      var t = linhas <= cap ? pad : maiorTamanhoQueCabe(texto, perfil, perfil.maxLinhas);
      return {
        texto: texto,
        linhasVisuais: linhas,
        capacidade: cap,
        cabe: linhas <= cap,
        tamanho: t === null ? perfil.tamanhoMinimo : t,
        alerta: t === null ? 'Não cabe nem em ' + perfil.tamanhoMinimo + ' pt: será dividido na geração.' : null
      };
    });
  }

  /** Junta os blocos no formato da coluna `slides` (blocos separados por "\n---\n"). */
  function serializar(slides) {
    return (slides || []).map(function (s) {
      return N().texto(typeof s === 'string' ? s : s.texto);
    }).filter(function (t) { return t !== ''; }).join(SEPARADOR_SLIDES);
  }

  /** Lê a coluna `slides` de volta como lista de blocos. */
  function desserializar(texto) {
    var t = String(texto || '').replace(/\r\n?/g, '\n');
    return t.split(/\n[ \t]*---+[ \t]*(?:\n|$)/)
      .map(function (b) { return N().texto(b.replace(/^[ \t]*---+[ \t]*$/gm, '')); })
      .filter(function (b) { return b !== ''; });
  }

  return {
    PERFIL_PADRAO: PERFIL_PADRAO,
    PESOS: PESOS,
    SEPARADOR_SLIDES: SEPARADOR_SLIDES,
    perfilCompleto: perfilCompleto,
    quebrarVerso: quebrarVerso,
    particionar: particionar,
    maiorTamanhoQueCabe: maiorTamanhoQueCabe,
    dividir: dividir,
    ajustarBlocos: ajustarBlocos,
    dividirProsa: dividirProsa,
    medirBlocos: medirBlocos,
    serializar: serializar,
    desserializar: desserializar
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Divisor;
