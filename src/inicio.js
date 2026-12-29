'use strict';
// Porta de entrada: abre a versao baixada pelo botao Atualizar ou, se nao houver uma boa, a que veio no instalador.
const { app } = require('electron'), fs = require('node:fs'), path = require('node:path');
const { maisNova } = require('./atualizacao');
const pacote = require('../package.json');
const packJunto = [process.env.REINO_PACK, path.join(process.resourcesPath, 'pack'), path.join(__dirname, '..', 'pack')].find((p) => p && fs.existsSync(path.join(p, 'launcher.json')));
const { nome, pastaDados } = JSON.parse(fs.readFileSync(path.join(packJunto, 'launcher.json'), 'utf8'));
app.setPath('userData', process.env.REINO_DADOS || path.join(app.getPath('appData'), pastaDados || nome));
global.REINO = { base: pacote.base, pack: packJunto, abriu() {} };

const pasta = path.join(app.getPath('userData'), 'versoes'), tentando = path.join(pasta, 'tentando.json');
const ler = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return {}; } };
function baixada() {
  const { versao } = ler(path.join(pasta, 'atual.json')); if (!/^\d+\.\d+\.\d+$/.test(versao || '') || !maisNova(versao, pacote.version)) return null;
  const dir = path.join(pasta, versao), t = ler(tentando), vezes = t.versao === versao ? t.vezes : 0;
  if (!fs.existsSync(path.join(dir, 'src', 'main.js'))) return null;
  if (vezes >= 2) { fs.rmSync(path.join(pasta, 'atual.json'), { force: true }); fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(tentando, { force: true }); return null; } // nao abriu duas vezes: volta para a do instalador
  fs.writeFileSync(tentando, JSON.stringify({ versao, vezes: vezes + 1 })); global.REINO.abriu = () => fs.rmSync(tentando, { force: true });
  return dir;
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  let dir = null; try { dir = baixada(); } catch { /* sem versao baixada */ }
  if (!dir) require('./main');
  else try { require(path.join(dir, 'src', 'main.js')); } catch { app.relaunch(); app.exit(1); }
}
