/**
 * DriveUtil — cópia dos modelos e organização das pastas de saída.
 * (Nome do namespace diferente de "Drive" para não colidir com o serviço
 * avançado do Drive, caso venha a ser habilitado.)
 */
var DriveUtil = (function () {
  'use strict';

  var PASTA_PADRAO = 'Apresentações geradas';

  function subpasta(pai, nome) {
    var it = pai.getFoldersByName(nome);
    return it.hasNext() ? it.next() : pai.createFolder(nome);
  }

  /** Pasta de destino (aba Modelos) ou "Apresentações geradas" no Meu Drive, com subpasta AAAA-MM. */
  function pastaDestino(pastaId) {
    var base;
    if (pastaId) {
      try {
        base = DriveApp.getFolderById(pastaId);
      } catch (e) {
        Util.falhar('Pasta de destino não encontrada ou sem acesso (ID ' + pastaId + '). Confira a aba "Modelos".');
      }
    } else {
      base = subpasta(DriveApp.getRootFolder(), PASTA_PADRAO);
    }
    if (Config.obter('geral.subpasta_por_mes')) {
      return subpasta(base, Util.formatarData(new Date(), 'yyyy-MM'));
    }
    return base;
  }

  /**
   * Copia o modelo (o original nunca é alterado).
   * @return {{id:string, url:string, nome:string}}
   */
  function copiarModelo(templateId, nome, pastaId) {
    var modelo;
    try {
      modelo = DriveApp.getFileById(templateId);
    } catch (e) {
      Util.falhar('Modelo não encontrado ou sem acesso (ID ' + templateId + '). Peça acesso de leitor ao dono ' +
        'do arquivo ou corrija o ID na aba "Modelos".');
    }
    Util.exigir(modelo.getMimeType() === MimeType.GOOGLE_SLIDES,
      'O modelo (ID ' + templateId + ') não é uma apresentação Google Slides.');
    var copia = modelo.makeCopy(nome, pastaDestino(pastaId));
    return { id: copia.getId(), url: urlApresentacao(copia.getId()), nome: nome };
  }

  /** Envia uma cópia parcial para a lixeira (limpeza após falha ou cancelamento). */
  function lixeira(id) {
    if (!id) return false;
    try {
      DriveApp.getFileById(id).setTrashed(true);
      Log.info('Cópia enviada à lixeira:', id);
      return true;
    } catch (e) {
      Log.aviso('Não foi possível enviar à lixeira:', id, e.message);
      return false;
    }
  }

  function urlApresentacao(id) {
    return 'https://docs.google.com/presentation/d/' + id + '/edit';
  }

  function ultimaAtualizacao(id) {
    return DriveApp.getFileById(id).getLastUpdated().getTime();
  }

  return {
    pastaDestino: pastaDestino,
    copiarModelo: copiarModelo,
    lixeira: lixeira,
    urlApresentacao: urlApresentacao,
    ultimaAtualizacao: ultimaAtualizacao
  };
})();
