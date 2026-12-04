// Teste de ponta a ponta com a janela de verdade (para o desenvolvedor).
// Rodar: npx electron teste/e2e.js -- --fotos=C:\pasta\para\as\fotos
// Faz: código de acesso -> instalar 0.1.0 -> atualizar para 0.2.0 -> hash errado -> sem internet ->
//      Reparar (janelinha) -> código bloqueado e reativado -> Jogar.
const path = require('path');
const fs = require('fs');
const { spawnSync, execSync } = require('child_process');
const { app, BrowserWindow } = require('electron');
const { iniciarSite, PASTA_SITE, CODIGOS } = require('./rodar-teste-local');

const fotos = (process.argv.find((a) => a.startsWith('--fotos=')) || '--fotos=' + path.join(__dirname, 'saida', 'fotos')).slice(8);
const pastaInstalacao = path.join(__dirname, 'pasta-instalacao');
fs.rmSync(pastaInstalacao, { recursive: true, force: true });
fs.mkdirSync(fotos, { recursive: true });
process.argv.push('--servidor-teste=http://127.0.0.1:8765/launcher/', `--pasta-teste=${pastaInstalacao}`);

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const resultados = [];
function confere(nome, ok, extra = '') {
  const linha = `${ok ? 'OK  ' : 'FALHOU'} ${nome}${extra ? ' (' + extra + ')' : ''}`;
  resultados.push(linha);
  console.log(linha);
}

function jogoDeTeste(v) {
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'criar-jogo-de-teste.ps1'), '-Versao', v, '-Local'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
}

async function principal() {
  jogoDeTeste('0.1.0');
  let site = await iniciarSite();
  require('../src/main.js');
  await app.whenReady();
  app.on('before-quit', (e) => e.preventDefault()); // o teste decide quando fechar
  let janela;
  while (!(janela = BrowserWindow.getAllWindows()[0])) await espera(100);
  await new Promise((r) => (janela.isVisible() ? r() : janela.once('show', r)));
  const js = (codigo) => janela.webContents.executeJavaScript(codigo);
  const texto = (id) => js(`document.getElementById('${id}').textContent`);
  const foto = async (nome) => fs.writeFileSync(path.join(fotos, nome), (await janela.webContents.capturePage()).toPNG());
  const esperarBotao = async (rotulo, ms = 15000) => {
    const fim = Date.now() + ms;
    while (Date.now() < fim) {
      if ((await texto('principal-texto')) === rotulo && !(await js(`document.getElementById('principal').disabled`))) return true;
      await espera(100);
    }
    return false;
  };

  // 0. Código de acesso
  const tentarCodigo = async (codigo) => {
    await js(`document.getElementById('campo-codigo').value = ${JSON.stringify(codigo)}; document.getElementById('codigo-ativar').click()`);
    await espera(150);
    for (let i = 0; i < 50 && (await js(`document.getElementById('codigo-ativar').disabled`)); i++) await espera(100);
    return texto('codigo-erro');
  };
  confere('botão Ativar (sem código)', await esperarBotao('Ativar'));
  await espera(600);
  await foto('0-ativar.png');
  const semCodigo = await js(`window.bahlife.instalar()`);
  confere('instalar sem código é recusado', !semCodigo.ok && semCodigo.erro.codigo === 'sem_codigo');
  await js(`document.getElementById('principal').click()`);
  await espera(300);
  confere('janela do código abriu', !(await js(`document.getElementById('janela-codigo').classList.contains('escondido')`)));
  confere('código errado', (await tentarCodigo('BAH-XXXX-YYYY')).startsWith('Código não encontrado'));
  await foto('0-codigo-errado.png');
  confere('código de outro computador', (await tentarCodigo('BAH-TESTE-0002')).startsWith('Este código já foi usado'));
  confere('código bloqueado', (await tentarCodigo('BAH-TESTE-0003')).startsWith('Este código foi desativado'));
  await tentarCodigo('bah teste 0001');
  confere('código certo libera o Instalar', await esperarBotao('Instalar'));
  confere('código guardado', JSON.parse(fs.readFileSync(path.join(pastaInstalacao, 'acesso.json'))).codigo === 'BAH-TESTE-0001');
  confere('janela do código fechou', await js(`document.getElementById('janela-codigo').classList.contains('escondido')`));

  // 1. Instalar
  confere('botão Instalar', await esperarBotao('Instalar'));
  await espera(600);
  await foto('1-instalar.png');
  await js(`document.getElementById('principal').click()`);
  confere('instalou e virou Jogar', await esperarBotao('Jogar'));
  confere('versão 0.1.0 registrada', JSON.parse(fs.readFileSync(path.join(pastaInstalacao, 'instalado.json'))).versao === '0.1.0');
  await foto('2-jogar.png');

  // 2. Atualizar
  jogoDeTeste('0.2.0');
  await js('carregar(true)');
  confere('botão Atualizar', await esperarBotao('Atualizar'));
  await foto('3-atualizar.png');
  await js(`document.getElementById('principal').click()`);
  await espera(30);
  await foto('4-trabalhando.png');
  confere('atualizou para 0.2.0', (await esperarBotao('Jogar')) && JSON.parse(fs.readFileSync(path.join(pastaInstalacao, 'instalado.json'))).versao === '0.2.0');

  // 3. Hash errado
  const vj = path.join(PASTA_SITE, 'version.json');
  const info = JSON.parse(fs.readFileSync(vj, 'utf8'));
  fs.writeFileSync(vj, JSON.stringify({ ...info, versao: '0.3.0', sha256: 'f'.repeat(64) }));
  await js('carregar(true)');
  await esperarBotao('Atualizar');
  await js(`document.getElementById('principal').click()`);
  await esperarBotao('Atualizar');
  await espera(300);
  confere('erro de hash mostrado', (await texto('erro-titulo')) === 'O download veio com defeito', await texto('erro-titulo'));
  confere('jogo 0.2.0 continua instalado', JSON.parse(fs.readFileSync(path.join(pastaInstalacao, 'instalado.json'))).versao === '0.2.0');
  confere('zip ruim apagado', !fs.existsSync(path.join(pastaInstalacao, 'temp', 'pacote.zip')));
  await foto('5-erro-hash.png');

  // 4. version.json com endereço de outro site
  fs.writeFileSync(vj, JSON.stringify({ ...info, versao: '0.4.0', url: 'https://outro-site.com/BahLife.zip' }));
  await js('carregar(true)');
  await esperarBotao('Jogar');
  await espera(200);
  confere('version.json ruim avisa e deixa jogar', (await texto('erro-titulo')) === 'Endereço de download não permitido', await texto('erro-titulo'));
  await foto('6-version-ruim.png');

  // 5. Sem internet
  await new Promise((r) => site.close(r));
  await js('carregar(true)');
  confere('sem internet deixa jogar', await esperarBotao('Jogar'));
  confere('texto de sem internet', (await texto('situacao-texto')).startsWith('Sem internet'), await texto('situacao-texto'));
  await foto('7-sem-internet.png');

  // 6. Janelinha do Reparar (com o site de volta)
  site = await iniciarSite();
  fs.writeFileSync(vj, JSON.stringify(info));
  await js('carregar(true)');
  await esperarBotao('Jogar');
  await js(`document.getElementById('reparar').click()`);
  await espera(400);
  await foto('8-reparar.png');
  await js(`document.getElementById('confirmar-sim').click()`);
  confere('reparou', await esperarBotao('Jogar'));

  // 6b. A equipe bloqueia o código: ao abrir de novo, pede o código outra vez
  CODIGOS.get('BAHTESTE0001').blocked = true;
  await js('carregar(true)');
  confere('código bloqueado tira o acesso', await esperarBotao('Ativar'));
  confere('aviso de código desativado', (await texto('erro-titulo')) === 'Este código foi desativado', await texto('erro-titulo'));
  const jogarBloqueado = await js(`window.bahlife.jogar()`);
  confere('jogar sem código é recusado', !jogarBloqueado.ok && jogarBloqueado.erro.codigo === 'sem_codigo');
  await foto('8b-bloqueado.png');
  CODIGOS.get('BAHTESTE0001').blocked = false;
  await js(`document.getElementById('principal').click()`);
  await espera(200);
  await tentarCodigo('BAH-TESTE-0001');
  confere('mesmo computador reativa o código', await esperarBotao('Jogar'));
  await foto('8c-com-codigo.png');

  // 7. Jogar
  await js(`document.getElementById('principal').click()`);
  await espera(1200);
  await foto('9-abrindo.png');
  const lista = execSync('tasklist /FI "IMAGENAME eq BahLife.exe" /FO CSV /NH', { encoding: 'utf8' });
  confere('o jogo de teste abriu', lista.includes('BahLife.exe'));
  try {
    execSync('taskkill /IM BahLife.exe /F', { stdio: 'ignore' });
  } catch {}

  console.log('\n' + resultados.join('\n'));
  console.log(`\nFotos em: ${fotos}`);
  site.close();
  app.exit(resultados.some((r) => r.startsWith('FALHOU')) ? 1 : 0);
}

principal().catch((e) => {
  console.error(e);
  app.exit(1);
});
