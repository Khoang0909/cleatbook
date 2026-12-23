// A simulated market for the demo site, with made-up traders.
//
// This is NOT the matching engine. The real one is the C++ code in include/
// and src/. When a server exists, replace this class with one that has the same
// methods and talks to it; nothing in app.js needs to know the difference.
//
// Every book is priced in YES, from 1 to 99. Buying NO at n is an ask at 100 - n.

import { SLATE } from './teams.js';

export const START = 10000;
export const MAX_QTY = 10000;
const HISTORY = 48;
const TRADES = 10;
const ENOUGH = 500; // the crowd offers at least this many at its best price

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const other = (side) => (side === 'yes' ? 'no' : 'yes');
/** Converts between a price on one side and the YES price. Its own inverse. */
export const toYes = (side, price) => (side === 'yes' ? price : 100 - price);
const isBid = (act, side) => (act === 'buy') === (side === 'yes');

export class Market {
  constructor() { this.reset(); }

  reset() {
    this.seed = 20261227;
    this.nextId = 0;
    this.available = START;
    this.reserved = 0;
    this.results = [];
    this.notice = '';
    this.games = SLATE.map((g) => this.#open(g));

    // Start mid-week with a couple of bets on, so no page is empty.
    this.#grant(this.games[0], 'yes', 40, 57);
    this.#grant(this.games[1], 'no', 30, 45);
    this.place(this.games[0], { act: 'buy', side: 'yes', type: 'limit', price: 58, qty: 25 });
  }

  game(id) { return this.games.find((g) => g.id === id); }

  // ---- Reading the market ----

  bestBid(g) { return g.bids.length ? Math.max(...g.bids.map((o) => o.p)) : null; }
  bestAsk(g) { return g.asks.length ? Math.min(...g.asks.map((o) => o.p)) : null; }

  /** The best price available now for an action, on that side's own scale. */
  quote(g, act, side) {
    const p = isBid(act, side) ? this.bestAsk(g) : this.bestBid(g);
    return p === null ? null : toYes(side, p);
  }

  /** The best price another player offers for a holding. Your own orders don't count. */
  #resale(g, side) {
    const best = this.#queue(g, side === 'no').find((o) => !o.mine);
    return best ? toYes(side, best.p) : null;
  }

  /** Total size at each price, best first. */
  depth(g, which) {
    const levels = new Map();
    for (const o of g[which]) {
      const l = levels.get(o.p) ?? { p: o.p, q: 0, mine: 0 };
      l.q += o.q;
      if (o.mine) l.mine += o.q;
      levels.set(o.p, l);
    }
    return [...levels.values()].sort((a, b) => (which === 'bids' ? b.p - a.p : a.p - b.p));
  }

  /** What an order would do if it were placed now. Changes nothing. */
  preview(g, { act, side, type, price, qty }) {
    const bid = isBid(act, side);
    const limit = type === 'market' ? (bid ? 99 : 1) : toYes(side, price);
    let left = qty;
    let points = 0;
    for (const o of this.#queue(g, bid)) {
      if (!left || o.mine || (bid ? o.p > limit : o.p < limit)) break;
      const k = Math.min(left, o.q);
      left -= k;
      points += k * toYes(side, o.p);
    }
    return { now: qty - left, left, points };
  }

  /** Contracts held on a side that are not already promised to a sell order. */
  sellable(g, side) {
    const promised = [...g.bids, ...g.asks]
      .filter((o) => o.mine?.act === 'sell' && o.mine.side === side)
      .reduce((n, o) => n + o.q, 0);
    return g.held[side].n - promised;
  }

  positions() {
    return this.games.flatMap((g) => ['yes', 'no'].filter((s) => g.held[s].n).map((side) => {
      const { n, cost } = g.held[side];
      const each = this.#resale(g, side) ?? cost / n;
      return { game: g, side, n, cost, paid: cost / n, each, worth: Math.round(each * n) };
    }));
  }

  orders() {
    return this.games.flatMap((g) => [...g.bids, ...g.asks].filter((o) => o.mine)
      .map((o) => ({ game: g, id: o.id, left: o.q, ...o.mine })));
  }

  /** Points in hand, points reserved, and what the open bets would sell for. */
  netWorth() {
    return Math.round(this.available + this.reserved + this.positions().reduce((n, p) => n + p.worth, 0));
  }

  // ---- Trading ----

  /** Returns { ok, text }, where text says what happened in plain words. */
  place(g, { act, side, type, price, qty }) {
    const fail = (text) => ({ ok: false, text });
    const name = side === 'yes' ? 'Yes' : 'No';
    if (g.result) return fail('This game is over. Pick another one.');
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return fail('Enter between 1 and 10,000 contracts.');
    const market = type === 'market';
    if (!market && (!Number.isInteger(price) || price < 1 || price > 99)) return fail('Enter a price from 1 to 99.');

    const bid = isBid(act, side);
    const limit = market ? (act === 'buy' ? 99 : 1) : price;

    if (act === 'buy') {
      // What fills now costs the seller's price, which can be below your limit.
      const now = this.preview(g, { act, side, type, price, qty });
      const need = now.points + (market ? 0 : limit * now.left);
      if (need > this.available) {
        return fail(`That costs ${need.toLocaleString('en-US')} points and you have ${Math.round(this.available).toLocaleString('en-US')}. Lower the price or buy fewer.`);
      }
      this.#reserve(limit * qty);
    } else {
      const free = this.sellable(g, side);
      if (qty > free) {
        return fail(free > 0 ? `You can sell up to ${free} ${name} here.`
          : `You have no ${name} to sell. To bet the other way, buy ${side === 'yes' ? 'No' : 'Yes'}.`);
      }
    }

    const mine = { act, side, price: limit, total: qty };
    const { left, fills, metSelf } = this.#match(g, bid, toYes(side, limit), qty, true);
    for (const f of fills) this.#settleFill(g, mine, f.p, f.q);

    const done = qty - left;
    const said = [];
    if (done) said.push(`${act === 'buy' ? 'Bought' : 'Sold'} ${left ? `${done} of ${qty}` : done} ${name}.`);
    if (left && !market && !metSelf) {
      g[bid ? 'bids' : 'asks'].push({ id: ++this.nextId, p: toYes(side, limit), q: left, mine });
      said.push(`${left} waiting at ${limit}. ${act === 'buy' ? 'They only count as a bet' : 'They are sold'} once someone trades with you.`);
    } else if (left) {
      if (act === 'buy') this.#reserve(-limit * left);
      said.push(metSelf ? `${left} cancelled, because you can't trade with your own order.`
        : `${left} cancelled, because nobody was left to trade with.`);
    }
    const pairs = this.#cashPairs(g);
    if (pairs) said.push(`You held the other side too, so ${pairs} Yes and No ${pairs === 1 ? 'pair' : 'pairs'} cashed in at 100 each.`);
    this.#stock(g);
    return { ok: true, text: said.join(' ') };
  }

  cancel(g, id) {
    for (const side of ['bids', 'asks']) {
      const i = g[side].findIndex((o) => o.id === id && o.mine);
      if (i < 0) continue;
      const [o] = g[side].splice(i, 1);
      if (o.mine.act === 'buy') this.#reserve(-o.mine.price * o.q);
      this.#cashPairs(g);
      return true;
    }
    return false;
  }

  /** Ends a game and pays it out: 100 for each winning contract. */
  settle(g, result) {
    const waiting = [...g.bids, ...g.asks].filter((o) => o.mine);
    const unfilled = waiting.filter((o) => o.mine.act === 'buy');
    const count = (list, points) => list.reduce((n, o) => n + o.q * points(o), 0);
    for (const o of waiting) this.cancel(g, o.id);
    const won = g.held[result].n;
    const lost = g.held[other(result)].n;
    const paid = 100 * won;
    this.available += paid;
    // Profit covers the whole game, with what was sold or cashed in before the end.
    const { spent, early, bought } = g.tab;
    const receipt = {
      game: g, result, won, lost, paid, spent, early, bought, profit: early + paid - spent,
      unfilled: count(unfilled, () => 1), returned: count(unfilled, (o) => o.mine.price),
    };
    if (spent) this.results.unshift(receipt);
    Object.assign(g, { result, receipt, last: result === 'yes' ? 100 : 0, bids: [], asks: [] });
    g.held = { yes: { n: 0, cost: 0 }, no: { n: 0, cost: 0 } };
  }

  // ---- The made-up crowd ----

  /** One step of simulated trading in a game. */
  tick(g) {
    if (g.result) return;
    g.mood = clamp(g.mood + (this.#rand() - 0.5) * 1.1 + (g.fair - g.mood) * 0.02, 6, 94);
    const roll = this.#rand();
    if (roll < 0.4) {
      const mid = (this.bestBid(g) + this.bestAsk(g)) / 2;
      const bid = this.#rand() < 0.5 + (g.mood - mid) * 0.2;
      this.#match(g, bid, bid ? 99 : 1, 40 + Math.floor(this.#rand() * 450), false);
    } else if (roll < 0.75) {
      this.#crowdOrder(g, true);
      this.#crowdOrder(g, false);
    }
    for (const book of [g.bids, g.asks]) {
      const crowd = book.filter((o) => !o.mine);
      if (crowd.length > 24 || (crowd.length > 14 && roll > 0.75)) {
        book.splice(book.indexOf(crowd[Math.floor(this.#rand() * crowd.length)]), 1);
      }
    }
    this.#stock(g);
  }

  #rand() {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }

  #open(info) {
    const g = {
      ...info, mood: info.fair, last: info.fair, bids: [], asks: [], trades: [], history: [],
      held: { yes: { n: 0, cost: 0 }, no: { n: 0, cost: 0 } }, volume: 0, result: null, receipt: null,
      tab: { spent: 0, early: 0, bought: 0 }, // points paid and got back before the end, contracts bought
      sample: null,
    };
    for (let i = 0, p = g.fair; i < HISTORY; i++) {
      g.history.push(p); // newest first
      p = clamp(p + Math.round((this.#rand() - 0.5) * 5), 4, 96);
    }
    for (let i = 0; i < 26; i++) { this.#crowdOrder(g, true); this.#crowdOrder(g, false); }
    this.#stock(g);
    for (let i = 0; i < TRADES; i++) {
      g.trades.push({ p: g.history[i], q: 30 + Math.floor(this.#rand() * 460), by: this.#rand() < 0.5 ? 'Yes' : 'No' });
    }
    g.volume = 9000 + Math.floor(this.#rand() * 42000);
    return g;
  }

  #grant(g, side, n, price) {
    g.held[side] = { n, cost: n * price };
    g.tab.spent += n * price;
    g.sample = { side, n, price };
    this.available -= n * price;
  }

  #crowdOrder(g, bid) {
    const away = 1 + Math.floor(this.#rand() ** 1.4 * 10);
    const p = clamp(Math.round(g.mood) + (bid ? -away : away), 1, 99);
    const facing = bid ? this.bestAsk(g) : this.bestBid(g);
    if (facing !== null && (bid ? p >= facing : p <= facing)) return;
    g[bid ? 'bids' : 'asks'].push({ id: ++this.nextId, p, q: ENOUGH + Math.floor(this.#rand() * 700) });
  }

  /**
   * Keeps at least seven price levels on each side, with ENOUGH at the crowd's
   * best price. When less is left there, the crowd takes it back, so the price moves on.
   */
  #stock(g) {
    for (const bid of [true, false]) {
      const book = bid ? 'bids' : 'asks';
      for (;;) {
        const thin = this.depth(g, book).find((l) => l.q > l.mine);
        if (!thin || thin.q - thin.mine >= ENOUGH) break;
        g[book] = g[book].filter((o) => o.mine || o.p !== thin.p);
      }
      for (let i = 0; i < 40 && this.depth(g, book).length < 7; i++) this.#crowdOrder(g, bid);
    }
  }

  /** The orders an incoming one would meet: best price first, then oldest. */
  #queue(g, bid) {
    return [...(bid ? g.asks : g.bids)].sort((a, b) => (bid ? a.p - b.p : b.p - a.p) || a.id - b.id);
  }

  #match(g, bid, limit, qty, byMe) {
    const book = bid ? 'asks' : 'bids';
    const fills = [];
    let left = qty;
    let metSelf = false;
    for (const o of this.#queue(g, bid)) {
      if (!left || (bid ? o.p > limit : o.p < limit)) break;
      if (byMe && o.mine) { metSelf = true; break; }
      const k = Math.min(left, o.q);
      left -= k;
      o.q -= k;
      fills.push({ p: o.p, q: k });
      g.last = o.p;
      g.volume += k;
      g.history.unshift(o.p);
      g.trades.unshift({ p: o.p, q: k, by: byMe ? 'You' : bid ? 'Yes' : 'No' });
      if (!o.q) g[book] = g[book].filter((x) => x !== o);
      if (o.mine) {
        this.#settleFill(g, o.mine, o.p, k);
        this.#cashPairs(g);
        this.notice = `Your waiting order traded: ${k} ${o.mine.side === 'yes' ? 'Yes' : 'No'} on the ${g.home.name} at ${toYes(o.mine.side, o.p)}.`;
      }
    }
    g.history.length = Math.min(g.history.length, HISTORY);
    g.trades.length = Math.min(g.trades.length, TRADES);
    return { left, fills, metSelf };
  }

  #reserve(points) {
    this.available -= points;
    this.reserved += points;
  }

  /** Moves points and contracts for one of my fills at a YES price. */
  #settleFill(g, { act, side, price }, yesPrice, k) {
    const unit = toYes(side, yesPrice);
    const h = g.held[side];
    if (act === 'buy') {
      this.reserved -= price * k;
      this.available += (price - unit) * k;
      h.n += k;
      h.cost += unit * k;
      g.tab.spent += unit * k;
      g.tab.bought += k;
    } else {
      h.cost -= (h.cost * k) / h.n;
      h.n -= k;
      g.tab.early += unit * k;
      this.available += unit * k;
    }
  }

  /** One Yes and one No always pay 100 together, so cash them in at once. */
  #cashPairs(g) {
    const pairs = Math.min(this.sellable(g, 'yes'), this.sellable(g, 'no'));
    if (pairs <= 0) return 0;
    for (const side of ['yes', other('yes')]) {
      const h = g.held[side];
      h.cost -= (h.cost * pairs) / h.n;
      h.n -= pairs;
    }
    g.tab.early += 100 * pairs;
    this.available += 100 * pairs;
    return pairs;
  }
}
