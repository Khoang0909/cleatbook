import { Market, START, toYes } from './market.js';
import { PLAYERS } from './teams.js';

const market = new Market();
const main = document.getElementById('main');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const fmt = (n) => Math.round(n).toLocaleString('en-US').replace('-', '−');
const signed = (n) => (Math.round(n) > 0 ? '+' : '') + fmt(n);
const word = (side) => (side === 'yes' ? 'Yes' : 'No');
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const $ = (sel, root = main) => root.querySelector(sel);

/** Sets text or attributes only when they change, so nothing flickers. */
const put = (el, text) => { if (el && el.textContent !== String(text)) el.textContent = text; };
const html = (el, markup) => { if (el && el.dataset.was !== markup) { el.dataset.was = markup; el.innerHTML = markup; } };

// ---- The split: two team colors that meet at the price ----

/** A team's name is set wider the likelier it is to win. */
const stretch = (chance) => clamp(50 + (chance - 15) * 1.35, 50, 150).toFixed(0);
const colors = (g) => `--home:${g.home.color};--home-ink:${g.home.ink};--away:${g.away.color};--away-ink:${g.away.ink}`;

const sides = (g) => `
  <span class="half left"><b class="team" data-t="home">${g.home.name}</b><i class="price num" data-t="yes"></i></span>
  <span class="half right"><b class="team" data-t="away">${g.away.name}</b><i class="price num" data-t="no"></i></span>
  <span class="note low-left" data-t="left"></span><span class="note low-right" data-t="right"></span>`;

/** The same words twice, once in each kit. The top copy is cut at the price. */
const split = (g) => `
  <span class="kit home" aria-hidden="true">${sides(g)}</span>
  <span class="kit away" aria-hidden="true">${sides(g)}</span>`;

/** Writes into both copies of a label. */
const both = (root, name, text) => root.querySelectorAll(`[data-t=${name}]`).forEach((el) => put(el, text));

function paintSplit(root, g) {
  root.style.setProperty('--p', g.last);
  root.style.setProperty('--wh', stretch(g.last));
  root.style.setProperty('--wa', stretch(100 - g.last));
  both(root, 'yes', g.last);
  both(root, 'no', 100 - g.last);
}

const outcome = (g) => (g.result === 'yes' ? `Final. The ${g.home.name} won` : `Final. The ${g.home.name} didn't win`);

// ---- Pages. Each returns a paint function, called on every price change ----

function gamesPage() {
  document.title = 'Cleatbook';
  main.innerHTML = `
    <div class="intro">
      <h1>Pick a side of the line</h1>
      <p>Each game is split at its price. Buy a side for what it shows: right pays 100 points, wrong pays nothing.</p>
    </div>
    <div class="slate">${market.games.map((g) => `
      <a class="band split" href="#${g.id}" data-game="${g.id}" style="${colors(g)}">
        ${split(g)}
      </a>`).join('')}
    </div>`;
  const bands = [...main.querySelectorAll('.band')];
  return () => bands.forEach((el, i) => {
    const g = market.games[i];
    paintSplit(el, g);
    // Each holding sits on the side it backs, and the start time takes the free side.
    const backing = (s) => g.held[s].n && `You hold ${g.held[s].n} on ${(s === 'yes' ? g.home : g.away).name}`;
    const [home, away] = [backing('yes'), backing('no')];
    both(el, 'left', g.result ? outcome(g) : home || g.when);
    both(el, 'right', away || (home && !g.result ? g.when : ''));
    const held = [home, away].filter(Boolean).join('. ');
    el.setAttribute('aria-label', g.result ? `${g.home.name} against ${g.away.name}. ${outcome(g)}.`
      : `${g.home.name} against ${g.away.name}, ${g.when}. ${g.home.name} to win trades at ${g.last}.${held ? ` ${held}.` : ''}`);
  });
}

function gamePage(g) {
  document.title = `${g.home.name} against ${g.away.name} | Cleatbook`;
  const best = market.quote(g, 'buy', 'yes');
  const t = { act: 'buy', side: 'yes', type: 'limit', price: best ?? g.last, qty: 20, said: null, follow: true };
  const LEVELS = 5;
  const levelRow = (which, i) => `<tr data-row="${which}-${i}">
    <td><button type="button" class="px yes num" data-pick="yes"></button></td>
    <td><button type="button" class="px no num" data-pick="no"></button></td>
    <td class="num" data-q></td>
    <td class="size"><span class="bar ${which}"></span><span class="yours" data-y></span></td></tr>`;

  main.innerHTML = `
  <div class="game" style="${colors(g)}">
    <div class="game-head">
      <h1>Will the ${g.home.name} beat the ${g.away.name}?</h1>
      <p data-when></p>
    </div>
    <div class="play">
      <div class="field-wrap">
        <div class="field split">
          ${split(g)}
          <div class="mine-line" data-line><span class="grip num" data-grip></span></div>
          <input class="drag" type="range" min="1" max="99" step="1" id="drag" aria-label="Your price for ${g.home.name} to win, from 1 to 99">
        </div>
        <div class="depth" role="img" data-depth></div>
        <div class="axis num" aria-hidden="true">${[10, 25, 50, 75, 90].map((n) => `<span style="left:${n}%">${n}</span>`).join('')}</div>
        <p class="axis-note">Orders waiting at each price. Taller means more contracts.</p>
      </div>
      <form class="ticket" aria-label="Order ticket" novalidate>
        <div class="seg" role="group" aria-label="Buy or sell">
          <button type="button" data-act="buy">Buy</button><button type="button" data-act="sell">Sell</button>
        </div>
        <div class="pick" role="group" aria-label="Side">
          <button type="button" class="yes" data-side="yes"><span><b>Yes</b> ${g.home.name} win</span><strong class="num" data-px="yes"></strong></button>
          <button type="button" class="no" data-side="no"><span><b>No</b> ${g.away.name} win or tie</span><strong class="num" data-px="no"></strong></button>
        </div>
        <div class="seg small" role="group" aria-label="Order type">
          <button type="button" data-type="limit">Name my price</button><button type="button" data-type="market">Best price now</button>
        </div>
        <div class="fields">
          <div class="fieldset" data-pricebox><label for="price">Price each</label>
            <div class="stepper"><button type="button" data-step="price:-1" aria-label="Lower price">−</button><input id="price" class="num" inputmode="numeric" autocomplete="off"><button type="button" data-step="price:1" aria-label="Raise price">+</button></div></div>
          <div class="fieldset"><label for="qty">Contracts</label>
            <div class="stepper"><button type="button" data-step="qty:-5" aria-label="Fewer contracts">−</button><input id="qty" class="num" inputmode="numeric" autocomplete="off"><button type="button" data-step="qty:5" aria-label="More contracts">+</button></div></div>
        </div>
        <dl class="sums" data-sums></dl>
        <p class="plain" data-plain></p>
        <button class="go" data-go></button>
        <p class="said" role="status" data-said></p>
      </form>
    </div>
    <div class="below">
      <section class="book"><h2>Order book</h2><p class="sub" data-spread></p>
        <table><thead><tr><th scope="col">Yes</th><th scope="col">No</th><th scope="col">Contracts</th><th scope="col">Size</th></tr></thead>
        <tbody>${[...Array(LEVELS)].map((_, i) => levelRow('asks', LEVELS - 1 - i)).join('')}</tbody>
        <tbody class="bids">${[...Array(LEVELS)].map((_, i) => levelRow('bids', i)).join('')}</tbody></table>
      </section>
      <section><h2>Latest trades</h2><p class="sub" data-volume></p>
        <table><thead><tr><th scope="col">Yes price</th><th scope="col">Contracts</th><th scope="col">Bought</th></tr></thead><tbody data-trades></tbody></table>
      </section>
      <section class="yours-here"><h2>Your bets on this game</h2><div data-mine></div>
        <div class="whistle" data-whistle></div>
      </section>
    </div>
  </div>`;

  const field = $('.field');
  const drag = $('#drag');
  const price = $('#price');
  const qty = $('#qty');
  const say = (r) => { t.said = r; };
  // Until you name a price, the ticket keeps up with the best one. Otherwise it
  // goes stale as prices move, and an order meant to fill now would wait instead.
  const requote = () => { t.price = market.quote(g, t.act, t.side) ?? t.price; t.follow = true; };

  main.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.act) { t.act = d.act; say(null); requote(); }
    else if (d.side) { t.side = d.side; say(null); requote(); }
    else if (d.type) { t.type = d.type; say(null); }
    else if (d.step) {
      const [k, by] = d.step.split(':');
      t[k] = clamp((t[k] || 0) + Number(by), 1, k === 'price' ? 99 : 10000);
      if (k === 'price') t.follow = false;
      say(null);
    } else if (d.pick) {
      Object.assign(t, { act: 'buy', side: d.pick, type: 'limit', price: Number(b.textContent), follow: false });
      say(null);
    } else if (d.cancel) { market.cancel(g, Number(d.cancel)); say({ ok: true, text: 'Order cancelled.' }); }
    else if (d.end) { market.settle(g, d.end); say(null); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); }
    else return;
    paintAll();
  };
  $('form').onsubmit = (e) => { e.preventDefault(); say(market.place(g, t)); paintAll(); };
  const typed = (el, k) => { el.oninput = () => { t[k] = parseInt(el.value.replace(/\D/g, '').slice(0, k === 'price' ? 2 : 5), 10); if (k === 'price') t.follow = false; say(null); paint(); }; };
  typed(price, 'price');
  typed(qty, 'qty');
  for (const el of [price, qty]) el.onblur = () => { el.value = Number.isFinite(t[el.id]) ? t[el.id] : ''; };
  drag.oninput = () => { t.type = 'limit'; t.follow = false; t.price = toYes(t.side, Number(drag.value)); say(null); paint(); };

  function paint() {
    const open = !g.result;
    const limit = t.type === 'limit';
    if (open && t.follow) requote();
    paintSplit(field, g);
    field.style.setProperty('--trail', trail(g));
    both(field, 'left', open ? 'When trading opened' : '');
    put($('[data-when]'), open ? `${g.when}. Trading stops when the game starts.` : `${outcome(g)}.`);

    // Your line
    const line = Number.isFinite(t.price) ? clamp(toYes(t.side, t.price), 1, 99) : g.last;
    field.style.setProperty('--mine', line);
    field.classList.toggle('no-line', !open || !limit);
    if (document.activeElement !== drag || Number(drag.value) !== line) drag.value = line;
    drag.disabled = !open || !limit;
    drag.setAttribute('aria-valuetext', `${line}, which is ${word(t.side)} at ${toYes(t.side, line)}`);
    put($('[data-grip]'), `You ${toYes(t.side, line)}`);

    // Ticket
    const on = (sel, key, val) => main.querySelectorAll(sel).forEach((b) => { b.setAttribute('aria-pressed', b.dataset[key] === val); b.disabled = !open; });
    on('[data-act]', 'act', t.act);
    on('[data-side]', 'side', t.side);
    on('[data-type]', 'type', t.type);
    put($('[data-px=yes]'), market.quote(g, t.act, 'yes') ?? '');
    put($('[data-px=no]'), market.quote(g, t.act, 'no') ?? '');
    const shown = limit ? t.price : market.quote(g, t.act, t.side);
    if (document.activeElement !== price) price.value = Number.isFinite(shown) ? shown : '';
    if (document.activeElement !== qty) qty.value = Number.isFinite(t.qty) ? t.qty : '';
    price.disabled = !limit || !open;
    qty.disabled = !open;
    $('[data-pricebox]').querySelectorAll('button').forEach((b) => { b.disabled = price.disabled; });

    const valid = t.qty >= 1 && t.qty <= 10000 && (!limit || (t.price >= 1 && t.price <= 99));
    let sums = [];
    let plain = '';
    let part = ''; // the button's words when only some would trade right away
    let waits = false; // true when nothing would trade right away
    if (!open) {
      const { spent, profit } = g.receipt;
      const how = !spent ? 'You had no bet on it.' : profit > 0 ? `You made ${fmt(profit)} points.` : profit < 0 ? `You lost ${fmt(-profit)} points.` : 'You broke even.';
      plain = `This game is over. ${how} Pick another one from Games.`;
    }
    else if (!valid) plain = 'Enter a price from 1 to 99 and between 1 and 10,000 contracts.';
    else {
      const v = market.preview(g, t);
      // Only what trades now is a bet, so only that counts towards the payout.
      if (v.left) sums.push([t.act === 'buy' ? 'Buying now' : 'Selling now', `${fmt(v.now)} of ${fmt(t.qty)}`]);
      if (t.act === 'buy') {
        if (v.now) sums.push(['You pay', fmt(v.points)], ['If you’re right', fmt(100 * v.now)], ['Your profit', signed(100 * v.now - v.points)]);
        if (v.left && limit) sums.push([`Held for the ${fmt(v.left)} waiting`, fmt(v.left * t.price)]);
      } else sums.push(['You receive', fmt(v.points)], ['You can sell', fmt(market.sellable(g, t.side))]);
      const verb = t.act === 'buy' ? 'fill' : 'sell';
      waits = limit && !v.now;
      const best = market.quote(g, t.act, t.side);
      if (waits) plain = `Nobody ${t.act === 'buy' ? 'sells' : 'pays'} ${word(t.side)} at ${t.price} right now, so this order waits${t.act === 'buy' ? ' and isn’t a bet yet' : ''}.${best ? ` The best price is ${best}.` : ''}`;
      else if (!v.now) plain = 'Nobody is there to trade with right now.';
      else if (!v.left) plain = `All ${fmt(v.now)} ${verb} right away.`;
      else plain = `${fmt(v.now)} ${verb} right away and ${fmt(v.left)} ${limit ? (v.left === 1 ? 'waits' : 'wait') + ' in the book' : 'can’t be filled'}.${limit && t.act === 'buy' ? ' Those aren’t a bet until someone sells to you.' : ''}`;
      part = limit && v.now > 0 && v.left > 0 ? `${t.act === 'buy' ? 'Buy' : 'Sell'} ${fmt(v.now)} now, ${fmt(v.left)} wait` : '';
      const need = v.points + (limit ? v.left * t.price : 0);
      if (t.act === 'buy' && need > market.available) plain = `This needs ${fmt(need)} points and you have ${fmt(market.available)}. Lower the price or buy fewer.`;
    }
    html($('[data-sums]'), sums.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join(''));
    put($('[data-plain]'), plain);
    const go = $('[data-go]');
    put(go, open ? waits ? `${t.act === 'buy' ? `Offer ${t.price} for ${fmt(t.qty)}` : `Ask ${t.price} for ${fmt(t.qty)}`} ${word(t.side)}`
      : part || `${t.act === 'buy' ? 'Buy' : 'Sell'} ${valid ? fmt(t.qty) : ''} ${word(t.side)}`.replace('  ', ' ') : 'Game over');
    go.disabled = !open;
    go.className = `go ${t.side}`;
    const said = $('[data-said]');
    put(said, t.said?.text ?? '');
    said.classList.toggle('bad', t.said?.ok === false);

    // Book
    const bids = market.depth(g, 'bids');
    const asks = market.depth(g, 'asks');
    const most = Math.max(1, ...bids.map((l) => l.q), ...asks.map((l) => l.q));
    html($('[data-depth]'), [...bids.map((l) => ['bids', l]), ...asks.map((l) => ['asks', l])]
      .map(([c, l]) => `<i class="${c}${l.mine ? ' me' : ''}" style="left:${l.p}%;height:${(8 + 92 * l.q / most).toFixed(0)}%"></i>`).join(''));
    const [bb, ba] = [bids[0]?.p, asks[0]?.p];
    $('[data-depth]').setAttribute('aria-label', open ? `Orders waiting on each side. Best yes bid ${bb}, best yes offer ${ba}.` : 'No orders. This game is over.');
    put($('[data-spread]'), open ? `Buyers pay up to ${bb}, sellers want ${ba}. Tap a price to use it.` : 'Empty, because this game is over.');
    for (const [which, list] of [['asks', asks], ['bids', bids]]) {
      for (let i = 0; i < LEVELS; i++) {
        const row = $(`[data-row=${which}-${i}]`);
        const l = list[i];
        row.hidden = !l;
        if (!l) continue;
        const [yes, no] = row.querySelectorAll('button');
        put(yes, l.p); put(no, 100 - l.p);
        yes.setAttribute('aria-label', `Buy Yes at ${l.p}`); no.setAttribute('aria-label', `Buy No at ${100 - l.p}`);
        put($('[data-q]', row), fmt(l.q));
        put($('[data-y]', row), l.mine ? `${l.mine} yours` : '');
        $('.bar', row).style.width = `${(3 + 57 * l.q / most).toFixed(0)}%`;
      }
    }

    $('.book table').hidden = !open;
    put($('[data-volume]'), `${fmt(g.volume)} contracts traded so far.`);
    html($('[data-trades]'), g.trades.map((x) => `<tr${x.by === 'You' ? ' class="you"' : ''}><td class="num">${x.p}</td><td class="num">${x.q}</td><td>${x.by}</td></tr>`).join(''));

    const held = market.positions().filter((p) => p.game === g);
    const waiting = market.orders().filter((o) => o.game === g);
    const asked = waiting.reduce((n, o) => n + (o.act === 'buy' ? o.left : 0), 0);
    html($('[data-mine]'), held.map((p) => `<div class="stub ${p.side}"><strong>${p.n} ${word(p.side)}</strong><span>Cost ${fmt(p.cost)}, now worth ${fmt(p.worth)}</span><b class="num">${signed(p.worth - p.cost)}</b></div>`).join('')
      + waiting.map((o) => `<div class="stub wait"><strong>${o.act === 'buy' ? 'Buy' : 'Sell'} ${o.left} ${word(o.side)} at ${o.price}</strong><span>${o.total > o.left ? `${fmt(o.total - o.left)} of ${fmt(o.total)} ${o.act === 'buy' ? 'bought' : 'sold'}. ` : ''}${o.act === 'buy' ? 'Waiting, not a bet yet' : 'Waiting for a buyer'}</span><button type="button" class="line-btn" data-cancel="${o.id}">Cancel</button></div>`).join('')
      || (open ? '<p class="empty">Nothing yet. Pick Yes or No in the ticket to take a side.</p>' : receipt(g)));
    html($('[data-whistle]'), open ? `<h3>Try the ending</h3><p>Blow the whistle to see who gets paid. Only this demo lets you do that.${asked ? ` <strong>${fmt(asked)} you ordered ${asked === 1 ? 'is' : 'are'} still waiting and won’t count.</strong>` : held.length ? '' : ' <strong>You have no bet on this game yet.</strong>'}</p>
      <div class="ends"><button type="button" class="line-btn" data-end="yes">${g.home.name} win</button><button type="button" class="line-btn" data-end="no">${g.away.name} win</button></div>` : '');
  }
  return paint;
}

/** How a finished game was paid out, line by line, so the profit can be checked. */
function receipt(g) {
  const r = g.receipt;
  const lines = r.spent ? [['You paid for contracts', `−${fmt(r.spent)}`]] : [];
  if (r.early) lines.push(['Sold or cashed in early', signed(r.early)]);
  if (r.won) lines.push([`${fmt(r.won)} right, at 100 each`, signed(r.paid)]);
  if (r.lost) lines.push([`${fmt(r.lost)} wrong, at 0 each`, '0']);
  if (r.spent) lines.push(['Your profit', signed(r.profit)]);
  const notes = [];
  if (!r.spent) notes.push('You had no bet on this game.');
  if (r.unfilled) notes.push(`${r.bought ? `${fmt(r.bought)} of the ${fmt(r.bought + r.unfilled)} you ordered ${r.bought === 1 ? 'was' : 'were'} bought. The other ${fmt(r.unfilled)}` : `The ${fmt(r.unfilled)} you ordered`} never found a seller, so ${r.unfilled === 1 ? 'it wasn’t a bet' : 'they weren’t bets'}. The ${fmt(r.returned)} points held for ${r.unfilled === 1 ? 'it' : 'them'} came back.`);
  if (g.sample) notes.push(`This includes the ${g.sample.n} ${word(g.sample.side)} at ${g.sample.price} that the demo starts you with.`);
  return `${lines.length ? `<dl class="sums">${lines.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join('')}</dl>` : ''}
    ${notes.map((n) => `<p class="empty">${n}</p>`).join('')}`;
}

/** The split's lower half: the seam steps back through past prices. */
function trail(g) {
  const top = 56;
  const h = g.result ? g.history.map(() => g.last) : g.history;
  const step = (100 - top) / h.length;
  const pts = [[g.last, 0], [g.last, top]];
  h.forEach((p, i) => pts.push([p, top + i * step], [p, top + (i + 1) * step]));
  return `polygon(${pts.map(([x, y]) => `${x}% ${y.toFixed(2)}%`).join(',')},100% 100%,100% 0%)`;
}

function betsPage() {
  document.title = 'Your bets | Cleatbook';
  main.innerHTML = `<div class="page">
    <h1>Your bets</h1>
    <dl class="tally"><div><dt>Worth now</dt><dd class="num" data-worth></dd></div><div><dt>Profit this week</dt><dd class="num" data-profit></dd></div><div><dt>To spend</dt><dd class="num" data-avail></dd></div><div><dt>Held for waiting orders</dt><dd class="num" data-held></dd></div></dl>
    <section><h2>Open bets</h2><p class="sub">Each bar splits at the latest price. The upright mark is what you paid.</p><div data-open></div></section>
    <section><h2>Waiting orders</h2><div data-wait></div></section>
    <section><h2>Settled</h2><div data-done></div></section></div>`;
  main.onclick = (e) => {
    const b = e.target.closest('[data-cancel]');
    if (b) { market.cancel(market.game(b.dataset.game), Number(b.dataset.cancel)); paintAll(); }
  };
  return () => {
    const worth = market.netWorth();
    put($('[data-worth]'), fmt(worth));
    put($('[data-profit]'), signed(worth - START));
    put($('[data-avail]'), fmt(market.available));
    put($('[data-held]'), fmt(market.reserved));
    html($('[data-open]'), market.positions().map((p) => {
      const mark = p.side === 'yes' ? p.paid : 100 - p.paid;
      return `<a class="holding" href="#${p.game.id}" style="${colors(p.game)};--p:${p.game.last};--paid:${mark}">
        <span class="h-name"><strong>${p.n} ${word(p.side)}</strong> ${p.side === 'yes' ? `${p.game.home.name} beat the ${p.game.away.name}` : `${p.game.home.name} don’t beat the ${p.game.away.name}`}</span>
        <span class="h-bar" aria-hidden="true"><i></i></span>
        <span class="h-nums"><span>Cost <b class="num">${fmt(p.cost)}</b></span><span>Now worth <b class="num">${fmt(p.worth)}</b></span><span>If right <b class="num">${fmt(100 * p.n)}</b></span><b class="num gain">${signed(p.worth - p.cost)}</b></span></a>`;
    }).join('') || '<p class="empty">No open bets. <a href="#games">Pick a game</a> to make one.</p>');
    html($('[data-wait]'), market.orders().map((o) => `<div class="stub wait"><strong>${o.act === 'buy' ? 'Buy' : 'Sell'} ${o.left} ${word(o.side)} at ${o.price}</strong><span>${o.game.home.name} against ${o.game.away.name}</span><button type="button" class="line-btn" data-cancel="${o.id}" data-game="${o.game.id}">Cancel</button></div>`).join('')
      || '<p class="empty">Nothing waiting. An order that can’t trade right away shows up here.</p>');
    html($('[data-done]'), market.results.map((r) => `<div class="stub"><strong>${r.game.home.name} against ${r.game.away.name}</strong><span>${outcome(r.game)}. Cost ${fmt(r.spent)}, got back ${fmt(r.early + r.paid)}${r.unfilled ? `. ${fmt(r.bought)} of ${fmt(r.bought + r.unfilled)} ordered were bought` : ''}</span><b class="num">${signed(r.profit)}</b></div>`).join('')
      || '<p class="empty">Nothing settled yet. To see a payout, open a game and end it.</p>');
  };
}

function standingsPage() {
  document.title = 'Standings | Cleatbook';
  main.innerHTML = `<div class="page">
    <h1>This week’s standings</h1>
    <p class="lede">Everyone starts the week with ${fmt(START)} points. Biggest profit wins, then it all resets.</p>
    <ol class="table-of" data-list></ol>
    <p class="sub">The other players are made up for this demo. Your row is live.</p></div>`;
  return () => {
    const rows = [...PLAYERS.map(([name, profit]) => ({ name, profit })), { name: 'You', profit: market.netWorth() - START, you: true }]
      .sort((a, b) => b.profit - a.profit);
    const most = Math.max(...rows.map((r) => Math.abs(r.profit)));
    html($('[data-list]'), rows.map((r, i) => `<li class="${r.you ? 'you' : ''}"><span class="num rank">${i + 1}</span><span class="who">${r.name}</span>
      <span class="swing" aria-hidden="true"><i class="${r.profit < 0 ? 'down' : 'up'}" style="width:${(50 * Math.abs(r.profit) / most).toFixed(1)}%"></i></span><b class="num">${signed(r.profit)}</b></li>`).join(''));
  };
}

function howPage() {
  document.title = 'How it works | Cleatbook';
  main.innerHTML = `<div class="page how">
    <h1>A price is a chance</h1>
    <p class="lede">If people pay 62 for the Eagles, the crowd gives them about a 62% chance. Think that’s too low? Buy Yes. Too high? Buy No.</p>
    <div class="try split" style="--home:#004c54;--home-ink:#fff;--away:#c3cedb;--away-ink:#0a2352">
      <span class="kit home" aria-hidden="true"><span class="half left"><b class="team">Yes</b><i class="price num" data-y></i></span><span class="half right"><b class="team">No</b><i class="price num" data-o></i></span></span>
      <span class="kit away" aria-hidden="true"><span class="half left"><b class="team">Yes</b><i class="price num" data-y></i></span><span class="half right"><b class="team">No</b><i class="price num" data-o></i></span></span>
      <div class="mine-line"><span class="grip">Drag me</span></div>
      <input class="drag" type="range" min="1" max="99" value="62" id="try" aria-label="Yes price">
    </div>
    <div class="ends-if"><p><span>Buy 10 Yes for</span><b class="num" data-cost></b></p><p><span>Eagles win, you get</span><b class="num">1,000</b></p><p><span>They don’t, you get</span><b class="num">0</b></p></div>
    <p class="big">Yes and No always add up to 100, because exactly one of them will be right.</p>
    <div class="cols">
      <section><h2>Placing an order</h2>
        <p><strong>Name my price</strong> is a limit order. It trades at your price or better, and whatever is left waits in the book until someone takes it or you cancel.</p>
        <p><strong>Best price now</strong> is a market order. It takes what is on offer, and anything it can’t fill is cancelled.</p>
        <p>You trade with other players, never with Cleatbook. Orders at the same price fill in the order they arrived.</p></section>
      <section><h2>Getting out early</h2>
        <p>You don’t have to wait for the final whistle. Sell your contracts any time before kickoff at whatever someone will pay.</p>
        <p>Holding one Yes and one No on the same game is the same as holding 100 points, so each pair is cashed in for you.</p></section>
      <section><h2>The weekly season</h2>
        <p>Every week starts fresh with ${fmt(START)} points each. A bet still open at the reset finishes in the old week.</p>
        <p>Points have no cash value. You can’t buy them, cash them out or send them to anyone.</p></section>
    </div></div>`;
  const demo = $('#try');
  const show = () => {
    const p = Number(demo.value);
    const el = $('.try');
    for (const [k, v] of [['--p', p], ['--mine', p], ['--wh', stretch(p)], ['--wa', stretch(100 - p)]]) el.style.setProperty(k, v);
    main.querySelectorAll('[data-y]').forEach((n) => put(n, p));
    main.querySelectorAll('[data-o]').forEach((n) => put(n, 100 - p));
    put($('[data-cost]'), fmt(p * 10));
    demo.setAttribute('aria-valuetext', `Yes ${p}, No ${100 - p}`);
  };
  demo.oninput = show;
  show();
  return () => {};
}

// ---- Shell: routing, the clock and the header ----

const PAGES = { games: gamesPage, bets: betsPage, standings: standingsPage, how: howPage };
let paint = () => {};
let here = null;

function paintAll() {
  paint();
  put(document.getElementById('purse'), fmt(market.available));
}

function draw() {
  const id = location.hash.slice(1) || 'games';
  if (id === 'main') return;
  const g = market.game(id);
  const from = here;
  const swap = () => {
    main.onclick = null;
    paint = g ? gamePage(g) : (PAGES[id] ?? gamesPage)();
    here = id;
    paintAll();
    document.querySelectorAll('.top nav a').forEach((a) => {
      const on = a.hash.slice(1) === (g ? 'games' : PAGES[id] ? id : 'games');
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    scrollTo(0, 0);
    if (from) main.focus({ preventScroll: true });
  };
  // A band grows into its game's field, and shrinks back again.
  const name = (gameId) => { const el = main.querySelector('.field') ?? main.querySelector(`[data-game="${gameId}"]`); if (el) el.style.viewTransitionName = 'field'; };
  const game = g ? id : market.game(from ?? '') ? from : null;
  if (!document.startViewTransition || calm.matches || !from) { swap(); return; }
  if (game) name(game);
  document.startViewTransition(() => { swap(); if (game) name(game); }).finished.finally(() => {
    main.querySelectorAll('.band, .field').forEach((el) => { el.style.viewTransitionName = ''; });
  });
}

const liveButton = document.getElementById('live');
let live = !calm.matches;
const showLive = () => put(liveButton, live ? 'Pause prices' : 'Run prices');
liveButton.onclick = () => { live = !live; showLive(); };
calm.addEventListener('change', () => { live = !calm.matches; showLive(); });
document.getElementById('restart').onclick = () => { market.reset(); here = null; draw(); };

setInterval(() => {
  if (!live || document.hidden) return;
  for (const g of market.games) if (g.id === here || Math.random() < 0.3) market.tick(g);
  if (market.notice) { toast(market.notice); market.notice = ''; }
  paintAll();
}, 1300);

function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = Object.assign(document.createElement('p'), { className: 'toast', textContent: text });
  el.setAttribute('role', 'status');
  document.body.append(el);
  setTimeout(() => el.remove(), 5000);
}

addEventListener('hashchange', draw);
showLive();
draw();
