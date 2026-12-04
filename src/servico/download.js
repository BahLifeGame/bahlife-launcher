// Baixa o zip do jogo, mostrando o progresso, e confere o SHA-256.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { ErroLauncher, converterErro } = require('./erros');
const rede = require('./rede');

// Espaço livre no disco onde fica a pasta (em bytes), ou null se não der para saber.
async function espacoLivre(pasta) {
  try {
    const s = await fs.promises.statfs(pasta);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

async function apagarSeExistir(arquivo) {
  await fs.promises.rm(arquivo, { force: true }).catch(() => {});
}

/**
 * Baixa `endereco` para `destino` e confere o hash.
 * aoProgresso({ feito, total, velocidade }) é chamado várias vezes por segundo.
 * Se o hash não bater, o arquivo é apagado e dá o erro "hash_diferente".
 */
async function baixar(endereco, destino, sha256Esperado, { tamanhoMaximo, aoProgresso = () => {} } = {}) {
  await fs.promises.mkdir(path.dirname(destino), { recursive: true });
  await apagarSeExistir(destino);

  const res = await rede.pedir(endereco, { tempoLimite: 30000 });
  const total = Number(res.headers['content-length']) || 0;
  if (tamanhoMaximo && total > tamanhoMaximo) {
    res.destroy();
    throw new ErroLauncher('arquivo_grande', `${total} bytes`);
  }

  // Precisa de espaço para o zip e para o jogo aberto (aprox. 2,5x o zip).
  const livre = await espacoLivre(path.dirname(destino));
  if (total && livre !== null && livre < total * 2.5 + 200 * 1024 ** 2) {
    res.destroy();
    throw new ErroLauncher('sem_espaco', `livre ${livre}, precisa de ${Math.ceil(total * 2.5)}`);
  }

  const hash = crypto.createHash('sha256');
  let feito = 0;
  let ultimoAviso = 0;
  let marcaVelocidade = { tempo: Date.now(), feito: 0 };
  let velocidade = 0;

  const contador = new Transform({
    transform(pedaco, _cod, pronto) {
      feito += pedaco.length;
      if (tamanhoMaximo && feito > tamanhoMaximo) {
        pronto(new ErroLauncher('arquivo_grande', `${feito} bytes`));
        return;
      }
      hash.update(pedaco);
      const agora = Date.now();
      if (agora - marcaVelocidade.tempo >= 1000) {
        velocidade = ((feito - marcaVelocidade.feito) * 1000) / (agora - marcaVelocidade.tempo);
        marcaVelocidade = { tempo: agora, feito };
      }
      if (agora - ultimoAviso >= 150) {
        ultimoAviso = agora;
        aoProgresso({ feito, total, velocidade });
      }
      pronto(null, pedaco);
    },
  });

  try {
    await pipeline(res, contador, fs.createWriteStream(destino));
  } catch (e) {
    await apagarSeExistir(destino);
    const erro = converterErro(e);
    // A conexão caiu no meio do caminho.
    if (erro.codigo === 'desconhecido' && /aborted|premature|socket hang up/i.test(erro.detalhe)) {
      throw new ErroLauncher('download_incompleto', erro.detalhe);
    }
    throw erro;
  }
  aoProgresso({ feito, total, velocidade });

  if (total && feito !== total) {
    await apagarSeExistir(destino);
    throw new ErroLauncher('download_incompleto', `${feito} de ${total} bytes`);
  }

  const obtido = hash.digest('hex');
  if (obtido !== sha256Esperado.toLowerCase()) {
    await apagarSeExistir(destino);
    throw new ErroLauncher('hash_diferente', `esperado ${sha256Esperado}, veio ${obtido}`);
  }
  return { tamanho: feito, sha256: obtido };
}

module.exports = { baixar, espacoLivre };
