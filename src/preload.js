const { contextBridge, ipcRenderer } = require('electron');
const chamar = async (n, a) => { const r = await ipcRenderer.invoke(n, a); if (r.erro) throw new Error(r.erro); return r.ok; };
const nomes = ['estado', 'salvar', 'servidor', 'jogar', 'reparar', 'skins', 'usarSkin', 'pastaSkins', 'paginaForge', 'radmin', 'escolherTLauncher', 'abrirTLauncher', 'mostrarTLauncher', 'desistir', 'conectar', 'shader', 'escolherShader', 'procurarAtualizacao', 'atualizar', 'oQueTem', 'desinstalar', 'minimizar', 'fechar'];
contextBridge.exposeInMainWorld('reino', {
  ...Object.fromEntries(nomes.map((n) => [n, (a) => chamar(n, a)])),
  aoProgredir: (f) => ipcRenderer.on('progresso', (_e, p) => f(p)),
  aoAbrir: (f) => ipcRenderer.on('abrindo', (_e, t) => f(t)),
  aoMudarRede: (f) => ipcRenderer.on('rede', (_e, r) => f(r)),
  aoPedirSaida: (f) => ipcRenderer.on('desinstalar', () => f()),
  aoMudarSkins: (f) => ipcRenderer.on('skins', () => f()),
});
