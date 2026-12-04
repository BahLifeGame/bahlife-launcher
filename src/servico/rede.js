// Conversa com o site: valida endereços e faz os pedidos (só https do domínio permitido).

const https = require('https');
const http = require('http');
const { ErroLauncher, converterErro } = require('./erros');

let dominios = [];
let origemDeTeste = null; // só no modo de teste do desenvolvedor (nunca no launcher instalado)
let agenteUsuario = 'BahLifeLauncher';

function configurar({ dominiosPermitidos, versaoDoLauncher, servidorDeTeste }) {
  dominios = dominiosPermitidos.map((d) => d.toLowerCase());
  agenteUsuario = `BahLifeLauncher/${versaoDoLauncher}`;
  origemDeTeste = null;
  if (servidorDeTeste) {
    const u = new URL(servidorDeTeste);
    if (!['127.0.0.1', 'localhost'].includes(u.hostname)) {
      throw new Error('O servidor de teste precisa ser local (127.0.0.1).');
    }
    origemDeTeste = u.origin;
  }
}

// Devolve o endereço como URL, ou dá erro se não for permitido.
function validarEndereco(texto) {
  let u;
  try {
    u = new URL(String(texto));
  } catch {
    throw new ErroLauncher('endereco_bloqueado', `endereço inválido: ${String(texto).slice(0, 200)}`);
  }
  if (origemDeTeste && u.origin === origemDeTeste) return u;
  if (u.protocol !== 'https:') throw new ErroLauncher('endereco_bloqueado', `não é https: ${u.href.slice(0, 200)}`);
  if (u.username || u.password) throw new ErroLauncher('endereco_bloqueado', 'endereço com usuário/senha');
  if (u.port && u.port !== '443') throw new ErroLauncher('endereco_bloqueado', `porta não permitida: ${u.port}`);
  if (!dominios.includes(u.hostname.toLowerCase())) {
    throw new ErroLauncher('endereco_bloqueado', `domínio não permitido: ${u.hostname}`);
  }
  return u;
}

const REDIRECIONAMENTOS = [301, 302, 303, 307, 308];

// Faz um pedido GET e devolve a resposta (já com status 200).
// Cada redirecionamento também é conferido.
function pedir(endereco, { tempoLimite = 30000, saltos = 0 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = validarEndereco(endereco);
    } catch (e) {
      reject(e);
      return;
    }
    const modulo = u.protocol === 'https:' ? https : http;
    const req = modulo.get(
      u,
      {
        headers: {
          'User-Agent': agenteUsuario,
          'Accept-Encoding': 'identity',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
        timeout: tempoLimite, // tempo máximo parado, sem receber nada
      },
      (res) => {
        if (REDIRECIONAMENTOS.includes(res.statusCode)) {
          res.resume();
          if (saltos >= 5) return reject(new ErroLauncher('redirecionamentos'));
          if (!res.headers.location) return reject(new ErroLauncher('site_erro', 'redirecionamento sem destino'));
          let proximo;
          try {
            proximo = new URL(res.headers.location, u).href;
          } catch {
            return reject(new ErroLauncher('site_erro', 'redirecionamento inválido'));
          }
          return resolve(pedir(proximo, { tempoLimite, saltos: saltos + 1 }));
        }
        if (res.statusCode === 404) {
          res.resume();
          return reject(new ErroLauncher('site_404', u.pathname));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new ErroLauncher('site_erro', `código ${res.statusCode}`));
        }
        resolve(res);
      }
    );
    req.on('timeout', () => req.destroy(new ErroLauncher('tempo_esgotado')));
    req.on('error', (e) => reject(converterErro(e)));
  });
}

// Lê uma resposta pequena inteira (ex.: o version.json), com limite de tamanho.
async function lerTexto(endereco, limite = 64 * 1024) {
  const res = await pedir(endereco, { tempoLimite: 15000 });
  return new Promise((resolve, reject) => {
    const partes = [];
    let total = 0;
    res.on('data', (p) => {
      total += p.length;
      if (total > limite) {
        res.destroy();
        reject(new ErroLauncher('versao_invalida', 'arquivo grande demais'));
        return;
      }
      partes.push(p);
    });
    res.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    res.on('error', (e) => reject(converterErro(e)));
  });
}

module.exports = { configurar, validarEndereco, pedir, lerTexto };
