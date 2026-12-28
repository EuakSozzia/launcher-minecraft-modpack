'use strict';
// Regras do launcher, sem nada de Electron: da para testar com "npm test".
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');

// Tudo que muda de um servidor para outro fica em pack/launcher.json. Empacotado, o pack fica ao lado do app.asar.
const PACK = [process.env.REINO_PACK, path.join(process.resourcesPath || '', 'pack'), path.join(__dirname, '..', 'pack')].find((p) => p && fs.existsSync(path.join(p, 'launcher.json')));
const LAUNCHER = { arquivoEstado: 'launcher-estado.json', arquivoSkin: '', modsProprios: {}, grupos: {}, ...JSON.parse(fs.readFileSync(path.join(PACK, 'launcher.json'), 'utf8')) };
const PERFIL = LAUNCHER.perfil;
if (!/^[\w-]{1,40}$/.test(PERFIL)) throw new Error('pack/launcher.json: "perfil" aceita só letras, números, _ e -.');
const HOSTS = new Set(['cdn.modrinth.com', 'piston-data.mojang.com']); // unicos lugares de onde baixamos
const FORGE_LIB = 'libraries/net/minecraftforge/forge/1.20.1-47.4.10/forge-1.20.1-47.4.10-client.jar';
const FORGE_PAGINA = 'https://files.minecraftforge.net/net/minecraftforge/forge/index_1.20.1.html';

const existe = (p) => fsp.access(p).then(() => true, () => false);
const lerJson = async (p, padrao) => { try { return JSON.parse(await fsp.readFile(p, 'utf8')); } catch { return padrao; } };

async function hashArquivo(p, algo) {
  const h = crypto.createHash(algo);
  for await (const b of fs.createReadStream(p)) h.update(b);
  return h.digest('hex');
}

// Grava ao lado e renomeia: uma queda no meio nunca deixa arquivo pela metade.
async function gravar(destino, dados) {
  await fsp.mkdir(path.dirname(destino), { recursive: true });
  const tmp = `${destino}.parte`;
  await fsp.writeFile(tmp, dados);
  await fsp.rename(tmp, destino);
}

function nomeSeguro(n) {
  if (typeof n !== 'string' || !/^[\w .+()\[\]-]+\.(jar|zip)$/.test(n) || n.includes('..')) throw new Error(`Nome de arquivo inválido na lista de mods: ${n}`);
  return n;
}

async function baixar(url, algo, hash, destino) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !HOSTS.has(u.hostname)) throw new Error(`Endereço não permitido: ${u.hostname}`);
  let ultimo;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`resposta ${r.status}`);
      const b = Buffer.from(await r.arrayBuffer());
      if (crypto.createHash(algo).update(b).digest('hex') !== hash) throw new Error('arquivo veio diferente do esperado');
      return await gravar(destino, b);
    } catch (e) { ultimo = e; }
  }
  throw new Error(`Não deu para baixar ${path.basename(destino)}: ${ultimo.message}. Confira sua internet e tente de novo.`);
}

const pastaPerfil = (mc) => path.join(mc, 'versions', PERFIL);
const forgeInstalado = (mc) => existe(path.join(mc, FORGE_LIB));

const PASTAS = ['mods', 'resourcepacks', 'shaderpacks'];
const pastaDe = (m) => (PASTAS.includes(m.pasta) ? m.pasta : 'mods');
/**
 * Deixa o perfil igual ao pack. Só apaga mods que o próprio launcher instalou antes:
 * mod colocado à mão pelo jogador fica (e aparece em "extras").
 */
async function sincronizar({ mc, pack, avisar = () => {} }) {
  const dir = pastaPerfil(mc), mods = path.join(dir, 'mods'), estadoP = path.join(dir, LAUNCHER.arquivoEstado);
  await fsp.mkdir(mods, { recursive: true });
  const lock = JSON.parse(await fsp.readFile(path.join(pack, 'mods.lock.json'), 'utf8'));
  const proprios = [];
  for (const n of (await fsp.readdir(path.join(pack, 'proprios')).catch(() => [])).filter((f) => f.endsWith('.jar'))) {
    const origem = path.join(pack, 'proprios', n);
    proprios.push({ arquivo: n, origem, sha512: await hashArquivo(origem, 'sha512') });
  }
  const lista = [...lock, ...proprios];
  for (const p of PASTAS) await fsp.mkdir(path.join(dir, p), { recursive: true });
  const quero = new Set(lista.filter((m) => pastaDe(m) === 'mods').map((m) => nomeSeguro(m.arquivo)));
  const estado = await lerJson(estadoP, { mods: [] });

  const feitos = { baixados: [], removidos: [], extras: [] };
  let n = 0;
  const fila = [...lista];
  const trabalhar = async () => {
    for (let m; (m = fila.shift());) {
      const destino = path.join(dir, pastaDe(m), nomeSeguro(m.arquivo));
      if (!(await existe(destino)) || (await hashArquivo(destino, 'sha512')) !== m.sha512) {
        if (m.origem) await gravar(destino, await fsp.readFile(m.origem));
        else await baixar(m.url, 'sha512', m.sha512, destino);
        feitos.baixados.push(m.titulo || m.arquivo);
      }
      avisar({ feito: ++n, total: lista.length, nome: m.titulo || m.arquivo });
    }
  };
  await Promise.all(Array.from({ length: 6 }, trabalhar));

  for (const f of (await fsp.readdir(mods)).filter((x) => x.endsWith('.jar') && !quero.has(x))) {
    if (estado.mods.includes(f)) { await fsp.rm(path.join(mods, f)); feitos.removidos.push(f); } else feitos.extras.push(f);
  }

  const perfil = await fsp.readFile(path.join(pack, 'perfil.json'));
  await gravar(path.join(dir, `${PERFIL}.json`), perfil);
  await gravar(path.join(dir, 'TLauncherAdditional.json'), JSON.stringify({ activateSkinCapeForUserVersion: false, skipHashsumValidation: false, tlauncherVersion: 0, source: 'local_version_repo', skinVersion: false }));
  const cliente = JSON.parse(perfil).downloads.client, jar = path.join(dir, `${PERFIL}.jar`);
  if (!(await existe(jar)) || (await hashArquivo(jar, 'sha1')) !== cliente.sha1) {
    avisar({ feito: n, total: lista.length, nome: 'Minecraft 1.20.1' });
    await baixar(cliente.url, 'sha1', cliente.sha1, jar);
  }
  // teclas e opções: só na primeira vez, depois são do jogador
  if (!(await existe(path.join(dir, 'options.txt')))) await gravar(path.join(dir, 'options.txt'), await fsp.readFile(path.join(pack, 'options.txt')));
  const aj = await lerJson(path.join(pack, 'ajustes.json'), null);
  if (aj) await aplicarAjustes(dir, aj, estado.ajustes || 0);
  if (LAUNCHER.arquivoSkin) await prepararSkins(mc);
  await gravar(estadoP, JSON.stringify({ mods: [...quero], ajustes: aj?.versao || 0 }));
  return feitos;
}

/** Teclas, texturas e shader do pack. Nunca muda o que o jogador ja escolheu. */
async function ajustarShader(dir, sh) {
  const oculus = path.join(dir, 'config', 'oculus.properties'), props = await fsp.readFile(oculus, 'utf8').catch(() => ''), usado = /^shaderPack=(.*)$/m.exec(props)?.[1];
  if (!props || (usado && !(await existe(path.join(dir, 'shaderpacks', usado))))) {
    await fsp.mkdir(path.dirname(oculus), { recursive: true });
    await gravar(oculus, `shaderPack=${sh.arquivo}\nenableShaders=${!/^enableShaders=false/m.test(props)}\ndisableUpdateMessage=true\n`);
  }
  const op = path.join(dir, 'shaderpacks', `${sh.arquivo}.txt`);
  if (!(await existe(op))) await gravar(op, Object.entries(sh.opcoes).map(([k, v]) => `${k}=${v}\n`).join(''));
}
async function aplicarAjustes(dir, aj, feito) {
  if (aj.shader) await ajustarShader(dir, aj.shader);
  if (feito >= aj.versao) return;
  const p = path.join(dir, 'options.txt'); let t = (await fsp.readFile(p, 'utf8')).replace(/\r\n/g, '\n'); if (!t.endsWith('\n')) t += '\n';
  for (const [k, v] of Object.entries(aj.teclas || {})) if (!t.includes(`\nkey_${k}:`)) t += `key_${k}:${v}\n`;
  for (const [k, [de, para]] of Object.entries(aj.trocas || {})) t = t.replace(new RegExp(`^${k}:${de}$`, 'm'), `${k}:${para}`); // so quem ainda usa o valor antigo do pack
  let l = []; try { l = JSON.parse(/^resourcePacks:(.*)$/m.exec(t)[1]); } catch { /* sem lista */ }
  l = [...(l.length ? l : ['vanilla', 'mod_resources']).filter((x) => !aj.texturasAntigas?.some((v) => x.startsWith(`file/${v}`))), ...(aj.texturas || []).map((x) => `file/${x}`)];
  t = `${t.replace(/^resourcePacks:.*\n/m, '')}resourcePacks:${JSON.stringify(l)}\n`;
  await gravar(p, t);
}
async function shaderLigado(mc) { return !/^enableShaders=false/m.test(await fsp.readFile(path.join(pastaPerfil(mc), 'config', 'oculus.properties'), 'utf8').catch(() => '')); }
async function ligarShader(mc, sim) {
  const p = path.join(pastaPerfil(mc), 'config', 'oculus.properties'); await fsp.mkdir(path.dirname(p), { recursive: true });
  const t = await fsp.readFile(p, 'utf8').catch(() => '');
  await gravar(p, `${t.replace(/^enableShaders=.*\r?\n?/m, '').replace(/([^\n])$/, '$1\n')}enableShaders=${!!sim}\n`);
}

// ---------- skins ----------
const pastaSkins = (mc) => path.join(pastaPerfil(mc), 'minhas-skins');
const arquivoRoupa = (mc) => path.join(pastaPerfil(mc), LAUNCHER.arquivoSkin); // um mod do pack le este arquivo; vazio = sem a aba Skin
const nickValido = (n) => /^\w{3,16}$/.test(n || '');

function medirPng(b) {
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47 || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { l: b.readUInt32BE(16), a: b.readUInt32BE(20) };
}
function skinValida(b) { const t = medirPng(b); return !!t && t.l === 64 && (t.a === 64 || t.a === 32); }

async function prepararSkins(mc) { await fsp.mkdir(pastaSkins(mc), { recursive: true }); }

/** Só o que a pessoa salvou na pasta dela. O pack não traz nenhuma skin. */
async function listarSkins(mc) {
  await prepararSkins(mc);
  const dir = pastaSkins(mc), usada = (await lerJson(arquivoRoupa(mc), {})).skin, skins = [];
  for (const nome of (await fsp.readdir(dir)).filter((f) => /\.png$/i.test(f)).sort((a, b) => a.localeCompare(b))) {
    const st = await fsp.stat(path.join(dir, nome));
    if (!st.isFile() || st.size > 1024 * 1024) { skins.push({ nome, valida: false }); continue; }
    const b = await fsp.readFile(path.join(dir, nome)), valida = skinValida(b);
    skins.push({ nome, valida, img: valida ? `data:image/png;base64,${b.toString('base64')}` : null, emUso: valida && nome === usada });
  }
  return { skins, atual: skins.find((s) => s.emUso)?.img || null };
}

async function usarSkin(mc, nome) {
  if (path.basename(nome) !== nome) throw new Error('Nome de skin inválido.');
  if (!skinValida(await fsp.readFile(path.join(pastaSkins(mc), nome)))) throw new Error('Essa imagem não é uma skin de Minecraft. Ela precisa ter 64×64 ou 64×32.');
  await gravar(arquivoRoupa(mc), JSON.stringify({ ...(await lerJson(arquivoRoupa(mc), {})), skin: nome }, null, 2));
}

// ---------- servidor ----------
function varint(n) { const o = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; o.push(b); } while (n); return Buffer.from(o); }
function lerVarint(b, i) { let v = 0, s = 0, x; do { if (i >= b.length) return null; x = b[i++]; v |= (x & 127) << s; s += 7; } while (x & 128 && s < 35); return { v, i }; }
const pacote = (id, ...p) => { const c = Buffer.concat([varint(id), ...p]); return Buffer.concat([varint(c.length), c]); };
const texto = (s) => { const b = Buffer.from(s); return Buffer.concat([varint(b.length), b]); };

function separarEndereco(e) {
  const m = /^([a-zA-Z0-9.-]{1,253})(?::(\d{1,5}))?$/.exec((e || '').trim());
  if (!m || +(m[2] || 25565) > 65535 || m[2] === '0') return null;
  return { host: m[1], porta: +(m[2] || 25565) };
}

/** Pergunta ao servidor quem está online, igual à lista de servidores do Minecraft. */
function consultar(endereco, espera = 4000) {
  const e = separarEndereco(endereco);
  if (!e) return Promise.resolve({ configurado: false, online: false });
  return new Promise((ok) => {
    const s = net.connect(e.porta, e.host); let buf = Buffer.alloc(0), fim = false;
    const sair = (r) => { if (!fim) { fim = true; clearTimeout(t); s.destroy(); ok({ configurado: true, ...r }); } };
    const t = setTimeout(() => sair({ online: false }), espera);
    s.on('error', () => sair({ online: false })); s.on('close', () => sair({ online: false }));
    s.on('connect', () => {
      const porta = Buffer.alloc(2); porta.writeUInt16BE(e.porta);
      s.write(Buffer.concat([pacote(0, varint(763), texto(e.host), porta, varint(1)), pacote(0)]));
    });
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (buf.length > 2 * 1024 * 1024) return sair({ online: false });
      const tam = lerVarint(buf, 0); if (!tam || buf.length < tam.i + tam.v) return;
      try {
        const id = lerVarint(buf, tam.i), l = lerVarint(buf, id.i), j = JSON.parse(buf.toString('utf8', l.i, l.i + l.v));
        const nomes = Array.isArray(j.players?.sample) ? j.players.sample.map((x) => String(x.name)).slice(0, 20) : [];
        sair({ online: true, jogadores: j.players?.online | 0, maximo: j.players?.max | 0, nomes });
      } catch { sair({ online: false }); }
    });
  });
}

/** Coloca o servidor na lista do jogo (servers.dat é NBT sem compressão), preservando os que já existem. */
async function registrarServidor(mc, endereco) {
  if (!separarEndereco(endereco)) return false;
  const p = path.join(pastaPerfil(mc), 'servers.dat');
  const str = (s) => { const b = Buffer.from(s), t = Buffer.alloc(2); t.writeUInt16BE(b.length); return Buffer.concat([t, b]); };
  const tag = (n, v) => Buffer.concat([Buffer.from([8]), str(n), str(v)]);
  const item = Buffer.concat([tag('ip', endereco), tag('name', LAUNCHER.nome), Buffer.from([0])]);
  const marca = Buffer.concat([Buffer.from([9]), str('servers'), Buffer.from([10])]);
  const velho = await fsp.readFile(p).catch(() => null);
  if (velho?.includes(tag('ip', endereco))) return false;
  const i = velho ? velho.indexOf(marca) : -1;
  if (velho && i >= 0) {
    const c = i + marca.length, q = Buffer.alloc(4); q.writeInt32BE(velho.readInt32BE(c) + 1);
    await gravar(p, Buffer.concat([velho.subarray(0, c), q, item, velho.subarray(c + 4)]));
  } else await gravar(p, Buffer.concat([Buffer.from([10, 0, 0]), marca, Buffer.from([0, 0, 0, 1]), item, Buffer.from([0])]));
  return true;
}

/** Deixa o nosso perfil já escolhido na janela do TLauncher. Só muda essa linha. */
async function escolherVersaoNoTLauncher(arquivo) {
  const t = await fsp.readFile(arquivo, 'latin1').catch(() => null);
  if (t === null) return false;
  const linha = `login.version.game=${PERFIL}`;
  const novo = /^login\.version\.game=.*$/m.test(t) ? t.replace(/^login\.version\.game=[^\r\n]*/m, linha) : `${t.replace(/\s*$/, '')}\r\n${linha}\r\n`;
  if (novo !== t) await gravar(arquivo, Buffer.from(novo, 'latin1'));
  return true;
}

/**
 * Monta a chamada do TLauncher instalado, com a opção dele de abrir uma versão direto. O TLauncher.exe não aceita
 * opções, então repetimos o comando que ele mesmo registrou na última abertura. Sem registro válido, devolve null.
 */
async function comandoTLauncher(dir, servidor) {
  const base = path.join(dir, 'starter'), logs = path.join(base, 'logs');
  const nomes = (await fsp.readdir(logs).catch(() => [])).filter((f) => /^log\..*\.log$/.test(f)).sort().reverse();
  for (const n of nomes) {
    const linha = (await fsp.readFile(path.join(logs, n), 'utf8')).split(/\r?\n/).filter((l) => l.includes('start command ')).pop();
    const m = linha && /start command (.+?java\.exe) (-.*?) -cp (.+?) (org\.tlauncher\.tlauncher\.rmo\.TLauncher) (.*)$/.exec(linha.trim());
    if (!m) continue;
    const dentro = (p) => path.resolve(p).toLowerCase().startsWith(path.resolve(base).toLowerCase() + path.sep);
    const jars = m[3].split(';').filter(Boolean);
    if (![m[1], ...jars].every(dentro) || !(await Promise.all([m[1], ...jars].map(existe))).every(Boolean)) return null;
    const partes = (t) => t.split(/ (?=-)/);
    const abrir = servidor ? `-runVersionWithServer=${PERFIL};${servidor}` : `-runVersion=${PERFIL}`;
    return { java: m[1], args: [...partes(m[2]), '-cp', m[3], m[4], ...partes(m[5]).filter((a) => !/^-runVersion/.test(a)), abrir], cwd: base };
  }
  return null;
}

module.exports = { PACK, LAUNCHER, aplicarAjustes, shaderLigado, ligarShader, comandoTLauncher, PERFIL, FORGE_PAGINA, forgeInstalado, sincronizar, pastaPerfil, pastaSkins, listarSkins, usarSkin, nickValido, skinValida, prepararSkins, consultar, separarEndereco, registrarServidor, escolherVersaoNoTLauncher, lerJson, gravar, existe };
