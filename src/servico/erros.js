// Erros do launcher e as mensagens que o jogador vê.

class ErroLauncher extends Error {
  constructor(codigo, detalhe = '') {
    super(detalhe ? `${codigo}: ${detalhe}` : codigo);
    this.codigo = codigo;
    this.detalhe = String(detalhe || '');
  }
}

// Cada erro tem um título (o que aconteceu) e um texto (o que fazer).
const MENSAGENS = {
  sem_internet: {
    titulo: 'Sem conexão com a internet',
    texto: 'Confira se o computador está conectado e clique em "Tentar de novo".',
  },
  tempo_esgotado: {
    titulo: 'O site do BahLife demorou demais para responder',
    texto: 'Pode ser a internet lenta ou o site fora do ar. Espere um pouco e tente de novo.',
  },
  site_404: {
    titulo: 'Arquivo não encontrado no site',
    texto: 'O site do BahLife não tem o arquivo que o launcher procurou. Tente mais tarde. Se continuar, avise a equipe do BahLife.',
  },
  site_erro: {
    titulo: 'O site do BahLife respondeu com um erro',
    texto: 'Espere alguns minutos e tente de novo. Se continuar, avise a equipe do BahLife.',
  },
  redirecionamentos: {
    titulo: 'O site do BahLife está mandando para lugares demais',
    texto: 'Tente de novo mais tarde. Se continuar, avise a equipe do BahLife.',
  },
  versao_invalida: {
    titulo: 'As informações da atualização estão com problema',
    texto: 'O arquivo version.json no site tem um erro. Avise a equipe do BahLife.',
  },
  endereco_bloqueado: {
    titulo: 'Endereço de download não permitido',
    texto: 'Por segurança, o launcher só baixa arquivos de https://bahlifegame.com.br. Nada foi baixado. Avise a equipe do BahLife.',
  },
  hash_diferente: {
    titulo: 'O download veio com defeito',
    texto: 'O arquivo baixado não é igual ao original (pode ter sido danificado no caminho). Ele já foi apagado. Clique em "Tentar de novo".',
  },
  download_incompleto: {
    titulo: 'O download parou no meio',
    texto: 'A conexão caiu antes de terminar. Clique em "Tentar de novo".',
  },
  arquivo_grande: {
    titulo: 'O arquivo do jogo é grande demais',
    texto: 'Por segurança, o launcher não instala arquivos desse tamanho. Avise a equipe do BahLife.',
  },
  zip_invalido: {
    titulo: 'O arquivo do jogo está danificado',
    texto: 'Não foi possível abrir o arquivo baixado. Clique em "Tentar de novo". Se continuar, avise a equipe do BahLife.',
  },
  zip_perigoso: {
    titulo: 'O arquivo do jogo foi bloqueado por segurança',
    texto: 'Ele tentou gravar arquivos fora da pasta do jogo. Nada foi instalado. Avise a equipe do BahLife.',
  },
  exe_nao_encontrado: {
    titulo: 'O jogo não está dentro do arquivo baixado',
    texto: 'O arquivo baixado não tem o programa do jogo. Nada foi trocado no seu computador. Avise a equipe do BahLife.',
  },
  sem_espaco: {
    titulo: 'Falta espaço no disco',
    texto: 'Apague alguns arquivos ou programas que você não usa e tente de novo.',
  },
  jogo_aberto: {
    titulo: 'O BahLife está aberto',
    texto: 'Feche o jogo e clique de novo no botão.',
  },
  sem_permissao: {
    titulo: 'O Windows não deixou mexer na pasta do jogo',
    texto: 'Feche o jogo, espere alguns segundos e tente de novo. Se continuar, o antivírus pode estar bloqueando: clique em "Reparar jogo".',
  },
  sem_codigo: {
    titulo: 'Falta o código de acesso',
    texto: 'O BahLife está em teste. Clique em "Ativar" e digite o código que a equipe do BahLife mandou para você.',
  },
  codigo_invalido: {
    titulo: 'Código não encontrado',
    texto: 'Confira se digitou certinho, com as letras e os números (ex.: BAH-7K2P-QX9M).',
  },
  codigo_usado: {
    titulo: 'Este código já foi usado em outro computador',
    texto: 'Cada código vale para um computador só. Peça um código para a equipe do BahLife.',
  },
  codigo_bloqueado: {
    titulo: 'Este código foi desativado',
    texto: 'A equipe do BahLife desativou este código. Se acha que é um engano, fale com a equipe.',
  },
  servidor_codigos: {
    titulo: 'Não deu para conferir o código agora',
    texto: 'O servidor do BahLife não respondeu direito. Espere um pouco e tente de novo.',
  },
  nao_instalado: {
    titulo: 'O jogo não está instalado completo',
    texto: 'Clique em "Reparar jogo" para baixar tudo de novo.',
  },
  abrir_falhou: {
    titulo: 'Não foi possível abrir o jogo',
    texto: 'O antivírus pode ter bloqueado o arquivo. Clique em "Reparar jogo" e tente de novo.',
  },
  ocupado: {
    titulo: 'Espere um pouquinho',
    texto: 'O launcher ainda está terminando outra tarefa.',
  },
  desconhecido: {
    titulo: 'Algo deu errado',
    texto: 'Feche e abra o launcher de novo. Se continuar, avise a equipe do BahLife e conte o detalhe abaixo.',
  },
};

// Transforma erros do Windows e da rede em erros do launcher.
function converterErro(erro) {
  if (erro instanceof ErroLauncher) return erro;
  const c = erro && erro.code;
  if (['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ENETUNREACH', 'EHOSTUNREACH', 'ENETDOWN'].includes(c)) {
    return new ErroLauncher('sem_internet', c);
  }
  if (['ETIMEDOUT', 'ESOCKETTIMEDOUT'].includes(c)) return new ErroLauncher('tempo_esgotado', c);
  if (c === 'ENOSPC') return new ErroLauncher('sem_espaco', c);
  if (c === 'EBUSY') return new ErroLauncher('jogo_aberto', c);
  if (['EPERM', 'EACCES'].includes(c)) return new ErroLauncher('sem_permissao', c);
  if (c && String(c).startsWith('ERR_TLS') || /certificate|CERT_/i.test(String(c || ''))) {
    return new ErroLauncher('site_erro', 'certificado de segurança inválido');
  }
  return new ErroLauncher('desconhecido', (erro && (erro.message || c)) || String(erro));
}

// O que vai para a tela.
function paraTela(erro) {
  const e = converterErro(erro);
  const m = MENSAGENS[e.codigo] || MENSAGENS.desconhecido;
  return { codigo: e.codigo, titulo: m.titulo, texto: m.texto, detalhe: e.detalhe };
}

module.exports = { ErroLauncher, MENSAGENS, converterErro, paraTela };
