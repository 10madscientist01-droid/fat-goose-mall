// 游戏规则（不碰界面，方便单独测试）
(function (g) {
  const D = g.GD || require('./data.js');
  const W = 7, H = 8, N = W * H;
  const REGEN = 15000;            // 每 15 秒回 1 点体力
  const TEA_CD = 5 * 60000;       // 免费奶茶间隔
  const rnd = n => Math.floor(Math.random() * n);
  const pick = a => a[rnd(a.length)];
  const maxL = c => D.CHAINS[c].items.length;
  const bag = c => !!D.CHAINS[c] && !!D.CHAINS[c].gen;
  const MALL = s => D.MALLS[s.cur], multOf = c => (D.MALLS.find(m => m.chains.includes(c)) || { mult: 1 }).mult;
  // 每栋楼各自的东西；金币、等级、体力、图鉴是共用的。当前这栋直接放在存档最外层，其余收在 s.malls 里
  const OWN = ['b', 'store', 'slots', 'inbox', 'gl', 'ul', 'task', 'orders', 'mx', 'ml'];
  const code = it => it.c + it.l;
  const value = l => Math.round(2.4 * Math.pow(1.93, l - 1));
  const sellPrice = it => bag(it.c) ? Math.max(1, Math.round(value(it.l) * 0.3 * multOf(it.c))) : 1;
  const xpNeed = lv => Math.round(28 * Math.pow(lv, 1.45));

  let uid = 1;
  const item = (c, l) => ({ k: 'i', c, l, id: uid++ });

  // 一栋楼的初始棋盘：紧贴箱子开局，第一次合成就能震开一个箱子
  function newMall(m) {
    const a = D.MALLS[m].chains[0], b = Array(N).fill(null);
    const loot = [[a, 1], [a, 2], [a, 1], ['w', 1], [a, 2], ['c', 1], [a, 3], [a, 1], ['c', 1], [a, 2], ['w', 1], ['c', 2], [a, 3], [a, 2]];
    for (let i = 28; i < N; i++) {
      const row = Math.floor(i / W), [c, l] = loot[(i * 5) % loot.length];
      b[i] = { k: 'x', hp: row < 6 ? 1 : row === 6 ? 2 : 3, c, l, id: uid++ };
    }
    b[17] = { k: 'g', c: a, id: uid++ };
    b[23] = item(a, 1); b[25] = item(a, 1);
    return { b, store: [], slots: 4, inbox: [], gl: { [a]: 1 }, ul: { [a]: 1 }, task: 0, orders: [], mx: 0, ml: 1 };
  }
  function fresh(now) {
    const s = Object.assign({ v: 1, name: '', en: 100, enT: now, coin: 0, xp: 0, lv: 1, cur: 0, malls: {},
      seen: { d1: 1 }, tut: 0, teaT: 0, last: now, mute: false, n: { merge: 0, order: 0, box: 0 } }, newMall(0));
    s.orders = [{ g: 'student', need: ['d2'], coin: 12, xp: 8 }, { g: 'office', need: ['d3'], coin: 18, xp: 10 }, { g: 'granny', need: ['d2', 'd3'], coin: 26, xp: 14 }];
    return s;
  }

  // ---- 商业街 ----
  const taskOf = (s, m) => m === s.cur ? s.task : s.malls[m] ? s.malls[m].task : -1; // -1 是还没买下
  const full = (s, m) => taskOf(s, m) >= D.MALLS[m].floors.length * 4;
  const nextMall = s => { const m = D.MALLS.findIndex((_, i) => taskOf(s, i) < 0); return m > 0 ? { m, ready: full(s, m - 1), price: D.MALLS[m].price } : null; };
  function enter(s, m) {
    if (m === s.cur || !s.malls[m]) return m === s.cur;
    const keep = {}; for (const k of OWN) keep[k] = s[k];
    s.malls[s.cur] = keep; Object.assign(s, s.malls[m]); delete s.malls[m]; s.cur = m;
    while (s.orders.length < 3) s.orders.push(makeOrder(s));
    return true;
  }
  function buyMall(s) {
    const n = nextMall(s); if (!n || !n.ready || s.coin < n.price) return -1;
    s.coin -= n.price; s.malls[n.m] = newMall(n.m); enter(s, n.m); see(s, { c: D.MALLS[n.m].chains[0], l: 1 });
    return n.m;
  }

  const enMax = s => 100 + D.MALLS.reduce((t, m, j) => t + m.floors.reduce((a, f, i) => a + (f.cap && taskOf(s, j) >= (i + 1) * 4 ? f.cap : 0), 0), 0);
  function regen(s, now) {
    const m = enMax(s);
    if (now < s.enT) s.enT = now;
    if (s.en >= m) { s.enT = now; return; }
    const n = Math.floor((now - s.enT) / REGEN);
    if (n > 0) { s.en = Math.min(m, s.en + n); s.enT = s.en >= m ? now : s.enT + n * REGEN; }
  }

  // 离线收入：每装修完一层，每分钟 0.5 金币（乘以那栋楼的价格倍数），最多攒 8 小时
  function offline(s, now) {
    const min = Math.min(480, Math.max(0, (now - s.last) / 60000));
    const got = min < 5 ? 0 : Math.floor(min * 0.5 * D.MALLS.reduce((t, m, j) => t + m.mult * Math.floor(Math.max(0, taskOf(s, j)) / 4), 0));
    s.last = now; s.coin += got;
    return got;
  }

  function nearEmpty(s, from) {
    let best = -1, bd = 1e9;
    for (let i = 0; i < N; i++) if (!s.b[i]) {
      const d = Math.hypot(i % W - from % W, Math.floor(i / W) - Math.floor(from / W)) + Math.random() * 0.1;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function see(s, it) { const k = code(it); if (s.seen[k]) return false; s.seen[k] = 1; return true; }

  function produce(s, i) {
    const gen = s.b[i];
    if (!gen || gen.k !== 'g') return { err: 'none' };
    if (s.en < 1) return { err: 'energy' };
    const first = s.tut === 0 && !s.b[24]; // 第一次掉落固定在箱子正上方
    const to = first ? 24 : nearEmpty(s, i);
    if (to < 0) return { err: 'full' };
    const t = D.DROPS[s.gl[gen.c] - 1];
    let r = Math.random(), l = 0;
    while (l < t.length - 1 && (r -= t[l]) > 0) l++;
    while (!t[l]) l++;
    if (first) l = 0;
    s.en--; const it = s.b[to] = item(gen.c, l + 1);
    return { to, it, fresh: see(s, it) };
  }

  const canMerge = (a, b) => !!a && !!b && a !== b && a.k === 'i' && b.k === 'i' && a.c === b.c && a.l === b.l && a.l < maxL(a.c);

  // 合成会波及的箱子：上下左右四格，斜着不算
  function boxesBy(s, b) {
    const col = b % W;
    return [b - W, b + W, col > 0 ? b - 1 : -1, col < W - 1 ? b + 1 : -1].filter(n => s.b[n] && s.b[n].k === 'x');
  }

  function move(s, a, b) {
    const x = s.b[a], y = s.b[b];
    if (a === b || !x || x.k === 'x') return { type: 'none' };
    if (!y) { s.b[b] = x; s.b[a] = null; return { type: 'move' }; }
    if (y.k === 'x') return { type: 'none' };
    if (!canMerge(x, y)) { s.b[a] = y; s.b[b] = x; return { type: 'swap' }; }
    const it = item(x.c, x.l + 1);
    s.b[a] = null; s.b[b] = it; s.n.merge++;
    const out = { type: 'merge', it, opened: [], hit: [], bonus: null, fresh: see(s, it) };
    for (const n of boxesBy(s, b)) {
      const c = s.b[n];
      if (--c.hp <= 0) { const ni = s.b[n] = item(c.c, c.l); see(s, ni); out.opened.push(n); s.n.box++; } else out.hit.push(n);
    }
    if (bag(it.c) && it.l >= 4 && Math.random() < 0.16) {
      const e = nearEmpty(s, b);
      if (e >= 0) { const bi = s.b[e] = item(Math.random() < 0.5 ? 'w' : 'c', 1); see(s, bi); out.bonus = e; }
    }
    return out;
  }

  function use(s, i) {
    const it = s.b[i]; if (!it || it.k !== 'i') return null;
    const ch = D.CHAINS[it.c]; if (!ch.use) return null;
    const v = ch.val[it.l - 1]; s.b[i] = null;
    if (ch.use === 'energy') s.en += v; else s.coin += v;
    return { kind: ch.use, v };
  }
  function sell(s, i) {
    const it = s.b[i]; if (!it || it.k !== 'i') return null;
    const v = sellPrice(it); s.b[i] = null; s.coin += v;
    return { it, i, v };
  }
  function unsell(s, r) {
    if (s.coin < r.v) return false;
    const to = s.b[r.i] ? nearEmpty(s, r.i) : r.i; if (to < 0) return false;
    s.b[to] = r.it; s.coin -= r.v; return true;
  }

  // ---- 仓库 ----
  const slotCost = s => 60 * MALL(s).mult * Math.pow(2, s.slots - 4);
  function stash(s, i) {
    const it = s.b[i]; if (!it || it.k !== 'i' || s.store.length >= s.slots) return false;
    s.store.push(it); s.b[i] = null; return true;
  }
  function unstash(s, j) {
    const e = nearEmpty(s, 24); if (e < 0 || !s.store[j]) return -1;
    s.b[e] = s.store.splice(j, 1)[0]; return e;
  }
  function buySlot(s) { const c = slotCost(s); if (s.slots >= 12 || s.coin < c) return false; s.coin -= c; s.slots++; return true; }

  // ---- 订单 ----
  function have(s, need) {
    const used = [];
    const ok = need.map(k => { const i = s.b.findIndex((x, j) => x && x.k === 'i' && code(x) === k && !used.includes(j)); if (i >= 0) used.push(i); return i; });
    return ok;
  }
  // 顾客最高会要几级的货：第一栋看店长等级，后面的楼看这栋楼自己的名气 ml
  function cap(s, c) { if (s.cur) return Math.min(maxL(c), 3 + Math.floor((s.ml - s.ul[c]) * 0.55)); return Math.min(maxL(c), 3 + Math.floor((s.lv - s.ul[c]) * (c === 'd' ? 0.42 : 0.55))); }
  function makeOrder(s) {
    const chains = Object.keys(s.gl);
    const busy = s.orders.map(o => o.g), asked = s.orders.flatMap(o => o.need);
    const guest = pick(D.GUESTS.filter(x => !busy.includes(x.id) && (x.mall || 0) <= s.cur));
    // 三位顾客里最多一位要高级货
    const hard = !s.orders.some(o => o.hard) && Math.random() < 0.6;
    const one = top => {
      for (let t = 0; t < 20; t++) {
        const c = pick(chains), m = cap(s, c);
        const l = top ? m : Math.max(2, m - 1 - rnd(3));
        if (!asked.includes(c + l) || t > 14) { asked.push(c + l); return { c, l }; }
      }
    };
    const its = [one(hard)];
    if (s.lv > 1 && Math.random() < 0.5) its.push(one(false));
    const vip = s.lv > 2 && Math.random() < 0.12;
    const base = its.reduce((a, x) => a + value(x.l), 0) * (1 + 0.1 * (its.length - 1));
    const k = MALL(s).mult;
    const coin = Math.round((base + 4) * k * (vip ? 1.6 : 1) * (0.95 + Math.random() * 0.15));
    return { g: guest.id, need: its.map(x => x.c + x.l), coin, xp: Math.max(4, Math.round((base * 0.45 + 3) * k)), hard, vip };
  }
  function deliver(s, i) {
    const o = s.orders[i], at = have(s, o.need);
    if (at.some(x => x < 0)) return null;
    const items = at.map(j => { const it = s.b[j]; s.b[j] = null; return { j, it }; });
    s.coin += o.coin; s.xp += o.xp; s.n.order++;
    s.mx += o.xp / MALL(s).mult; while (s.mx >= xpNeed(s.ml)) { s.mx -= xpNeed(s.ml); s.ml++; }
    let tea = null;
    if (o.vip) { const e = nearEmpty(s, 3); if (e >= 0) { s.b[e] = item('w', 1); see(s, s.b[e]); tea = e; } }
    const ups = [];
    while (s.xp >= xpNeed(s.lv)) { s.xp -= xpNeed(s.lv); s.lv++; const c = 10 + s.lv * 5; s.coin += c; s.en += 30; ups.push({ lv: s.lv, coin: c }); }
    s.orders.splice(i, 1);
    const n = makeOrder(s); s.orders.splice(i, 0, n);
    return { o, items, ups, tea };
  }

  // ---- 工作台和装修 ----
  const genCost = (s, c) => { const p = D.GEN_COST[s.gl[c] - 1]; return p ? p * multOf(c) : 0; };
  function upgrade(s, c) {
    const p = genCost(s, c);
    if (!p || s.coin < p) return false;
    s.coin -= p; s.gl[c]++; return true;
  }
  const taskInfo = s => {
    const f = Math.floor(s.task / 4), k = s.task % 4, F = MALL(s).floors[f];
    return F ? { f, k, F, name: F.tasks[k][0], cost: F.tasks[k][1] } : null;
  };
  function renovate(s) {
    const t = taskInfo(s); if (!t || s.coin < t.cost) return null;
    s.coin -= t.cost; s.task++;
    const done = s.task % 4 === 0 ? t.F : null;
    if (done && done.gen) { s.gl[done.gen] = 1; s.ul[done.gen] = s.cur ? s.ml : s.lv; s.inbox.push({ k: 'g', c: done.gen, id: uid++ }); }
    if (done && done.cap) s.en = Math.max(s.en, enMax(s));
    return { t, done };
  }
  function drainInbox(s) {
    const got = [];
    while (s.inbox.length) { const e = nearEmpty(s, 17); if (e < 0) break; s.b[e] = s.inbox.shift(); got.push(e); }
    return got;
  }
  const teaReady = (s, now) => now - s.teaT >= TEA_CD || now < s.teaT;
  function freeTea(s, now) { if (!teaReady(s, now)) return false; s.teaT = now; s.en += 40; return true; }

  function hint(s) {
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (canMerge(s.b[i], s.b[j])) return [i, j];
    return null;
  }

  // ---- 存档 ----
  const num = (x, d) => (typeof x === 'number' && isFinite(x) && x >= 0 ? x : d);
  function revive(raw, now) {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!o || o.v !== 1 || !Array.isArray(o.b) || o.b.length !== N) throw new Error('bad save');
    const s = fresh(now); // 先铺默认值，再用存档覆盖
    const okC = (c, l) => D.CHAINS[c] && l >= 1 && l <= maxL(c) && l % 1 === 0;
    const clean = x => {
      if (!x) return null;
      if (x.k === 'g' && bag(x.c)) return { k: 'g', c: x.c, id: uid++ };
      if (!okC(x.c, x.l)) return null;
      if (x.k === 'x') return { k: 'x', hp: Math.min(3, Math.max(1, x.hp | 0)), c: x.c, l: x.l, id: uid++ };
      return { k: 'i', c: x.c, l: x.l, id: uid++ };
    };
    s.name = String(o.name || '').slice(0, 8);
    for (const k of ['en', 'enT', 'coin', 'xp', 'lv', 'tut', 'teaT', 'last']) s[k] = num(o[k], s[k]);
    s.mute = !!o.mute;
    s.n = { merge: num(o.n && o.n.merge, 0), order: num(o.n && o.n.order, 0), box: num(o.n && o.n.box, 0) };
    s.seen = {};
    for (const k in o.seen || {}) if (okC(k[0], +k.slice(1))) s.seen[k] = o.seen[k] === 2 ? 2 : 1;
    const gids = D.GUESTS.map(x => x.id);
    const mall = (q, m) => { // 读一栋楼；商业街之前的旧存档没有 cur 和 malls，最外层就是第一栋
      const M = D.MALLS[m], t = newMall(m);
      if (!Array.isArray(q.b) || q.b.length !== N) return t;
      t.b = q.b.map(clean);
      t.store = (q.store || []).map(clean).filter(x => x && x.k === 'i');
      t.inbox = (q.inbox || []).map(clean).filter(x => x && x.k === 'g');
      t.slots = Math.min(12, Math.max(4, num(q.slots, 4)));
      t.task = Math.min(M.floors.length * 4, Math.floor(num(q.task, 0)));
      t.mx = num(q.mx, 0); t.ml = Math.max(1, num(q.ml, 1));
      for (const c of M.chains) if (q.gl && q.gl[c]) { t.gl[c] = Math.min(6, Math.max(1, q.gl[c] | 0)); t.ul[c] = num(q.ul && q.ul[c], m ? t.ml : s.lv); }
      t.orders = (q.orders || []).filter(x => x && gids.includes(x.g) && Array.isArray(x.need) && x.need.length && x.need.every(k => okC(String(k)[0], +String(k).slice(1))))
        .slice(0, 3).map(x => ({ g: x.g, need: x.need.slice(0, 2).map(String), coin: num(x.coin, 10), xp: num(x.xp, 5), hard: !!x.hard, vip: !!x.vip }));
      return t;
    };
    s.cur = D.MALLS[o.cur] ? o.cur | 0 : 0;
    Object.assign(s, mall(o, s.cur));
    for (const m in o.malls || {}) if (D.MALLS[m] && +m !== s.cur && o.malls[m]) s.malls[m] = mall(o.malls[m], +m);
    while (s.orders.length < 3) s.orders.push(makeOrder(s));
    return s;
  }

  g.GC = { W, H, N, REGEN, TEA_CD, fresh, revive, enMax, regen, offline, produce, canMerge, boxesBy, move, use, sell, unsell, sellPrice, stash, unstash, slotCost, buySlot,
    have, deliver, makeOrder, upgrade, taskInfo, renovate, drainInbox, teaReady, freeTea, hint, xpNeed, maxL, bag, code, value, genCost, taskOf, full, nextMall, enter, buyMall };
  if (typeof module !== 'undefined') module.exports = g.GC;
})(typeof window !== 'undefined' ? window : globalThis);
