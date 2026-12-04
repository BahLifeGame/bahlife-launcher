// Instala, atualiza, repara e abre o jogo.
//
// Pastas (dentro de %LOCALAPPDATA%\BahLife):
//   jogo\            o jogo instalado
//   temp\            downloads e extrações em andamento (apagada no fim)
//   instalado.json   qual versão está instalada e qual .exe abrir

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { ErroLauncher, converterErro } = require('./erros');
const { baixar } = require('./download');
const { extrair } = require('./extrair');
const versao = require('./versao');

class Instalacao {
  constructor(pastaBase, limites) {
    this.pastaBase = path.resolve(pastaBase);
    this.pastaJogo = path.join(this.pastaBase, 'jogo');
    this.pastaTemp = path.join(this.pastaBase, 'temp');
    this.registro = path.join(this.pastaBase, 'instalado.json');
    this.limites = limites;
  }

  // Caminho completo do .exe, garantindo que fica dentro da pasta do jogo.
  caminhoDoExe(exe, raiz = this.pastaJogo) {
    const nome = versao.validarNomeExe(exe);
    const alvo = path.resolve(raiz, ...nome.split('/'));
    const relativo = path.relative(raiz, alvo);
    if (!relativo || relativo.startsWith('..') || path.isAbsolute(relativo)) {
      throw new ErroLauncher('versao_invalida', 'o .exe ficaria fora da pasta do jogo');
    }
    return alvo;
  }

  // O que está instalado agora (ou null).
  lerInstalado() {
    let dados;
    try {
      dados = JSON.parse(fs.readFileSync(this.registro, 'utf8'));
    } catch {
      return null;
    }
    try {
      const info = {
        versao: String(dados.versao),
        exe: versao.validarNomeExe(dados.exe),
        novidades: typeof dados.novidades === 'string' ? dados.novidades : '',
      };
      if (!/^\d{1,6}(\.\d{1,6}){0,3}$/.test(info.versao)) return null;
      const arquivo = this.caminhoDoExe(info.exe);
      info.completo = fs.existsSync(arquivo) && fs.statSync(arquivo).isFile();
      return info;
    } catch {
      return null;
    }
  }

  async _gravarRegistro(info) {
    const temporario = `${this.registro}.tmp`;
    const conteudo = JSON.stringify(
      { versao: info.versao, exe: info.exe, sha256: info.sha256, novidades: info.novidades, instaladoEm: new Date().toISOString() },
      null,
      2
    );
    await fs.promises.writeFile(temporario, conteudo, 'utf8');
    await fs.promises.rename(temporario, this.registro);
  }

  async _apagar(pasta, codigoSeOcupado = 'jogo_aberto') {
    try {
      await fs.promises.rm(pasta, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
    } catch (e) {
      if (['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY'].includes(e.code)) throw new ErroLauncher(codigoSeOcupado, e.code);
      throw converterErro(e);
    }
  }

  /**
   * Baixa e instala a versão `info` (vinda do version.json já conferido).
   * aoProgresso({ fase, feito, total, velocidade }), fase = baixando | conferindo | instalando | finalizando.
   */
  async instalar(info, aoProgresso = () => {}) {
    await fs.promises.mkdir(this.pastaBase, { recursive: true });
    await this._apagar(this.pastaTemp, 'sem_permissao');
    await fs.promises.mkdir(this.pastaTemp, { recursive: true });

    // 1. Baixar e conferir o SHA-256 (se não bater, o arquivo é apagado lá dentro).
    const zip = path.join(this.pastaTemp, 'pacote.zip');
    await baixar(info.url, zip, info.sha256, {
      tamanhoMaximo: this.limites.tamanhoMaximoZip,
      aoProgresso: (p) => aoProgresso({ fase: 'baixando', ...p }),
    });
    aoProgresso({ fase: 'conferindo' });

    // 2. Extrair numa pasta separada (o jogo antigo continua intacto até aqui).
    const novo = path.join(this.pastaTemp, 'novo');
    try {
      await extrair(zip, novo, {
        maximoArquivos: this.limites.maximoArquivos,
        tamanhoMaximo: this.limites.tamanhoMaximoExtraido,
        aoProgresso: (p) => aoProgresso({ fase: 'instalando', ...p }),
      });
    } catch (e) {
      await this._apagar(this.pastaTemp, 'sem_permissao').catch(() => {});
      throw e;
    }
    await fs.promises.rm(zip, { force: true });

    // 3. Achar o .exe. Se o zip veio com uma pasta por fora (ex.: "BahLife/BahLife.exe"), usa ela.
    let raizNova = novo;
    if (!this._temArquivo(this.caminhoDoExe(info.exe, novo))) {
      const itens = await fs.promises.readdir(novo, { withFileTypes: true });
      const unica = itens.length === 1 && itens[0].isDirectory() ? path.join(novo, itens[0].name) : null;
      if (unica && this._temArquivo(this.caminhoDoExe(info.exe, unica))) {
        raizNova = unica;
      } else {
        await this._apagar(this.pastaTemp, 'sem_permissao').catch(() => {});
        throw new ErroLauncher('exe_nao_encontrado', `não achei "${info.exe}" no zip`);
      }
    }

    // 4. Trocar a versão antiga pela nova.
    aoProgresso({ fase: 'finalizando' });
    const antigo = path.join(this.pastaTemp, 'antigo');
    let moveuAntigo = false;
    if (fs.existsSync(this.pastaJogo)) {
      try {
        await fs.promises.rename(this.pastaJogo, antigo);
        moveuAntigo = true;
      } catch (e) {
        await this._apagar(novo, 'sem_permissao').catch(() => {});
        if (['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw new ErroLauncher('jogo_aberto', e.code);
        throw converterErro(e);
      }
    }
    try {
      await fs.promises.rename(raizNova, this.pastaJogo);
    } catch (e) {
      if (moveuAntigo) await fs.promises.rename(antigo, this.pastaJogo).catch(() => {}); // devolve o antigo
      throw converterErro(e);
    }
    await this._gravarRegistro(info);
    await this._apagar(this.pastaTemp, 'sem_permissao').catch(() => {}); // limpeza; não é grave se falhar
    return this.lerInstalado();
  }

  // Apaga a instalação e baixa tudo de novo.
  // (Os dados do jogador ficam em outra pasta, do próprio jogo, e não são apagados.)
  async reparar(info, aoProgresso) {
    await this._apagar(this.pastaJogo, 'jogo_aberto');
    await fs.promises.rm(this.registro, { force: true });
    return this.instalar(info, aoProgresso);
  }

  _temArquivo(arquivo) {
    try {
      return fs.statSync(arquivo).isFile();
    } catch {
      return false;
    }
  }

  // Abre o .exe registrado na instalação (que veio do version.json). Nada além disso.
  async abrirJogo() {
    const instalado = this.lerInstalado();
    if (!instalado || !instalado.completo) throw new ErroLauncher('nao_instalado');
    const exe = this.caminhoDoExe(instalado.exe);
    await new Promise((resolve, reject) => {
      let filho;
      try {
        filho = spawn(exe, [], {
          cwd: path.dirname(exe),
          detached: true,
          stdio: 'ignore',
          shell: false,
          windowsHide: false,
        });
      } catch (e) {
        reject(new ErroLauncher('abrir_falhou', e.code || e.message));
        return;
      }
      filho.once('error', (e) => reject(new ErroLauncher('abrir_falhou', e.code || e.message)));
      filho.once('spawn', () => {
        filho.unref();
        resolve();
      });
    });
    return instalado;
  }
}

module.exports = { Instalacao };
