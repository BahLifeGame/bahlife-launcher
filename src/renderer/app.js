// Código da tela. Ele só usa as funções de window.bahlife (vindas do preload.js).
'use strict';

const api = window.bahlife;
const $ = (id) => document.getElementById(id);

const ROTULOS = {
  ativar: 'Ativar',
  instalar: 'Instalar',
  atualizar: 'Atualizar',
  reparar: 'Reparar',
  jogar: 'Jogar',
  tentar: 'Tentar de novo',
};

let estado = null;
let trabalhando = false;

// ---------- Logo: usa assets/logo.png se existir; senão, o texto ----------
(function carregarLogo() {
  const img = $('logo-imagem');
  img.addEventListener('load', () => {
    img.classList.remove('escondido');
    $('logo-texto').classList.add('escondido');
  });
  img.addEventListener('error', () => img.classList.add('escondido'));
  img.src = '../../assets/logo.png';
})();

// ---------- Ajudantes ----------
function megas(bytes) {
  const mb = bytes / 1024 ** 2;
  if (mb >= 1024) return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GB`;
  return `${mb.toLocaleString('pt-BR', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}

function situacao(texto) {
  $('situacao-texto').textContent = texto;
}

function mostrarErro(erro) {
  if (!erro) {
    $('erro').classList.add('escondido');
    return;
  }
  $('erro-titulo').textContent = erro.titulo;
  $('erro-texto').textContent = erro.texto;
  $('erro-detalhe').textContent = erro.detalhe ? `Detalhe: ${erro.detalhe}` : '';
  $('erro').classList.remove('escondido');
}

function progresso(visivel, fracao = null) {
  const caixa = $('progresso');
  caixa.classList.toggle('escondido', !visivel);
  caixa.classList.toggle('indefinido', visivel && fracao === null);
  if (fracao !== null) $('progresso-barra').style.width = `${Math.max(0, Math.min(1, fracao)) * 100}%`;
}

// ---------- Desenha a tela a partir do estado ----------
function desenhar() {
  if (!estado) return;
  const { acao, instalada, remota, offline } = estado;

  // Novidades
  const texto = $('texto-novidades');
  texto.textContent = estado.novidades || 'Sem novidades por enquanto.';
  texto.classList.toggle('vazio', !estado.novidades);
  const etiqueta = $('versao-novidades');
  etiqueta.textContent = estado.versaoNovidades ? `Versão ${estado.versaoNovidades}` : '';
  etiqueta.classList.toggle('escondido', !estado.versaoNovidades);

  // Versões
  const partes = [];
  partes.push(instalada ? `Jogo: ${instalada.versao}` : 'Jogo: não instalado');
  partes.push(`Launcher: ${estado.launcher}`);
  if (estado.codigo) partes.push(`Código: ${estado.codigo}`);
  $('info-versoes').textContent = partes.join('  •  ');

  // Botão principal
  const botao = $('principal');
  $('principal-texto').textContent = ROTULOS[acao] || 'Jogar';
  botao.disabled = trabalhando;
  botao.classList.toggle('pulsando', acao === 'jogar' || acao === 'atualizar' || acao === 'ativar');

  // Reparar: só com o site respondendo, algo instalado e o código ativado
  $('reparar').disabled = trabalhando || offline || !instalada || acao === 'ativar';

  // Situação
  if (trabalhando) return;
  progresso(false);
  if (acao === 'ativar') situacao('Para jogar o beta, ative seu código de acesso.');
  else if (acao === 'instalar') situacao(`Tudo pronto para instalar a versão ${remota.versao}.`);
  else if (acao === 'atualizar') situacao(`Versão nova: ${remota.versao} (você tem a ${instalada.versao}).`);
  else if (acao === 'reparar') situacao('Faltam arquivos do jogo. Clique em Reparar.');
  else if (acao === 'jogar' && offline) situacao('Sem internet, mas dá para jogar a versão instalada.');
  else if (acao === 'jogar') situacao(`Tudo pronto! Versão ${instalada.versao}.`);
  else situacao('Não foi possível falar com o site do BahLife.');

  // O erro do site só aparece quando impede de jogar (sem internet e sem jogo instalado),
  // ou quando o arquivo do site está com problema.
  const erro = estado.erro;
  if (erro && (acao === 'tentar' || erro.codigo !== 'sem_internet')) mostrarErro(erro);
  else mostrarErro(null);

  // Atualização do launcher pronta
  mostrarFaixaLauncher(estado.atualizacaoDoLauncher);
}

function mostrarFaixaLauncher(info) {
  if (!info) return;
  $('faixa-launcher-texto').textContent = `Launcher ${info.versao} baixado!`;
  $('faixa-launcher').classList.remove('escondido');
}

async function carregar(recarregar) {
  $('principal').disabled = true;
  situacao('Procurando atualizações…');
  progresso(true, null);
  estado = await api.estado(recarregar);
  desenhar();
}

// ---------- Progresso do download ----------
api.aoProgresso((p) => {
  if (!trabalhando) return;
  if (p.fase === 'baixando') {
    if (p.total) {
      const pct = Math.floor((p.feito / p.total) * 100);
      const vel = p.velocidade ? ` · ${megas(p.velocidade)}/s` : '';
      situacao(`Baixando… ${pct}% (${megas(p.feito)} de ${megas(p.total)}${vel})`);
      progresso(true, p.feito / p.total);
    } else {
      situacao(`Baixando… ${megas(p.feito)}`);
      progresso(true, null);
    }
  } else if (p.fase === 'conferindo') {
    situacao('Conferindo se o arquivo chegou certinho…');
    progresso(true, null);
  } else if (p.fase === 'instalando') {
    situacao('Instalando…');
    progresso(true, p.total ? p.feito / p.total : null);
  } else if (p.fase === 'finalizando') {
    situacao('Quase lá…');
    progresso(true, 1);
  }
});

api.aoLauncherAtualizado(mostrarFaixaLauncher);

// ---------- Ações ----------
async function executar(funcao, textoInicial) {
  trabalhando = true;
  mostrarErro(null);
  desenhar();
  situacao(textoInicial);
  progresso(true, null);
  const r = await funcao();
  trabalhando = false;
  estado = r.estado;
  desenhar();
  if (!r.ok) {
    mostrarErro(r.erro);
    situacao('Não deu certo desta vez.');
  }
  return r;
}

$('principal').addEventListener('click', async () => {
  if (!estado || trabalhando) return;
  const acao = estado.acao;
  if (acao === 'tentar') return carregar(true);
  if (acao === 'ativar') return abrirCodigo();
  if (acao === 'jogar') {
    const r = await executar(api.jogar, 'Abrindo o BahLife…');
    if (r.ok) {
      situacao(r.fechando ? 'Bom jogo! O launcher vai fechar.' : 'Bom jogo!');
      $('principal').disabled = true;
    }
    return;
  }
  if (acao === 'reparar') return executar(api.reparar, 'Preparando…');
  const r = await executar(api.instalar, 'Preparando o download…');
  if (r.ok) situacao(`Pronto! Versão ${r.estado.instalada.versao} instalada. Clique em Jogar.`);
});

$('reparar').addEventListener('click', () => {
  if (trabalhando) return;
  $('confirmar').classList.remove('escondido');
  $('confirmar-nao').focus();
});
$('confirmar-nao').addEventListener('click', () => $('confirmar').classList.add('escondido'));
$('confirmar-sim').addEventListener('click', async () => {
  $('confirmar').classList.add('escondido');
  const r = await executar(api.reparar, 'Apagando a instalação antiga…');
  if (r.ok) situacao('Jogo reparado! Clique em Jogar.');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    $('confirmar').classList.add('escondido');
    fecharCodigo();
  }
});

// ---------- Código de acesso ----------
let ativando = false;
function abrirCodigo() {
  $('codigo-erro').textContent = '';
  $('janela-codigo').classList.remove('escondido');
  $('campo-codigo').focus();
}
function fecharCodigo() {
  if (!ativando) $('janela-codigo').classList.add('escondido');
}
$('codigo-cancelar').addEventListener('click', fecharCodigo);
$('campo-codigo').addEventListener('input', () => ($('codigo-erro').textContent = ''));
$('form-codigo').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (ativando || trabalhando) return;
  const codigo = $('campo-codigo').value.trim();
  if (!codigo) {
    $('codigo-erro').textContent = 'Digite o código.';
    return;
  }
  ativando = true;
  $('codigo-ativar').disabled = true;
  $('codigo-cancelar').disabled = true;
  $('codigo-ativar').textContent = 'Conferindo…';
  const r = await api.ativar(codigo);
  ativando = false;
  $('codigo-ativar').disabled = false;
  $('codigo-cancelar').disabled = false;
  $('codigo-ativar').textContent = 'Ativar';
  if (!r.ok) {
    $('codigo-erro').textContent = `${r.erro.titulo}. ${r.erro.texto}`;
    return;
  }
  $('campo-codigo').value = '';
  fecharCodigo();
  mostrarErro(null);
  estado = r.estado;
  desenhar();
  if (estado.acao === 'instalar') situacao('Código ativado! Agora é só clicar em Instalar.');
});

$('erro-fechar').addEventListener('click', () => mostrarErro(null));
$('minimizar').addEventListener('click', () => api.minimizar());
$('fechar').addEventListener('click', () => api.fechar());
$('reiniciar-launcher').addEventListener('click', () => api.reiniciarLauncher());

carregar(false);
