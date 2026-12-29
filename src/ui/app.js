const $ = (s) => document.querySelector(s), el = (t, txt, cls) => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
const limpo = (e) => e.message.replace(/^Error invoking remote method.*?: /, '');
let estado, novo = null;

function abrir(aba) {
  document.querySelectorAll('.aba').forEach((m) => { m.hidden = m.id !== aba; });
  document.querySelectorAll('nav button').forEach((b) => (b.dataset.aba === aba ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  if (aba === 'skin') skins();
}
document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => abrir(b.dataset.aba); });
$('#min').onclick = () => reino.minimizar(); $('#fechar').onclick = () => reino.fechar();

async function servidor() {
  const r = await reino.servidor().catch(() => ({ configurado: true, online: false })), p = $('#srv-estado'), t = p.querySelector('span');
  p.className = r.online ? 'on' : r.configurado ? 'off' : '';
  t.textContent = !r.configurado ? 'Servidor ainda não configurado' : !r.online ? 'Servidor offline' : r.jogadores === 0 ? 'Servidor online, ninguém jogando' : `Servidor online, ${r.jogadores} de ${r.maximo} jogando`;
  $('#srv-nomes').replaceChildren(...(r.nomes || []).map((n) => el('li', n)));
}

function falta(titulo, texto, botao, acao, aoFechar = () => {}, fechar = 'Fechar') {
  const d = $('#falta'); d.querySelector('h2').textContent = titulo; d.querySelector('p').textContent = texto;
  const [b, x] = d.querySelectorAll('button'); x.textContent = fechar; b.textContent = botao; b.onclick = () => { d.close(); acao(); }; x.onclick = () => { d.close(); aoFechar(); }; d.oncancel = fechar === 'Fechar' ? aoFechar : null; d.showModal(); // Esc so desiste, nunca joga
}
async function trabalhar(f, inicio) {
  $('#jogar').disabled = $('#reparar').disabled = true; $('#andamento').hidden = false; $('.barra b').style.width = '0'; $('#recado').textContent = inicio;
  try { await f(); } catch (e) { $('#recado').textContent = limpo(e); } finally { $('#jogar').disabled = $('#reparar').disabled = false; $('#andamento').hidden = true; }
}
reino.aoProgredir((p) => { $('.barra b').style.width = `${(p.feito / p.total) * 100}%`; $('#recado').textContent = `Conferindo os mods: ${p.feito} de ${p.total}`; });
const atualizar = () => trabalhar(() => reino.atualizar(), 'Baixando a atualização');
async function procurar(avisa) {
  try { novo = await reino.procurarAtualizacao(); if (avisa) $('#versao-recado').textContent = novo ? `A versão ${novo.versao} está pronta. Atualize no Início.` : 'Você já está na versão mais nova.'; }
  catch { if (avisa) $('#versao-recado').textContent = 'Não consegui procurar agora. Confira sua internet e tente de novo.'; }
  $('#novo').hidden = !novo; if (!novo) return;
  $('#novo span').textContent = novo.instalador ? `Saiu a versão ${novo.versao}. Esta precisa do instalador novo: peça para quem cuida do servidor.` : `Saiu a versão ${novo.versao}.`; $('#atualizar').hidden = novo.instalador;
}
$('#atualizar').onclick = atualizar; $('#procurar').onclick = () => procurar(true);
$('#jogar').onclick = () => (novo && !novo.instalador ? falta('Tem atualização', `Saiu a versão ${novo.versao}. Sem ela, você pode não conseguir entrar no servidor.`, 'Atualizar', atualizar, jogar, 'Jogar assim mesmo') : jogar());
const jogar = () => trabalhar(async () => {
  const r = await reino.jogar(); $('#recado').textContent = '';
  if (r.falta === 'forge') return falta('Falta o Forge', 'Isso é só na primeira vez.\n1. Abra a página oficial e baixe o instalador da versão 47.4.10.\n2. Abra o arquivo, deixe em "Install client" e confirme.\n3. Volte aqui e clique em Jogar.', 'Abrir página do Forge', () => reino.paginaForge());
  if (r.falta === 'tlauncher') return falta('Não achei o TLauncher', 'Mostre onde está o arquivo TLauncher.exe neste computador.', 'Procurar', async () => mostrarConfig(await reino.escolherTLauncher()));
  const abrirTL = () => reino.abrirTLauncher().catch((e) => { $('#recado').textContent = limpo(e); });
  if (r.falta === 'conta') return falta('Falta sua conta no TLauncher', 'O jogo usa o nick que está nele. É só na primeira vez.\n1. Abra o TLauncher. Ele pode levar alguns minutos para carregar.\n2. Na tela da conta, digite seu nome de usuário, escolha como entrar e clique em "Salvar o login". Se "Entrar com TLauncher.org" falhar, é o site deles que está fora do ar.\n3. Feche o TLauncher e clique em Jogar aqui.', 'Abrir o TLauncher', abrirTL);
  if (r.falta === 'preparo') return falta('Não consegui preparar o jogo', 'Clique em Jogar de novo. Se repetir, abra o TLauncher uma vez, espere ele carregar, feche e volte aqui.', 'Abrir o TLauncher', abrirTL);
  if (r.fim === 'aviso') return falta('O jogo não abriu', 'O TLauncher parou com uma mensagem, que está escondida. Você pode ver o que ela diz ou cancelar.', 'Ver a mensagem', () => reino.mostrarTLauncher(), () => reino.desistir());
  if (r.fim === 'fechou') $('#recado').textContent = 'O jogo fechou antes de abrir. Clique em Jogar de novo.';
}, 'Conferindo os mods');
reino.aoAbrir((t) => { $('.barra b').style.width = '100%'; $('#recado').textContent = t; });
$('#reparar').onclick = () => trabalhar(async () => {
  const r = await reino.reparar(), n = r.baixados.length;
  let t = n === 0 ? 'Está tudo certo, nada para reparar.' : n === 1 ? 'Reparado: 1 mod foi instalado de novo.' : `Reparado: ${n} mods foram instalados de novo.`;
  if (r.extras.length) t += ` Você tem mods fora do pack, que podem impedir a entrada no servidor: ${r.extras.join(', ')}.`;
  $('#recado').textContent = t;
}, 'Conferindo os mods');

function boneco(tela, src) {
  const c = tela.getContext('2d'), i = new Image(); c.clearRect(0, 0, 16, 32); if (!src) return;
  i.onload = () => {
    const nova = i.height === 64, p = (sx, sy, w, h, x, y) => c.drawImage(i, sx, sy, w, h, x, y, w, h);
    // bracos finos (modelo Alex) deixam transparente a ultima coluna do braco
    const m = document.createElement('canvas'); m.width = 64; m.height = i.height; const mc = m.getContext('2d'); mc.drawImage(i, 0, 0);
    const b = nova && mc.getImageData(54, 20, 1, 1).data[3] === 0 ? 3 : 4;
    p(8, 8, 8, 8, 4, 0); p(20, 20, 8, 12, 4, 8); p(44, 20, b, 12, 4 - b, 8); p(4, 20, 4, 12, 4, 20);
    if (nova) { p(36, 52, b, 12, 12, 8); p(20, 52, 4, 12, 8, 20); p(20, 36, 8, 12, 4, 8); p(44, 36, b, 12, 4 - b, 8); p(4, 36, 4, 12, 4, 20); p(52, 52, b, 12, 12, 8); p(4, 52, 4, 12, 8, 20); } else { p(44, 20, 4, 12, 12, 8); p(4, 20, 4, 12, 8, 20); }
    p(40, 8, 8, 8, 4, 0);
  };
  i.src = src;
}
async function skins() {
  try {
    const { skins: l, atual } = await reino.skins();
    boneco($('#boneco'), atual); $('#boneco').hidden = !atual; $('#dono').textContent = atual ? 'Em uso' : 'Nenhuma skin em uso';
    $('#lista-skins').replaceChildren(...l.map((s) => {
      const b = el('button', '', s.emUso ? 'uso' : ''), t = document.createElement('canvas'); t.width = 16; t.height = 32; b.title = s.nome;
      boneco(t, s.img); b.append(t, s.valida ? s.nome.replace(/\.png$/i, '') : 'Não é uma skin'); b.disabled = !s.valida; if (s.emUso) b.setAttribute('aria-pressed', 'true');
      b.onclick = async () => { try { await reino.usarSkin(s.nome); await skins(); $('#skin-recado').textContent = 'Skin trocada. Com o jogo aberto, troque por lá mesmo: tecla O.'; } catch (e) { $('#skin-recado').textContent = limpo(e); } };
      return b;
    }));
    if (!l.length) $('#lista-skins').replaceChildren(el('p', 'A pasta está vazia. Salve uma skin nela e ela aparece aqui sozinha.', 'nota'));
  } catch (e) { $('#skin-recado').textContent = limpo(e); }
}
$('#abrir-pasta').onclick = () => reino.pastaSkins().catch((e) => { $('#skin-recado').textContent = limpo(e); });
reino.aoMudarSkins(skins);

function mostrarRede(r) {
  const p = $('#vpn'); p.hidden = r.estado === 'sem'; p.className = { ok: 'on', erro: 'off' }[r.estado] || ''; p.querySelector('span').textContent = r.texto;
  $('#conectar').hidden = r.estado !== 'erro'; if (r.estado === 'ok') servidor();
}
reino.aoMudarRede(mostrarRede); $('#conectar').onclick = async () => mostrarRede(await reino.conectar());
$('#shader').onchange = async (e) => { const q = e.target.checked; try { e.target.checked = await reino.shader(q); $('#shader-recado').textContent = q ? 'Shader ligado.' : 'Shader desligado.'; } catch (x) { e.target.checked = !q; $('#shader-recado').textContent = limpo(x); } };
async function sair() {
  const d = $('#sair'); if (d.open) return; document.querySelectorAll('dialog[open]').forEach((x) => x.close());
  const t = await reino.oQueTem(), mc = $('#sair-mc input'), ra = $('#sair-radmin input'), [nao, sim] = d.querySelectorAll('.acoes button'), quantos = (n, um, varios) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
  $('#sair-texto').textContent = 'Isto não dá para desfazer. Será apagado deste computador:';
  $('#sair-lista').replaceChildren(...['O launcher, os atalhos e os seus ajustes', 'Os mods, as texturas, os shaders e as skins do Reino', t.mundos.length ? `Seus mundos de um jogador do Reino: ${t.mundos.join(', ')}` : ''].filter(Boolean).map((x) => el('li', x)));
  mc.checked = !!t.nosso.minecraft && !t.outras.length && !t.outrosMundos; ra.checked = !!t.nosso.radmin; $('#sair-radmin').hidden = !t.radmin;
  $('#sair-mc small').textContent = t.outras.length || t.outrosMundos ? `Cuidado: você também perde ${[t.outras.length ? `${quantos(t.outras.length, 'outra versão', 'outras versões')} (${t.outras.join(', ')})` : '', t.outrosMundos ? quantos(t.outrosMundos, 'mundo', 'mundos') : ''].filter(Boolean).join(' e ')}.` : 'Inclui o Forge, o Java do jogo e a sua conta salva no TLauncher.';
  $('#sair-recado').textContent = ''; [nao, sim, mc, ra].forEach((x) => { x.disabled = false; }); sim.hidden = false; nao.textContent = 'Cancelar'; nao.onclick = () => d.close(); d.oncancel = null;
  sim.onclick = async () => {
    [nao, sim, mc, ra].forEach((x) => { x.disabled = true; }); d.oncancel = (e) => e.preventDefault(); $('#sair-recado').textContent = 'Apagando. Pode levar um minuto…';
    try {
      const r = await reino.desinstalar({ minecraft: mc.checked, radmin: ra.checked && t.radmin });
      $('#sair-lista').replaceChildren(); $('#sair-mc').hidden = $('#sair-radmin').hidden = sim.hidden = true; $('#sair-texto').textContent = 'Pronto. Ao fechar esta janela, o launcher também sai do computador.';
      $('#sair-recado').textContent = r.semRadmin ? 'O Radmin VPN não saiu. Tire-o em Configurações do Windows, Aplicativos.' : 'Se ainda tiver o instalador na pasta Downloads, apague-o também.'; nao.disabled = false; nao.textContent = 'Fechar'; nao.onclick = () => reino.fechar();
    } catch (e) { $('#sair-recado').textContent = limpo(e); [nao, sim, mc, ra].forEach((x) => { x.disabled = false; }); d.oncancel = null; }
  };
  d.showModal(); nao.focus();
}
$('#desinstalar').onclick = sair; reino.aoPedirSaida(sair);
function mostrarNiveis(depois) {
  return estado.niveis.map((n) => {
    const b = el('button', '', n.id === estado.config.shader ? 'uso' : ''), i = document.createElement('img'); i.src = n.img; i.alt = ''; b.append(i, el('strong', n.nome), el('span', n.texto)); b.setAttribute('aria-pressed', String(n.id === estado.config.shader));
    b.onclick = async () => { try { mostrarConfig(await reino.escolherShader(n.id)); $('#shader').checked = true; $('#niveis').replaceChildren(...mostrarNiveis()); $('#shader-recado').textContent = `Shader trocado: ${n.nome}.`; depois?.(); } catch (e) { $('#shader-recado').textContent = $('#escolha-recado').textContent = limpo(e); } };
    return b;
  });
}
$('#radmin').onclick = () => reino.radmin().catch((e) => { $('#radmin-recado').textContent = limpo(e); });
function mostrarConfig(c) { estado.config = c; $('#nick').value = c.nick; $('#servidor').value = c.servidor; $('#tl').textContent = c.tlauncher || 'Não encontrado neste computador.'; }
$('#form').onsubmit = async (e) => { e.preventDefault(); try { mostrarConfig(await reino.salvar({ nick: $('#nick').value, servidor: $('#servidor').value })); $('#ajuste-recado').textContent = 'Salvo.'; servidor(); } catch (x) { $('#ajuste-recado').textContent = limpo(x); } };
$('#achar-tl').onclick = async () => mostrarConfig(await reino.escolherTLauncher());

(async () => {
  estado = await reino.estado(); const { nome, modsProprios, grupos, skins: temSkins } = estado.launcher;
  document.title = $('h1').textContent = nome; $('[data-aba=skin]').hidden = !temSkins; mostrarConfig(estado.config); $('#shader').checked = estado.shader; $('#radmin').textContent = estado.radmin ? 'Abrir o Radmin VPN' : 'Instalar o Radmin VPN'; servidor(); setInterval(servidor, 20000);
  $('#niveis').replaceChildren(...mostrarNiveis()); $('#niveis').hidden = !estado.niveis.length;
  if ((await reino.oQueTem()).abrirJa) sair();
  else if (estado.niveis.length && !estado.config.shader) { const d = $('#escolha'); d.oncancel = (e) => e.preventDefault(); $('#escolha .niveis').replaceChildren(...mostrarNiveis(() => d.close())); d.showModal(); d.focus(); }
  $('#versao').textContent = `Versão ${estado.versao}`; $('#procurar').hidden = !estado.atualiza;
  if (localStorage.versao && localStorage.versao !== estado.versao) $('#recado').textContent = `Atualizado para a versão ${estado.versao}. Clique em Jogar e os mods novos entram sozinhos.`; localStorage.versao = estado.versao;
  if (estado.atualiza) { procurar(); setInterval(procurar, 600000); }
  $('#lista-novidades').replaceChildren(...estado.novidades.map((n) => { const a = el('article'), t = el('time', new Date(`${n.data}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })); a.append(el('h3', n.titulo), t, el('p', n.texto)); return a; }));
  const tem = new Map([...Object.entries(modsProprios).map(([k, titulo]) => [k, { titulo }]), ...estado.mods.map((m) => [m.slug, m])]);
  for (const [g, l] of Object.entries(grupos)) { const dl = el('dl'); for (const [k, d] of Object.entries(l)) if (tem.has(k)) dl.append(el('dt', tem.get(k).titulo), el('dd', d)); $('#lista-mods').append(el('h3', g), dl); }
  const citados = new Set(Object.values(grupos).flatMap(Object.keys)); $('#lista-mods').append(el('p', `Mais ${estado.mods.filter((m) => !citados.has(m.slug)).length} mods de apoio, que deixam o jogo leve e fazem os outros funcionarem.`, 'nota'));
})();
