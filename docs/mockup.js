// Clickable mockup of the Cleatbook trading screen, with made-up data.
// The order matching here only simulates a market for the demo. The real
// engine is the C++ code in include/ and src/.

class Mockup {
  constructor(render) {
    this.render = render;
    this.boot();
  }
  boot() {
    let s = 20261227;
    this.rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    this.id = 0; this.avail = 10000; this.held = 0; this.sel = 0; this.msg = ''; this.bad = false;
    this.tk = { act: 'buy', side: 'yes', type: 'limit', p: '63', q: '20' };
    const G = [['Cowboys', 'Eagles', 'Sun 1:00 pm', 62], ['Chiefs', 'Bills', 'Sun 4:25 pm', 54], ['Packers', 'Lions', 'Sun 1:00 pm', 67], ['49ers', 'Seahawks', 'Sun 4:05 pm', 41], ['Steelers', 'Ravens', 'Sun 8:20 pm', 71], ['Bears', 'Vikings', 'Mon 8:15 pm', 48]];
    this.ms = G.map(([away, home, when, f]) => {
      const m = { away, home, when, f, base: f, last: f, bids: [], asks: [], trades: [], hist: [], yes: 0, no: 0, yc: 0, nc: 0, result: null, paid: 0 };
      let h = f;
      for (let i = 0; i < 46; i++) { m.hist.unshift(h); h = Math.max(4, Math.min(96, h + Math.round((this.rnd() - .5) * 4))); }
      for (let i = 0; i < 26; i++) { this.addOther(m, true); this.addOther(m, false); }
      this.fillOut(m);
      for (let i = 0; i < 12; i++) m.trades.push({ p: m.hist[45 - i], q: 3 + Math.floor(this.rnd() * 60), by: this.rnd() < .5 ? 'YES' : 'NO' });
      return m;
    });
    const a = this.ms[0], b = this.ms[1];
    a.yes = 40; a.yc = 40 * 57; b.no = 30; b.nc = 30 * 45; this.avail -= a.yc + b.nc;
    this.place(a, 'buy', 'yes', 58, 25, false);
    this.msg = '';
  }
  start() {
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.live = !this.mq.matches;
    this.onMq = () => { this.live = !this.mq.matches; this.draw(); };
    if (this.mq.addEventListener) this.mq.addEventListener('change', this.onMq);
    this.timer = setInterval(() => { if (this.live) { this.ms.forEach((m, i) => { if (i === this.sel || this.rnd() < .3) this.tick(m); }); this.draw(); } }, 1300);
    this.draw();
  }
  draw() { this.render(this.values()); }
  best(m, bid) { const l = bid ? m.bids : m.asks; return l.length ? (bid ? Math.max : Math.min)(...l.map((o) => o.p)) : null; }
  levels(l) { const r = {}; l.forEach((o) => { const x = r[o.p] = r[o.p] || { p: o.p, q: 0, me: 0 }; x.q += o.q; if (o.me) x.me += o.q; }); return Object.values(r); }
  addOther(m, bid) {
    const d = 1 + Math.floor(Math.pow(this.rnd(), 1.4) * 10);
    const p = Math.max(1, Math.min(99, Math.round(m.f) + (bid ? -d : d)));
    const opp = this.best(m, !bid);
    if (opp !== null && (bid ? p >= opp : p <= opp)) return;
    (bid ? m.bids : m.asks).push({ id: ++this.id, p, q: 5 + Math.floor(this.rnd() * 70) });
  }
  fillOut(m) { [true, false].forEach((bid) => { for (let i = 0; i < 40 && this.levels(bid ? m.bids : m.asks).length < 7; i++) this.addOther(m, bid); }); }
  match(m, bid, P, q, me) {
    const l = bid ? m.asks : m.bids, fills = []; let self = false;
    l.sort((a, b) => (bid ? a.p - b.p : b.p - a.p) || a.id - b.id);
    while (q > 0 && l.length && (bid ? l[0].p <= P : l[0].p >= P)) {
      const o = l[0];
      if (o.me && me) { self = true; break; }
      const k = Math.min(q, o.q); q -= k; o.q -= k;
      fills.push({ p: o.p, q: k });
      m.trades.unshift({ p: o.p, q: k, by: me ? 'You' : bid ? 'YES' : 'NO' });
      m.last = o.p; m.hist.push(o.p);
      if (o.me) { this.fill(m, o.me, o.p, k); this.bad = false; this.msg = `Your waiting order traded: ${k} ${o.me.side.toUpperCase()} in the ${m.home} game.`; }
      if (!o.q) l.shift();
    }
    m.trades = m.trades.slice(0, 12); m.hist = m.hist.slice(-60);
    return { left: q, fills, self };
  }
  fill(m, o, bp, k) {
    const t = o.side === 'yes' ? bp : 100 - bp, s = o.side, c = s === 'yes' ? 'yc' : 'nc';
    if (o.act === 'buy') { this.held -= o.p * k; this.avail += (o.p - t) * k; m[s] += k; m[c] += t * k; }
    else { m[c] -= m[c] * k / m[s]; m[s] -= k; this.avail += t * k; }
    this.net(m);
  }
  locked(m, s) { return m.bids.concat(m.asks).reduce((n, o) => n + (o.me && o.me.act === 'sell' && o.me.side === s ? o.q : 0), 0); }
  net(m) {
    const k = Math.min(m.yes - this.locked(m, 'yes') - (this.pend === 'yes' ? this.pendQ : 0), m.no - this.locked(m, 'no') - (this.pend === 'no' ? this.pendQ : 0));
    if (k > 0) { m.yc -= m.yc * k / m.yes; m.nc -= m.nc * k / m.no; m.yes -= k; m.no -= k; this.avail += 100 * k; this.paired = k; }
  }
  isBid(act, side) { return (act === 'buy') === (side === 'yes'); }
  preview(m, act, side, p, q) {
    const bid = this.isBid(act, side), P = side === 'yes' ? p : 100 - p;
    let left = q, sum = 0;
    (bid ? m.asks : m.bids).slice().sort((a, b) => bid ? a.p - b.p : b.p - a.p).forEach((o) => {
      if (left && !o.me && (bid ? o.p <= P : o.p >= P)) { const k = Math.min(left, o.q); left -= k; sum += k * (side === 'yes' ? o.p : 100 - o.p); }
    });
    return { now: q - left, left, sum };
  }
  place(m, act, side, p, q, mkt) {
    const S = side.toUpperCase(), fail = (t) => { this.msg = t; this.bad = true; };
    if (act === 'buy') {
      const need = mkt ? this.preview(m, act, side, p, q).sum : p * q;
      if (need > this.avail) return fail(`That needs ${this.fmt(need)} points and you have ${this.fmt(this.avail)}. Lower the price or the number of contracts.`);
      this.avail -= p * q; this.held += p * q;
    } else {
      const free = m[side] - this.locked(m, side);
      if (q > free) return fail(free ? `You can sell up to ${free} ${S} here.` : `You have no ${S} to sell here. To bet the other way, buy ${side === 'yes' ? 'NO' : 'YES'} instead.`);
    }
    this.paired = 0;
    const o = { act, side, p, id: ++this.id }, bid = this.isBid(act, side), P = side === 'yes' ? p : 100 - p;
    const l = bid ? m.asks : m.bids;
    l.sort((a, b) => (bid ? a.p - b.p : b.p - a.p) || a.id - b.id);
    const r = this.match(m, bid, P, q, true);
    let rem = q;
    r.fills.forEach((f) => { rem -= f.q; if (act === 'sell') { this.pend = side; this.pendQ = rem; } this.fill(m, o, f.p, f.q); });
    this.pend = null; this.pendQ = 0;
    const done = q - r.left;
    this.bad = false;
    let t = done ? `${act === 'buy' ? 'Bought' : 'Sold'} ${done} ${S}.` : '';
    if (r.left) {
      if (mkt || r.self) { if (act === 'buy') { this.held -= p * r.left; this.avail += p * r.left; } t += r.self ? ` ${r.left} cancelled, because you can't trade with your own order.` : ` ${r.left} cancelled, because nobody was left to trade with.`; }
      else { (bid ? m.bids : m.asks).push({ id: o.id, p: P, q: r.left, me: o }); t += ` ${r.left} waiting in the book at ${p}.`; }
    }
    this.net(m);
    if (this.paired) t += ` ${this.paired} YES and NO pairs cashed in for 100 each.`;
    this.msg = t.trim();
    this.fillOut(m);
  }
  cancel(m, id) {
    [m.bids, m.asks].forEach((l) => { const i = l.findIndex((o) => o.id === id); if (i >= 0) { const o = l[i]; if (o.me.act === 'buy') { this.held -= o.me.p * o.q; this.avail += o.me.p * o.q; } l.splice(i, 1); } });
    this.net(m);
  }
  tick(m) {
    if (m.result) return;
    m.f = Math.max(6, Math.min(94, m.f + (this.rnd() - .5) * 1.1 + (m.base - m.f) * .02));
    const r = this.rnd();
    if (r < .4) { const mid = (this.best(m, true) + this.best(m, false)) / 2, bid = this.rnd() < .5 + (m.f - mid) * .2; this.match(m, bid, bid ? 99 : 1, 4 + Math.floor(this.rnd() * 45), false); }
    else if (r < .75) { this.addOther(m, true); this.addOther(m, false); }
    [m.bids, m.asks].forEach((l) => { const x = l.filter((o) => !o.me); if (x.length > 24 || (x.length > 14 && r > .75)) l.splice(l.indexOf(x[Math.floor(this.rnd() * x.length)]), 1); });
    this.fillOut(m);
  }
  end(m, res) {
    m.bids.concat(m.asks).filter((o) => o.me).forEach((o) => this.cancel(m, o.id));
    m.paid = 100 * (res === 'yes' ? m.yes : m.no); m.lost = res === 'yes' ? m.no : m.yes;
    this.avail += m.paid; m.result = res; m.yes = m.no = m.yc = m.nc = 0; m.bids = []; m.asks = [];
    this.msg = ''; this.draw();
  }
  fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  values() {
    const m = this.ms[this.sel], t = this.tk, go = (f) => () => { f(); this.draw(); }, S = t.side.toUpperCase();
    const bb = this.best(m, true), ba = this.best(m, false), mkt = t.type === 'market', open = !m.result;
    const set = (o) => { Object.assign(t, o); this.msg = ''; };
    const px = (act, side) => { const bid = this.isBid(act, side), v = bid ? ba : bb; return v === null ? null : side === 'yes' ? v : 100 - v; };
    const pick = (o) => go(() => { set(o); const v = px(t.act, t.side); if (v !== null) t.p = String(v); });
    const p = mkt ? (t.act === 'buy' ? 99 : 1) : parseInt(t.p, 10), q = parseInt(t.q, 10);
    const ok = p >= 1 && p <= 99 && q >= 1 && q <= 10000;
    const max = Math.max(1, ...this.levels(m.bids.concat(m.asks)).map((l) => l.q));
    const bids = this.levels(m.bids).sort((a, b) => b.p - a.p), asks = this.levels(m.asks).sort((a, b) => a.p - b.p);
    const h = (l) => (6 + 28 * Math.sqrt(l.q / max)).toFixed(1);
    const bars = bids.map((l) => ({ x: l.p, h: h(l), c: '#ffffff', me: l.me })).concat(asks.map((l) => ({ x: l.p, h: h(l), c: '#ffc629', me: l.me })));
    const A = asks.slice(0, 6).reverse(), B = bids.slice(0, 6);
    const row = (l, c, i, n) => ({ p: l.p, n: 100 - l.p, q: l.q, w: Math.round(4 + 60 * l.q / max), c, you: l.me ? `${l.me} yours` : '', edge: i === n - 1 && c === '#ffc629' ? '3px solid #10231a' : '1px solid #dbe4dc',
      yl: `Buy YES at ${l.p}`, nl: `Buy NO at ${100 - l.p}`, buyYes: go(() => set({ act: 'buy', side: 'yes', type: 'limit', p: String(l.p) })), buyNo: go(() => set({ act: 'buy', side: 'no', type: 'limit', p: String(100 - l.p) })) });
    let sums = [], explain = '';
    const wins = t.side === 'yes' ? `the ${m.home} win` : `the ${m.home} don't win`;
    if (!open) explain = 'This market is settled. Pick another game, or start over.';
    else if (!ok) explain = 'Enter a price from 1 to 99 and between 1 and 10,000 contracts.';
    else {
      const v = this.preview(m, t.act, t.side, p, q), n = mkt ? v.now : q, amt = v.sum + (mkt ? 0 : v.left * p);
      sums = t.act === 'buy' ? [{ k: 'You pay', v: this.fmt(amt) }, { k: `You get if ${wins}`, v: this.fmt(100 * n) }, { k: 'Profit if right', v: this.fmt(100 * n - amt) }] : [{ k: 'You receive', v: this.fmt(amt) }, { k: 'Contracts you can sell', v: this.fmt(m[t.side] - this.locked(m, t.side)) }];
      const same = mkt ? '' : `${t.act === 'buy' ? 'Buying' : 'Selling'} ${S} at ${p} is the same as ${t.act === 'buy' ? 'selling' : 'buying'} ${t.side === 'yes' ? 'NO' : 'YES'} at ${100 - p}. `;
      explain = same + (v.now ? `${v.now} would trade now` + (v.left ? mkt ? `, and ${v.left} would be cancelled.` : `, and ${v.left} would wait in the book.` : '.') : mkt ? 'Nobody to trade with right now.' : 'Nobody is offering that yet, so it would wait in the book.');
    }
    const num = (k) => (e) => { set({ [k]: e.target.value.replace(/\D/g, '').slice(0, k === 'p' ? 2 : 5) }); this.draw(); };
    const step = (k, d, hi) => go(() => set({ [k]: String(Math.max(1, Math.min(hi, (parseInt(t[k], 10) || 0) + d))) }));
    const N = m.hist.length, positions = [], orders = [];
    this.ms.forEach((x) => {
      [['yes', 'yc'], ['no', 'nc']].forEach(([s, c]) => { if (x[s]) { const v = s === 'yes' ? this.best(x, true) : 100 - this.best(x, false); positions.push({ what: `${x[s]} ${s.toUpperCase()}`, team: `${x.home} to win`, avg: String(Math.round(x[c] / x[s] * 10) / 10), now: this.fmt(v * x[s]), win: this.fmt(100 * x[s]) }); } });
      x.bids.concat(x.asks).filter((o) => o.me).forEach((o) => { const what = `${o.me.act === 'buy' ? 'Buy' : 'Sell'} ${o.me.side.toUpperCase()} at ${o.me.p}`; orders.push({ what, team: `${x.home} to win`, left: o.q, cl: `Cancel ${what}, ${x.home}`, cancel: go(() => { this.cancel(x, o.id); this.bad = false; this.msg = 'Order cancelled.'; }) }); });
    });
    const res = m.result === 'yes';
    return {
      avail: this.fmt(this.avail), held: this.fmt(this.held), toggleLabel: this.live ? 'Pause prices' : 'Run prices', toggle: go(() => { this.live = !this.live; }), reset: go(() => this.boot()),
      games: this.ms.map((g, i) => ({ home: `${g.home} win`, pct: g.result ? (g.result === 'yes' ? 'Yes' : 'No') : `${g.last}%`, sub: `vs ${g.away}, ${g.when}`, on: i === this.sel ? 'true' : 'false', bg: i === this.sel ? '#1b6338' : '#223a2d', pick: go(() => { this.sel = i; this.msg = ''; t.act = 'buy'; const v = this.best(g, t.side === 'yes' ? false : true); t.p = v === null ? t.p : String(t.side === 'yes' ? v : 100 - v); }) })),
      question: `Will the ${m.home} beat the ${m.away}?`, when: open ? `${m.when}. Trading closes when the game starts.` : `Final. The answer is ${res ? 'yes' : 'no'}.`, last: m.last,
      fieldLabel: `Football field used as a price scale from 1 to 99. The ball marks the last YES price, ${m.last}.${open ? ` Best YES bid ${bb}, best ask ${ba}.` : ''}`,
      stripes: [...Array(10)].map((_, i) => ({ x: i * 10, bg: i % 2 ? '#1b6338' : '#217242', line: i ? '1px solid rgba(255,255,255,.55)' : '0' })), yards: [10, 20, 30, 40, 50, 60, 70, 80, 90].map((x) => ({ x })),
      trail: m.hist.map((v, i) => `${v},${(50 * i / (N - 1)).toFixed(1)}`).join(' '), bars, mine: bars.filter((b) => b.me),
      acts: ['buy', 'sell'].map((a) => ({ label: a === 'buy' ? 'Buy' : 'Sell', on: a === t.act ? 'true' : 'false', line: a === t.act ? '#10231a' : '#dbe4dc', pick: pick({ act: a }) })),
      types: [['limit', 'Limit'], ['market', 'Market']].map(([k, label]) => ({ label, on: t.type === k, pick: go(() => set({ type: k })) })),
      pickYes: pick({ side: 'yes' }), pickNo: pick({ side: 'no' }), isYes: t.side === 'yes' ? 'true' : 'false', isNo: t.side === 'no' ? 'true' : 'false', yesPx: px(t.act, 'yes') ?? '', noPx: px(t.act, 'no') ?? '',
      yesStyle: t.side === 'yes' ? 'background: #17603a; color: #ffffff' : 'background: #ffffff; color: #10231a', noStyle: t.side === 'no' ? 'background: #ffc629; color: #10231a' : 'background: #ffffff; color: #10231a',
      fields: [{ id: 'price', label: mkt ? 'Best available price' : 'Limit price', off: mkt, bg: mkt ? '#e9efea' : '#ffffff', val: mkt ? String(px(t.act, t.side) ?? '') : t.p, set: num('p'), down: step('p', -1, 99), up: step('p', 1, 99), downLabel: 'Lower price', upLabel: 'Raise price' }, { id: 'qty', label: 'Contracts', off: false, bg: '#ffffff', val: t.q, set: num('q'), down: step('q', -5, 10000), up: step('q', 5, 10000), downLabel: 'Fewer contracts', upLabel: 'More contracts' }],
      sums, explain, closed: !open, goLabel: open ? `${t.act === 'buy' ? 'Buy' : 'Sell'} ${S}` : 'Market settled', goStyle: !open ? 'background: #e9efea; color: #4d6155' : t.side === 'yes' ? 'background: #17603a; color: #ffffff' : 'background: #ffc629; color: #10231a',
      submit: (e) => { e.preventDefault(); if (open) { if (ok) this.place(m, t.act, t.side, p, q, mkt); else { this.bad = true; this.msg = 'Check the price and number of contracts.'; } } this.draw(); },
      msg: this.msg, msgColor: this.bad ? '#a32a12' : '#17603a',
      spread: open ? `Best YES bid ${bb}, best ask ${ba}, gap ${ba - bb}.` : 'The book is empty because this market is settled.', ladder: A.map((l, i) => row(l, '#ffc629', i, A.length)).concat(B.map((l, i) => row(l, '#17603a', i, B.length))),
      trades: m.trades.map((x) => ({ ...x, w: x.by === 'You' ? 700 : 400 })), positions, orders, hasPos: positions.length > 0, noPos: !positions.length, hasOrd: orders.length > 0, noOrd: !orders.length, open,
      endTitle: open ? 'Try the final whistle' : `The ${m.home} ${res ? 'won' : "didn't win"}`, endText: open ? 'End this game to see who gets paid. Winning contracts pay 100 each, losing ones pay nothing, and waiting orders are cancelled.' : m.paid ? `You were paid ${this.fmt(m.paid)} points. ${m.lost ? `${m.lost} contracts on the other side paid nothing.` : ''}` : m.lost ? `Your ${m.lost} contracts paid nothing.` : 'You held no contracts in this game, so nothing was paid.',
      endYes: () => this.end(m, 'yes'), endNo: () => this.end(m, 'no'), endYesLabel: `${m.home} win`, endNoLabel: `${m.home} don't win`,
    };
  }
}

// Rendering: build the screen from the template, then patch the live page to
// match, so focus and typed text survive each price update.

const lookup = (path, scope) => path.trim().split('.').reduce((v, k) => (v == null ? v : v[k]), scope);
const fillIn = (text, scope) => text.replace(/{{(.*?)}}/g, (_, path) => lookup(path, scope) ?? '');

function build(node, scope) {
  if (node.nodeType === Node.TEXT_NODE) return [document.createTextNode(fillIn(node.data, scope))];
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const loop = node.getAttribute('data-for');
  if (loop) {
    const [name, list] = loop.split(' in ');
    return lookup(list, scope).map((item) => buildElement(node, { ...scope, [name]: item }));
  }
  const cond = node.getAttribute('data-if');
  return cond && !lookup(cond, scope) ? [] : [buildElement(node, scope)];
}

function buildElement(node, scope) {
  const el = node.cloneNode(false);
  el.handlers = {};
  for (const { name, value } of [...node.attributes]) {
    const event = /^data-(click|input|change|submit)$/.exec(name);
    if (event) el.handlers[event[1]] = lookup(value, scope);
    if (event || name === 'data-for' || name === 'data-if') el.removeAttribute(name);
    else if (name === 'checked' || name === 'disabled') el.toggleAttribute(name, !!lookup(value.slice(2, -2), scope));
    else if (value.includes('{{')) el.setAttribute(name, fillIn(value, scope));
  }
  for (const child of node.childNodes) el.append(...build(child, scope));
  return el;
}

function patch(parent, next) {
  const old = [...parent.childNodes];
  next.forEach((n, i) => {
    const o = old[i];
    if (!o) parent.append(n);
    else if (o.nodeName !== n.nodeName) o.replaceWith(n);
    else if (n.nodeType === Node.TEXT_NODE) { if (o.data !== n.data) o.data = n.data; }
    else {
      for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
      for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
      if (o.nodeName === 'INPUT') {
        if (o.type === 'radio') o.checked = n.hasAttribute('checked');
        else if (o.value !== n.getAttribute('value')) o.value = n.getAttribute('value');
      }
      o.handlers = n.handlers;
      patch(o, [...n.childNodes]);
    }
  });
  old.slice(next.length).forEach((o) => o.remove());
}

const app = document.getElementById('app');
const screen = document.getElementById('screen').content;
for (const type of ['click', 'input', 'change', 'submit']) {
  app.addEventListener(type, (e) => {
    for (let el = e.target; el && el !== app; el = el.parentNode) {
      if (el.handlers && el.handlers[type]) { el.handlers[type](e); return; }
    }
  });
}
new Mockup((values) => patch(app, [...screen.childNodes].flatMap((n) => build(n, values)))).start();
