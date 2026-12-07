/**
 * Formatador — escreve texto numa caixa com estilo EXPLÍCITO.
 *
 * Corrige a causa raiz das "letras pequenas" (estudo, 4.1.1): nada é herdado
 * por acaso. O ajuste automático é desativado e fonte, tamanho, cor,
 * alinhamento e espaçamento são aplicados em todo o texto inserido.
 */
var Formatador = (function () {
  'use strict';

  /**
   * Lê o estilo e a geometria de uma caixa do modelo.
   * A cor (objeto Color) só vale dentro da execução atual: não guardar no cache.
   */
  function lerEstilo(forma) {
    var estilo = {
      larguraPt: forma.getWidth(),
      alturaPt: forma.getHeight(),
      fonte: null,
      tamanho: null,
      cor: null,
      alinhamento: SlidesApp.ParagraphAlignment.CENTER
    };
    try {
      var texto = forma.getText();
      var trecho = texto.getLength() > 1 ? texto.getRange(0, 1) : texto;
      var ts = trecho.getTextStyle();
      estilo.fonte = ts.getFontFamily();
      estilo.tamanho = ts.getFontSize();
      try { estilo.cor = ts.getForegroundColor(); } catch (e) { estilo.cor = null; }
      var alinhamento = texto.getParagraphStyle().getParagraphAlignment();
      if (alinhamento && String(alinhamento) !== 'UNSUPPORTED') estilo.alinhamento = alinhamento;
    } catch (e) {
      Log.aviso('Estilo da caixa não lido por completo:', e.message);
    }
    return estilo;
  }

  /**
   * Monta o estilo de um slide a partir do estilo do modelo e do perfil.
   * @param {Object} estiloModelo resultado de lerEstilo
   * @param {Object} perfil Config.perfil(...)
   * @param {number} tamanho tamanho decidido pelo Divisor
   */
  function estiloDoSlide(estiloModelo, perfil, tamanho) {
    // Padrão: centralizado nas duas direções. "MODELO" (ou valor inválido) mantém o da caixa do modelo.
    var horizontal = String(perfil.alinhamentoHorizontal || 'CENTER').trim().toUpperCase();
    var vertical = String(perfil.alinhamentoVertical || 'MIDDLE').trim().toUpperCase();
    return {
      fonte: perfil.fonte || estiloModelo.fonte,
      tamanho: tamanho,
      cor: perfil.corTexto ? null : estiloModelo.cor,
      corHex: /^#[0-9a-f]{6}$/i.test(perfil.corTexto || '') ? perfil.corTexto : null,
      alinhamento: (horizontal !== 'MODELO' && SlidesApp.ParagraphAlignment[horizontal]) ||
        estiloModelo.alinhamento || SlidesApp.ParagraphAlignment.CENTER,
      alinhamentoVertical: vertical === 'MODELO' ? '' : vertical
    };
  }

  function desativarAjusteAutomatico(forma) {
    try {
      forma.getAutofit().disableAutofit();
    } catch (e) {
      // Formas sem suporte a ajuste automático: nada a fazer.
    }
  }

  /**
   * Substitui o texto da caixa e aplica o estilo explicitamente.
   * @param {GoogleAppsScript.Slides.Shape} forma
   * @param {string} texto linhas separadas por "\n"
   * @param {Object} estilo resultado de estiloDoSlide
   */
  function aplicar(forma, texto, estilo) {
    desativarAjusteAutomatico(forma);
    var conteudo = String(texto || '').replace(/\r\n?/g, '\n');
    var tr = forma.getText();
    tr.setText(conteudo);
    if (conteudo) {
      var ts = tr.getTextStyle();
      if (estilo.fonte) ts.setFontFamily(estilo.fonte);
      if (estilo.tamanho) ts.setFontSize(estilo.tamanho);
      try {
        if (estilo.corHex) ts.setForegroundColor(estilo.corHex);
        else if (estilo.cor) ts.setForegroundColor(estilo.cor);
      } catch (e) {
        Log.aviso('Cor não aplicada (mantida a do modelo):', e.message);
      }
      var ps = tr.getParagraphStyle();
      ps.setParagraphAlignment(estilo.alinhamento || SlidesApp.ParagraphAlignment.CENTER);
      ps.setLineSpacing(100);
      ps.setSpaceAbove(0);
      ps.setSpaceBelow(0);
    }
    if (estilo.alinhamentoVertical && SlidesApp.ContentAlignment[estilo.alinhamentoVertical]) {
      forma.setContentAlignment(SlidesApp.ContentAlignment[estilo.alinhamentoVertical]);
    }
    desativarAjusteAutomatico(forma); // setText pode reativar o ajuste herdado
  }

  /** Troca só o texto, mantendo o estilo do primeiro caractere (ex.: título da parte). */
  function trocarTexto(forma, texto) {
    var tr = forma.getText();
    if (tr.asString().replace(/\n$/, '') === texto) return;
    tr.setText(String(texto || ''));
  }

  return {
    lerEstilo: lerEstilo,
    estiloDoSlide: estiloDoSlide,
    aplicar: aplicar,
    trocarTexto: trocarTexto,
    desativarAjusteAutomatico: desativarAjusteAutomatico
  };
})();
