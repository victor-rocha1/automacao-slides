/**
 * Repertorio — histórico das apresentações geradas (aba "Repertorios").
 * Guarda a ordem exata gerada (itens_json) e o link da apresentação.
 */
var Repertorio = (function () {
  'use strict';

  var ABA = 'Repertorios';
  var COLUNAS = ['id', 'data', 'tipo', 'titulo', 'itens_json', 'link', 'criado_por'];

  function abaRepertorios() {
    Config.garantirEstrutura();
    return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA);
  }

  /**
   * @param {{tipo:'louvor'|'missa', titulo:string, data?:Date, itens:Array, url:string}} registro
   * @return {string} id do repertório
   */
  function registrar(registro) {
    var id = Util.gerarId('rep');
    var itens = JSON.stringify(registro.itens || []);
    if (itens.length > 45000) itens = itens.slice(0, 45000);
    var lock = LockService.getDocumentLock();
    lock.waitLock(20000);
    try {
      var aba = abaRepertorios();
      aba.appendRow([
        id,
        registro.data || new Date(),
        registro.tipo,
        Util.celulaSegura(registro.titulo || ''),
        itens,
        '',
        Util.emailUsuario()
      ]);
      var linha = aba.getLastRow();
      aba.getRange(linha, COLUNAS.indexOf('link') + 1)
        .setFormula('=HYPERLINK("' + Util.escaparFormula(registro.url) + '","Abrir apresentação")');
      aba.getRange(linha, COLUNAS.indexOf('data') + 1).setNumberFormat('dd/mm/yyyy hh:mm');
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
    return id;
  }

  /** Últimos repertórios (mais recentes primeiro). */
  function recentes(limite) {
    var aba = abaRepertorios();
    var ultima = aba.getLastRow();
    if (ultima < 2) return [];
    var n = Math.min(limite || 10, ultima - 1);
    var valores = aba.getRange(ultima - n + 1, 1, n, COLUNAS.length).getValues();
    var formulas = aba.getRange(ultima - n + 1, COLUNAS.indexOf('link') + 1, n, 1).getFormulas();
    return valores.map(function (v, i) {
      var m = /HYPERLINK\("([^"]+)"/i.exec(formulas[i][0] || '');
      return { id: v[0], data: v[1], tipo: v[2], titulo: v[3], url: m ? m[1] : String(v[5] || '') };
    }).reverse();
  }

  return { ABA: ABA, COLUNAS: COLUNAS, registrar: registrar, recentes: recentes };
})();
