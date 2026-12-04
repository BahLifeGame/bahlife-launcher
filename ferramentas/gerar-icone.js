// Gera recursos-build/icon.png (ícone do launcher e do instalador), 256 x 256.
// Rodar: npx electron ferramentas/gerar-icone.js
// Para usar um ícone seu, troque o arquivo recursos-build/icon.png (PNG quadrado de 256 x 256 ou maior).
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const fontes = path.join(__dirname, '..', 'assets', 'fonts').replace(/\\/g, '/');
const html = `<!DOCTYPE html><html><head><style>
@font-face { font-family: P; src: url('file:///${fontes}/Poppins-Bold.ttf'); }
@font-face { font-family: T; src: url('file:///${fontes}/Tropika.otf'); }
html,body { margin:0; width:256px; height:256px; background:transparent; overflow:hidden; }
.q { position:absolute; inset:8px; border-radius:62px; border:12px solid #2b2150;
  background: linear-gradient(160deg, #6aa8ff 0%, #8a5cf6 55%, #ff6fae 100%);
  box-shadow: inset 0 -14px 0 rgba(43,33,80,.25), inset 0 10px 0 rgba(255,255,255,.35); }
.b { position:absolute; left:0; right:0; top:22px; text-align:center; font-family:T,P; font-weight:400; font-synthesis:none;
  font-size:178px; line-height:1; color:#fff;
  text-shadow: 7px 0 0 #2b2150,-7px 0 0 #2b2150,0 7px 0 #2b2150,0 -7px 0 #2b2150,5px 5px 0 #2b2150,-5px 5px 0 #2b2150,5px -5px 0 #2b2150,-5px -5px 0 #2b2150,
    8px 11px 0 #ff6fae, 9px 16px 0 #2b2150; }
.s { position:absolute; right:34px; top:30px; width:30px; height:30px; background:#fff;
  clip-path: polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%); }
</style></head><body><div class="q"></div><div class="b">B</div><div class="s"></div></body></html>`;

app.whenReady().then(async () => {
  const janela = new BrowserWindow({ width: 256, height: 256, show: false, transparent: true, frame: false, useContentSize: true });
  const temporario = path.join(require('os').tmpdir(), 'bahlife-icone.html');
  fs.writeFileSync(temporario, html);
  await janela.loadFile(temporario);
  await new Promise((r) => setTimeout(r, 800));
  const imagem = await janela.webContents.capturePage();
  const destino = path.join(__dirname, '..', 'recursos-build', 'icon.png');
  fs.writeFileSync(destino, imagem.resize({ width: 256, height: 256 }).toPNG());
  console.log('Ícone salvo em', destino);
  app.quit();
});
