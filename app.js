/* Vad fattas i raden? — mönster på en hylla
 * Kotten lägger en rad med saker i ett upprepat mönster. En filt läggs över,
 * en sak i mitten av raden försvinner, och barnet lägger tillbaka rätt sak
 * från brickan. Tränar mönster (AB, AAB, ABC) och arbetsminne.
 * Ingen förlust, inga minuspoäng.
 */
(function () {
  'use strict';

  // Skolappar's snippet (kotten.js from skolappar.org): rounds for a teacher's class mode
  const report = (name, value) => window.skolappar?.event(name, value);

  var cv = document.getElementById('c');
  var ctx = cv.getContext('2d');
  var errs = [];
  window.__errs = errs;

  var COL = {
    sky1: '#e2eef7', sky2: '#f8f2e1',
    grass: '#a9cf8f', grassD: '#8bb972', grassL: '#c5e0ab',
    wood: '#dcab6c', woodD: '#a86f2f', woodL: '#f0cf9f', woodDD: '#84521e',
    cream: '#fffaf3', ink: '#4a3f39', muted: '#8a7a6d',
    cloth: '#c98b6b', clothD: '#a96a4c', clothL: '#e0ab8d',
    card: '#fffdf7', cardEdge: '#e6d4ba',
    star: '#f7c948', starD: '#dfa616',
    mint: '#4fae94', mintD: '#3d8b76', coral: '#e98061', coralD: '#c9654a',
    leaf: '#5aa04a', leafD: '#3f7c34'
  };

  var TYPES = ['apple', 'mushroom', 'berry', 'cone', 'stone', 'flower', 'leaf', 'acorn'];
  var NAMN = {
    apple: 'Äpplet!', mushroom: 'Svampen!', berry: 'Blåbäret!', cone: 'Grankotten!',
    stone: 'Stenen!', flower: 'Blomman!', leaf: 'Lövet!', acorn: 'Ekollonet!'
  };

  var W = 0, H = 0, DPR = 1;
  var L = {};
  var now = 0;

  var G = {
    fas: 'intro',          // intro | spel | fest
    phase: 'vila',         // titta | doljer | gissar | ratt
    rond: 0, stjarnor: 0,
    n: 5,
    rad: [],               // {typ,x,y,s,borta}
    enhet: [0, 1],         // mönstrets upprepade del, som index i typer
    typer: [],             // de saker mönstret använder
    bortaIdx: 0,
    tom: { x: 0, y: 0, r: 30 },
    bricka: [],            // {typ,x,y,r,ratt}
    drag: null,            // {typ,x,y,fromIdx,moved,s}
    vald: -1,
    forsok: 0,
    forstaForsok: 0,       // rader rätt på första försöket (för Skolappars klassläge)
    hint: false,
    t0: 0,
    gnistor: []
  };

  /* ---------- ljud ---------- */
  var AC = null;
  function ac() {
    if (!AC) {
      var A = window.AudioContext || window.webkitAudioContext;
      if (A) AC = new A();
    }
    if (AC && AC.state === 'suspended') AC.resume();
    return AC;
  }
  function tone(f, dur, vol, type, slide) {
    var a = ac();
    if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, a.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), a.currentTime + dur);
    g.gain.setValueAtTime(0, a.currentTime);
    g.gain.linearRampToValueAtTime(vol == null ? 0.14 : vol, a.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, a.currentTime + dur);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + dur + 0.02);
  }
  function pling() { tone(880, 0.14, 0.12, 'sine'); setTimeout(function () { tone(1320, 0.22, 0.10, 'sine'); }, 90); }
  function nej() { tone(300, 0.18, 0.10, 'triangle', 220); }
  function puff() { tone(180, 0.22, 0.08, 'sine', 90); }
  function prassel() {
    var a = ac();
    if (!a) return;
    var len = Math.floor(a.sampleRate * 0.28);
    var buf = a.createBuffer(1, len, a.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.35;
    var s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1500;
    g.gain.value = 0.07;
    s.buffer = buf;
    s.connect(f).connect(g).connect(a.destination);
    s.start();
  }
  function fanfar() {
    [523, 659, 784, 1047].forEach(function (f, i) {
      setTimeout(function () { tone(f, 0.24, 0.11, 'triangle'); }, i * 130);
    });
  }

  function say(text, nu) {
  /* rösten är en inspelad mp3-fil (Shipholm TTS) – saknas den är appen tyst */
  if (!text) return;
  if (window.__rost && window.__rost(text)) return;
}

  /* ---------- layout ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function layout() {
    W = Math.max(300, innerWidth);
    H = Math.max(320, innerHeight);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';

    var topBar = Math.max(78, H * 0.145);
    var trayH = clamp(H * 0.25, 140, 236);
    var trayTop = H - trayH - 6;
    var tableTop = topBar + 8;
    var tableH = Math.max(140, trayTop - tableTop - 12);
    var gutter = clamp(W * 0.17, 82, 178);
    var tw = Math.min(W - gutter * 1.12 - 10, 900);
    var tx = gutter + (W - gutter - tw) / 2;
    var bordY = tableTop + tableH * 0.16;
    var bordH = tableH * 0.66;

    L = {
      topBar: topBar, trayH: trayH, trayTop: trayTop,
      tableTop: tableTop, tableH: tableH,
      gutter: gutter, tw: tw, tx: tx,
      bordX: tx, bordY: bordY, bordW: tw, bordH: bordH,
      kw: clamp(Math.min(tableH * 0.52, gutter * 0.95), 54, 132),
      kx: gutter * 0.5 + 2,
      ky: bordY + bordH * 0.94,
      starR: clamp(Math.min(W, H) * 0.022, 9, 15)
    };
    layoutBricka();
    nollstallPositioner();
  }

  function layoutBricka() {
    var n = Math.max(1, G.bricka.length);
    var r = clamp(Math.min(L.trayH * 0.28, L.tw / (n * 2.9)), 34, 68);
    var gap = r * 2.7;
    var y = L.trayTop + L.trayH * 0.56;
    var x0 = W / 2 - gap * (n - 1) / 2;
    G.bricka.forEach(function (b, i) {
      b.r = r;
      b.x = x0 + i * gap;
      b.y = y;
    });
  }

  function spotsFor(n) {
    var innerX = L.tx + L.tw * 0.055;
    var innerW = L.tw * 0.89;
    var step = innerW / n;
    var s = clamp(Math.min(step * 0.94, L.bordH * 0.60), 34, 118);
    var y = L.bordY + L.bordH * 0.46;
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push({ x: innerX + step * (i + 0.5), y: y, s: s });
    }
    return out;
  }

  function nollstallPositioner() {
    if (!G.rad.length) return;
    var sp = spotsFor(G.rad.length);
    G.rad.forEach(function (s, i) {
      if (sp[i]) { s.x = sp[i].x; s.y = sp[i].y; s.s = sp[i].s; }
      if (i === G.bortaIdx) { G.tom.x = s.x; G.tom.y = s.y; G.tom.r = s.s * 0.52; }
    });
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- rundor ----------
   * Varje runda: n rutor och en enhet som upprepas.
   * AB (2), AAB (3) och ABC (3) — gapet ligger alltid i mitten av raden.
   */
  var RUNDOR = [
    { n: 5, enhet: [0, 1], namn: 'AB' },
    { n: 6, enhet: [0, 1], namn: 'AB' },
    { n: 6, enhet: [0, 0, 1], namn: 'AAB' },
    { n: 7, enhet: [0, 1], namn: 'AB' },
    { n: 6, enhet: [0, 1, 2], namn: 'ABC' },
    { n: 7, enhet: [0, 1, 2], namn: 'ABC' }
  ];

  function nyRond() {
    G.rond++;
    var R = RUNDOR[Math.min(G.rond - 1, RUNDOR.length - 1)];
    G.n = R.n;
    G.enhet = R.enhet;

    var antalSlag = Math.max.apply(null, R.enhet) + 1;
    G.typer = shuffle(TYPES.slice()).slice(0, antalSlag);

    var sp = spotsFor(G.n);
    G.rad = [];
    for (var i = 0; i < G.n; i++) {
      var k = R.enhet[i % R.enhet.length];
      G.rad.push({ typ: G.typer[k], x: sp[i].x, y: sp[i].y, s: sp[i].s, borta: false, bob: Math.random() * 6.28 });
    }

    // gapet i mitten — aldrig första eller sista rutan
    var valbara = [];
    for (var j = 1; j < G.n - 1; j++) valbara.push(j);
    G.bortaIdx = valbara[Math.floor(Math.random() * valbara.length)];
    G.tom = { x: G.rad[G.bortaIdx].x, y: G.rad[G.bortaIdx].y, r: G.rad[G.bortaIdx].s * 0.52 };

    var ratt = G.rad[G.bortaIdx].typ;
    var iRaden = G.rad.map(function (r) { return r.typ; });
    var andra = TYPES.filter(function (t) { return t !== ratt; });
    var liknande = shuffle(andra.filter(function (t) { return iRaden.indexOf(t) >= 0; }));
    var nya = shuffle(andra.filter(function (t) { return iRaden.indexOf(t) < 0; }));
    var distr = [];
    if (liknande[0]) distr.push(liknande[0]);
    if (nya[0]) distr.push(nya[0]);
    if (distr.length < 2) {
      andra.forEach(function (t) { if (distr.length < 2 && distr.indexOf(t) < 0) distr.push(t); });
    }
    var val = shuffle([ratt].concat(distr.slice(0, 2)));
    G.bricka = val.map(function (typ) { return { typ: typ, x: 0, y: 0, r: 50, ratt: typ === ratt }; });
    layoutBricka();

    G.phase = 'titta';
    G.t0 = now;
    G.forsok = 0;
    G.hint = false;
    G.vald = -1;
    G.drag = null;
    G.gnistor = [];
    say(G.rond === 1 ? 'Titta på raden!' : 'Titta noga på mönstret!', true);
  }

  function startSpel() {
    G.fas = 'spel';
    G.rond = 0;
    G.stjarnor = 0;
    G.forstaForsok = 0;
    G.rad = [];
    G.bricka = [];
    report('round_start');   // a round = one game of six rows
    nyRond();
  }

  function tillFest() {
    G.fas = 'fest';
    G.phase = 'vila';
    G.stjarnor = 6;
    var sp = spotsFor(8);
    G.rad = TYPES.map(function (typ, i) {
      return { typ: typ, x: sp[i].x, y: sp[i].y, s: sp[i].s, borta: false, bob: Math.random() * 6.28 };
    });
    G.bricka = [];
    G.drag = null;
    G.vald = -1;
    fanfar();
    say('Sex rader! Nu är det fest!', true);
  }

  function phaseTid() {
    return (now - G.t0) / 1000;
  }

  function rattSvar() {
    G.phase = 'ratt';
    G.t0 = now;
    G.stjarnor++;
    if (G.forsok === 0) G.forstaForsok++;
    G.rad[G.bortaIdx].borta = false;
    var s = G.rad[G.bortaIdx];
    for (var i = 0; i < 16; i++) {
      G.gnistor.push({
        x: s.x, y: s.y,
        vx: (Math.random() - 0.5) * 320, vy: -Math.random() * 260 - 40,
        liv: 0.9, col: ['#f7c948', '#fffaf3', '#e98061', '#4fae94'][i % 4]
      });
    }
    pling();
    say('Rätt!', true);
  }

  function felSvar() {
    G.forsok++;
    report('hint');   // a wrong card: the child tries again
    nej();
    if (G.forsok >= 2) G.hint = true;
    say('Oj, prova igen!', true);
  }

  function lagg(idx) {
    if (G.phase !== 'gissar' || idx < 0 || !G.bricka[idx]) return false;
    var b = G.bricka[idx];
    if (b.typ === G.rad[G.bortaIdx].typ) {
      rattSvar();
      return true;
    }
    felSvar();
    return false;
  }

  /* ---------- pekdon ---------- */
  function pos(e) {
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function traffBricka(p) {
    for (var i = 0; i < G.bricka.length; i++) {
      var b = G.bricka[i];
      if (Math.hypot(p.x - b.x, p.y - b.y) < b.r * 1.45) return i;
    }
    return -1;
  }

  function overTom(p) {
    if (!G.tom) return false;
    return Math.hypot(p.x - G.tom.x, p.y - G.tom.y) < Math.max(48, G.tom.r * 1.9);
  }

  function traffSak(p) {
    var best = -1, bd = 1e9;
    G.rad.forEach(function (s, i) {
      if (s.borta) return;
      var d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < s.s * 0.62 && d < bd) { bd = d; best = i; }
    });
    return best;
  }

  cv.addEventListener('pointerdown', function (e) {
    ac();
    var p = pos(e);
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();

    if (G.fas === 'intro') {
      if (!L.starta || Math.hypot(p.x - L.starta.x, p.y - L.starta.y) < L.starta.r * 1.5) {
        startSpel();
      }
      return;
    }
    if (G.fas === 'fest') {
      if (L.igen && Math.hypot(p.x - L.igen.x, p.y - L.igen.y) < L.igen.r * 1.5) {
        startSpel();
        return;
      }
      var si = traffSak(p);
      if (si >= 0) {
        var s = G.rad[si];
        G.drag = { typ: s.typ, x: p.x, y: p.y, sakIdx: si, moved: false, s: s.s };
        say(NAMN[s.typ], true);
        tone(520 + si * 40, 0.12, 0.07, 'sine');
      }
      return;
    }

    if (G.phase !== 'gissar') {
      tone(420, 0.08, 0.04, 'sine');
      return;
    }

    var bi = traffBricka(p);
    if (bi >= 0) {
      G.vald = bi;
      G.drag = { typ: G.bricka[bi].typ, x: p.x, y: p.y, fromIdx: bi, moved: false, s: G.bricka[bi].r * 1.55 };
      say(NAMN[G.bricka[bi].typ], true);
      tone(560, 0.1, 0.06, 'sine');
      return;
    }
    if (overTom(p) && G.vald >= 0) {
      lagg(G.vald);
      G.vald = -1;
      return;
    }
    tone(380, 0.07, 0.03, 'sine');
  });

  cv.addEventListener('pointermove', function (e) {
    if (!G.drag) return;
    var p = pos(e);
    if (Math.hypot(p.x - G.drag.x, p.y - G.drag.y) > 2) G.drag.moved = true;
    G.drag.x = p.x;
    G.drag.y = p.y;
    if (G.drag.fromIdx != null) G.vald = G.drag.fromIdx;
  });

  function slapp(e) {
    if (!G.drag) return;
    var p = pos(e);
    var d = G.drag;
    G.drag = null;
    if (G.fas === 'fest') {
      var s = G.rad[d.sakIdx];
      if (s) {
        s.x = clamp(p.x, L.tx + 24, L.tx + L.tw - 24);
        s.y = clamp(p.y, L.bordY + 22, L.bordY + L.bordH - 14);
      }
      return;
    }
    if (G.fas !== 'spel' || G.phase !== 'gissar') return;
    if (d.fromIdx != null && overTom(p)) {
      var ok = lagg(d.fromIdx);
      if (!ok) G.vald = d.fromIdx;
    } else if (d.fromIdx != null && !d.moved) {
      G.vald = d.fromIdx;
    }
  }
  cv.addEventListener('pointerup', slapp);
  cv.addEventListener('pointercancel', function () { G.drag = null; });

  window.addEventListener('resize', function () { layout(); });
  window.addEventListener('orientationchange', function () { setTimeout(layout, 120); });

  /* ---------- ritning ---------- */
  function rr(x, y, w, h, r, fill) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  }
  function circ(x, y, r, fill) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  }
  function text(str, x, y, size, col, weight, align) {
    ctx.font = (weight || 800) + ' ' + size + 'px "Trebuchet MS", ui-rounded, system-ui, sans-serif';
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col || COL.ink;
    ctx.fillText(str, x, y);
  }
  function textFit(str, x, y, maxW, size, col, weight) {
    var s = size;
    do {
      ctx.font = (weight || 800) + ' ' + s + 'px "Trebuchet MS", ui-rounded, system-ui, sans-serif';
      if (ctx.measureText(str).width <= maxW || s <= 10) break;
      s -= 1;
    } while (s > 10);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = col || COL.ink;
    ctx.fillText(str, x, y);
  }

  function drawBg(t) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, COL.sky1);
    g.addColorStop(1, COL.sky2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.55;
    circ(W * 0.88, H * 0.07, Math.max(26, Math.min(W, H) * 0.055), '#ffe9a8');
    ctx.restore();

    ctx.fillStyle = COL.grassD;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.80);
    ctx.quadraticCurveTo(W * 0.25, H * 0.72, W * 0.5, H * 0.79);
    ctx.quadraticCurveTo(W * 0.78, H * 0.86, W, H * 0.77);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = COL.grass;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.86);
    ctx.quadraticCurveTo(W * 0.3, H * 0.80, W * 0.62, H * 0.87);
    ctx.quadraticCurveTo(W * 0.85, H * 0.92, W, H * 0.86);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    var ts = clamp(Math.min(W, H) * 0.05, 18, 40);
    trad(ts * 0.9, H * 0.80, ts, t);
    trad(W - ts * 0.9, H * 0.84, ts * 1.15, t + 1.7);
  }

  function trad(x, y, s, t) {
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = COL.woodDD;
    ctx.fillRect(x - s * 0.09, y - s * 0.9, s * 0.18, s * 0.9);
    ctx.fillStyle = COL.leafD;
    circ(x, y - s * 1.05, s * 0.52, COL.leafD);
    ctx.fillStyle = COL.leaf;
    circ(x - s * 0.26, y - s * 1.16, s * 0.33, COL.leaf);
    circ(x + s * 0.28, y - s * 1.18, s * 0.3, COL.leaf);
    ctx.restore();
  }

  function drawTable() {
    var x = L.bordX, y = L.bordY, w = L.bordW, h = L.bordH;
    ctx.save();
    ctx.globalAlpha = 0.16;
    rr(x + 8, y + h * 0.72, w, h * 0.44, 22, '#3f3a34');
    ctx.restore();
    ctx.fillStyle = COL.woodD;
    var legW = Math.max(10, w * 0.045);
    ctx.fillRect(x + w * 0.10, y + h * 0.86, legW, h * 0.30);
    ctx.fillRect(x + w * 0.90 - legW, y + h * 0.86, legW, h * 0.30);
    rr(x, y, w, h, Math.max(14, h * 0.16), COL.woodD);
    rr(x + 3, y + 3, w - 6, h - 8, Math.max(12, h * 0.15), COL.wood);
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = COL.woodDD;
    ctx.lineWidth = 1.5;
    for (var i = 1; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(x + w * i / 9 + (i % 2 ? 6 : -6), y + 8);
      ctx.lineTo(x + w * i / 9 + (i % 2 ? -10 : 10), y + h - 10);
      ctx.stroke();
    }
    ctx.restore();
    rr(x, y + h * 0.82, w, h * 0.18, Math.max(10, h * 0.1), COL.woodL);
    ctx.save();
    ctx.globalAlpha = 0.35;
    rr(x + 4, y + h * 0.86, w - 8, h * 0.08, 8, '#fff1d8');
    ctx.restore();
  }

  /* sakerna ritas i en 100x100-ruta kring (cx,cy) */
  function drawSak(typ, cx, cy, s, vald) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s / 100, s / 100);
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#3f3a34';
    ctx.beginPath(); ctx.ellipse(0, 40, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    if (typ === 'apple') {
      circ(0, 5, 30, '#df5a48');
      ctx.save(); ctx.globalAlpha = 0.5; circ(-10, -5, 9, '#f08e7c'); ctx.restore();
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(3, -36); ctx.stroke();
      ctx.fillStyle = COL.leaf;
      ctx.beginPath(); ctx.ellipse(14, -32, 13, 7, -0.5, 0, Math.PI * 2); ctx.fill();
    } else if (typ === 'mushroom') {
      rr(-9, -2, 18, 32, 8, '#f5e6cf');
      ctx.fillStyle = '#d9624e';
      ctx.beginPath(); ctx.moveTo(-33, 0); ctx.quadraticCurveTo(-30, -34, 0, -34);
      ctx.quadraticCurveTo(30, -34, 33, 0); ctx.closePath(); ctx.fill();
      circ(-14, -12, 6, '#fff4e6'); circ(9, -18, 5, '#fff4e6'); circ(20, -5, 4.5, '#fff4e6');
      ctx.save(); ctx.globalAlpha = 0.35; circ(-6, -8, 3, '#fff'); ctx.restore();
    } else if (typ === 'berry') {
      var pts = [[-15, -6, 17], [12, -13, 16], [4, 14, 18]];
      pts.forEach(function (p) {
        circ(p[0], p[1], p[2], '#5563b8');
        ctx.save(); ctx.globalAlpha = 0.55; circ(p[0] - p[2] * 0.35, p[1] - p[2] * 0.4, p[2] * 0.3, '#9aa6e8'); ctx.restore();
      });
      ctx.strokeStyle = COL.leafD; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-15, -20); ctx.lineTo(6, -32); ctx.stroke();
      ctx.fillStyle = COL.leaf;
      ctx.beginPath(); ctx.ellipse(14, -32, 12, 6, -0.4, 0, Math.PI * 2); ctx.fill();
    } else if (typ === 'cone') {
      ctx.fillStyle = '#8a5a34';
      ctx.beginPath(); ctx.ellipse(0, 2, 22, 33, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a5713f';
      for (var r2b = -22; r2b <= 22; r2b += 11) {
        for (var q = -1; q <= 1; q++) {
          ctx.beginPath();
          ctx.ellipse(q * 11, r2b, 6.5, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.save(); ctx.globalAlpha = 0.5; circ(-8, -16, 5, '#c9985f'); ctx.restore();
    } else if (typ === 'stone') {
      ctx.fillStyle = '#a7b0b6';
      ctx.beginPath();
      ctx.moveTo(-30, 10); ctx.quadraticCurveTo(-28, -22, -2, -26);
      ctx.quadraticCurveTo(26, -28, 31, 2); ctx.quadraticCurveTo(32, 24, 2, 26);
      ctx.quadraticCurveTo(-26, 26, -30, 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c6ced2';
      ctx.beginPath(); ctx.ellipse(-8, -10, 12, 7, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#7d878d';
      circ(16, 12, 5, '#7d878d'); circ(4, 18, 3.4, '#7d878d'); ctx.restore();
    } else if (typ === 'flower') {
      ctx.strokeStyle = COL.leafD; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 38); ctx.quadraticCurveTo(-4, 10, 0, -6); ctx.stroke();
      ctx.fillStyle = COL.leaf;
      ctx.beginPath(); ctx.ellipse(-13, 20, 12, 6, 0.5, 0, Math.PI * 2); ctx.fill();
      for (var k = 0; k < 6; k++) {
        var a = k * Math.PI / 3;
        ctx.save(); ctx.translate(0, -18); ctx.rotate(a);
        ctx.fillStyle = '#e98061';
        ctx.beginPath(); ctx.ellipse(0, -15, 9, 13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      circ(0, -18, 9, '#f7c948');
      ctx.save(); ctx.globalAlpha = 0.6; circ(-3, -21, 3, '#fff0b8'); ctx.restore();
    } else if (typ === 'leaf') {
      ctx.save(); ctx.rotate(-0.35);
      ctx.fillStyle = '#6aa84f';
      ctx.beginPath();
      ctx.moveTo(0, -34); ctx.quadraticCurveTo(30, -8, 0, 34);
      ctx.quadraticCurveTo(-30, -8, 0, -34); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3f7c34'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 30); ctx.stroke();
      ctx.lineWidth = 2;
      for (var n2 = -18; n2 <= 18; n2 += 12) {
        ctx.beginPath(); ctx.moveTo(0, n2); ctx.lineTo(14, n2 - 7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, n2); ctx.lineTo(-14, n2 - 7); ctx.stroke();
      }
      ctx.restore();
    } else if (typ === 'acorn') {
      ctx.fillStyle = '#b57a3f';
      ctx.beginPath(); ctx.ellipse(0, 8, 23, 27, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.globalAlpha = 0.45; circ(-7, 0, 7, '#d79d63'); ctx.restore();
      ctx.fillStyle = '#7a4a22';
      ctx.beginPath(); ctx.moveTo(-25, -6); ctx.quadraticCurveTo(0, -32, 25, -6);
      ctx.quadraticCurveTo(0, 4, -25, -6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5b3517'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(3, -38); ctx.stroke();
    }
    ctx.restore();

    if (vald) {
      ctx.save();
      ctx.strokeStyle = COL.mint; ctx.lineWidth = 3.5; ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.58, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  function drawKotten(t) {
    if (!window.KOTTEN) return;
    var kw = L.kw;
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#3f3a34';
    ctx.beginPath(); ctx.ellipse(L.kx, L.ky, kw * 0.34, kw * 0.10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    var wave = 0.25 + 0.2 * Math.sin(t * 1.7);
    KOTTEN.drawAtFeet(ctx, L.kx, L.ky, kw, { wave: wave });
  }

  /* tydliga fack under raden: en ruta per plats, så raden syns även med gap */
  function drawFack() {
    var sp = spotsFor(G.rad.length);
    sp.forEach(function (p, i) {
      var s = p.s;
      ctx.save();
      ctx.globalAlpha = 0.30;
      rr(p.x - s * 0.52, p.y - s * 0.52, s * 1.04, s * 1.04, s * 0.2, '#c8a67c');
      ctx.restore();
    });
  }

  /* mönstrets enhet markeras diskret under raden de två första rundorna */
  function drawEnhet(t) {
    if (G.rond > 2 || !G.rad.length) return;
    var sp = spotsFor(G.rad.length);
    var u = G.enhet.length;
    if (sp.length < u) return;
    var s = sp[0].s;
    var x1 = sp[0].x - s * 0.5, x2 = sp[u - 1].x + s * 0.5;
    var y = sp[0].y + s * 0.60;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = COL.mintD;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y - 8); ctx.lineTo(x1, y); ctx.lineTo(x2, y); ctx.lineTo(x2, y - 8);
    ctx.stroke();
    ctx.restore();
  }

  function drawTom(t) {
    if (!G.tom || G.phase !== 'gissar') return;
    var pulse = 1 + 0.04 * Math.sin(t * 4);
    ctx.save();
    ctx.setLineDash([9, 8]);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(79,174,148,0.95)';
    if (G.hint) { ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(247,201,72,1)'; }
    ctx.beginPath();
    ctx.arc(G.tom.x, G.tom.y, G.tom.r * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#4fae94';
    ctx.beginPath(); ctx.arc(G.tom.x, G.tom.y, G.tom.r * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBricka(t) {
    if (!G.bricka.length) return;
    var y = L.trayTop;
    rr(14, y, W - 28, L.trayH - 4, 24, 'rgba(168,111,47,0.20)');
    rr(18, y + 5, W - 36, L.trayH - 16, 20, 'rgba(255,250,243,0.55)');

    G.bricka.forEach(function (b, i) {
      var vald = (G.vald === i || (G.drag && G.drag.fromIdx === i));
      if (G.phase === 'ratt' && b.typ === G.rad[G.bortaIdx].typ) vald = true;
      if (G.phase === 'gissar' && G.hint && b.ratt) vald = true;
      var cs = b.r * 1.24;
      ctx.save();
      ctx.globalAlpha = vald ? 1 : 0.96;
      rr(b.x - cs, b.y - cs, cs * 2, cs * 2, cs * 0.4, COL.card);
      ctx.lineWidth = vald ? 5 : 3;
      ctx.strokeStyle = vald ? (G.hint ? COL.star : COL.mint) : COL.cardEdge;
      ctx.stroke();
      ctx.restore();
      if (!(G.drag && G.drag.fromIdx === i)) {
        drawSak(b.typ, b.x, b.y, cs * 1.28, false);
      }
    });
  }

  function drawHUD(t) {
    var s = clamp(Math.min(W, H) / 760, 0.72, 1.15);
    var pad = Math.max(80, 14 * s);
    var titel = G.fas === 'fest' ? 'FEST!' : 'Vad fattas i raden?';
    var fs = Math.round(19 * s);
    ctx.font = '800 ' + fs + 'px "Trebuchet MS", ui-rounded, system-ui, sans-serif';
    var r = L.starR * 0.78;
    var gap = r * 2.4;
    var starW = gap * 5 + r * 2;
    var tw = Math.min(W - pad - 14 * s, ctx.measureText(titel).width + 30 * s + starW + 16 * s);
    var ph = 40 * s;
    rr(pad, pad, tw, ph, ph / 2, 'rgba(255,250,243,0.9)');
    textFit(titel, pad + 16 * s + ctx.measureText(titel).width / 2, pad + ph / 2,
      tw - starW - 34 * s, fs, COL.ink, 800);
    var x0 = pad + tw - starW + r;
    for (var i = 0; i < 6; i++) {
      stjarna(x0 + i * gap, pad + ph / 2, r, i < G.stjarnor);
    }

    if (G.fas === 'spel') {
      var meddelande = '', col = COL.ink;
      if (G.phase === 'titta') { meddelande = 'TITTA PÅ MÖNSTRET'; col = '#3f7a68'; }
      else if (G.phase === 'doljer') { meddelande = 'FILTEN KOMMER'; col = '#7a4a22'; }
      else if (G.phase === 'gissar') { meddelande = 'VAD FATTAS I RADEN?'; col = '#f0e2cd'; }
      else if (G.phase === 'ratt') { meddelande = 'RÄTT!'; col = '#3f7a68'; }
      if (meddelande) {
        var ms = Math.round(15 * s);
        var mw = Math.min(W - pad * 2, 400 * s);
        var my = pad + ph + 20 * s;
        rr(W / 2 - mw / 2, my - 15 * s, mw, 30 * s, 15 * s,
          G.phase === 'gissar' ? 'rgba(74,63,57,0.78)' : 'rgba(255,250,243,0.85)');
        textFit(meddelande, W / 2, my, mw - 20, ms, col, 800);
        if (G.phase === 'titta') {
          var tot = 3.4, kvar = clamp(1 - phaseTid() / tot, 0, 1);
          rr(W / 2 - mw / 2 + 8 * s, my + 18 * s, (mw - 16 * s) * kvar, 5 * s, 3 * s, COL.mint);
        }
      }
    }
  }

  function stjarna(x, y, r, fylld) {
    ctx.save();
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rad = i % 2 ? r * 0.46 : r;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fylld ? COL.star : 'rgba(255,250,243,0.55)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = fylld ? COL.starD : 'rgba(168,111,47,0.35)';
    ctx.stroke();
    ctx.restore();
  }

  function drawIntro(t) {
    ctx.save();
    ctx.fillStyle = 'rgba(30,46,40,0.30)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    var pw = Math.min(W - 32, 560), ph = Math.min(H * 0.62, 410);
    var px = W / 2 - pw / 2, py = H * 0.5 - ph / 2 - H * 0.02;
    rr(px + 6, py + 10, pw, ph, 30, 'rgba(30,46,40,0.22)');
    rr(px, py, pw, ph, 30, COL.cream);
    rr(px + 8, py + 8, pw - 16, ph - 16, 24, 'rgba(255,255,255,0.55)');

    textFit('Vad fattas i raden?', W / 2, py + ph * 0.15, pw - 40, Math.round(pw * 0.105), COL.ink, 800);
    textFit('Kotten lägger en rad. Filten kommer.', W / 2, py + ph * 0.29, pw - 46, Math.round(pw * 0.046), COL.muted, 700);
    textFit('Vilken sak fattas i mönstret?', W / 2, py + ph * 0.38, pw - 46, Math.round(pw * 0.046), COL.muted, 700);

    // liten bild: en rad brickor med ett hål
    var n = 5, typer = ['apple', 'mushroom', 'apple', 'mushroom', 'apple'];
    var bs = Math.min(pw * 0.115, ph * 0.15);
    var by = py + ph * 0.55;
    var bx0 = W / 2 - (n - 1) * bs * 0.62;
    for (var i = 0; i < n; i++) {
      var cx = bx0 + i * bs * 1.24;
      if (i === 3) {
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(79,174,148,.9)';
        ctx.lineWidth = 3;
        rr(cx - bs * 0.5, by - bs * 0.5, bs, bs, bs * 0.2, 'rgba(79,174,148,0.12)');
        ctx.stroke();
        ctx.restore();
      } else {
        rr(cx - bs * 0.52, by - bs * 0.52, bs * 1.04, bs * 1.04, bs * 0.2, COL.card);
      }
      if (i !== 3) drawSak(typer[i], cx, by, bs * 0.78, false);
    }

    var r = clamp(Math.min(W, H) * 0.075, 38, 62);
    var cy = py + ph - r - 26;
    var pul = 1 + 0.035 * Math.sin(t * 6.2);
    ctx.save();
    ctx.globalAlpha = 0.18; circ(W / 2, cy, r * 1.32 * pul, COL.mint); ctx.restore();
    circ(W / 2, cy, r * pul, COL.mint);
    ctx.save();
    ctx.globalAlpha = 0.25; circ(W / 2, cy + 4, r * pul, COL.mintD); ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(W / 2 - r * 0.28, cy - r * 0.42);
    ctx.lineTo(W / 2 + r * 0.48, cy);
    ctx.lineTo(W / 2 - r * 0.28, cy + r * 0.42);
    ctx.closePath(); ctx.fill();
    var pillW = Math.min(pw - 40, 190);
    rr(W / 2 - pillW / 2, cy + r * 1.16, pillW, 26, 13, 'rgba(255,250,243,0.95)');
    text('BÖRJA', W / 2, cy + r * 1.16 + 13, Math.round(r * 0.34), COL.ink, 800, 'center');
    L.starta = { x: W / 2, y: cy, r: r };
  }

  function drawFest(t) {
    var pw = Math.min(W - 32, 540), ph = Math.min(150, L.trayH * 0.62);
    /* höj rutan så att knappen inte hamnar över den lilla texten */
    var r = clamp(ph * 0.22, 26, 42), underFs = Math.round(pw * 0.040);
    ph = Math.max(ph, (2 * r + 20 + 0.6 * underFs) / 0.56);
    var px = W / 2 - pw / 2, py = L.trayTop - ph - 10;
    rr(px + 5, py + 8, pw, ph, 26, 'rgba(30,46,40,0.20)');
    rr(px, py, pw, ph, 26, COL.cream);
    textFit('Sex rader! Nu är det fest!', W / 2, py + ph * 0.22, pw - 34, Math.round(pw * 0.070), COL.ink, 800);
    textFit('Lägg sakerna i en egen rad. Tryck för att höra namnet.', W / 2, py + ph * 0.44, pw - 40, Math.round(pw * 0.040), COL.muted, 700);

    var cx = px + 26 + r, cy = py + ph - r - 14;
    var pul = 1 + 0.035 * Math.sin(t * 6.2);
    attKnaApp(cx, cy, r, pul);
    L.igen = { x: cx, y: cy, r: r };

    var tx = cx + r + 12;
    var tw2 = Math.min(pw - (tx - px) - 16, 210);
    rr(tx, cy - 13, tw2, 26, 13, 'rgba(255,250,243,0.95)');
    textFit('en gång till', tx + tw2 / 2, cy, tw2 - 14, Math.round(r * 0.5), COL.ink, 800);
  }

  function attKnaApp(cx, cy, r, pul) {
    circ(cx, cy, r * pul, COL.coral);
    ctx.save();
    ctx.globalAlpha = 0.25; circ(cx, cy + 3, r * pul, COL.coralD); ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(3, r * 0.14); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.44, -0.5, Math.PI * 1.5); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.5, cy - r * 0.32);
    ctx.lineTo(cx + r * 0.16, cy - r * 0.44);
    ctx.lineTo(cx + r * 0.36, cy - r * 0.06);
    ctx.closePath(); ctx.fill();
  }

  function drawGnistor(dt) {
    for (var i = G.gnistor.length - 1; i >= 0; i--) {
      var p = G.gnistor[i];
      p.liv -= dt;
      if (p.liv <= 0) { G.gnistor.splice(i, 1); continue; }
      p.vy += 620 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.save();
      ctx.globalAlpha = clamp(p.liv / 0.9, 0, 1);
      circ(p.x, p.y, 4.5, p.col);
      ctx.restore();
    }
  }

  function drawCloth(p, t) {
    if (p <= 0.01) return;
    var sp = spotsFor(G.rad.length);
    if (!sp.length) return;
    var s = sp[0].s;
    var x1 = L.bordX - 6, y1 = L.bordY - s * 0.10;
    var fullW = L.bordW + 12, h = Math.min(L.bordH * 1.02, s * 1.5);
    var w = fullW * p;
    var x = x1 + fullW - w;
    ctx.save();
    rr(x, y1, w, h, 12, COL.cloth);
    ctx.globalAlpha = 0.30;
    for (var i = 1; i < 9; i++) {
      var fx = x + w * i / 9;
      ctx.strokeStyle = i % 2 ? COL.clothL : COL.clothD;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(fx, y1 + 6);
      ctx.quadraticCurveTo(fx + (i % 2 ? 8 : -8), y1 + h * 0.5, fx, y1 + h - 8);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    rr(x, y1 + h - 12, w, 12, 6, COL.clothD);
    ctx.restore();
  }

  function draw(t) {
    if (Math.abs(innerWidth - W) > 1 || Math.abs(innerHeight - H) > 1) layout();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    drawBg(t);

    if (G.fas === 'intro') {
      drawTable();
      drawKotten(t);
      ctx.save();
      ctx.globalAlpha = 0.5;
      if (G.rad[0]) drawSak(G.rad[0].typ, L.bordX + L.bordW * 0.55, L.bordY + L.bordH * 0.45, Math.min(L.bordH * 0.5, 110), false);
      ctx.restore();
      drawIntro(t);
      return;
    }

    drawTable();
    drawKotten(t);
    drawFack();

    if (G.fas === 'spel') {
      G.rad.forEach(function (s) {
        if (s.borta) return;
        var bob = Math.sin(t * 1.6 + s.bob) * 2.2;
        drawSak(s.typ, s.x, s.y + bob, s.s, false);
      });
      drawTom(t);
      drawEnhet(t);

      if (G.phase === 'doljer') {
        var k = phaseTid();
        var p = k < 0.45 ? k / 0.45 : (k < 0.80 ? 1 : clamp(1 - (k - 0.80) / 0.45, 0, 1));
        if (k >= 0.46 && G.rad[G.bortaIdx]) G.rad[G.bortaIdx].borta = true;
        drawCloth(p, t);
      }

      if (G.drag && G.drag.fromIdx != null) {
        drawSak(G.drag.typ, G.drag.x, G.drag.y, G.drag.s, false);
      }

      drawBricka(t);
      drawGnistor(1 / 60);
      drawHUD(t);
    }

    if (G.fas === 'fest') {
      G.rad.forEach(function (s) {
        var bob = Math.sin(t * 1.4 + s.bob) * 2;
        drawSak(s.typ, s.x, s.y + bob, s.s, false);
      });
      if (G.drag) drawSak(G.drag.typ, G.drag.x, G.drag.y, G.drag.s, false);
      drawGnistor(1 / 60);
      drawHUD(t);
      drawFest(t);
    }
  }

  function update(dt) {
    if (G.fas !== 'spel') return;
    var k = phaseTid();
    if (G.phase === 'titta' && k > 3.4) {
      G.phase = 'doljer';
      G.t0 = now;
      prassel();
      say('Nu kommer filten!', true);
    } else if (G.phase === 'doljer' && k > 1.3) {
      G.phase = 'gissar';
      G.t0 = now;
      G.rad[G.bortaIdx].borta = true;
      puff();
      say('Vad fattas i raden?', true);
    } else if (G.phase === 'ratt' && k > 1.6) {
      if (G.rond >= 6) {
        report('round_done', Math.round(100 * G.forstaForsok / G.rond));
        tillFest();
      } else {
        nyRond();
      }
    }
  }

  var forra = performance.now();
  function frame(ts) {
    try {
      now = ts;
      var dt = Math.min(0.05, (ts - forra) / 1000);
      forra = ts;
      update(dt);
      draw(ts / 1000);
    } catch (e) {
      errs.push(String((e && e.stack) || e));
      if (errs.length > 20) errs.shift();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- testkrok ---------- */
  window.__vr = {
    state: function () {
      return {
        fas: G.fas, phase: G.phase, rond: G.rond, stjarnor: G.stjarnor,
        n: G.n, enhet: G.enhet.slice(),
        bortaIdx: G.bortaIdx,
        borta: G.rad[G.bortaIdx] ? G.rad[G.bortaIdx].typ : null,
        rad: G.rad.map(function (s) { return { typ: s.typ, x: Math.round(s.x), y: Math.round(s.y), s: Math.round(s.s), borta: s.borta }; }),
        bricka: G.bricka.map(function (b) { return b.typ; }),
        rattIdx: G.bricka.findIndex(function (b) { return b.ratt; }),
        forsok: G.forsok, hint: G.hint,
        tom: { x: Math.round(G.tom.x), y: Math.round(G.tom.y), r: Math.round(G.tom.r) }
      };
    },
    start: function () { startSpel(); return this.state(); },
    snabb: function () { if (G.phase === 'titta') { G.phase = 'doljer'; G.t0 = now - 0.6; } return this.state(); },
    tillGissar: function () { if (G.phase === 'doljer') { G.t0 = now - 2; } return this.state(); },
    tillTom: function (i) { G.vald = i; G.drag = null; return lagg(i); },
    valj: function (i) { G.vald = i; return true; },
    fest: function () { tillFest(); return this.state(); },
    bricka: function () { return G.bricka.map(function (b) { return { typ: b.typ, x: b.x, y: b.y, r: b.r }; }); },
    layout: function () { return { W: W, H: H, tw: L.tw, tx: L.tx, trayTop: L.trayTop, bordY: L.bordY, bordH: L.bordH }; },
    errs: function () { return errs.slice(); }
  };

  layout();
  G.typer = ['apple', 'mushroom'];
  G.rad = [{ typ: 'apple', x: 0, y: 0, s: 60, borta: false, bob: 0 }];
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();