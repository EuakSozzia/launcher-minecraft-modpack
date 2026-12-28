// Cenario em pixel art desenhado por codigo: entardecer, montanhas, castelo, pinheiros e um dragao.
(() => {
  const L = 336, A = 210, tela = document.getElementById('cena'), c = tela.getContext('2d');
  tela.width = L; tela.height = A;
  const parado = matchMedia('(prefers-reduced-motion: reduce)');
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const fundo = document.createElement('canvas'); fundo.width = L; fundo.height = A;
  const f = fundo.getContext('2d'); const px = (x, y, w, h, k) => { f.fillStyle = k; f.fillRect(x | 0, y | 0, w, h); };

  const ceu = ['#1d3440', '#28444f', '#3b5a60', '#5d7470', '#8f8a72', '#c49a66', '#e39a52', '#e67e40'];
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
    const t = Math.min(ceu.length - 1.001, (y / 150) * (ceu.length - 1)), i = t | 0;
    px(x, y, 1, 1, ceu[t - i > (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? i + 1 : i]);
  }
  for (let i = 0; i < 46; i++) px(rnd() * L, rnd() * 48, 1, 1, i % 4 ? '#7f9a9a' : '#f3e6c8');
  for (let y = -17; y <= 17; y++) { const w = Math.sqrt(289 - y * y) | 0; px(222 - w, 116 + y, w * 2, 1, y < -4 ? '#ffe2a0' : '#ffd07a'); }

  const serra = (base, alt, passo, cor, luz) => {
    let h = base; const topo = [];
    for (let x = 0; x < L; x++) { if (x % passo === 0) h += (rnd() - 0.5) * alt; h = Math.max(base - alt * 2, Math.min(base + alt, h)); topo.push(h | 0); }
    for (let x = 0; x < L; x++) { px(x, topo[x], 1, A, cor); if (topo[x] < topo[Math.max(0, x - 1)] || topo[x] < topo[Math.min(L - 1, x + 1)]) px(x, topo[x], 1, 3, luz); }
    return topo;
  };
  const pico = (cx, topo, larg, cor, neve) => { for (let y = topo; y < A; y++) { const w = ((y - topo) * larg + (bayer[y % 16] % 3)) | 0; px(cx - w, y, w * 2, 1, cor); if (y < topo + 15) px(cx - w, y, Math.max(1, w * 2 - ((y - topo) % 4) * 2), 1, neve); } };
  pico(58, 74, 0.95, '#6d7466', '#d9b98a'); pico(118, 92, 1.1, '#666f64', '#cfae82'); pico(300, 80, 0.9, '#6d7466', '#d9b98a');
  serra(134, 9, 5, '#4a5f5c', '#6b7a68'); serra(150, 7, 7, '#33494c', '#4a5f5c');

  // castelo sobre o penhasco
  for (let y = 126; y < A; y++) { const w = 34 + (y - 126) * 0.55 + (bayer[(y * 3) % 16] % 4); px(262 - w, y, w * 2, 1, '#22363c'); }
  const torre = (x, y, w, h) => { px(x, y, w, h, '#1b2c34'); px(x, y, 1, h, '#4a5f5c'); for (let i = -1; i <= w; i += 3) px(x + i, y - 3, 2, 3, '#1b2c34'); px(x - 1, y, w + 2, 2, '#1b2c34'); };
  const telhado = (cx, y, m) => { for (let i = 0; i < m * 2; i++) px(cx - i / 2, y + i, i + 1, 1, '#7d3524'); px(cx, y - 6, 1, 6, '#1b2c34'); px(cx + 1, y - 6, 5, 3, '#d9512c'); };
  torre(236, 104, 52, 26); torre(230, 92, 12, 40); torre(282, 88, 12, 44); torre(254, 70, 17, 60); telhado(236, 74, 8); telhado(288, 70, 8); telhado(262, 46, 11);
  for (const [x, y] of [[261, 78], [261, 92], [235, 98], [287, 95], [246, 112], [276, 112], [287, 108]]) px(x, y, 2, 4, '#ffcf6b');
  px(258, 118, 9, 12, '#0f1a20'); px(260, 116, 5, 2, '#0f1a20');

  const pinheiro = (x, y, h, cor) => { px(x, y - 2, 2, 5, '#0d171c'); for (let i = 0; i < h; i++) { const w = ((i % 6) + i * 0.24) | 0; px(x - w, y - h + i, w * 2 + 2, 1, cor); } };
  serra(178, 5, 9, '#1a2b32', '#22363c');
  for (let i = 0; i < 44; i++) pinheiro(rnd() * L, 182 + rnd() * 8, 16 + rnd() * 16, '#16252c');
  px(0, 190, L, 20, '#101c22');
  for (let i = 0; i < 34; i++) pinheiro(rnd() * L, 206 + rnd() * 6, 20 + rnd() * 18, '#101c22');

  // dragao: poligonos num quadro pequeno, com as bordas endurecidas para virar pixel
  const q = document.createElement('canvas'); q.width = 120; q.height = 90; const d = q.getContext('2d', { willReadFrequently: true });
  const forma = (cor, p) => { d.fillStyle = cor; d.beginPath(); p.forEach(([x, y], i) => (i ? d.lineTo(x, y) : d.moveTo(x, y))); d.closePath(); d.fill(); };
  const asa = (b, cor, osso, dx) => {
    const p = [[58 + dx, 44], [48 + dx, 44 - 24 * b], [22 + dx, 44 - 36 * b], [27 + dx, 44 - 18 * b], [35 + dx, 44 - 13 * b], [38 + dx, 44 - 2 * b], [48 + dx, 45 - 3 * b], [68 + dx, 47]];
    forma(cor, p); d.strokeStyle = osso; d.lineWidth = 1.6; d.beginPath(); d.moveTo(...p[0]); d.lineTo(...p[1]); d.lineTo(...p[2]); d.moveTo(...p[1]); d.lineTo(...p[4]); d.moveTo(...p[1]); d.lineTo(...p[6]); d.stroke();
  };
  function dragao(t, x, y) {
    d.clearRect(0, 0, 120, 90); const b = Math.sin(t * 3.1) * 0.95 + 0.1, o = Math.sin(t * 3.1 - 1) * 2;
    asa(b * 0.9, '#561f1b', '#33130f', 9);
    forma('#8e2f22', [[4, 46 + o * 2], [22, 47 + o], [42, 44], [60, 42], [76, 42], [88, 35], [94, 31], [97, 34], [92, 41], [80, 50], [64, 53], [44, 50], [22, 50 + o]]);
    forma('#8e2f22', [[0, 41 + o * 2], [9, 46 + o * 2], [1, 52 + o * 2], [4, 46 + o * 2]]);
    forma('#c98a4a', [[48, 50], [64, 53], [80, 50], [90, 42], [80, 47], [64, 50]]);
    forma('#a83a27', [[90, 30], [100, 27], [112, 32], [111, 35], [101, 36], [92, 36]]); forma('#e8cf9a', [[95, 28], [84, 21], [92, 31]]);
    forma('#6d251c', [[56, 51], [52, 60], [57, 59], [63, 52]]); forma('#6d251c', [[74, 50], [72, 58], [77, 57], [80, 49]]);
    for (let i = 0; i < 7; i++) forma('#e8cf9a', [[42 + i * 6, 45], [43 + i * 6, 39 - (i === 3 ? 1 : 0)], [47 + i * 6, 44]]);
    asa(b, '#b5402a', '#5e2119', 0);
    d.fillStyle = '#ffd76a'; d.fillRect(101, 30, 2, 2);
    const im = d.getImageData(0, 0, 120, 90), a = im.data; for (let i = 3; i < a.length; i += 4) a[i] = a[i] > 120 ? 255 : 0; d.putImageData(im, 0, 0);
    c.drawImage(q, x | 0, y | 0);
  }
  const brasas = Array.from({ length: 26 }, () => ({ x: rnd() * L, y: rnd() * A, v: 5 + rnd() * 9, f: rnd() * 6 }));
  function pintar(t) {
    c.drawImage(fundo, 0, 0);
    dragao(t, 96 + Math.sin(t * 0.16) * 62, 34 + Math.sin(t * 0.43) * 9);
    for (const b of brasas) { const y = A - ((t * b.v + b.y) % A); c.fillStyle = y > 120 ? '#ffb25a' : '#d9512c'; c.fillRect((b.x + Math.sin(t + b.f) * 5) | 0, y | 0, 1, 1); }
  }
  let ult = 0;
  const quadro = (ms) => { if (!parado.matches) requestAnimationFrame(quadro); if (ms - ult < 65) return; ult = ms; pintar(ms / 1000); }; // ~15 fps, leve
  pintar(0.4); if (!parado.matches) requestAnimationFrame(quadro); parado.addEventListener('change', () => { if (!parado.matches) requestAnimationFrame(quadro); });
})();
