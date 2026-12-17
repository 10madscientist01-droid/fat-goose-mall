// 游戏规则（不碰界面，方便单独测试）
(function (g) {
  const D = g.GD || require('./data.js');
  const W = 7, H = 8, N = W * H;
  const REGEN = 15000;            // 每 15 秒回 1 点体力
  const TEA_CD = 5 * 60000;       // 免费奶茶间隔
  const rnd = n => Math.floor(Math.random() * n);
  const pick = a => a[rnd(a.length)];
  const maxL = c => D.CHAINS[c].items.length;
  const bag = c => !!D.CHAINS[c] && !!(D.CHAINS[c].gen || D.CHAINS[c].goods);
  const MALL = s => D.MALLS[s.cur];
  // 每栋楼各自的东西；金币、等级、体力、图鉴是共用的。当前这栋直接放在存档最外层，其余收在 s.malls 里
  const OWN = ['b', 'store', 'slots', 'inbox', 'gl', 'task', 'orders', 'mx', 'ml'];
  const code = it => it.c + it.l;
  const value = l => Math.round(2.4 * Math.pow(1.93, l - 1));
  // ---- 制作台 ----
  const recipe = k => D.RECIPES[k] || null;
  const units = k => recipe(k).reduce((a, x) => a + Math.pow(2, x.slice(1) - 1), 0); // 折合多少个 1 级材料
  const goodValue = k => Math.round(GOOD * Math.pow(units(k), 0.96));
  const GOOD = 4.5;
  const sellPrice = (s, it) => Math.max(1, Math.round((recipe(code(it)) ? goodValue(code(it)) * 0.45 : bag(it.c) ? value(it.l) * 0.3 : 0) * MALL(s).mult));
  const xpNeed = lv => Math.round(28 * Math.pow(lv, 1.45));

  let uid = 1;
  const item = (c, l) => ({ k: 'i', c, l, id: uid++ });

  // 一栋楼的初始棋盘：紧贴箱子开局，第一次合成就能震开一个箱子
  function newMall(m) {
    const M = D.MALLS[m], a = M.chains[0], a2 = M.chains[1], b = Array(N).fill(null);
    const loot = [[a, 1], [a2, 2], [a, 1], ['w', 1], [a, 2], ['c', 1], [a2, 3], [a2, 1], ['c', 1], [a, 2], ['w', 1], ['c', 2], [a, 3], [a2, 2]];
    for (let i = 28; i < N; i++) {
      const row = Math.floor(i / W), [c, l] = loot[(i * 5) % loot.length];
      b[i] = { k: 'x', hp: row < 6 ? 1 : row === 6 ? 2 : 3, c, l, id: uid++ };
    }
    b[17] = { k: 'g', c: a, id: uid++ };
    b[23] = item(a, 1); b[25] = item(a, 1);
    b[19] = { k: 'g', c: a2, id: uid++ }; b[15] = { k: 'w', id: uid++ }; b[21] = item(a2, 1); // 第二个材料台、制作台、一个现成材料
    return { b, store: [], slots: 4, inbox: [], gl: { [a]: 1, [a2]: 1 }, task: 0, orders: [], mx: 0, ml: 1 };
  }
  function fresh(now) {
    const s = Object.assign({ v: 1, name: '', en: 100, enT: now, coin: 0, xp: 0, lv: 1, cur: 0, malls: {},
      seen: { l1: 1, m1: 1 }, tut: 0, teaT: 0, last: now, mute: false, gem: 0, saved: 0, skin: 'keeper', skins: { keeper: 1 }, n: { merge: 0, order: 0, box: 0 } }, newMall(0));
    s.orders = [{ g: 'student', need: ['d3'], coin: 14, xp: 8 }, { g: 'office', need: ['d4'], coin: 18, xp: 10 }, { g: 'granny', need: ['d6'], coin: 22, xp: 13 }];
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

  const drops = (s, c) => D.DROPS[s.gl[c] - 1];
  function produce(s, i) {
    const gen = s.b[i];
    if (!gen || gen.k !== 'g') return { err: 'none' };
    if (s.en < 1) return { err: 'energy' };
    const first = s.tut === 0 && !s.b[24]; // 第一次掉落固定在箱子正上方
    const to = first ? 24 : nearEmpty(s, i);
    if (to < 0) return { err: 'full' };
    const t = drops(s, gen.c);
    let r = Math.random(), l = 0;
    while (l < t.length - 1 && (r -= t[l]) > 0) l++;
    while (!t[l]) l++;
    if (first) l = 0;
    s.en--; const it = s.b[to] = item(gen.c, l + 1);
    return { to, it, fresh: see(s, it) };
  }

  const canMerge = (a, b) => !!a && !!b && a !== b && a.k === 'i' && b.k === 'i' && a.c === b.c && a.l === b.l && a.l < maxL(a.c) && !D.CHAINS[a.c].goods;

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
    const it = item(x.c, x.l + 1), plain = x.cut || y.cut; // 拆开又合回去的不震箱子，免得反复刷
    s.b[a] = null; s.b[b] = it; s.n.merge++;
    const out = { type: 'merge', it, opened: [], hit: [], fresh: see(s, it) };
    for (const n of plain ? [] : boxesBy(s, b)) {
      const c = s.b[n];
      if (--c.hp <= 0) { const ni = s.b[n] = item(c.c, c.l); see(s, ni); out.opened.push(n); s.n.box++; } else out.hit.push(n);
    }
    return out;
  }

  function gift(s, near) { const e = nearEmpty(s, near); if (e < 0) return null; see(s, s.b[e] = item(Math.random() < 0.5 ? 'w' : 'c', 1)); return e; }

  // 制作台一次能放几种材料；这件成品现在做不做得了
  const tableSlots = s => MALL(s).slots || MALL(s).floors.some((f, i) => f.slot && s.task >= (i + 1) * 4) ? 3 : 2;
  const canMake = (s, k) => !!recipe(k) && recipe(k).length <= tableSlots(s) && recipe(k).every(x => s.gl[x[0]]);
  const minDrop = (s, c) => drops(s, c).findIndex(x => x > 0) + 1;
  // 在棋盘上给配方找材料，返回每样的位置（-1 是还缺）。
  // up：允许用更高级的代替；工作台升级后不再掉的低级材料，总是可以代替，免得凑不出来
  function mats(s, k, up, used = new Set()) {
    const R = recipe(k), at = R.map(() => -1);
    const take = (q, ok) => { let b = -1; s.b.forEach((x, i) => { if (x && x.k === 'i' && x.c === R[q][0] && !used.has(i) && ok(x.l) && (b < 0 || x.l < s.b[b].l)) b = i; }); if (b >= 0) { at[q] = b; used.add(b); } };
    R.forEach((x, q) => take(q, l => l === +x.slice(1)));
    R.forEach((x, q) => { if (at[q] < 0 && (up || (s.gl[x[0]] && +x.slice(1) < minDrop(s, x[0])))) take(q, l => l > +x.slice(1)); });
    return at;
  }
  function craft(s, k, up) {
    if (!canMake(s, k)) return null;
    const at = mats(s, k, up); if (at.some(i => i < 0)) return null;
    const used = at.map(i => { const it = s.b[i]; s.b[i] = null; return { i, it }; });
    const it = s.b[at[0]] = item(k[0], +k.slice(1)); s.n.make = (s.n.make || 0) + 1;
    return { it, at: at[0], used, fresh: see(s, it), bonus: Math.random() < 0.24 ? gift(s, at[0]) : null };
  }
  // 材料可以拆回两个低一级的，所以合过头也不会浪费
  const canCut = (s, it) => !!it && it.k === 'i' && it.l > 1 && !!D.CHAINS[it.c].gen;
  function cut(s, i) {
    const it = s.b[i]; if (!canCut(s, it)) return null;
    const e = nearEmpty(s, i); if (e < 0) return { err: 'full' };
    for (const j of [i, e]) { s.b[j] = item(it.c, it.l - 1); s.b[j].cut = 1; see(s, s.b[j]); }
    return { at: [i, e] };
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
    const v = sellPrice(s, it); s.b[i] = null; s.coin += v;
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
  // 顾客最多要多费料的货（折合多少个 1 级材料）：第一栋看店长等级，后面的楼看这栋楼自己的名气 ml
  const capOf = s => Math.max(8, s.cur ? 8 * Math.pow(1.22, s.ml - 1) : 5.2 * Math.pow(1.175, s.lv - 1));
  function makeOrder(s) {
    const busy = s.orders.map(o => o.g);
    const guest = pick(D.GUESTS.filter(x => !busy.includes(x.id) && (x.mall || 0) <= s.cur));
    // 三位顾客里最多一位要高级货
    const hard = !s.orders.some(o => o.hard) && Math.random() < 0.6;
    const M = MALL(s), top = capOf(s), asked = s.orders.flatMap(o => o.need);
    const all = Object.keys(D.RECIPES).filter(k => M.goods.includes(k[0]) && canMake(s, k) && !asked.includes(k)).sort((a, b) => units(a) - units(b));
    let list = all.filter(k => units(k) <= top && recipe(k).every(x => +x.slice(1) >= minDrop(s, x[0]))); if (list.length < 3) list = all.slice(0, 4);
    const spare = s.b.filter(x => x && x.k === 'i').map(code).filter(k => all.includes(k) && units(k) <= top * 2); // 棋盘上多出来的成品，也会有人来买
    const need = spare.length && Math.random() < 0.4 ? pick(spare) : pick(hard ? list.slice(-3) : list.length > 5 ? list.slice(-10, -2) : list);
    const vip = s.lv > 2 && Math.random() < 0.12, base = goodValue(need);
    return { g: guest.id, need: [need], coin: Math.round((base + 4) * M.mult * (vip ? 1.6 : 1) * (0.95 + Math.random() * 0.15)), xp: Math.max(4, Math.round((base * 0.45 + 3) * M.mult)), hard, vip };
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
  const genCost = (s, c) => { const p = D.GEN_COST[s.gl[c] - 1]; return p ? p * MALL(s).mult : 0; };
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
    if (done && done.gen) { s.gl[done.gen] = 1; s.inbox.push({ k: 'g', c: done.gen, id: uid++ }); }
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

  // ---- 钻石小铺 ----
  function pay(s, i) { const p = D.PAY[i]; s.gem += p.gem; s.saved += p.yuan; return p; } // 假充值，直接到账
  // 兑换道具；成功才扣钻石，失败返回 { err: 原因 }
  function buyItem(s, id) {
    const p = D.SHOP.find(x => x.id === id), out = {}; if (s.gem < p.gem) return { err: 'gem' };
    if (id[0] !== 'e' && s.tut < 3) return { err: '先招待第一位顾客，再来用它' };
    if (id === 'en1') s.en += 100; else if (id === 'en2') s.en += 600;
    else if (id === 'box') {
      const at = s.b.map((x, i) => x && x.k === 'x' ? i : -1).filter(i => i >= 0); if (!at.length) return { err: '箱子已经全拆完了' };
      const i = pick(at), c = s.b[i]; s.b[i] = item(c.c, c.l); see(s, s.b[i]); s.n.box++; out.at = [i];
    } else if (id === 'bell') { s.orders = []; while (s.orders.length < 3) s.orders.push(makeOrder(s)); }
    else if (id === 'run') {
      const lack = s.orders.filter(o => have(s, o.need)[0] < 0).map(o => { const m = mats(s, o.need[0]); return recipe(o.need[0]).filter((_, q) => m[q] < 0); }).filter(x => x.length).sort((a, b) => a.length - b.length)[0];
      if (!lack) return { err: '顾客要的材料都齐了' };
      if (s.b.filter(x => !x).length < lack.length) return { err: '棋盘没地方放了，先腾几格' };
      out.at = lack.map(k => { const e = nearEmpty(s, 24); see(s, s.b[e] = item(k[0], +k.slice(1))); return e; });
    }
    s.gem -= p.gem; return out;
  }
  function wear(s, id) { // 换店长形象，没有的先用钻石解锁
    const k = D.SKINS.find(x => x.id === id);
    if (!s.skins[id]) { if (s.gem < k.gem) return false; s.gem -= k.gem; s.skins[id] = 1; }
    s.skin = id; return true;
  }

  function hint(s) { // 顾客正好要用的先不提示合掉
    const keep = s.orders.flatMap(o => o.need.flatMap(k => recipe(k) || [k]));
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (canMerge(s.b[i], s.b[j])) {
      const k = code(s.b[i]), n = keep.filter(x => x === k).length;
      if (!n || s.b.filter(x => x && x.k === 'i' && code(x) === k).length >= n + 2) return [i, j];
    }
    return null;
  }

  // ---- 存档 ----
  // 有制作台之前的旧存档：老工作台换成材料台（等级保留），最低级的几样变成材料，包和鞋都还在
  const OLDG = { d: 'l', p: 'm', t: 'f', h: 'f', s: 'r', k: 'l' }, OLDI = { d1: 'l1', d2: 'l2', p1: 'j2', p3: 'm3', h1: 'j1', h2: 'f2', s1: 'f1', s2: 'r3', k1: 'f1', k2: 'l2' };
  const modern = x => {
    if (!x) return x;
    if (x.k === 'g') return OLDG[x.c] ? Object.assign({}, x, { c: OLDG[x.c] }) : x;
    const n = OLDI[x.c + x.l] || (x.k === 'x' && OLDG[x.c] ? OLDG[x.c] + Math.min(3, x.l) : ''); return n ? Object.assign({}, x, { c: n[0], l: +n.slice(1) }) : x;
  };
  const num = (x, d) => (typeof x === 'number' && isFinite(x) && x >= 0 ? x : d);
  function revive(raw, now) {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!o || o.v !== 1 || !Array.isArray(o.b) || o.b.length !== N) throw new Error('bad save');
    const s = fresh(now); // 先铺默认值，再用存档覆盖
    const okC = (c, l) => D.CHAINS[c] && l >= 1 && l <= maxL(c) && l % 1 === 0;
    const clean = x => {
      x = modern(x); if (!x) return null;
      if (x.k === 'w') return { k: 'w', id: uid++ };
      if (x.k === 'g' && D.CHAINS[x.c] && D.CHAINS[x.c].gen) return { k: 'g', c: x.c, id: uid++ };
      if (!okC(x.c, x.l)) return null;
      if (x.k === 'x') return { k: 'x', hp: Math.min(3, Math.max(1, x.hp | 0)), c: x.c, l: x.l, id: uid++ };
      return Object.assign({ k: 'i', c: x.c, l: x.l, id: uid++ }, x.cut ? { cut: 1 } : null);
    };
    s.name = String(o.name || '').slice(0, 8);
    for (const k of ['en', 'enT', 'coin', 'xp', 'lv', 'tut', 'teaT', 'last']) s[k] = num(o[k], s[k]);
    s.mute = !!o.mute; s.gem = Math.floor(num(o.gem, 0)); s.saved = num(o.saved, 0);
    for (const k of D.SKINS) if (o.skins && o.skins[k.id]) s.skins[k.id] = 1;
    if (s.skins[o.skin]) s.skin = o.skin;
    s.n = { merge: num(o.n && o.n.merge, 0), order: num(o.n && o.n.order, 0), box: num(o.n && o.n.box, 0), make: num(o.n && o.n.make, 0) };
    s.seen = {};
    for (const k in o.seen || {}) if (okC(k[0], +k.slice(1))) s.seen[OLDI[k] || k] = o.seen[k] === 2 ? 2 : 1;
    const gids = D.GUESTS.map(x => x.id);
    const mall = (q, m) => { // 读一栋楼；商业街之前的旧存档没有 cur 和 malls，最外层就是第一栋
      const M = D.MALLS[m], t = newMall(m);
      if (!Array.isArray(q.b) || q.b.length !== N) return t;
      t.b = q.b.map(clean);
      t.store = (q.store || []).map(clean).filter(x => x && x.k === 'i');
      t.inbox = (q.inbox || []).map(clean).filter(x => x && (x.k === 'g' || x.k === 'w'));
      t.slots = Math.min(12, Math.max(4, num(q.slots, 4)));
      t.task = Math.min(M.floors.length * 4, Math.floor(num(q.task, 0)));
      t.mx = num(q.mx, 0); t.ml = Math.max(1, num(q.ml, 1));
      const gl = Object.assign({}, q.gl);
      const was = Object.keys(OLDG).filter(c => gl[c]); // 从旧规则换过来的
      for (const c of was) { gl[OLDG[c]] = gl[c]; }
      for (const c of M.chains) if (gl[c]) { t.gl[c] = Math.min(6, Math.max(1, gl[c] | 0)); }
      { // 该有的工作台都补齐；老玩家新添的台子，等级跟他已有的台子看齐
        const lv = was.length ? Math.min(6, ...was.map(c => Math.max(1, gl[c] | 0))) : 1, open = M.chains.slice(0, 2);
        M.floors.forEach((f, i) => { if (f.gen && t.task >= (i + 1) * 4) open.push(f.gen); });
        for (const c of open) if (!t.gl[c] || (was.length && !gl[c])) { t.gl[c] = lv; }
        // 还没解锁的材料先换成这栋楼用得上的
        for (const x of t.b.concat(t.store)) if (x && x.k !== 'g' && D.CHAINS[x.c] && D.CHAINS[x.c].gen && !t.gl[x.c]) x.c = M.chains[1];
        const has = fn => t.b.some(x => x && fn(x)) || t.inbox.some(fn);
        if (!has(x => x.k === 'w')) t.inbox.unshift({ k: 'w', id: uid++ });
        for (const c in t.gl) if (!has(x => x.k === 'g' && x.c === c)) t.inbox.push({ k: 'g', c, id: uid++ });
      }
      t.orders = (q.orders || []).filter(x => x && gids.includes(x.g) && Array.isArray(x.need) && x.need.length && x.need.every(k => okC(String(k)[0], +String(k).slice(1))))
        .slice(0, 3).map(x => ({ g: x.g, need: x.need.slice(0, 2).map(String), coin: num(x.coin, 10), xp: num(x.xp, 5), hard: !!x.hard, vip: !!x.vip }));
      t.orders = t.orders.filter(x => x.need.length === 1 && canMake(Object.assign({ cur: m }, t), x.need[0]));
      return t;
    };
    s.cur = D.MALLS[o.cur] ? o.cur | 0 : 0;
    if ([o].concat(Object.values(o.malls || {})).some(q => q && q.gl && Object.keys(OLDG).some(c => c !== 'l' && q.gl[c]))) s.news = 1; // 刚从旧规则换过来，界面会说明一次
    Object.assign(s, mall(o, s.cur));
    for (const m in o.malls || {}) if (D.MALLS[m] && +m !== s.cur && o.malls[m]) s.malls[m] = mall(o.malls[m], +m);
    while (s.orders.length < 3) s.orders.push(makeOrder(s));
    return s;
  }

  g.GC = { pay, buyItem, wear, W, H, N, REGEN, TEA_CD, fresh, revive, enMax, regen, offline, produce, canMerge, boxesBy, move, use, sell, unsell, sellPrice, stash, unstash, slotCost, buySlot,
    have, deliver, makeOrder, upgrade, taskInfo, renovate, drainInbox, teaReady, freeTea, hint, xpNeed, maxL, bag, code, value, genCost, recipe, units, goodValue, tableSlots, canMake, mats, craft, canCut, cut, taskOf, full, nextMall, enter, buyMall };
  if (typeof module !== 'undefined') module.exports = g.GC;
})(typeof window !== 'undefined' ? window : globalThis);
