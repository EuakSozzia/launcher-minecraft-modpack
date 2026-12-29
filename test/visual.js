// Abre o launcher real numa pasta de teste, usa as abas e salva fotos. Uso: electron test/visual.js <pasta>
const { app, BrowserWindow, nativeImage } = require('electron'), fs = require('node:fs'), path = require('node:path'), net = require('node:net');
const base = process.argv.at(-1), mc = path.join(base, 'mc'), fotos = path.join(base, 'fotos'); fs.rmSync(mc, { recursive: true, force: true }); fs.rmSync(path.join(base, 'dados'), { recursive: true, force: true });
process.env.REINO_MC_DIR = mc; process.env.REINO_DADOS = path.join(base, 'dados'); process.env.REINO_SEM_ABRIR = '1'; process.env.REINO_EXTRAS = path.join(base, 'sem-extras');
const { LAUNCHER } = require('../src/nucleo'); fs.mkdirSync(fotos, { recursive: true });
const perfil = path.join(mc, 'versions', LAUNCHER.perfil), mods = path.join(perfil, 'mods'); fs.mkdirSync(mods, { recursive: true }); fs.mkdirSync(path.join(perfil, 'minhas-skins'));
const pm = path.join(__dirname, '../pack/mods'); fs.readdirSync(pm).slice(3).forEach((f) => fs.copyFileSync(path.join(pm, f), path.join(mods, f)));
fs.writeFileSync(path.join(mc, 'TLauncher.exe'), ''); fs.writeFileSync(path.join(mc, 'tlauncher.properties'), 'login.version.game=Outra\r\n');
fs.writeFileSync(path.join(mc, 'TlauncherProfiles.json'), JSON.stringify({ selectedAccountUUID: 'a', accounts: { a: { displayName: 'Jogador' } } }));
const j = Buffer.from(JSON.stringify({ players: { online: 3, max: 10, sample: [{ name: 'Ana' }, { name: 'Bia' }, { name: 'Caio' }] } })), vi = (n) => Buffer.from(n < 128 ? [n] : [(n & 127) | 128, n >> 7]), corpo = Buffer.concat([Buffer.from([0]), vi(j.length), j]);
net.createServer((c) => { c.on('error', () => {}); c.once('data', () => c.end(Buffer.concat([vi(corpo.length), corpo]))); }).listen(25597, '127.0.0.1');
const erros = []; const dormir = (t) => new Promise((r) => setTimeout(r, t));
app.on('web-contents-created', (_e, w) => w.on('console-message', (e) => { if (['error', 'warning'].includes(e.level)) erros.push(e.message); }));
require('../src/main.js');
app.whenReady().then(async () => {
  await dormir(1800); const w = BrowserWindow.getAllWindows()[0], js = (c) => w.webContents.executeJavaScript(c), foto = async (n) => fs.writeFileSync(path.join(fotos, `${n}.png`), (await w.webContents.capturePage()).toPNG());
  const recado = async (s) => js(`document.querySelector('${s}').textContent`), clicar = (s) => js(`document.querySelector('${s}').click()`);
  const espera = async () => { for (let i = 0; i < 200; i++) { await dormir(150); if (!(await js(`document.querySelector('#jogar').disabled`))) return; } };
  try {
    if (await js(`document.querySelector('#escolha').open`)) {
      await dormir(500); await foto('escolha'); w.setSize(900, 600); await dormir(400); await foto('escolha-pequena'); w.setSize(1120, 700);
      await js(`document.querySelector('#escolha').dispatchEvent(new Event('cancel',{cancelable:true}))`); console.log('esc nao fecha a escolha:', await js(`document.querySelector('#escolha').open`));
      await clicar('#escolha .niveis button:nth-child(1)'); await dormir(500); console.log('shader escolhido:', JSON.parse(fs.readFileSync(path.join(base, 'dados', 'config.json'), 'utf8')).shader, '| fechou:', !(await js(`document.querySelector('#escolha').open`)));
      await clicar('[data-aba=ajustes]'); await clicar('#niveis button:nth-child(2)'); await dormir(500); console.log('ajustes:', await recado('#shader-recado'), '| em uso:', await recado('#niveis .uso strong')); await clicar('[data-aba=inicio]');
    }
    await clicar('#jogar'); await dormir(700); console.log('sem forge:', await recado('#falta h2')); await foto('forge'); await clicar('#falta .quieto');
    for (const a of require('../src/nucleo.js').FORGE_GERADOS) { fs.mkdirSync(path.dirname(path.join(mc, a)), { recursive: true }); fs.writeFileSync(path.join(mc, a), ''); }
    await clicar('[data-aba=ajustes]'); await js(`document.querySelector('#servidor').value='errado aqui';document.querySelector('#form').requestSubmit()`); await dormir(300); console.log('ajuste ruim:', await recado('#ajuste-recado'));
    await js(`document.querySelector('#servidor').value='127.0.0.1:25597';document.querySelector('#form').requestSubmit()`); await dormir(500); console.log('ajuste:', await recado('#ajuste-recado')); await foto('ajustes');
    await clicar('[data-aba=inicio]'); await clicar('#jogar'); await espera(); console.log('jogar:', await js(`document.querySelector('#falta').open`) ? 'ABRIU AVISO' : 'ok', await recado('#recado'), '|', await recado('#srv-estado span')); await foto('inicio');
    console.log('mods:', fs.readdirSync(mods).length, '| tlauncher:', fs.readFileSync(path.join(mc, 'tlauncher.properties'), 'utf8').trim(), '| servers.dat:', fs.existsSync(path.join(perfil, 'servers.dat')));
    fs.rmSync(path.join(mods, fs.readdirSync(mods).find((x) => x.startsWith('jei')))); await clicar('#reparar'); await espera(); console.log('reparar:', await recado('#recado'));
    if (LAUNCHER.arquivoSkin) {
    await clicar('[data-aba=skin]'); await dormir(300); console.log('skin vazia:', await recado('#lista-skins'));
    ['Azul', 'Verde', 'Vermelha', 'Roxa'].forEach((s, i) => fs.writeFileSync(path.join(perfil, 'minhas-skins', `${s}.png`), nativeImage.createFromBitmap(Buffer.alloc(64 * 64 * 4, Buffer.from([[200, 90, 40, 255], [70, 160, 60, 255], [50, 50, 190, 255], [160, 60, 130, 255]][i])), { width: 64, height: 64 }).toPNG()));
    await dormir(1200); console.log('apareceram sozinhas:', await js(`document.querySelectorAll('#lista-skins button').length`)); await js(`[...document.querySelectorAll('#lista-skins button')].find(b=>b.title==='Roxa.png').click()`); for (let i = 0; i < 40 && !fs.existsSync(path.join(perfil, LAUNCHER.arquivoSkin)); i++) await dormir(150); await dormir(300);
    console.log('usar:', await recado('#skin-recado'), fs.readFileSync(path.join(perfil, LAUNCHER.arquivoSkin), 'utf8')); await foto('skin');
    }
    for (const a of ['mods', 'novidades']) { await clicar(`[data-aba=${a}]`); await dormir(900); await foto(a); }
    w.setSize(900, 600); await clicar('[data-aba=inicio]'); await dormir(400); await foto('pequena');
  } catch (e) { console.log('FALHOU', e); }
  console.log('erros no console:', erros); app.exit(0);
});
