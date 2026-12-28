const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net');
const N = require('../src/nucleo');
const PACK = path.join(__dirname, '..', 'pack');
const novo = () => fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-'));
const AJ = JSON.parse(fs.readFileSync(path.join(PACK, 'ajustes.json'), 'utf8')), [TECLA, OUTRA] = Object.keys(AJ.teclas);
function semear(mc) { // reaproveita os mods ja baixados para nao depender da internet
  const m = path.join(N.pastaPerfil(mc), 'mods'); fs.mkdirSync(m, { recursive: true });
  for (const f of fs.readdirSync(path.join(PACK, 'mods'))) fs.copyFileSync(path.join(PACK, 'mods', f), path.join(m, f));
  for (const d of ['resourcepacks', 'shaderpacks']) if (fs.existsSync(path.join(PACK, d))) fs.cpSync(path.join(PACK, d), path.join(N.pastaPerfil(mc), d), { recursive: true });
  return m;
}
test('ajustes: poe teclas, texturas e shader uma vez, sem mexer no que o jogador mudou', async () => {
  const mc = novo(), d = N.pastaPerfil(mc); semear(mc); const o = path.join(d, 'options.txt'), le = () => fs.readFileSync(o, 'utf8');
  fs.writeFileSync(o, `fov:0.5\nresourcePacks:["vanilla","file/meu.zip"]\nkey_${TECLA}:key.keyboard.v\n`);
  await N.sincronizar({ mc, pack: PACK });
  assert.match(le(), /^fov:0\.5\n/); assert.ok(le().includes(`key_${TECLA}:key.keyboard.v\n`)); assert.ok(le().includes(`key_${OUTRA}:${AJ.teclas[OUTRA]}\n`));
  assert.ok(le().includes(`resourcePacks:${JSON.stringify(['vanilla', 'file/meu.zip', ...(AJ.texturas || []).map((x) => `file/${x}`)])}\n`));
  assert.equal(await N.shaderLigado(mc), true); await N.ligarShader(mc, false);
  fs.writeFileSync(o, 'resourcePacks:[]\n'); await N.sincronizar({ mc, pack: PACK });
  assert.equal(le(), 'resourcePacks:[]\n'); assert.equal(await N.shaderLigado(mc), false);
  assert.ok(!fs.readdirSync(path.join(d, 'mods')).some((f) => f.endsWith('.zip'))); fs.rmSync(mc, { recursive: true });
});
const png = (l, a) => { const b = Buffer.alloc(40); b.writeUInt32BE(0x89504e47, 0); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(l, 16); b.writeUInt32BE(a, 20); return b; };

test('sincroniza: conserta mod quebrado, repoe o que falta, preserva extra do jogador e remove mod antigo do pack', async () => {
  const mc = novo(), mods = semear(mc), lock = JSON.parse(fs.readFileSync(path.join(PACK, 'mods.lock.json')));
  const pequeno = [...lock].sort((a, b) => a.tamanho - b.tamanho);
  fs.writeFileSync(path.join(mods, pequeno[0].arquivo), 'quebrado'); fs.rmSync(path.join(mods, pequeno[1].arquivo));
  fs.writeFileSync(path.join(mods, 'do-jogador.jar'), 'x'); fs.writeFileSync(path.join(mods, 'antigo.jar'), 'x');
  fs.writeFileSync(path.join(N.pastaPerfil(mc), N.LAUNCHER.arquivoEstado), JSON.stringify({ mods: ['antigo.jar'] }));
  const r = await N.sincronizar({ mc, pack: PACK });
  assert.ok(r.baixados.includes(pequeno[0].titulo) && r.baixados.includes(pequeno[1].titulo));
  assert.deepEqual(r.removidos, ['antigo.jar']); assert.deepEqual(r.extras, ['do-jogador.jar']);
  if (fs.existsSync(path.join(PACK, 'proprios'))) for (const f of fs.readdirSync(path.join(PACK, 'proprios')).filter((x) => x.endsWith('.jar'))) assert.ok(fs.existsSync(path.join(mods, f)));
  const o = path.join(N.pastaPerfil(mc), 'options.txt'); fs.appendFileSync(o, 'fov:0.5\n');
  const r2 = await N.sincronizar({ mc, pack: PACK });
  assert.equal(r2.baixados.length, 0); assert.match(fs.readFileSync(o, 'utf8'), /fov:0\.5/);
  fs.rmSync(mc, { recursive: true });
});

test('skin: so as da pasta, e guarda a escolha sem apagar o resto', { skip: !N.LAUNCHER.arquivoSkin && 'este pack nao usa skins' }, async () => {
  const mc = novo(); fs.mkdirSync(N.pastaSkins(mc), { recursive: true });
  fs.writeFileSync(path.join(N.pastaSkins(mc), 'boa.png'), png(64, 64)); fs.writeFileSync(path.join(N.pastaSkins(mc), 'foto.png'), png(800, 600));
  await assert.rejects(N.usarSkin(mc, 'foto.png'), /64×64/); fs.writeFileSync(path.join(N.pastaPerfil(mc), N.LAUNCHER.arquivoSkin), '{"peca":[1,2]}');
  await assert.rejects(N.usarSkin(mc, '..\\boa.png'), /inválido/);
  await N.usarSkin(mc, 'boa.png');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(N.pastaPerfil(mc), N.LAUNCHER.arquivoSkin))), { peca: [1, 2], skin: 'boa.png' });
  const l = await N.listarSkins(mc);
  assert.deepEqual(l.skins.map((s) => [s.nome, s.valida, !!s.emUso]), [['boa.png', true, true], ['foto.png', false, false]]);
  fs.rmSync(mc, { recursive: true });
});

test('servidor: le jogadores online, trata desligado e endereco vazio', async () => {
  const j = Buffer.from(JSON.stringify({ players: { online: 2, max: 10, sample: [{ name: 'Ana' }, { name: 'Bia' }] } }));
  const vi = (n) => (n < 128 ? Buffer.from([n]) : Buffer.from([(n & 127) | 128, n >> 7]));
  const corpo = Buffer.concat([Buffer.from([0]), vi(j.length), j]), tudo = Buffer.concat([vi(corpo.length), corpo]);
  const s = net.createServer((c) => { c.on('error', () => {}); c.once('data', () => { c.write(tudo.subarray(0, 5)); setTimeout(() => c.write(tudo.subarray(5)), 30); }); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); const porta = s.address().port;
  assert.deepEqual(await N.consultar(`127.0.0.1:${porta}`), { configurado: true, online: true, jogadores: 2, maximo: 10, nomes: ['Ana', 'Bia'] });
  await new Promise((r) => s.close(r));
  assert.equal((await N.consultar(`127.0.0.1:${porta}`, 1500)).online, false); assert.equal((await N.consultar('')).configurado, false);
});

test('servers.dat: cria, acrescenta sem apagar e nao duplica', async () => {
  const mc = novo(); fs.mkdirSync(N.pastaPerfil(mc), { recursive: true });
  assert.equal(await N.registrarServidor(mc, '10.0.0.1'), true); assert.equal(await N.registrarServidor(mc, '10.0.0.1'), false); assert.equal(await N.registrarServidor(mc, '10.0.0.2:25566'), true);
  const b = fs.readFileSync(path.join(N.pastaPerfil(mc), 'servers.dat'));
  assert.ok(b.includes('10.0.0.1') && b.includes('10.0.0.2:25566')); assert.equal(b.readInt32BE(3 + 1 + 2 + 7 + 1), 2);
  fs.rmSync(mc, { recursive: true });
});

test('TLauncher: muda so a versao escolhida', async () => {
  const d = novo(), p = path.join(d, 't.properties'); fs.writeFileSync(p, 'a=1\r\nlogin.version.game=Outra\r\nminecraft.gamedir=C\\:\\\\x\r\n');
  await N.escolherVersaoNoTLauncher(p);
  assert.equal(fs.readFileSync(p, 'utf8'), `a=1\r\nlogin.version.game=${N.PERFIL}\r\nminecraft.gamedir=C\\:\\\\x\r\n`); fs.rmSync(d, { recursive: true });
});

test('tlauncher: repete o comando dele, com espaco no caminho, e recusa programa de fora', async () => {
  const d = path.join(novo(), 'Nome Sobrenome'), s = path.join(d, 'starter'); fs.mkdirSync(path.join(s, 'logs'), { recursive: true });
  const java = path.join(s, 'java.exe'), jar = path.join(s, 'a.jar'); fs.writeFileSync(java, ''); fs.writeFileSync(jar, '');
  const log = (j) => fs.writeFileSync(path.join(s, 'logs', 'log.2026-12-28_14.log'), `x- start command ${j} -Xmx1g --add-opens=a/b=ALL -cp ${jar}; org.tlauncher.tlauncher.rmo.TLauncher -starterConfig=${s} -runVersionWithServer=empty\r\n`);
  assert.equal(await N.comandoTLauncher(d), null);
  log(java); const c = await N.comandoTLauncher(d, '26.1.2.3');
  assert.equal(c.java, java); assert.deepEqual(c.args, ['-Xmx1g', '--add-opens=a/b=ALL', '-cp', `${jar};`, 'org.tlauncher.tlauncher.rmo.TLauncher', `-starterConfig=${s}`, `-runVersionWithServer=${N.PERFIL};26.1.2.3`]);
  assert.equal((await N.comandoTLauncher(d, '')).args.at(-1), `-runVersion=${N.PERFIL}`);
  log('C:\\Windows\\java.exe'); assert.equal(await N.comandoTLauncher(d), null);
});

test('ajustes: "trocas" muda so quem ainda usa o valor antigo do pack', async () => {
  const aj = { versao: 6, trocas: { guiScale: ['2', '3'] } };
  for (const [antes, depois] of [['2', '3'], ['4', '4'], ['0', '0']]) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-')); fs.writeFileSync(path.join(d, 'options.txt'), `fov:0.0\nguiScale:${antes}\nlang:pt_br\n`);
    await N.aplicarAjustes(d, aj, 5); assert.match(fs.readFileSync(path.join(d, 'options.txt'), 'utf8'), new RegExp(`^guiScale:${depois}$`, 'm')); fs.rmSync(d, { recursive: true });
  }
});
