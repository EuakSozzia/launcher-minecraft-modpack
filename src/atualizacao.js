'use strict';
// Atualizacao pela internet. O pacote vai trancado (so quem tem o launcher le) e assinado (so o dono publica).
const fs = require('node:fs/promises'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto');
const VERSAO = /^\d+\.\d+\.\d+$/, LIMITE = 200e6;
function maisNova(a, b) { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); const i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; }
const nomeDoPacote = (v) => `pacote-${v}.bin`;

/** Monta o que sera publicado. arquivos: { 'src/main.js': Buffer }. */
function empacotar({ versao, base, arquivos, chave, privada }) {
  if (!VERSAO.test(versao)) throw new Error('versão inválida');
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', Buffer.from(chave, 'base64'), iv);
  const claro = zlib.gzipSync(JSON.stringify(Object.fromEntries(Object.entries(arquivos).map(([n, b]) => [n, b.toString('base64')]))));
  const corpo = Buffer.concat([c.update(claro), c.final()]), pacote = Buffer.concat([iv, c.getAuthTag(), corpo]);
  const dados = JSON.stringify({ versao, base, sha512: crypto.createHash('sha512').update(pacote).digest('hex'), tamanho: pacote.length });
  return { pacote, manifesto: JSON.stringify({ dados, assinatura: crypto.sign(null, Buffer.from(dados), privada).toString('base64') }) };
}
function lerManifesto(texto, publica) {
  const { dados, assinatura } = JSON.parse(texto), k = crypto.createPublicKey({ key: Buffer.from(publica, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify(null, Buffer.from(dados), k, Buffer.from(assinatura, 'base64'))) throw new Error('A atualização não é do dono do servidor.');
  const m = JSON.parse(dados); if (!VERSAO.test(m.versao) || !(m.tamanho > 0 && m.tamanho < LIMITE)) throw new Error('Atualização inválida.');
  return m;
}
function abrirPacote(pacote, m, chave) {
  if (pacote.length !== m.tamanho || crypto.createHash('sha512').update(pacote).digest('hex') !== m.sha512) throw new Error('A atualização veio incompleta. Tente de novo.');
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(chave, 'base64'), pacote.subarray(0, 12)); d.setAuthTag(pacote.subarray(12, 28));
  const j = JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(pacote.subarray(28)), d.final()])));
  for (const n of Object.keys(j)) if (!/^(package\.json|(src|pack)\/[\w .+()\[\]/-]+)$/.test(n) || n.split('/').some((x) => !x || x.startsWith('..'))) throw new Error(`Arquivo inesperado na atualização: ${n}`);
  if (!j['src/main.js'] || !j['pack/launcher.json'] || !j['package.json']) throw new Error('A atualização está sem arquivos essenciais.');
  return Object.fromEntries(Object.entries(j).map(([n, b]) => [n, Buffer.from(b, 'base64')]));
}
async function pegar(url, limite, avisar) {
  const u = new URL(url); if (u.protocol !== 'https:' && u.hostname !== '127.0.0.1') throw new Error('Endereço não permitido.');
  const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(avisar ? 600000 : 15000) }); if (!r.ok) throw new Error(`resposta ${r.status}`);
  const partes = []; let n = 0;
  for await (const p of r.body) { n += p.length; if (n > limite) throw new Error('arquivo grande demais'); partes.push(p); avisar?.(n); }
  return Buffer.concat(partes);
}
/** Diz se ha versao nova: null, ou { versao, base, sha512, tamanho }. */
async function conferir(cfg, atual) {
  const m = lerManifesto((await pegar(`${cfg.url}/versao.json?t=${Date.now()}`, 1e5)).toString('utf8'), cfg.publica);
  return maisNova(m.versao, atual) ? m : null;
}
/** Baixa, confere e deixa pronta para a proxima abertura. Ate a ultima linha, a versao em uso continua valendo. */
async function instalar(cfg, m, pasta, avisar = () => {}) {
  let pacote, erro;
  for (let i = 0; i < 3 && !pacote; i++) try { pacote = await pegar(`${cfg.url}/${nomeDoPacote(m.versao)}`, m.tamanho, (n) => avisar(Math.min(99, Math.floor((n / m.tamanho) * 100)))); } catch (e) { erro = e; }
  if (!pacote) throw new Error(`Não deu para baixar a atualização (${erro.message}). Confira sua internet e tente de novo.`);
  const arquivos = abrirPacote(pacote, m, cfg.chave), dir = path.join(pasta, m.versao), tmp = `${dir}.parte`;
  await fs.rm(tmp, { recursive: true, force: true });
  for (const [n, b] of Object.entries(arquivos)) { const p = path.join(tmp, n); await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, b); }
  await fs.rm(dir, { recursive: true, force: true }); await fs.rename(tmp, dir);
  const atual = path.join(pasta, 'atual.json'); await fs.writeFile(`${atual}.parte`, JSON.stringify({ versao: m.versao })); await fs.rename(`${atual}.parte`, atual);
  avisar(100);
}
/** Apaga versoes baixadas que nao estao mais em uso. */
async function limpar(pasta, emUso) {
  for (const n of await fs.readdir(pasta).catch(() => [])) if (/^\d+\.\d+\.\d+(\.parte)?$/.test(n) && n !== emUso) await fs.rm(path.join(pasta, n), { recursive: true, force: true }).catch(() => {});
}
module.exports = { maisNova, nomeDoPacote, empacotar, lerManifesto, abrirPacote, pegar, conferir, instalar, limpar };
