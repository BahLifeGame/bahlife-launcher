// Abre o zip do jogo com cuidado: nenhum arquivo pode sair da pasta de destino.

const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const yauzl = require('yauzl');
const { ErroLauncher, converterErro } = require('./erros');

const NOMES_RESERVADOS_WINDOWS = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

/**
 * Confere o nome de um arquivo do zip e devolve o caminho final dentro de `raiz`.
 * Recusa caminhos absolutos, "..", letras de disco, ":" (fluxos escondidos do Windows)
 * e nomes reservados do Windows.
 */
function caminhoSeguro(raiz, nomeNoZip) {
  const nome = String(nomeNoZip).replace(/\\/g, '/');
  const motivo = (m) => new ErroLauncher('zip_perigoso', `${m}: ${nome.slice(0, 200)}`);
  if (!nome || nome.includes('\0')) throw motivo('nome vazio ou inválido');
  if (nome.startsWith('/') || /^[a-zA-Z]:/.test(nome)) throw motivo('caminho absoluto');
  if (nome.includes(':')) throw motivo('caractere ":" no nome');
  const partes = nome.split('/').filter((p, i, todas) => !(p === '' && i === todas.length - 1));
  for (const p of partes) {
    if (p === '' || p === '.' || p === '..') throw motivo('caminho com ".." ou vazio');
    if (/[<>"|?*\x00-\x1f]/.test(p)) throw motivo('caractere proibido');
    if (NOMES_RESERVADOS_WINDOWS.test(p)) throw motivo('nome reservado do Windows');
  }
  const alvo = path.resolve(raiz, ...partes);
  const relativo = path.relative(raiz, alvo);
  if (!relativo || relativo === '..' || relativo.startsWith('..' + path.sep) || path.isAbsolute(relativo)) {
    throw motivo('fora da pasta do jogo');
  }
  return alvo;
}

function abrirZip(arquivo) {
  return new Promise((resolve, reject) => {
    yauzl.open(
      arquivo,
      { lazyEntries: true, autoClose: true, validateEntrySizes: true, strictFileNames: false },
      (erro, zip) => (erro ? reject(new ErroLauncher('zip_invalido', erro.message)) : resolve(zip))
    );
  });
}

/**
 * Extrai `arquivoZip` para a pasta `destino` (que precisa estar vazia ou não existir).
 * aoProgresso({ feito, total }) conta os arquivos.
 */
async function extrair(arquivoZip, destino, { maximoArquivos, tamanhoMaximo, aoProgresso = () => {} } = {}) {
  await fs.promises.mkdir(destino, { recursive: true });
  const raiz = path.resolve(destino);
  const zip = await abrirZip(arquivoZip);

  if (maximoArquivos && zip.entryCount > maximoArquivos) {
    zip.close();
    throw new ErroLauncher('arquivo_grande', `${zip.entryCount} arquivos`);
  }

  let feito = 0;
  let somaTamanhos = 0;

  await new Promise((resolve, reject) => {
    let terminou = false;
    const falhar = (e) => {
      if (terminou) return;
      terminou = true;
      try {
        zip.close();
      } catch {}
      reject(e instanceof ErroLauncher ? e : converterErro(e));
    };

    zip.on('error', (e) => {
      // O próprio leitor de zip também recusa caminhos perigosos.
      const perigoso = /relative path|absolute path|invalid characters/i.test(e.message);
      falhar(new ErroLauncher(perigoso ? 'zip_perigoso' : 'zip_invalido', e.message));
    });
    zip.on('end', () => {
      if (terminou) return;
      terminou = true;
      resolve();
    });

    zip.on('entry', async (entrada) => {
      try {
        const alvo = caminhoSeguro(raiz, entrada.fileName);

        // Links simbólicos poderiam apontar para fora da pasta: recusados.
        const tipoUnix = (entrada.externalFileAttributes >>> 16) & 0o170000;
        if (tipoUnix === 0o120000) throw new ErroLauncher('zip_perigoso', `link simbólico: ${entrada.fileName}`);

        somaTamanhos += entrada.uncompressedSize;
        if (tamanhoMaximo && somaTamanhos > tamanhoMaximo) {
          throw new ErroLauncher('arquivo_grande', `${somaTamanhos} bytes extraídos`);
        }

        if (/[\\/]$/.test(entrada.fileName)) {
          await fs.promises.mkdir(alvo, { recursive: true });
        } else {
          await fs.promises.mkdir(path.dirname(alvo), { recursive: true });
          const leitura = await new Promise((ok, erro) =>
            zip.openReadStream(entrada, (e, s) => (e ? erro(new ErroLauncher('zip_invalido', e.message)) : ok(s)))
          );
          // "wx" = falha se o arquivo já existir (zip com o mesmo nome duas vezes).
          await pipeline(leitura, fs.createWriteStream(alvo, { flags: 'wx' }));
        }
        feito++;
        aoProgresso({ feito, total: zip.entryCount });
        zip.readEntry();
      } catch (e) {
        if (e && e.code === 'EEXIST') falhar(new ErroLauncher('zip_perigoso', `arquivo repetido: ${entrada.fileName}`));
        else falhar(e);
      }
    });

    zip.readEntry();
  });

  return { arquivos: feito, bytes: somaTamanhos };
}

module.exports = { extrair, caminhoSeguro };
