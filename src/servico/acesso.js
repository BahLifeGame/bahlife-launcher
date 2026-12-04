// Código de acesso do beta: cada testador tem o seu, e ele fica preso ao 1º computador.
// Quem decide é o servidor (função beta_redeem no Supabase). Aqui só guardamos:
//   aparelho.json = número sorteado deste computador (não é nenhum dado pessoal)
//   acesso.json   = o código que já foi aceito neste computador

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const rede = require('./rede');
const { ErroLauncher } = require('./erros');

// Erros do servidor que tiram o acesso (os outros, como "sem internet", não tiram).
const RECUSAS = ['codigo_invalido', 'codigo_usado', 'codigo_bloqueado'];

function lerJson(arquivo) {
  try {
    return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch {
    return null;
  }
}

function gravarJson(arquivo, dados) {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const temp = `${arquivo}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(dados, null, 2));
  fs.renameSync(temp, arquivo);
}

// "bah-7k2p qx9m" -> "BAH-7K2P-QX9M" (só para mostrar e guardar bonitinho)
function normalizarCodigo(texto) {
  return String(texto || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 40);
}

class Acesso {
  constructor(pastaBase, { servidor, chavePublica }) {
    this.arquivoAparelho = path.join(pastaBase, 'aparelho.json');
    this.arquivoAcesso = path.join(pastaBase, 'acesso.json');
    this.endereco = new URL('rest/v1/rpc/beta_redeem', servidor.endsWith('/') ? servidor : `${servidor}/`).href;
    this.chavePublica = chavePublica;
  }

  aparelho() {
    const salvo = lerJson(this.arquivoAparelho);
    if (salvo && typeof salvo.id === 'string' && /^[0-9a-f-]{36}$/.test(salvo.id)) return salvo.id;
    const id = crypto.randomUUID();
    gravarJson(this.arquivoAparelho, { id });
    return id;
  }

  // O código aceito neste computador, ou null.
  salvo() {
    const a = lerJson(this.arquivoAcesso);
    return a && typeof a.codigo === 'string' && a.codigo ? a : null;
  }

  liberado() {
    return Boolean(this.salvo());
  }

  esquecer() {
    fs.rmSync(this.arquivoAcesso, { force: true });
  }

  // Pergunta ao servidor. Dá erro (ErroLauncher) se o código não vale.
  async perguntar(codigo) {
    const limpo = normalizarCodigo(codigo);
    if (limpo.replace(/-/g, '').length < 6) throw new ErroLauncher('codigo_invalido');
    const { status, corpo } = await rede.postarJson(
      this.endereco,
      { p_code: limpo, p_device: this.aparelho() },
      { apikey: this.chavePublica }
    );
    if (status !== 200 || !corpo || typeof corpo !== 'object') {
      throw new ErroLauncher('servidor_codigos', `código ${status}`);
    }
    if (corpo.ok !== true) {
      const erro = RECUSAS.includes(corpo.error) ? corpo.error : 'servidor_codigos';
      throw new ErroLauncher(erro, erro === 'servidor_codigos' ? String(corpo.error || '') : '');
    }
    return typeof corpo.code === 'string' && corpo.code ? corpo.code : limpo;
  }

  // O jogador digitou um código: confere e guarda.
  async ativar(codigo) {
    const aceito = await this.perguntar(codigo);
    gravarJson(this.arquivoAcesso, { codigo: aceito, ativado: new Date().toISOString() });
    return aceito;
  }

  // Ao abrir o launcher: confere de novo o código guardado. Se a equipe bloqueou,
  // o acesso sai e devolve o erro. Sem internet, o acesso continua (devolve null).
  async conferir() {
    const s = this.salvo();
    if (!s) return null;
    try {
      await this.perguntar(s.codigo);
      return null;
    } catch (e) {
      if (e instanceof ErroLauncher && RECUSAS.includes(e.codigo)) {
        this.esquecer();
        return e;
      }
      return null;
    }
  }
}

module.exports = { Acesso, normalizarCodigo, RECUSAS };
