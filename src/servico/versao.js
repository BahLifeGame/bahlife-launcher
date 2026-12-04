// Lê e confere o version.json do site.

const { ErroLauncher } = require('./erros');
const rede = require('./rede');

const PADRAO_VERSAO = /^\d{1,6}(\.\d{1,6}){0,3}$/;
const PADRAO_SHA256 = /^[0-9a-f]{64}$/i;

// Confere o nome do .exe: um caminho simples DENTRO da pasta do jogo.
// Aceita "BahLife.exe" ou "pasta/BahLife.exe". Recusa "..", "C:\", "\\servidor" etc.
function validarNomeExe(exe) {
  if (typeof exe !== 'string') throw new ErroLauncher('versao_invalida', '"exe" precisa ser um texto');
  const nome = exe.trim().replace(/\\/g, '/');
  if (!nome || nome.length > 200) throw new ErroLauncher('versao_invalida', '"exe" vazio ou comprido demais');
  if (!/\.exe$/i.test(nome)) throw new ErroLauncher('versao_invalida', '"exe" precisa terminar em .exe');
  if (nome.startsWith('/') || /[:*?"<>|\x00-\x1f]/.test(nome)) {
    throw new ErroLauncher('versao_invalida', '"exe" precisa ser só o nome do arquivo dentro da pasta do jogo');
  }
  const partes = nome.split('/');
  if (partes.some((p) => p === '' || p === '.' || p === '..' || p.endsWith('.') || p.endsWith(' '))) {
    throw new ErroLauncher('versao_invalida', '"exe" com caminho não permitido');
  }
  return partes.join('/');
}

// Confere todos os campos. Devolve um objeto limpo.
function validarInfo(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    throw new ErroLauncher('versao_invalida', 'o conteúdo não é um objeto JSON');
  }
  const { versao, url, sha256, exe, novidades } = dados;
  if (typeof versao !== 'string' || !PADRAO_VERSAO.test(versao.trim())) {
    throw new ErroLauncher('versao_invalida', '"versao" precisa ser como 0.1.0');
  }
  if (typeof url !== 'string') throw new ErroLauncher('versao_invalida', '"url" precisa ser um texto');
  const endereco = rede.validarEndereco(url.trim()); // https + domínio permitido
  if (!/\.zip$/i.test(endereco.pathname)) throw new ErroLauncher('versao_invalida', '"url" precisa apontar para um arquivo .zip');
  if (typeof sha256 !== 'string' || !PADRAO_SHA256.test(sha256.trim())) {
    throw new ErroLauncher('versao_invalida', '"sha256" precisa ter 64 letras e números');
  }
  if (novidades !== undefined && typeof novidades !== 'string') {
    throw new ErroLauncher('versao_invalida', '"novidades" precisa ser um texto');
  }
  return {
    versao: versao.trim(),
    url: endereco.href,
    sha256: sha256.trim().toLowerCase(),
    exe: validarNomeExe(exe),
    novidades: (novidades || '').trim().slice(0, 4000),
  };
}

// Converte o texto do arquivo em informações conferidas.
function interpretar(texto) {
  let dados;
  try {
    dados = JSON.parse(String(texto).replace(/^\uFEFF/, '')); // tira o BOM do Bloco de Notas
  } catch (e) {
    throw new ErroLauncher('versao_invalida', `JSON com erro de escrita (${e.message})`);
  }
  return validarInfo(dados);
}

async function buscar(enderecoVersao) {
  const u = rede.validarEndereco(enderecoVersao);
  u.searchParams.set('t', String(Date.now())); // evita receber uma cópia velha guardada no caminho
  return interpretar(await rede.lerTexto(u.href));
}

// -1 se a < b, 0 se iguais, 1 se a > b ("0.10.0" é maior que "0.9.0").
function comparar(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

module.exports = { buscar, interpretar, validarInfo, validarNomeExe, comparar };
