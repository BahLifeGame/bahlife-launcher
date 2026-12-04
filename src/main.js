// Processo principal do BahLife Launcher (a parte que mexe em arquivos e na internet).
// A tela (pasta renderer) não tem acesso a nada disso: ela só pede pelas funções do preload.js.

const path = require('path');
const { app, BrowserWindow, ipcMain, session } = require('electron');
const config = require('./config');
const rede = require('./servico/rede');
const versao = require('./servico/versao');
const { Instalacao } = require('./servico/instalacao');
const { paraTela, ErroLauncher } = require('./servico/erros');

// ---------- Opções só para o desenvolvedor (ignoradas no launcher instalado) ----------
function argumento(nome) {
  if (app.isPackaged) return null;
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a ? a.slice(nome.length + 3) : null;
}
const servidorDeTeste = argumento('servidor-teste'); // ex.: http://127.0.0.1:8765/launcher/
const pastaDeTeste = argumento('pasta-teste');

const enderecoVersao = servidorDeTeste ? new URL('version.json', servidorDeTeste).href : config.ENDERECO_VERSAO;

rede.configurar({
  dominiosPermitidos: config.DOMINIOS_PERMITIDOS,
  versaoDoLauncher: app.getVersion(),
  servidorDeTeste,
});

const pastaBase =
  pastaDeTeste || path.join(process.env.LOCALAPPDATA || app.getPath('userData'), config.PASTA_DO_JOGO);

const instalacao = new Instalacao(pastaBase, {
  tamanhoMaximoZip: config.TAMANHO_MAXIMO_ZIP,
  tamanhoMaximoExtraido: config.TAMANHO_MAXIMO_EXTRAIDO,
  maximoArquivos: config.MAXIMO_DE_ARQUIVOS,
});

// ---------- Estado ----------
let janela = null;
let remota = null; // o version.json do site, já conferido
let erroRemoto = null; // por que não deu para ler o version.json
let ocupado = false;
let atualizacaoDoLauncher = null;
let atualizador = null;

function enviar(canal, dados) {
  if (janela && !janela.isDestroyed()) janela.webContents.send(canal, dados);
}

function estadoAtual() {
  const instalada = instalacao.lerInstalado();
  let acao;
  if (remota) {
    if (!instalada) acao = 'instalar';
    else if (versao.comparar(remota.versao, instalada.versao) !== 0) acao = 'atualizar';
    else if (!instalada.completo) acao = 'reparar';
    else acao = 'jogar';
  } else {
    acao = instalada && instalada.completo ? 'jogar' : 'tentar';
  }
  return {
    acao,
    offline: !remota,
    instalada: instalada ? { versao: instalada.versao, completo: instalada.completo } : null,
    remota: remota ? { versao: remota.versao } : null,
    novidades: (remota && remota.novidades) || (instalada && instalada.novidades) || '',
    versaoNovidades: (remota && remota.versao) || (instalada && instalada.versao) || '',
    erro: erroRemoto ? paraTela(erroRemoto) : null,
    launcher: app.getVersion(),
    atualizacaoDoLauncher,
  };
}

async function consultarSite() {
  try {
    remota = await versao.buscar(enderecoVersao);
    erroRemoto = null;
  } catch (e) {
    remota = null;
    erroRemoto = e;
  }
}

// Executa uma tarefa de cada vez e devolve { ok, estado, erro } para a tela.
async function tarefa(fn) {
  if (ocupado) return { ok: false, erro: paraTela(new ErroLauncher('ocupado')), estado: estadoAtual() };
  ocupado = true;
  try {
    const extra = await fn();
    return { ok: true, estado: estadoAtual(), ...(extra || {}) };
  } catch (e) {
    console.error('[launcher]', e);
    return { ok: false, erro: paraTela(e), estado: estadoAtual() };
  } finally {
    ocupado = false;
  }
}

async function baixarEInstalar(reparando) {
  await consultarSite(); // sempre pega a informação mais nova antes de baixar
  if (!remota) throw erroRemoto;
  const aoProgresso = (p) => enviar('progresso', p);
  if (reparando) await instalacao.reparar(remota, aoProgresso);
  else await instalacao.instalar(remota, aoProgresso);
}

// ---------- Conversa com a tela ----------
const PAGINA = path.join(__dirname, 'renderer', 'index.html');

function responder(canal, fn) {
  ipcMain.handle(canal, (evento, ...args) => {
    // Só a nossa própria página pode pedir coisas.
    const origem = evento.senderFrame && evento.senderFrame.url;
    if (!janela || evento.sender !== janela.webContents || !origem || !origem.startsWith('file:')) {
      throw new Error('pedido recusado');
    }
    return fn(...args);
  });
}

responder('estado', async (recarregar) => {
  if (recarregar || (!remota && !erroRemoto)) {
    if (!ocupado) await consultarSite();
  }
  return estadoAtual();
});
responder('instalar', () => tarefa(() => baixarEInstalar(false)));
responder('reparar', () => tarefa(() => baixarEInstalar(true)));
responder('jogar', () =>
  tarefa(async () => {
    await instalacao.abrirJogo();
    if (config.FECHAR_AO_JOGAR) setTimeout(() => app.quit(), 1500);
    return { fechando: config.FECHAR_AO_JOGAR };
  })
);
responder('minimizar', () => janela && janela.minimize());
responder('fechar', () => app.quit());
responder('reiniciar-launcher', () => {
  if (atualizador && atualizacaoDoLauncher && !ocupado) atualizador.quitAndInstall(true, true);
});

// ---------- Atualização do próprio launcher (GitHub Releases) ----------
function iniciarAtualizacaoDoLauncher() {
  if (!app.isPackaged || !config.ATUALIZAR_O_LAUNCHER) return;
  try {
    atualizador = require('electron-updater').autoUpdater;
  } catch {
    return;
  }
  atualizador.logger = null;
  atualizador.autoDownload = true;
  atualizador.autoInstallOnAppQuit = true;
  atualizador.allowPrerelease = false;
  atualizador.on('update-downloaded', (info) => {
    atualizacaoDoLauncher = { versao: info.version };
    enviar('launcher-atualizado', atualizacaoDoLauncher);
  });
  atualizador.on('error', (e) => console.error('[atualização do launcher]', e && e.message));
  atualizador.checkForUpdates().catch(() => {});
}

// ---------- Segurança da janela ----------
function protegerSessao() {
  // A tela só pode carregar arquivos do próprio launcher. Nada da internet.
  session.defaultSession.webRequest.onBeforeRequest((detalhes, callback) => {
    const ok = detalhes.url.startsWith('file:') || detalhes.url.startsWith('devtools:');
    callback({ cancel: !ok });
  });
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
}

app.on('web-contents-created', (_e, conteudo) => {
  conteudo.on('will-navigate', (ev) => ev.preventDefault());
  conteudo.on('will-redirect', (ev) => ev.preventDefault());
  conteudo.on('will-attach-webview', (ev) => ev.preventDefault());
  conteudo.setWindowOpenHandler(() => ({ action: 'deny' }));
});

function criarJanela() {
  janela = new BrowserWindow({
    width: 960,
    height: 580,
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: 'BahLife Launcher',
    backgroundColor: '#5aa8ff',
    icon: app.isPackaged ? undefined : path.join(__dirname, '..', 'recursos-build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  janela.removeMenu();
  janela.once('ready-to-show', () => janela.show());
  janela.on('closed', () => (janela = null));
  janela.loadFile(PAGINA);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (janela) {
      if (janela.isMinimized()) janela.restore();
      janela.focus();
    }
  });
  app.whenReady().then(() => {
    protegerSessao();
    criarJanela();
    iniciarAtualizacaoDoLauncher();
  });
  app.on('window-all-closed', () => app.quit());
}
