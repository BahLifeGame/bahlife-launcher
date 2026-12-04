// Ponte entre a tela e o processo principal.
// A tela só consegue usar estas funções (nada de acesso direto a arquivos ou à internet).

const { contextBridge, ipcRenderer } = require('electron');

function ouvir(canal, funcao) {
  const ouvinte = (_evento, dados) => funcao(dados);
  ipcRenderer.on(canal, ouvinte);
  return () => ipcRenderer.removeListener(canal, ouvinte);
}

contextBridge.exposeInMainWorld('bahlife', {
  estado: (recarregar = false) => ipcRenderer.invoke('estado', Boolean(recarregar)),
  ativar: (codigo) => ipcRenderer.invoke('ativar', String(codigo || '')),
  instalar: () => ipcRenderer.invoke('instalar'),
  reparar: () => ipcRenderer.invoke('reparar'),
  jogar: () => ipcRenderer.invoke('jogar'),
  minimizar: () => ipcRenderer.invoke('minimizar'),
  fechar: () => ipcRenderer.invoke('fechar'),
  reiniciarLauncher: () => ipcRenderer.invoke('reiniciar-launcher'),
  aoProgresso: (funcao) => ouvir('progresso', funcao),
  aoLauncherAtualizado: (funcao) => ouvir('launcher-atualizado', funcao),
});
