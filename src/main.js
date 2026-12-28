'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), { execFile, spawn } = require('node:child_process');
const N = require('./nucleo');

const MC = process.env.REINO_MC_DIR || path.join(app.getPath('appData'), '.minecraft');
const { PACK, LAUNCHER } = N;
const TL_CONFIG = process.env.REINO_MC_DIR ? path.join(MC, 'tlauncher.properties') : path.join(app.getPath('appData'), '.tlauncher', 'tlauncher-2.0.properties');
app.setPath('userData', process.env.REINO_DADOS || path.join(app.getPath('appData'), LAUNCHER.pastaDados || LAUNCHER.nome));
const TL_DIR = process.env.REINO_TL_DIR || path.dirname(TL_CONFIG);
const RADMIN = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Radmin VPN', 'RvRvpnGui.exe');
const RADMIN_INSTALADOR = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '..'), 'extras', 'Radmin_VPN.exe');
const CONFIG = () => path.join(app.getPath('userData'), 'config.json');

let janela, vigia, sentinela, ocupado = false, jogando = false, conectando = null;
const enviar = (canal, d) => { if (janela) janela.webContents.send(canal, d); };

async function nickDoTLauncher() { // le so o nome da conta escolhida
  const j = await N.lerJson(path.join(MC, 'TlauncherProfiles.json'), {});
  const nome = j.accounts?.[j.selectedAccountUUID]?.displayName;
  return N.nickValido(nome) ? nome : '';
}
async function acharTLauncher() {
  const a = app.getPath('appData');
  for (const p of [path.join(MC, 'TLauncher.exe'), path.join(a, '.minecraft', 'TLauncher.exe'), path.join(app.getPath('desktop'), 'TLauncher.exe')]) if (await N.existe(p)) return p;
  return '';
}
/** Rede do Radmin que vem no instalador: { nome, senha, servidor }. */
async function redeDoPack() {
  const r = await N.lerJson(path.join(PACK, 'rede.json'), null);
  return r && typeof r.nome === 'string' && r.nome && typeof r.senha === 'string' && r.senha ? r : null;
}
async function config() {
  const c = await N.lerJson(CONFIG(), {});
  const tl = c.tlauncher && (await N.existe(c.tlauncher)) ? c.tlauncher : await acharTLauncher();
  const rede = await redeDoPack();
  return { nick: c.nick || (await nickDoTLauncher()), servidor: c.servidor || rede?.servidor || '', tlauncher: tl, redeFeita: c.redeFeita || '' };
}
async function salvar(novo) {
  const guardado = await N.lerJson(CONFIG(), {}), c = { ...(await config()), servidor: guardado.servidor || '', ...novo };
  if (c.servidor && c.servidor === (await redeDoPack())?.servidor) c.servidor = ''; // segue o endereco do instalador, que pode mudar
  if (c.nick && !N.nickValido(c.nick)) throw new Error('O nick precisa ter de 3 a 16 letras, números ou _.');
  if (c.servidor && !N.separarEndereco(c.servidor)) throw new Error('Endereço do servidor inválido. Exemplo: 26.10.20.30 ou 26.10.20.30:25565');
  await N.gravar(CONFIG(), JSON.stringify(c, null, 2));
  return config();
}
const temConta = async () => Object.keys((await N.lerJson(path.join(MC, 'TlauncherProfiles.json'), {})).accounts || {}).length > 0;
const roteiro = (nome) => fs.readFileSync(path.join(__dirname, nome), 'utf8');
// Passa pelo cmd de proposito: o Windows derruba os filhos diretos junto com o launcher, mas nao os netos.
// Assim o vigia continua escondendo e fechando o TLauncher mesmo se o launcher for fechado no meio do jogo.
const powershell = (nome, env, stdin) => spawn('cmd.exe', ['/d', '/c', 'powershell.exe -NoProfile -NonInteractive -Command "Invoke-Expression $env:REINO_ROTEIRO"'],
  { env: { ...process.env, ...env, REINO_ROTEIRO: roteiro(nome) }, stdio: [stdin, 'pipe', 'ignore'], windowsHide: true, windowsVerbatimArguments: true });
function linhas(p, f) { let resto = ''; p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { const l = (resto + d).split(/\r?\n/); resto = l.pop(); l.forEach(f); }); }

/** Abre um programa com o vigia de janelas ja de pe, para nada do TLauncher chegar a aparecer. */
const cobrir = (sim) => { if (janela) { janela.setAlwaysOnTop(sim, 'screen-saver'); if (sim) janela.moveTop(); } }; // o launcher tapa qualquer lampejo
function abrirEscondido(c, dizer) {
  const aoDizer = (s) => { if (s !== 'lento') cobrir(false); dizer(s); };
  cobrir(true);
  return new Promise((ok, falhou) => {
    const v = powershell('janelas.ps1', {}, 'pipe'); let tl;
    v.dizer = (t) => { if (v.stdin.writable) v.stdin.write(`${t}\n`); };
    v.stdin.on('error', () => {}); v.on('error', () => { cobrir(false); falhou(new Error('O Windows bloqueou o PowerShell, que o launcher usa para abrir o jogo.')); });
    v.on('close', () => { if (sentinela === v) sentinela = null; falhou(new Error('O jogo não abriu. Clique em Jogar de novo.')); aoDizer('acabou'); });
    linhas(v, (s) => {
      if (s !== 'pronto') return aoDizer(s);
      tl = spawn(c.java, c.args, { cwd: c.cwd, detached: true, stdio: 'ignore', windowsHide: true });
      tl.on('error', () => { v.dizer('matar'); falhou(new Error('O TLauncher não abriu.')); }); tl.unref();
      if (tl.pid) { v.dizer(`pid ${tl.pid}`); sentinela = v; ok(v); }
    });
  });
}
/** Abre o jogo pelo TLauncher escondido. Termina quando o jogo aparece. */
function abrirDireto(c) {
  return new Promise((ok, falhou) => {
    abrirEscondido(c, (s) => {
      if (s === 'jogo') { jogando = true; janela?.minimize(); ok('jogo'); }
      else if (s === 'lento') enviar('abrindo', 'Baixando o que falta do Minecraft. Pode demorar alguns minutos, mas é só na primeira vez.');
      else if (s === 'aviso') ok('aviso');
      else if (s === 'erro') enviar('abrindo', 'O jogo fechou com um erro. Clique em Reparar e depois em Jogar.');
      else if (s === 'acabou') { ok('fechou'); if (jogando) { jogando = false; if (janela) janela.restore(); else app.quit(); } }
    }).catch(falhou);
  });
}
/** Primeira vez (ou TLauncher atualizado): roda o TLauncher.exe escondido so ate ele se preparar, e fecha. */
async function preparar(c, servidor) {
  let acabou = false, aviso = false;
  const v = await abrirEscondido({ java: c.tlauncher, args: [], cwd: path.dirname(c.tlauncher) }, (s) => { if (s === 'acabou') acabou = true; if (s === 'aviso') aviso = true; });
  let direto = null;
  for (const ate = Date.now() + 240000; !direto && !acabou && !aviso && Date.now() < ate;) { await new Promise((r) => setTimeout(r, 1000)); direto = await N.comandoTLauncher(TL_DIR, servidor); }
  v.dizer('matar'); for (let i = 0; i < 50 && !acabou; i++) await new Promise((r) => setTimeout(r, 200));
  return direto;
}

const noRadmin = () => Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && i.address.startsWith('26.')).map((i) => i.address);
const chaveRede = (r) => `${r.nome}|${r.servidor || ''}`;
/** Instala o Radmin se faltar e entra na rede do servidor. Quem hospeda ja esta nela. */
async function conectarRede(forcar) {
  const rede = await redeDoPack(), c = await config(), diga = (estado, texto) => { const r = { estado, texto }; enviar('rede', r); return r; };
  if (!rede) return diga('sem', '');
  if (process.env.REINO_SEM_ABRIR) return diga('ok', `Radmin VPN na rede ${rede.nome}`);
  if (!(await N.existe(RADMIN))) {
    if (!(await N.existe(RADMIN_INSTALADOR))) return diga('erro', 'Falta o Radmin VPN. Instale pela aba Ajustes e clique em Conectar.');
    diga('indo', 'Instalando o Radmin VPN. Se o Windows pedir permissão, clique em Sim.');
    await new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Start-Process -FilePath $env:REINO_INST -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART' -Verb RunAs -Wait"],
      { windowsHide: true, env: { ...process.env, REINO_INST: RADMIN_INSTALADOR } }, () => ok()));
    if (!(await N.existe(RADMIN))) return diga('erro', 'O Radmin VPN não foi instalado. Clique em Conectar e aceite a permissão do Windows.');
  }
  if (rede.servidor && noRadmin().includes(rede.servidor)) return diga('ok', `Você hospeda a rede ${rede.nome}`);
  if (!forcar && c.redeFeita === chaveRede(rede) && noRadmin().length) return diga('ok', `Radmin VPN na rede ${rede.nome}`);
  diga('indo', `Entrando na rede ${rede.nome}…`);
  const fim = await new Promise((ok) => {
    const p = powershell('radmin.ps1', { REINO_ACAO: 'entrar', REINO_REDE: rede.nome, REINO_SENHA: rede.senha }, 'ignore'); let r = 'erro:falha';
    linhas(p, (s) => { if (/^(ok|erro):/.test(s)) r = s; }); p.on('error', () => ok(r)); p.on('close', () => ok(r));
  });
  const jaDentro = /já .*(rede|membro)|already/i.test(fim);
  if (fim.startsWith('ok:') || jaDentro) {
    await N.gravar(CONFIG(), JSON.stringify({ ...(await N.lerJson(CONFIG(), {})), redeFeita: chaveRede(rede) }, null, 2));
    return diga('ok', `Radmin VPN na rede ${rede.nome}`);
  }
  if (fim.startsWith('erro:offline')) return diga('erro', 'O Radmin VPN está sem conexão. Confira sua internet e clique em Conectar.');
  const m = /^erro:recusado (.+)/.exec(fim);
  return diga('erro', m ? `O Radmin VPN respondeu: ${m[1]}` : 'Não consegui entrar na rede. Clique em Conectar para tentar de novo.');
}
const conectar = (forcar) => (conectando ??= conectarRede(forcar).catch((e) => ({ estado: 'erro', texto: e.message })).finally(() => { conectando = null; }));

async function umaVez(f) {
  if (ocupado) throw new Error('Já estou trabalhando nisso, espere terminar.');
  ocupado = true; try { return await f(); } finally { ocupado = false; }
}
const sincronizar = () => N.sincronizar({ mc: MC, pack: PACK, avisar: (p) => enviar('progresso', p) });

const acoes = {
  async estado() {
    return { launcher: { nome: LAUNCHER.nome, modsProprios: LAUNCHER.modsProprios, grupos: LAUNCHER.grupos, skins: !!LAUNCHER.arquivoSkin }, config: await config(), forge: await N.forgeInstalado(MC),
      radmin: await N.existe(RADMIN), shader: await N.shaderLigado(MC),
      mods: (await N.lerJson(path.join(PACK, 'mods.lock.json'), [])).map(({ slug, titulo, versao, motivo }) => ({ slug, titulo, versao, biblioteca: motivo !== 'escolhido' })),
      novidades: await N.lerJson(path.join(PACK, 'novidades.json'), []) };
  },
  salvar: (c) => salvar(Object.fromEntries(['nick', 'servidor'].filter((k) => typeof c?.[k] === 'string').map((k) => [k, c[k].trim()]))),
  async servidor() { return N.consultar((await config()).servidor); },
  jogar: () => umaVez(async () => {
    const c = await config();
    if (!(await N.forgeInstalado(MC))) return { falta: 'forge' };
    if (!c.tlauncher) return { falta: 'tlauncher' };
    const r = await sincronizar();
    if (c.servidor) await N.registrarServidor(MC, c.servidor);
    const conta = await temConta(), online = c.servidor && (await N.consultar(c.servidor)).online, servidor = online ? c.servidor : '';
    let direto = conta && (await N.comandoTLauncher(TL_DIR, servidor));
    if (process.env.REINO_SEM_ABRIR) return { ...r, direto: !!direto, conta, fim: 'jogo' };
    if (jogando) throw new Error('O jogo já está aberto.');
    if (!conta) return { falta: 'conta' };
    if (!direto) { enviar('abrindo', 'Preparando o jogo. Isso é só na primeira vez…'); direto = await preparar(c, servidor); }
    if (!direto) return { falta: 'preparo' };
    enviar('abrindo', online ? 'Entrando no servidor…' : 'Abrindo o jogo…');
    return { ...r, fim: await abrirDireto(direto) };
  }),
  // so quando a pessoa pede
  async abrirTLauncher() { const e = await shell.openPath((await config()).tlauncher); if (e) throw new Error(`O TLauncher não abriu: ${e}`); },
  mostrarTLauncher: () => sentinela?.dizer('mostrar'),
  desistir: () => { if (!jogando) sentinela?.dizer('matar'); },
  conectar: () => conectar(true),
  shader: async (sim) => { if (jogando) throw new Error('Com o jogo aberto, use a tecla F8.'); await N.ligarShader(MC, sim === true); return N.shaderLigado(MC); },
  reparar: () => umaVez(sincronizar),
  async skins() { return N.listarSkins(MC); },
  async usarSkin(nome) { await N.usarSkin(MC, String(nome)); },
  async pastaSkins() { fs.mkdirSync(N.pastaSkins(MC), { recursive: true }); const e = await shell.openPath(N.pastaSkins(MC)); if (e) throw new Error(e); },
  async radmin() {
    const p = (await N.existe(RADMIN)) ? RADMIN : RADMIN_INSTALADOR;
    if (!(await N.existe(p))) return shell.openExternal('https://www.radmin-vpn.com/');
    const e = await shell.openPath(p);
    if (e) throw new Error(`O Radmin VPN não abriu: ${e}`);
  },
  paginaForge: () => shell.openExternal(N.FORGE_PAGINA),
  async escolherTLauncher() {
    const r = await dialog.showOpenDialog(janela, { title: 'Onde está o TLauncher?', filters: [{ name: 'Programa', extensions: ['exe'] }], properties: ['openFile'] });
    return r.canceled ? config() : salvar({ tlauncher: r.filePaths[0] });
  },
  minimizar: () => janela.minimize(),
  fechar: () => janela.close(),
};
for (const [nome, f] of Object.entries(acoes)) ipcMain.handle(nome, async (ev, a) => {
  if (ev.senderFrame !== janela?.webContents.mainFrame) return { erro: 'origem inválida' };
  try { return { ok: await f(a) }; } catch (e) { return { erro: e.message || String(e) }; }
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (janela) { janela.restore(); janela.focus(); } else abrirJanela(); });
  const abrirJanela = () => {
    janela = new BrowserWindow({ width: 1120, height: 700, minWidth: 900, minHeight: 600, frame: false, show: false, backgroundColor: '#1b2a33', title: LAUNCHER.nome,
      icon: path.join(__dirname, 'ui', 'icone.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    janela.webContents.on('will-navigate', (e) => e.preventDefault());
    janela.once('ready-to-show', () => { janela.show(); conectar(false); });
    janela.on('closed', () => { janela = null; vigia?.close(); });
    janela.loadFile(path.join(__dirname, 'ui', 'index.html'));
    // skin nova salva na pasta aparece sozinha
    if (!LAUNCHER.arquivoSkin) return;
    fs.mkdirSync(N.pastaSkins(MC), { recursive: true });
    let t; vigia = fs.watch(N.pastaSkins(MC), () => { clearTimeout(t); t = setTimeout(() => enviar('skins'), 400); });
    vigia.on('error', () => {});
  };
  app.whenReady().then(abrirJanela);
  // com o jogo aberto, continua por trás para esconder e fechar o TLauncher no fim
  app.on('window-all-closed', () => { if (!jogando) app.quit(); });
}
