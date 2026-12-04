// Testes automáticos das partes de segurança e instalação (rodar: npm run testes).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const crypto = require('crypto');

const rede = require('../src/servico/rede');
const versao = require('../src/servico/versao');
const { extrair, caminhoSeguro } = require('../src/servico/extrair');
const { Instalacao } = require('../src/servico/instalacao');

rede.configurar({ dominiosPermitidos: ['bahlifegame.com.br', 'www.bahlifegame.com.br'], versaoDoLauncher: 'teste' });

// ---------- zip feito à mão (sem compressão), para criar zips maliciosos ----------
function criarZip(entradas) {
  const locais = [];
  const centrais = [];
  let deslocamento = 0;
  for (const e of entradas) {
    const nome = Buffer.from(e.nome, 'utf8');
    const dados = Buffer.from(e.dados || '');
    const crc = zlib.crc32(dados);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nome.length, 26);
    local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(e.link ? (3 << 8) | 20 : 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dados.length, 20);
    central.writeUInt32LE(dados.length, 24);
    central.writeUInt16LE(nome.length, 28);
    central.writeUInt32LE(e.link ? (0o120777 << 16) >>> 0 : 0, 38);
    central.writeUInt32LE(deslocamento, 42);
    locais.push(local, nome, dados);
    centrais.push(central, nome);
    deslocamento += 30 + nome.length + dados.length;
  }
  const cd = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(entradas.length, 8);
  fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(cd.length, 12);
  fim.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...locais, cd, fim]);
}

function pastaTemporaria() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bahlife-teste-'));
}

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---------- version.json ----------
test('aceita um version.json correto (com BOM do Bloco de Notas)', () => {
  const info = versao.interpretar(
    '\uFEFF' +
      JSON.stringify({ versao: '0.1.0', url: 'https://bahlifegame.com.br/launcher/BahLife-0.1.0.zip', sha256: 'A'.repeat(64), exe: 'BahLife.exe', novidades: 'Oi' })
  );
  assert.strictEqual(info.versao, '0.1.0');
  assert.strictEqual(info.sha256, 'a'.repeat(64));
});

test('recusa endereços que não são https do bahlifegame.com.br', () => {
  const base = { versao: '0.1.0', sha256: 'a'.repeat(64), exe: 'BahLife.exe' };
  for (const url of [
    'http://bahlifegame.com.br/launcher/a.zip',
    'https://outro-site.com/a.zip',
    'https://bahlifegame.com.br.malvado.com/a.zip',
    'https://usuario@bahlifegame.com.br/a.zip',
    'https://bahlifegame.com.br:8443/a.zip',
    'file:///C:/a.zip',
  ]) {
    assert.throws(() => versao.interpretar(JSON.stringify({ ...base, url })), (e) => e.codigo === 'endereco_bloqueado', url);
  }
});

test('recusa campos errados', () => {
  const ok = { versao: '0.1.0', url: 'https://bahlifegame.com.br/launcher/a.zip', sha256: 'a'.repeat(64), exe: 'BahLife.exe' };
  const ruins = [
    { versao: 'um' },
    { sha256: 'abc' },
    { exe: '../BahLife.exe' },
    { exe: 'C:\\Windows\\notepad.exe' },
    { exe: '\\\\servidor\\x.exe' },
    { exe: 'BahLife.bat' },
    { url: 'https://bahlifegame.com.br/launcher/a.exe' },
  ];
  for (const r of ruins) {
    assert.throws(() => versao.interpretar(JSON.stringify({ ...ok, ...r })), (e) => e.codigo === 'versao_invalida', JSON.stringify(r));
  }
  assert.throws(() => versao.interpretar('{ isto não é json'), (e) => e.codigo === 'versao_invalida');
});

test('compara versões', () => {
  assert.strictEqual(versao.comparar('0.10.0', '0.9.0'), 1);
  assert.strictEqual(versao.comparar('1.0', '1.0.0'), 0);
  assert.strictEqual(versao.comparar('0.1.0', '0.1.1'), -1);
});

// ---------- zip ----------
test('caminhoSeguro recusa caminhos para fora da pasta', () => {
  const raiz = path.resolve('C:/jogo');
  for (const nome of ['../x.txt', 'a/../../x.txt', '/x.txt', 'C:/x.txt', 'c:x.txt', 'a\\..\\..\\x.txt', 'x.txt:escondido', 'con.txt', 'a/./b']) {
    assert.throws(() => caminhoSeguro(raiz, nome), (e) => e.codigo === 'zip_perigoso', nome);
  }
  assert.strictEqual(caminhoSeguro(raiz, 'dados/leia.txt'), path.join(raiz, 'dados', 'leia.txt'));
  assert.strictEqual(caminhoSeguro(raiz, 'pasta\\arquivo.pck'), path.join(raiz, 'pasta', 'arquivo.pck'));
});

for (const [descricao, entradas] of [
  ['com ".."', [{ nome: 'ok.txt', dados: 'a' }, { nome: '../fora.txt', dados: 'mal' }]],
  ['com caminho absoluto', [{ nome: '/fora.txt', dados: 'mal' }]],
  ['com barra invertida e ".."', [{ nome: 'dados\\..\\..\\fora.txt', dados: 'mal' }]],
  ['com link simbólico', [{ nome: 'link', dados: '../../fora.txt', link: true }]],
  ['com arquivo repetido', [{ nome: 'a.txt', dados: '1' }, { nome: 'a.txt', dados: '2' }]],
]) {
  test(`extração recusa zip ${descricao} e não grava nada fora`, async () => {
    const tmp = pastaTemporaria();
    const zip = path.join(tmp, 'mal.zip');
    fs.writeFileSync(zip, criarZip(entradas));
    const destino = path.join(tmp, 'a', 'b', 'destino');
    await assert.rejects(extrair(zip, destino), (e) => e.codigo === 'zip_perigoso');
    assert.ok(!fs.existsSync(path.join(tmp, 'a', 'b', 'fora.txt')));
    assert.ok(!fs.existsSync(path.join(tmp, 'a', 'fora.txt')));
    assert.ok(!fs.existsSync(path.join(tmp, 'fora.txt')));
  });
}

test('extração normal, com subpasta', async () => {
  const tmp = pastaTemporaria();
  const zip = path.join(tmp, 'ok.zip');
  fs.writeFileSync(zip, criarZip([{ nome: 'BahLife.exe', dados: 'exe' }, { nome: 'dados/', dados: '' }, { nome: 'dados/leia.txt', dados: 'oi' }]));
  const r = await extrair(zip, path.join(tmp, 'jogo'));
  assert.strictEqual(r.arquivos, 3);
  assert.strictEqual(fs.readFileSync(path.join(tmp, 'jogo', 'dados', 'leia.txt'), 'utf8'), 'oi');
});

test('arquivo que não é zip dá "zip_invalido"', async () => {
  const tmp = pastaTemporaria();
  fs.writeFileSync(path.join(tmp, 'x.zip'), 'isto não é um zip');
  await assert.rejects(extrair(path.join(tmp, 'x.zip'), path.join(tmp, 'd')), (e) => e.codigo === 'zip_invalido');
});

// ---------- instalação completa com um "site" local ----------
test('instalar, atualizar, hash errado, zip sem .exe e pasta por fora', async (t) => {
  const arquivos = {};
  const servidor = http.createServer((req, res) => {
    const nome = req.url.split('?')[0].replace('/launcher/', '');
    if (nome === 'redireciona.zip') {
      res.writeHead(302, { Location: 'https://site-estranho.com/x.zip' }).end();
      return;
    }
    if (!arquivos[nome]) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Length': arquivos[nome].length }).end(arquivos[nome]);
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  t.after(() => servidor.close());
  const origem = `http://127.0.0.1:${servidor.address().port}`;
  rede.configurar({ dominiosPermitidos: ['bahlifegame.com.br'], versaoDoLauncher: 'teste', servidorDeTeste: origem });
  t.after(() => rede.configurar({ dominiosPermitidos: ['bahlifegame.com.br'], versaoDoLauncher: 'teste' }));

  const base = pastaTemporaria();
  const inst = new Instalacao(base, { tamanhoMaximoZip: 1e9, tamanhoMaximoExtraido: 1e9, maximoArquivos: 1000 });
  const info = (v, nome, zip, extra = {}) => ({ versao: v, url: `${origem}/launcher/${nome}`, sha256: sha(zip), exe: 'BahLife.exe', novidades: `v${v}`, ...extra });

  // 1. instalar 0.1.0
  const z1 = criarZip([{ nome: 'BahLife.exe', dados: 'v1' }, { nome: 'dados/leia.txt', dados: 'x' }]);
  arquivos['v1.zip'] = z1;
  const fases = new Set();
  await inst.instalar(info('0.1.0', 'v1.zip', z1), (p) => fases.add(p.fase));
  assert.deepStrictEqual([...fases].sort(), ['baixando', 'conferindo', 'finalizando', 'instalando']);
  assert.deepStrictEqual(
    (({ versao: v, exe, completo }) => ({ v, exe, completo }))(inst.lerInstalado()),
    { v: '0.1.0', exe: 'BahLife.exe', completo: true }
  );

  // 2. hash errado: nada muda e o arquivo baixado é apagado
  const z2 = criarZip([{ nome: 'BahLife.exe', dados: 'v2' }]);
  arquivos['v2.zip'] = z2;
  await assert.rejects(inst.instalar(info('0.2.0', 'v2.zip', z2, { sha256: 'b'.repeat(64) })), (e) => e.codigo === 'hash_diferente');
  assert.strictEqual(inst.lerInstalado().versao, '0.1.0');
  assert.strictEqual(fs.readFileSync(path.join(base, 'jogo', 'BahLife.exe'), 'utf8'), 'v1');
  assert.ok(!fs.existsSync(path.join(base, 'temp', 'pacote.zip')));

  // 3. zip sem o .exe: nada muda
  const z3 = criarZip([{ nome: 'Outro.exe', dados: 'x' }]);
  arquivos['v3.zip'] = z3;
  await assert.rejects(inst.instalar(info('0.3.0', 'v3.zip', z3)), (e) => e.codigo === 'exe_nao_encontrado');
  assert.strictEqual(inst.lerInstalado().versao, '0.1.0');

  // 4. redirecionamento para outro site é bloqueado
  await assert.rejects(inst.instalar(info('0.4.0', 'redireciona.zip', z2)), (e) => e.codigo === 'endereco_bloqueado');

  // 5. 404
  await assert.rejects(inst.instalar(info('0.4.0', 'nao-existe.zip', z2)), (e) => e.codigo === 'site_404');

  // 6. atualizar para 0.5.0, com o jogo dentro de uma pasta no zip
  const z5 = criarZip([{ nome: 'BahLife/BahLife.exe', dados: 'v5' }, { nome: 'BahLife/BahLife.pck', dados: 'pck' }]);
  arquivos['v5.zip'] = z5;
  await inst.instalar(info('0.5.0', 'v5.zip', z5));
  assert.strictEqual(inst.lerInstalado().versao, '0.5.0');
  assert.strictEqual(fs.readFileSync(path.join(base, 'jogo', 'BahLife.exe'), 'utf8'), 'v5');
  assert.ok(!fs.existsSync(path.join(base, 'jogo', 'dados')), 'arquivos da versão antiga somem');
  assert.ok(!fs.existsSync(path.join(base, 'temp')), 'pasta temporária apagada');

  // 7. reparar
  fs.rmSync(path.join(base, 'jogo', 'BahLife.pck'));
  assert.strictEqual(inst.lerInstalado().completo, true);
  fs.rmSync(path.join(base, 'jogo', 'BahLife.exe'));
  assert.strictEqual(inst.lerInstalado().completo, false);
  await inst.reparar(info('0.5.0', 'v5.zip', z5));
  assert.ok(fs.existsSync(path.join(base, 'jogo', 'BahLife.pck')));

  // 8. registro mexido à mão não consegue apontar para fora da pasta
  fs.writeFileSync(path.join(base, 'instalado.json'), JSON.stringify({ versao: '0.5.0', exe: '../../Windows/notepad.exe' }));
  assert.strictEqual(inst.lerInstalado(), null);
  await assert.rejects(inst.abrirJogo(), (e) => e.codigo === 'nao_instalado');
});
