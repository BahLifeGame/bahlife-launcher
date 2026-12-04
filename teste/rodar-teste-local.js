// Teste do launcher sem a Hostinger: um "site" no próprio PC + o launcher em modo de teste.
//   1) .\teste\criar-jogo-de-teste.ps1 -Versao 0.1.0 -Local
//   2) npm run teste
// O jogo de teste é instalado em teste\pasta-instalacao (não mexe na instalação de verdade).

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORTA = 8765;
const PASTA_SITE = path.join(__dirname, 'saida');

// Códigos de acesso de teste (imitam a função beta_redeem do Supabase).
// chave (só letras e números) -> { code, device, blocked }
const CODIGOS = new Map([
  ['BAHTESTE0001', { code: 'BAH-TESTE-0001', device: null, blocked: false }],
  ['BAHTESTE0002', { code: 'BAH-TESTE-0002', device: 'outro-computador', blocked: false }],
  ['BAHTESTE0003', { code: 'BAH-TESTE-0003', device: null, blocked: true }],
]);

function resgatar(corpo) {
  const k = String(corpo.p_code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const d = String(corpo.p_device || '');
  if (!/^[0-9a-f-]{36}$/.test(d)) return { ok: false, error: 'aparelho_invalido' };
  const c = CODIGOS.get(k);
  if (!c) return { ok: false, error: 'codigo_invalido' };
  if (c.blocked) return { ok: false, error: 'codigo_bloqueado' };
  if (c.device === null) c.device = d;
  else if (c.device !== d) return { ok: false, error: 'codigo_usado' };
  return { ok: true, code: c.code };
}

function iniciarSite(porta = PORTA) {
  const servidor = http.createServer((req, res) => {
    const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method === 'POST' && caminho === '/rest/v1/rpc/beta_redeem') {
      if (!req.headers.apikey) {
        res.writeHead(401).end('{}');
        return;
      }
      let texto = '';
      req.on('data', (p) => (texto += p));
      req.on('end', () => {
        let corpo = {};
        try {
          corpo = JSON.parse(texto);
        } catch {}
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(resgatar(corpo)));
      });
      return;
    }
    if (!caminho.startsWith('/launcher/')) {
      res.writeHead(404).end();
      return;
    }
    const arquivo = path.join(PASTA_SITE, path.basename(caminho)); // só arquivos da pasta, sem subpastas
    fs.stat(arquivo, (erro, info) => {
      if (erro || !info.isFile()) {
        res.writeHead(404).end('nao encontrado');
        return;
      }
      res.writeHead(200, { 'Content-Length': info.size });
      fs.createReadStream(arquivo).pipe(res);
    });
  });
  return new Promise((ok) => servidor.listen(porta, '127.0.0.1', () => ok(servidor)));
}

if (require.main === module) {
  if (!fs.existsSync(path.join(PASTA_SITE, 'version.json'))) {
    console.log('Primeiro rode: .\\teste\\criar-jogo-de-teste.ps1 -Versao 0.1.0 -Local');
    process.exit(1);
  }
  iniciarSite().then((servidor) => {
    console.log(`"Site" de teste em http://127.0.0.1:${PORTA}/launcher/`);
    const electron = require('electron');
    const filho = spawn(
      electron,
      ['.', `--servidor-teste=http://127.0.0.1:${PORTA}/launcher/`, `--pasta-teste=${path.join(__dirname, 'pasta-instalacao')}`],
      { cwd: path.join(__dirname, '..'), stdio: 'inherit' }
    );
    filho.on('exit', () => servidor.close());
  });
}

module.exports = { iniciarSite, PASTA_SITE, CODIGOS };
