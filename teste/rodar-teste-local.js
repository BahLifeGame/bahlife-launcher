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

function iniciarSite(porta = PORTA) {
  const servidor = http.createServer((req, res) => {
    const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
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

module.exports = { iniciarSite, PASTA_SITE };
