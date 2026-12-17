// 游戏规则（不碰界面，方便单独测试）
(function (g) {
  const D = g.GD || require('./data.js');
  const W = 7, H = 8, N = W * H;
  const REGEN = 2 * 60000;        // 每 2 分钟回 1 点体力
  const TEA = [0, 10, 20, 40, 60].map(x => x * 60000); // 每天 5 杯免费奶茶，喝完一杯后等多久才有下一杯，越等越久
  const rnd = n => Math.floor(Math.random() * n);
  const pick = a => a[rnd(a.length)];
  const maxL = c => D.CHAINS[c].items.length;
  const bag = c => !!D.CHAINS[c] && !!(D.CHAINS[c].gen || D.CHAINS[c].goods);
  const MALL = s => D.MALLS[s.cur], ST = D.STEPS, GMAX = D.DROPS.length;
  // 整个游戏只有一张棋盘（用户要求）。cur 是最新的那栋楼，task 是它装修到第几步；更早的楼一定都完工了
  const code = it => it.c + it.l;
  const value = l => Math.round(2.4 * Math.pow(1.93, l - 1));
  // ---- 制作台 ----
  const recipe = k => D.RECIPES[k] || null;
  const units = k => recipe(k).reduce((a, x) => a + (recipe(x) ? units(x) : Math.pow(2, x.slice(1) - 1)), 0); // 折合多少个 1 级材料（礼盒连里面的衣服一起算）
  const goodValue0 = u => Math.round(GOOD * Math.pow(u, 0.96)), goodValue = k => goodValue0(units(k));
  const GOOD = 4.5;
  const partGem = l => 3 * Math.pow(2, l - 1); // 零件卖成钻石：两个小的正好等于一个大的，合不合都不亏
  const sellPrice = (s, it) => D.CHAINS[it.c].part ? partGem(it.l) : Math.max(1, Math.round((recipe(code(it)) ? goodValue(code(it)) * 0.45 : bag(it.c) ? value(it.l) * 0.3 : 0) * MALL(s).mult));
  // 制作台：棋盘上 { k:'w', t:种类, l:等级 }，等级就记在台子自己身上
  const BMAX = 6, benchFor = k => Object.keys(D.BENCH).find(t => (' ' + D.BENCH[t].list + ' ').includes(' ' + k + ' '));
  // 同一种最多两张：原来那张，和用钻石买的那张（ex:1，paid 是花掉的钻石）；等级按高的算
  const benchLv = (s, t) => s.b.concat(s.inbox).reduce((a, x) => x && x.k === 'w' && x.t === t ? Math.max(a, x.l) : a, 0);
  const perk = l => ({ sell: 5 * (l - 1), save: 4 * (l - 1), fast: 8 * (l - 1) }); // 百分比：成品多卖、省下一份材料的机会、做得更快
  // 做一件要几秒：用料越多越久，台子等级越高越快。礼盒只算包装，不重复算里面的衣服
  const secs = (k, l) => Math.round(Math.min(90, 4 + 1.5 * recipe(k).reduce((a, x) => a + (recipe(x) ? 3 : Math.pow(2, x.slice(1) - 1)), 0)) * (1 - perk(l).fast / 100));
  const sellUp = (s, k) => perk(benchLv(s, benchFor(k)) || 1).sell + recipe(k).filter(recipe).reduce((a, x) => a + sellUp(s, x), 0); // 礼盒：做衣服的台子和包装台的加成都算
  const coinOf = (s, o) => Math.round(o.coin * (1 + sellUp(s, o.need[0]) / 100));
  const benchTypes = m => D.MALLS[m].benches.concat(D.MALLS[m].floors.filter(f => f.bench).map(f => f.bench));
  const partsDone = s => D.MALLS.every((_, m) => m > s.cur || benchTypes(m).every(t => !benchLv(s, t) || benchLv(s, t) >= BMAX)); // 手上的台子全满级了，零件没用了，改送钻石（以后解锁新台子又会送）
  const isPart = x => !!x && x.k === 'i' && !!D.CHAINS[x.c].part;
  // 送的零件不超过等级最低的那张台子，免得攒一堆暂时装不上的
  const partL = (s, l) => Math.max(1, Math.min(l, ...s.b.concat(s.inbox).filter(x => x && x.k === 'w' && !x.ex).map(x => x.l)));
  function givePart(s, l) { l = partL(s, l); if (partsDone(s)) { s.gem += 5 * l; return { gem: 5 * l }; } s.inbox.push(item('z', l)); return { l }; } // 先进待领，棋盘有空位就放上去
  const xpNeed = lv => Math.round(28 * Math.pow(lv, 1.45));

  let uid = 1;
  const item = (c, l) => ({ k: 'i', c, l, id: uid++ });

  // 一栋楼的初始棋盘：紧贴箱子开局，第一次合成就能震开一个箱子
  function newMall(m) {
    const M = D.MALLS[m], a = M.chains[0], a2 = M.chains[1], b = Array(N).fill(null);
    const loot = [[a, 1], [a2, 2], [a, 1], ['w', 1], [a, 2], ['c', 1], [a2, 3], [a2, 1], ['c', 1], [a, 2], ['w', 1], ['c', 2], [a, 3], [a2, 2]];
    let tea = 0;
    for (let i = 28; i < N; i++) {
      let row = Math.floor(i / W), [c, l] = loot[(i * 5) % loot.length];
      if (c === 'w' && tea++) [c, l] = [a2, 2]; // 奶茶只放一杯，别让体力来得太快
      b[i] = { k: 'x', hp: row < 6 ? 1 : row === 6 ? 2 : 3, c, l, id: uid++ };
    }
    b[17] = { k: 'g', c: a, id: uid++ };
    b[23] = item(a, 1); b[25] = item(a, 1);
    b[19] = { k: 'g', c: a2, id: uid++ }; b[15] = { k: 'w', t: M.benches[0], l: 1, id: uid++ }; b[21] = item(a2, 1); // 第二个材料台、制作台、一个现成材料
    return { b, store: [], slots: 4, inbox: [], gl: { [a]: 1, [a2]: 1 }, task: 0, st: ST, orders: [], mx: 0, ml: 1 };
  }
  function fresh(now) {
    const s = Object.assign({ v: 1, one: 1, name: '', en: 100, enT: now, coin: 0, xp: 0, lv: 1, cur: 0,
      seen: { l1: 1, m1: 1 }, tut: 0, teaT: 0, teaD: 0, teaN: 0, last: now, mute: false, vol: 70, gem: 0, saved: 0, tix: 0, dry: 4, skin: 'keeper', skins: { keeper: 1 }, n: { merge: 0, order: 0, box: 0 } }, newMall(0));
    s.orders = [{ g: 'student', need: ['d3'], coin: 14, xp: 8 }, { g: 'office', need: ['d4'], coin: 18, xp: 10 }, { g: 'granny', need: ['d6'], coin: 22, xp: 13 }];
    return s;
  }

  // ---- 商业街 ----
  const taskOf = (s, m) => m < s.cur ? D.MALLS[m].floors.length * ST : m === s.cur ? s.task : -1; // -1 是还没买下
  const full = (s, m) => taskOf(s, m) >= D.MALLS[m].floors.length * ST;
  const nextMall = s => { const m = D.MALLS.findIndex((_, i) => taskOf(s, i) < 0); return m > 0 ? { m, ready: full(s, m - 1), price: D.MALLS[m].price } : null; };
  // 开新楼：新机器搬到柜台上，老机器都留着，再送几个盲盒当开业礼
  const OPEN_GIFT = 6, SLOTS = 16; // 仓库最多几格；每开一栋新楼送 2 格
  function addGen(s, c) { if (s.gl[c]) return; s.gl[c] = 1; s.inbox.unshift({ k: 'g', c, id: uid++ }); }
  function buyMall(s) {
    const n = nextMall(s); if (!n || !n.ready || s.coin < n.price) return -1;
    const M = D.MALLS[n.m]; s.coin -= n.price; s.cur = n.m; s.task = 0; s.mx = 0; s.ml = 1; s.slots = Math.min(SLOTS, s.slots + 2);
    M.chains.slice(0, 2).forEach(c => addGen(s, c)); if (M.benches[0]) s.inbox.unshift({ k: 'w', t: M.benches[0], l: 1, id: uid++ });
    newBench(s, M.benches[0] || M.busy); // 没有新台子的楼（第 4 栋起），新货在老台子上做，busy 是活最多的那张
    for (let i = 0; i < OPEN_GIFT; i++) s.inbox.push(blindBox(s));
    see(s, { c: M.chains[0], l: 1 });
    return n.m;
  }

  const enMax = () => 100; // 体力上限固定 100（用户定的）；奶茶、升级送的可以超过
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
    const got = min < 5 ? 0 : Math.floor(min * 0.5 * D.MALLS.reduce((t, m, j) => t + m.mult * Math.floor(Math.max(0, taskOf(s, j)) / ST), 0));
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
    { // 顾客正缺的低级材料，这个箱子又很少出：帮一把，免得一直等
      const lack = s.orders.flatMap(o => have(s, o.need)[0] >= 0 || !recipe(o.need[0]) ? [] : needs(s, o.need[0])).filter(x => x.at < 0).map(x => x.k).filter(x => x[0] === gen.c && x.slice(1) <= t.length); // 顾客缺的最低那一级，一半以上会直接给
      if (lack.length && Math.random() < 0.5) l = Math.min(...lack.map(x => +x.slice(1))) - 1;
    }
    if (first) l = 0;
    s.en--; const it = s.b[to] = item(gen.c, l + 1); tick(s, 'tap'); if (l > 2) tick(s, 'lvl', 1, l + 1);
    return { to, it, fresh: see(s, it) };
  }

  const onBench = (a, b) => isPart(a) && !!b && b.k === 'w' && a.l === b.l && b.l < BMAX; // 零件装到同级的台子上
  const idle = w => !w.mk && !(w.in || []).length, twins = (a, b) => !!a && !!b && a !== b && a.k === 'w' && b.k === 'w' && a.t === b.t && a.l === b.l && a.l < BMAX; // 两张同级的同一种台子也能合，要先空着
  const canMerge = (a, b) => onBench(a, b) || onBench(b, a) || twins(a, b) && idle(a) && idle(b) || !!a && !!b && a !== b && a.k === 'i' && b.k === 'i' && a.c === b.c && a.l === b.l && a.l < maxL(a.c) && !D.CHAINS[a.c].goods;

  // 合成会波及的箱子：上下左右四格，斜着不算
  function boxesBy(s, b) {
    const col = b % W;
    return [b - W, b + W, col > 0 ? b - 1 : -1, col < W - 1 ? b + 1 : -1].filter(n => s.b[n] && s.b[n].k === 'x');
  }

  function openBox(s, i) {
    const x = s.b[i]; let it = item(x.c, x.l); if (isPart(it) && partsDone(s)) it = item('c', 3); // 零件已经没用了就换成金币
    s.b[i] = it; see(s, it); s.n.box++; return it;
  }
  // 快递盲盒：每装修完一层送几个，里面的东西比普通箱子好
  function blindBox(s) {
    const r = Math.random(), up = pick(Object.keys(s.gl)), [c, l] = r < 0.57 ? [up, 3 + rnd(2) + Math.floor(s.gl[up] / 4)] : r < 0.82 ? ['z', partL(s, 1 + rnd(3))] : r < 0.86 ? ['w', 2 + rnd(2)] : ['c', 2 + rnd(3)];
    return { k: 'x', hp: 1, blind: 1, c, l, id: uid++ };
  }
  const BLIND = 4, BLIND_EVERY = 15, TIX = 5; // 每装修完一层送的盲盒和加速券
  function move(s, a, b) {
    const x = s.b[a], y = s.b[b];
    if (a === b || !x || x.k === 'x') return { type: 'none' };
    if (!y) { s.b[b] = x; s.b[a] = null; return { type: 'move' }; }
    if (y.k === 'x') return { type: 'none' };
    if ((isPart(x) && y.k === 'w') && !canMerge(x, y)) return { type: 'none', bench: y };
    if (!canMerge(x, y)) { s.b[a] = y; s.b[b] = x; return { type: 'swap' }; }
    const w = x.k === 'w' ? x : y.k === 'w' ? y : null, it = w ? Object.assign({}, w, { l: w.l + 1 }, x.k === y.k ? { ex: 0, paid: 0 } : null) : item(x.c, x.l + 1), plain = x.cut || y.cut; // 拆开又合回去的不震箱子，免得反复刷
    s.b[a] = null; s.b[b] = it; s.n.merge++; tick(s, 'merge'); if (!w && D.CHAINS[it.c].gen) tick(s, 'lvl', 1, it.l);
    const out = { type: 'merge', it, opened: [], hit: [], fresh: w ? false : see(s, it) };
    if (w) { out.bench = it; if (partsDone(s)) { out.gem = 0; const eat = q => { if (isPart(q)) { out.gem += partGem(q.l); return null; } return q; }; s.b = s.b.map(eat); s.store = s.store.filter(eat); s.inbox = s.inbox.filter(eat); s.gem += out.gem; } } // 全满级：剩下的零件换成钻石
    for (const n of plain ? [] : boxesBy(s, b)) {
      if (--s.b[n].hp <= 0) { openBox(s, n); out.opened.push(n); } else out.hit.push(n);
    }
    return out;
  }

  function gift(s, near) { const e = nearEmpty(s, near); if (e < 0) return null; see(s, s.b[e] = item(Math.random() < 0.2 ? 'w' : 'c', 1)); return e; }

  // 制作台一次能放几种材料；这件成品现在做不做得了
  const tableSlots = s => s.cur || MALL(s).slots || MALL(s).floors.some((f, i) => f.slot && s.task >= (i + 1) * ST) ? 3 : 2;
  const home = k => D.MALLS.findIndex(m => m.goods.includes(k[0])); // 这件货是哪栋楼的
  // 一栋楼用得上哪些材料：前两种开局就有，其余跟着装修一层层解锁（老材料箱早就有了，也要等装修好才出新款）
  const opened = (s, m, c) => { const M = D.MALLS[m]; return !!M && taskOf(s, m) >= 0 && (M.chains.slice(0, 2).includes(c) || M.floors.some((f, i) => (f.gen === c || (f.mats || '').includes(c)) && taskOf(s, m) >= (i + 1) * ST)); };
  const canMake = (s, k) => { const R = recipe(k), m = home(k); return !!R && m <= s.cur && R.length <= tableSlots(s) && benchLv(s, benchFor(k)) > 0 && R.every(x => recipe(x) ? canMake(s, x) : s.gl[x[0]] && opened(s, m, x[0])); };
  // 正在做 k 的那张台子，编成 1000*(格子+1)+9；没有就是 -1
  const cooking = (s, k) => { const i = s.b.findIndex(x => x && x.k === 'w' && x.mk && x.mk.k === k); return i < 0 ? -1 : 1000 * (i + 1) + 9; }, isCooking = at => at >= 1000 && at % 1000 === 9;
  // 给配方找材料，返回每样的位置：棋盘格子，或 1000 以上（已经放在台子上，尾数 9 是正在做），-1 是还缺。级别必须正好，高级的不能代替低级的
  function mats(s, k, used = new Set()) {
    const R = recipe(k), fit = i => (s.b[i].in || []).filter(x => R.includes(code(x))).length; // 有两张时，看放了更多材料的那张
    const wi = s.b.map((x, i) => x && x.k === 'w' && x.t === benchFor(k) ? i : -1).filter(i => i >= 0).reduce((a, i) => a < 0 || fit(i) > fit(a) ? i : a, -1), on = wi < 0 ? [] : s.b[wi].in || [];
    return R.map(r => {
      const mk = recipe(r) ? cooking(s, r) : -1; if (mk >= 0 && !used.has(mk) && !s.b.some((x, i) => x && x.k === 'i' && code(x) === r && !used.has(i))) { used.add(mk); return mk; }
      let at = on.findIndex((x, n) => code(x) === r && !used.has(1000 * (wi + 1) + n)); if (at >= 0) at += 1000 * (wi + 1);
      else at = s.b.findIndex((x, i) => x && x.k === 'i' && code(x) === r && !used.has(i));
      if (at >= 0) used.add(at); return at;
    });
  }
  // 一张订单要的所有东西 [{k, at}]。礼盒里的衣服还没做好时，展开成衣服的材料
  function needs(s, k, used = new Set()) {
    const mk = cooking(s, k); if (mk >= 0 && !used.has(mk)) { used.add(mk); return [{ k, at: mk }]; }
    const at = mats(s, k, used); return recipe(k).flatMap((x, q) => at[q] < 0 && recipe(x) ? needs(s, x, used) : [{ k: x, at: at[q] }]);
  }
  const leaves = (s, k) => recipe(k) ? recipe(k).flatMap(x => [x, ...leaves(s, x)]) : [];
  const isSet = (s, k) => recipe(k).some(x => recipe(x) && home(x) !== home(k)); // 套装：配方里有别的楼的货
  // ---- 把材料拖到制作台上，凑齐了在台子上做 ----
  // 台子上的材料 its 是不是配方 k 的一部分（级别要正好，可以还没放齐）
  function fits(k, its) { const left = recipe(k).slice(); return its.every(x => { const n = left.indexOf(code(x)); if (n < 0) return false; left.splice(n, 1); return true; }); }
  const listOf = (s, t) => D.BENCH[t].list.split(' ').filter(k => canMake(s, k));
  const isRaw = x => !!x && x.k === 'i' && !!D.CHAINS[x.c].gen, isMat = x => isRaw(x) || !!x && x.k === 'i' && !!recipe(code(x)) && Object.values(D.RECIPES).some(r => r.includes(code(x))); // 能放上台子的：材料，和可以包进礼盒的成品
  // 点了一样东西，该拿去哪几张台子（返回格子）：零件看等级；顾客正要的优先，没人要就是所有用得上它的台子。级别要正好
  function benchesOf(s, it) {
    const on = f => s.b.map((w, i) => w && w.k === 'w' && f(w) ? i : -1).filter(i => i >= 0);
    if (isPart(it)) return on(w => onBench(it, w));
    if (!isMat(it)) return [];
    const c = code(it), T = new Set(), walk = k => { if (recipe(k).includes(c)) T.add(benchFor(k)); recipe(k).filter(x => recipe(x) && have(s, [x])[0] < 0).forEach(walk); };
    if (s.orders.some(o => o.need[0] === c && have(s, [c])[0] >= 0)) return []; // 直接交货就行
    s.orders.filter(o => have(s, o.need)[0] < 0 && cooking(s, o.need[0]) < 0).forEach(o => walk(o.need[0]));
    return T.size ? on(w => T.has(w.t)) : on(w => listOf(s, w.t).some(k => recipe(k).includes(c)));
  }
  // 现在台子上的材料正好能做出什么
  function result(s, w) { const its = w.in || []; return its.length < 2 ? null : listOf(s, w.t).find(k => recipe(k).length === its.length && fits(k, its)) || null; }
  // 能不能放：'' 可以，full 放满了，none 这张台子用不上，low 级别不够，high 级别太高，mix 和台上的凑不成一样东西
  function loadErr(s, x, w) {
    if (!isMat(x) || !w || w.k !== 'w') return 'none';
    const its = w.in || [], L = listOf(s, w.t); if (its.length >= tableSlots(s)) return 'full';
    if (L.some(k => fits(k, its.concat(x)))) return '';
    const near = L.filter(k => recipe(k).some(r => r[0] === x.c)); return !near.length ? 'none' : near.some(k => fits(k, [x])) ? 'mix' : near.some(k => recipe(k).some(r => r[0] === x.c && +r.slice(1) > x.l)) ? 'low' : 'high';
  }
  function load(s, a, b) { const x = s.b[a], w = s.b[b], e = loadErr(s, x, w); if (e) return { err: e }; (w.in = w.in || []).push(x); s.b[a] = null; return { ready: result(s, w) }; }
  function unload(s, b, n) { const w = s.b[b], e = nearEmpty(s, b); if (e < 0 || !w.in || !w.in[n]) return -1; s.b[e] = w.in.splice(n, 1)[0]; return e; }
  // 开始做：材料用掉，台子忙 dur 毫秒，到点由 finish 把成品放出来。关掉游戏也照样计时
  function craft(s, b, now) {
    const w = s.b[b], k = w && w.k === 'w' ? result(s, w) : null; if (!k) return null;
    if (w.mk) return { err: 'busy' };
    const used = w.in, dur = (s.tut < 3 ? 3 : secs(k, w.l)) * 1000; w.in = []; w.mk = { k, end: now + dur, dur };
    let kept = null; if (Math.random() * 100 < perk(w.l).save) { const e = nearEmpty(s, b), x = pick(used.filter(isRaw)); if (e >= 0 && x) { s.b[e] = x; kept = { i: e, it: x }; } } // 好台子省料
    return { k, used, kept, dur };
  }
  // 加速券：一张让一张正在做东西的台子快 1 分钟（用户定的）
  function hurry(s, i, now) { const w = s.b[i]; if (!w || !w.mk || left(w, now) <= 0) return { err: 'done' }; if (s.tix < 1) return { err: 'none' }; s.tix--; w.mk.end -= 60000; return { left: left(w, now) }; }
  const left = (w, now) => { if (w.mk.end - now > w.mk.dur) w.mk.end = now + w.mk.dur; return Math.max(0, w.mk.end - now); }; // 手机时间被往回调过也不会一直等
  // 到点的成品放到棋盘上；棋盘满了就先留在台子里
  function finish(s, now) {
    const out = [];
    for (let b = 0; b < N; b++) {
      const w = s.b[b]; if (!w || w.k !== 'w' || !w.mk || left(w, now) > 0) continue;
      const at = nearEmpty(s, b); if (at < 0) break;
      const k = w.mk.k, it = s.b[at] = item(k[0], +k.slice(1)); delete w.mk; s.n.make = (s.n.make || 0) + 1; tick(s, 'make'); tick(s, 'good', 1, k[0]);
      out.push({ it, k, at, from: b, fresh: see(s, it), bonus: Math.random() < 0.15 ? gift(s, at) : null });
    }
    return out;
  }
  // 材料拆回两个低一级的。用户要求暂时关掉，想恢复就把 CUT 改成 true
  const CUT = false, canCut = (s, it) => CUT && !!it && it.k === 'i' && it.l > 1 && !!(D.CHAINS[it.c].gen || D.CHAINS[it.c].part);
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
    const v = sellPrice(s, it), by = isPart(it) ? 'gem' : 'coin'; s.b[i] = null; s[by] += v; // 零件卖钻石，其他卖金币
    return { it, i, v, by };
  }
  function unsell(s, r) {
    if (s[r.by] < r.v) return false;
    const to = s.b[r.i] ? nearEmpty(s, r.i) : r.i; if (to < 0) return false;
    s.b[to] = r.it; s[r.by] -= r.v; return true;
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
  function buySlot(s) { const c = slotCost(s); if (s.slots >= SLOTS || s.coin < c) return false; s.coin -= c; s.slots++; return true; }

  // ---- 订单 ----
  function have(s, need) {
    const used = [];
    const ok = need.map(k => { const i = s.b.findIndex((x, j) => x && x.k === 'i' && code(x) === k && !used.includes(j)); if (i >= 0) used.push(i); return i; });
    return ok;
  }
  // 顾客最多要多费料的货（折合多少个 1 级材料）：第一栋看店长等级，后面的楼看这栋楼自己的名气 ml
  // 顾客要什么：每件货按用料折成 1~10 档（gradeOf）。要货的档次是一条钟形曲线，中心随店长等级从 1 档慢慢移到 9 档；
  // 曲线两头另外留一点底，所以一开始就有人买高端货，到最后也还有人买便宜货。换新楼不会退回去
  const capOf = s => Math.min(2100, 8 + 0.9 * Math.pow(s.lv, 1.57)); // 现在算「偏大」的一单有多大
  const gradeU = u => Math.max(1, Math.min(10, 1 + 0.956 * Math.log2(u / 3))), gradeOf = k => gradeU(units(k));
  const CURVE = { back: 1.3, wide: 1.6, tail: 0.045 }, midOf = s => gradeU(capOf(s)) - CURVE.back;
  const curve = (s, g) => Math.exp(-Math.pow((g - midOf(s)) / CURVE.wide, 2) / 2) + CURVE.tail;
  const BIG = 1.8, DRY = 6, HIPAY = 1.15; // 比中心高这么多档（或者到了 8 档以上）算「大单」；连着 DRY 位都不是，下一位一定是
  const xpMul = s => MALL(s).xp || MALL(s).mult; // 后面的楼卖得贵，经验不跟着同样涨，免得一直升级、体力用不完
  const newBench = (s, t) => { (s.ask = s.ask || {})[t] = 99; s.nb = { t, n: 15 }; }; // 刚拿到的台子，接下来 15 位顾客里多要它的货
  function makeOrder(s) {
    const busy = s.orders.map(o => o.g), guest = pick(D.GUESTS.filter(x => !busy.includes(x.id) && (x.mall || 0) <= s.cur));
    const M = MALL(s), top = capOf(s), asked = s.orders.flatMap(o => o.need), mine = k => home(k) === s.cur && !isSet(s, k);
    const can = Object.keys(D.RECIPES).filter(k => canMake(s, k) && !asked.includes(k) && units(k) <= Math.max(48, top * 3.2)), big = k => gradeOf(k) > Math.min(8, midOf(s) + BIG);
    // 大单同时最多一张，40 级以后两张，90 级以后不限；几张一起来时别都特别大
    const now = s.orders.filter(o => o.hi), room = now.length > (s.lv < 40 ? 0 : s.lv < 90 ? 1 : 2) ? 0 : now.length ? 3000 - now.reduce((a, o) => a + units(o.need[0]), 0) : Infinity;
    let list = can.filter(k => !big(k) || units(k) <= room); if (list.length < 3) list = can;
    // 每种台子都要有活干：新台子到手，下一位就来要它做的货，之后十几位里多来几位；哪张台子太久没人要，也排一位
    const ask = s.ask = s.ask || {}, mill = [...new Set(can.map(benchFor))], LATE = Math.max(7, mill.length + (s.cur > 2 ? 9 : 3)), idleT = mill.filter(t => (ask[t] == null ? 99 : ask[t]) >= (s.nb && s.nb.t === t ? 2 : LATE) && !asked.some(k => benchFor(k) === t)).sort((a, b) => (ask[b] == null ? 99 : ask[b]) - (ask[a] == null ? 99 : ask[a]));
    const wanted = idleT.map(t => list.filter(k => benchFor(k) === t)).find(L => L.length), fresh = s.nb && s.nb.n > 0 && !asked.some(k => benchFor(k) === s.nb.t) ? s.nb.t : '';
    if (wanted) list = wanted; else if (s.dry >= DRY) { const b = list.filter(big); if (b.length) list = b; }
    const busyM = asked.flatMap(k => leaves(s, k)), things = s.b.filter(x => x && x.k === 'i').map(code);
    const spare = things.filter(k => recipe(k)); // 棋盘上多出来的成品，也会有人来买
    const idle = s.b.filter(x => isRaw(x) && x.l > 2).map(code).filter(x => !busyM.includes(x)), twin = idle.filter((x, i) => (idle.indexOf(x) !== i || +x.slice(1) === maxL(x[0])) && +x.slice(1) > 5);
    const glut = twin.length && !s.orders.some(o => units(o.need[0]) > 400) && Math.random() < 0.6 ? can.filter(k => units(k) <= Math.max(top * 1.5, 1300) && leaves(s, k).some(x => twin.includes(x))) : []; // 高级材料攒了两份，或者已经到顶级合不动了：赶紧找人来要
    const job = s.day && s.day.t.find(t => t.id === 'good' && t.n < t.goal), far = asked.some(k => !mine(k)); // 老楼的货和套装，平常最多一位要
    const old = s.cur > 2 ? 0.12 : 0.4, own = s.cur > 2 && s.task < ST ? 2 : 1; // 楼多了老货种类也多，压低一点，不然新货没人要；刚开张时更多人来要新货
    const rec = s.rec = s.rec || []; // 最近 5 位要过的，先别又来一样的
    const n = {}, tier = k => Math.round(gradeOf(k)); for (const k of list) n[tier(k)] = (n[tier(k)] || 0) + 1;
    const weight = k => curve(s, gradeOf(k)) / Math.pow(n[tier(k)], 0.6) // 同一档货多，不让它们占便宜
      * (mine(k) ? own : isSet(s, k) ? far ? 0.4 : 1.4 : far ? old / 4 : old) // 这栋楼的货为主
      * (leaves(s, k).some(x => idle.includes(x)) ? 2.2 : 1) * (spare.includes(k) ? 4 : 1) // 用得上闲置材料的优先
      * (job && job.c === k[0] && !big(k) ? 3 : 1) * (rec.includes(k) ? 0.2 : 1) * (s.seen[k] ? 1 : 2.4) * (fresh && benchFor(k) === fresh ? 4 : 1); // 今天的小任务要做的、还没做过的，多来一点
    const need = glut.length && !wanted ? pick(glut) : roll(list, weight), hi = big(need); rec.push(need); if (rec.length > 5) rec.shift();
    for (const t of mill) ask[t] = t === benchFor(need) ? 0 : Math.min(99, (ask[t] == null ? 99 : ask[t]) + 1); if (s.nb && --s.nb.n <= 0) delete s.nb; s.dry = hi ? 0 : (s.dry || 0) + 1;
    const vip = !hi && s.lv > 2 && Math.random() < 0.12, base = goodValue(need) * (isSet(s, need) ? 1.3 : D.CHAINS[need[0]].wrap ? 1.12 : 1); // 礼盒、套装多几道工，多卖一点
    return { g: guest.id, need: [need], coin: Math.round((base + 4) * M.mult * (vip ? 1.6 : hi ? HIPAY : 1) * (0.95 + Math.random() * 0.15)), xp: Math.max(4, Math.round((base * 0.45 + 3) * xpMul(s))), hi, vip };
  }
  function roll(list, f) { const w = list.map(f); let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < list.length; i++) if ((r -= w[i]) <= 0) return list[i]; return list[list.length - 1]; }

  function deliver(s, i) {
    const o = s.orders[i], at = have(s, o.need);
    if (at.some(x => x < 0)) return null;
    const items = at.map(j => { const it = s.b[j]; s.b[j] = null; return { j, it }; }), coin = coinOf(s, o);
    s.coin += coin; s.xp += o.xp; s.n.order++; tick(s, 'order');
    s.mx += o.xp / xpMul(s); while (s.mx >= xpNeed(s.ml)) { s.mx -= xpNeed(s.ml); s.ml++; }
    let tea = null;
    if (o.vip && Math.random() < 0.25) { const e = nearEmpty(s, 3); if (e >= 0) { s.b[e] = item('w', 1); see(s, s.b[e]); tea = e; } }
    const ups = [];
    while (s.xp >= xpNeed(s.lv)) { s.xp -= xpNeed(s.lv); s.lv++; const c = 10 + s.lv * 5; s.coin += c; s.en += 30; ups.push({ lv: s.lv, coin: c, part: givePart(s, s.lv < 6 ? 1 : s.lv < 12 ? 2 : 3) }); }
    const part = s.n.order % D.PART_EVERY ? null : givePart(s, 1);
    const blind = full(s, s.cur) && s.n.order % BLIND_EVERY === 0; if (blind) s.inbox.push(blindBox(s)); // 全馆落成以后，接待顾客也会送盲盒
    s.orders.splice(i, 1);
    const n = makeOrder(s); s.orders.splice(i, 0, n);
    return { o, coin, items, ups, tea, part, blind };
  }

  // ---- 工作台和装修 ----
  const genCost = (s, c) => { const p = D.GEN_COST[s.gl[c] - 1]; return p ? p * MALL(s).mult : 0; };
  const genLock = (s, c) => { const l = D.GEN_LV[s.gl[c] - 1]; return l && s.lv < l ? l : 0; }; // 店长还不够级，返回要几级；已经升上去的不会降
  function upgrade(s, c) {
    if (genLock(s, c)) return false;
    const p = genCost(s, c);
    if (!p || s.coin < p) return false;
    s.coin -= p; s.gl[c]++; return true;
  }
  const taskInfo = s => {
    const f = Math.floor(s.task / ST), k = s.task % ST, F = MALL(s).floors[f];
    return F ? { f, k, F, name: F.tasks[k], cost: stepCost(F.cost, k) } : null;
  };
  // 一层的总价分到每一步：越往后越贵，凑成好看的整数
  const nice = n => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.max(5, Math.round(n / p / 5) * 5 * p || Math.round(n)); };
  const stepCost = (sum, k) => nice(sum * (0.055 + 0.01 * k));
  function renovate(s) {
    const t = taskInfo(s); if (!t || s.coin < t.cost) return null;
    s.coin -= t.cost; s.task++;
    const done = s.task % ST === 0 ? t.F : null, half = s.task % ST === ST / 2;
    if (done && done.gen) addGen(s, done.gen); // 老楼已经有的材料箱不重复给，只是多了新款
    if (done && done.bench) { s.inbox.push({ k: 'w', t: done.bench, l: 1, id: uid++ }); newBench(s, done.bench); }
    for (let i = 0; i < (done ? BLIND : half ? 1 : 0); i++) s.inbox.push(blindBox(s)); // 装修到一半也先送一个
    if (done && done.en) s.en += done.en;
    if (done) s.tix += TIX;
    return { t, done, half };
  }
  function drainInbox(s) {
    const got = [];
    for (let n = 0; n < s.inbox.length;) {
      const q = s.inbox[n], box = q.k === 'x', wait = box || q.k === 'i' && !isPart(q), e = nearEmpty(s, box ? 52 : 17); if (e < 0) break;
      if (wait && s.b.filter(x => !x).length <= 14) { n++; continue; } // 盲盒和暂存的东西占地方，棋盘够空才放
      s.b[e] = s.inbox.splice(n, 1)[0]; if (s.b[e].k === 'i') see(s, s.b[e]); got.push(e); }
    return got;
  }
  // 免费奶茶：按手机上的日期，过了半夜 12 点重新有 5 杯
  const dayOf = now => { const d = new Date(now); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const teaHad = (s, now) => s.teaD === dayOf(now) ? s.teaN : 0;
  const teaWait = (s, now) => { const n = teaHad(s, now); return n >= TEA.length ? Infinity : !n || now < s.teaT ? 0 : Math.max(0, s.teaT + TEA[n] - now); };
  const teaReady = (s, now) => teaWait(s, now) === 0;
  function freeTea(s, now) { if (!teaReady(s, now)) return false; s.teaN = teaHad(s, now) + 1; s.teaD = dayOf(now); s.teaT = now; s.en += 40; tick(s, 'tea'); return true; }

  // ---- 今日小任务：每天三个，过了半夜 12 点换新的 ----
  const GIFTS = ['part', 'coin', 'gem'];
  const tierOf = s => Math.max(4, Math.min(8, Math.round(Math.log2(capOf(s))))); // 让她合一个几级的材料
  const JOB = { // 目标数量；good 是某一类成品
    order: () => 6 + rnd(3), make: () => 6 + rnd(3), merge: () => 60 + rnd(3) * 10, tap: () => 80 + rnd(3) * 10, tea: () => 2, lvl: () => 1, good: () => 2 };
  function daily(s, now) {
    const d = dayOf(now); if (s.tut < 4 || s.day && s.day.d === d) return null;
    const old = s.day ? s.day.t.map((_, i) => claim(s, i)).filter(Boolean) : []; // 做完了忘记领的，换新之前自动发掉
    const goods = [...new Set(Object.keys(D.RECIPES).filter(k => canMake(s, k) && !D.CHAINS[k[0]].wrap && !D.CHAINS[k[0]].set && units(k) <= capOf(s)).map(k => k[0]))], used = s.day ? s.day.t.map(x => x.id + (x.c || '')) : [];
    const one = ids => { const L = ids.filter(x => x === 'good' ? goods.length : x !== 'tea' || teaHad(s, now) < 3); return pick(L.filter(x => !used.includes(x)).length ? L.filter(x => !used.includes(x)) : L); }; // 尽量别和昨天一样
    s.day = { d, all: 0, t: [['order', 'make'], ['merge', 'tap'], ['lvl', 'good', 'good', 'tea']].map(one).map(id => Object.assign({ id, n: 0, goal: JOB[id](), got: 0 }, id === 'good' ? { c: pick(goods) } : id === 'lvl' ? { c: String(tierOf(s)) } : null)) };
    return { old };
  }
  // 记一笔进度；刚好做完就放进 s.ping，界面看到会提醒
  function tick(s, id, n = 1, c) { if (s.day) for (const t of s.day.t) if (t.id === id && t.n < t.goal && (id === 'good' ? c === t.c : id === 'lvl' ? c >= +t.c : true)) { t.n = Math.min(t.goal, t.n + n); if (t.n >= t.goal) s.ping = t; } }
  const jobReady = s => s.day ? s.day.t.filter(t => t.n >= t.goal && !t.got).length : 0;
  const jobCoin = s => nice(goodValue0(Math.min(1500, Math.max(12, capOf(s)))) * MALL(s).mult * 0.8);
  function claim(s, i) {
    const t = s.day && s.day.t[i]; if (!t || t.got || t.n < t.goal) return null;
    const out = { t, kind: GIFTS[i] }; t.got = 1;
    if (i === 0) { out.part = givePart(s, 1 + (s.lv > 11)); } else if (i === 1) { out.coin = jobCoin(s); s.coin += out.coin; } else { out.gem = 3; s.gem += 3; }
    if (s.day.t.every(x => x.got) && !s.day.all) { s.day.all = 1; out.all = 5; s.gem += 5; s.inbox.push(blindBox(s)); }
    return out;
  }

  // ---- 钻石小铺 ----
  function pay(s, i) { const p = D.PAY[i]; s.gem += p.gem; s.saved += p.yuan; return p; } // 假充值，直接到账
  // 兑换道具；成功才扣钻石，失败返回 { err: 原因 }
  // 用钻石再买一张已经解锁的制作台：和现在那张同级，可以两张一起开工，也可以空着合成升一级。不想要了能原价退
  const deskHas = (s, t) => s.b.concat(s.inbox).filter(x => x && x.k === 'w' && x.t === t).length, deskPrice = (s, t) => 60 * benchLv(s, t);
  function buyDesk(s, t) {
    const l = benchLv(s, t), p = deskPrice(s, t); if (!l) return { err: '还没解锁' }; if (deskHas(s, t) > 1) return { err: '已经有两张了' };
    if (s.gem < p) return { err: 'gem' }; if (s.b.filter(x => !x).length < 4) return { err: '棋盘太满了，先空出 4 格' };
    const at = nearEmpty(s, Math.max(0, s.b.findIndex(x => x && x.k === 'w' && x.t === t))); s.gem -= p; s.b[at] = { k: 'w', t, l, in: [], ex: 1, paid: p, id: uid++ }; return { at };
  }
  function returnDesk(s, i) {
    const w = s.b[i]; if (!w || !w.ex) return null; if (!idle(w)) return { err: '台上的东西先做完或拿下来' };
    const m = s.b.concat(s.inbox).find(x => x && x.k === 'w' && x.t === w.t && !x.ex); if (!m) return null;
    m.l = Math.max(m.l, w.l); s.b[i] = null; s.gem += w.paid; return { gem: w.paid }; // 留下的那张用高的等级
  }
  function buyItem(s, id) {
    const p = D.SHOP.find(x => x.id === id), out = {}; if (s.gem < p.gem) return { err: 'gem' };
    if (id[0] !== 'e' && id !== 'fast' && s.tut < 3) return { err: '先招待第一位顾客，再来用它' };
    if (id === 'fast') s.tix += 5; else if (id === 'en1') s.en += 100; else if (id === 'en2') s.en += 600;
    else if (id === 'box') {
      const at = s.b.map((x, i) => x && x.k === 'x' ? i : -1).filter(i => i >= 0); if (!at.length) return { err: '箱子拆完了，装修完一层会送盲盒' };
      const i = pick(at); openBox(s, i); out.at = [i];
    } else if (id === 'bell') { s.orders = []; while (s.orders.length < 3) s.orders.push(makeOrder(s)); }
    else if (id === 'run') {
      const lack = s.orders.filter(o => have(s, o.need)[0] < 0).map(o => needs(s, o.need[0]).filter(x => x.at < 0).map(x => x.k)).filter(x => x.length && !x.some(recipe)).sort((a, b) => a.length - b.length)[0];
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
    const keep = s.orders.flatMap(o => o.need.flatMap(k => leaves(s, k)));
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (canMerge(s.b[i], s.b[j]) && !twins(s.b[i], s.b[j])) {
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
      if (x.k === 'w') return Object.assign({ k: 'w', t: D.BENCH[x.t] ? x.t : '', l: Math.min(BMAX, Math.max(1, x.l | 0)), in: (Array.isArray(x.in) ? x.in : []).map(clean).filter(isMat).slice(0, 3), id: uid++ }, x.ex ? { ex: 1, paid: num(x.paid, 0) } : null, x.mk && recipe(x.mk.k) && benchFor(x.mk.k) === x.t ? { mk: { k: x.mk.k, end: num(x.mk.end, 0), dur: Math.min(90000, num(x.mk.dur, 0)) } } : null);
      if (x.k === 'g' && D.CHAINS[x.c] && D.CHAINS[x.c].gen) return { k: 'g', c: x.c, id: uid++ };
      if (!okC(x.c, x.l)) return null;
      if (x.k === 'x') return { k: 'x', hp: Math.min(3, Math.max(1, x.hp | 0)), c: x.c, l: x.l, blind: x.blind ? 1 : undefined, id: uid++ };
      return Object.assign({ k: 'i', c: x.c, l: x.l, id: uid++ }, x.cut ? { cut: 1 } : null);
    };
    s.name = String(o.name || '').slice(0, 8);
    for (const k of ['en', 'enT', 'coin', 'xp', 'lv', 'tut', 'teaT', 'teaD', 'teaN', 'last']) s[k] = num(o[k], s[k]);
    s.mute = !!o.mute; s.vol = Math.max(0, Math.min(100, Math.round(num(o.vol, 70)))); s.dry = num(o.dry, 4); s.ask = {}; for (const t in o.ask || {}) if (D.BENCH[t]) s.ask[t] = Math.min(99, Math.max(0, num(o.ask[t], 0))); if (o.nb && D.BENCH[o.nb.t] && num(o.nb.n, 0) > 0) s.nb = { t: o.nb.t, n: Math.min(15, num(o.nb.n, 0)) }; s.gem = Math.floor(num(o.gem, 0)); s.saved = num(o.saved, 0);
    for (const k of D.SKINS) if (o.skins && o.skins[k.id]) s.skins[k.id] = 1;
    if (s.skins[o.skin]) s.skin = o.skin;
    s.n = { merge: num(o.n && o.n.merge, 0), order: num(o.n && o.n.order, 0), box: num(o.n && o.n.box, 0), make: num(o.n && o.n.make, 0) };
    if (o.day && Array.isArray(o.day.t) && o.day.t.length === 3 && o.day.t.every(t => t && JOB[t.id] && num(t.goal, 0) > 0 && (t.id !== 'good' || D.CHAINS[t.c]))) s.day = { d: num(o.day.d, 0), all: o.day.all ? 1 : 0, t: o.day.t.map(t => Object.assign({ id: t.id, n: Math.min(t.goal, num(t.n, 0)), goal: t.goal, got: t.got ? 1 : 0 }, t.c ? { c: String(t.c) } : null)) };
    s.seen = {};
    for (const k in o.seen || {}) if (okC(k[0], +k.slice(1))) s.seen[OLDI[k] || k] = o.seen[k] === 2 ? 2 : 1;
    // 以前一层只分 4 步：原来那 4 样现在排在第 1、4、7、10 步，中间新加的小东西直接送给她，已经有的一样不少
    const steps = (o, t, m) => { t = Math.floor(num(t, 0)); if (o.st !== ST) t = Math.floor(t / 4) * ST + [0, 1, 4, 7][t % 4]; return Math.min(D.MALLS[m].floors.length * ST, t); };
    if (o.st !== ST && num(o.tut, 0) >= 4) s.grow = 1; // 界面会说明一次
    const gids = D.GUESTS.map(x => x.id);
    const readOrders = q => (Array.isArray(q.orders) ? q.orders : []).filter(x => x && gids.includes(x.g) && Array.isArray(x.need) && x.need.length === 1 && okC(String(x.need[0])[0], +String(x.need[0]).slice(1)))
      .slice(0, 3).map(x => ({ g: x.g, need: x.need.map(String), coin: num(x.coin, 10), xp: num(x.xp, 5), hi: !!x.hi, vip: !!x.vip }));
    const readBox = q => (q.inbox || []).map(clean).filter(x => x && (x.k !== 'x' || x.blind));
    // 以前每栋楼各有一张棋盘，这里读其中一栋；更早的存档没有 cur 和 malls，最外层就是第一栋
    const mall = (q, m) => {
      const M = D.MALLS[m], t = newMall(m);
      if (!Array.isArray(q.b) || q.b.length !== N) return t;
      t.b = q.b.map(clean);
      t.store = (q.store || []).map(clean).filter(x => x && x.k === 'i');
      t.inbox = readBox(q);
      t.slots = Math.min(SLOTS, Math.max(4, num(q.slots, 4)));
      t.task = steps(o, q.task, m);
      t.mx = num(q.mx, 0); t.ml = Math.max(1, num(q.ml, 1));
      const gl = Object.assign({}, q.gl);
      const was = Object.keys(OLDG).filter(c => gl[c]); // 从旧规则换过来的
      for (const c of was) { gl[OLDG[c]] = gl[c]; }
      for (const c of M.chains) if (gl[c]) { t.gl[c] = Math.min(GMAX, Math.max(1, gl[c] | 0)); }
      { // 该有的工作台都补齐；老玩家新添的台子，等级跟他已有的台子看齐
        const lv = was.length ? Math.min(6, ...was.map(c => Math.max(1, gl[c] | 0))) : 1, open = M.chains.slice(0, 2);
        M.floors.forEach((f, i) => { if (f.gen && t.task >= (i + 1) * ST) open.push(f.gen); });
        for (const c of open) if (!t.gl[c] || (was.length && !gl[c])) { t.gl[c] = lv; }
        // 还没解锁的材料先换成这栋楼用得上的
        for (const x of t.b.concat(t.store)) if (x && x.k !== 'g' && D.CHAINS[x.c] && D.CHAINS[x.c].gen && !t.gl[x.c]) x.c = M.chains[1];
        const has = fn => t.b.some(x => x && fn(x)) || t.inbox.some(fn);
        // 制作台每种一张。台子还不分种类时的旧存档：按装修进度直接给到相应等级
        const bt = M.benches.slice(), had = t.b.concat(t.inbox).filter(x => x && x.k === 'w'), old = !had.some(x => x.t), lvl = old ? Math.min(4, 1 + Math.floor(num(q.task, 0) / 5)) : 1, got = {};
        M.floors.forEach((f, i) => { if (f.bench && t.task >= (i + 1) * ST) bt.push(f.bench); });
        for (const w of had) { if (!w.t && old) { w.t = M.benches[0]; w.l = lvl; } if (!bt.includes(w.t) || got[w.t]) w.k = ''; else got[w.t] = 1; }
        t.b = t.b.map(x => x && x.k ? x : null); t.inbox = t.inbox.filter(x => x.k);
        for (const b of bt) if (!got[b]) t.inbox.unshift({ k: 'w', t: b, l: lvl, id: uid++ });
        for (const c in t.gl) if (!has(x => x.k === 'g' && x.c === c)) t.inbox.push({ k: 'g', c, id: uid++ });
      }
      t.orders = readOrders(q);
      return t;
    };
    const at = D.MALLS[o.cur] ? o.cur | 0 : 0;
    if (o.one) {
      s.cur = at; s.task = steps(o, o.task, at); s.gl = {};
      for (const c in o.gl || {}) if (D.CHAINS[c] && D.CHAINS[c].gen) s.gl[c] = Math.min(GMAX, Math.max(1, o.gl[c] | 0));
      Object.assign(s, { b: o.b.map(clean), store: (o.store || []).map(clean).filter(x => x && x.k === 'i'), inbox: readBox(o), slots: Math.min(SLOTS, Math.max(4, num(o.slots, 4))), mx: num(o.mx, 0), ml: Math.max(1, num(o.ml, 1)), orders: readOrders(o) });
    } else {
      if ([o].concat(Object.values(o.malls || {})).some(q => q && q.gl && Object.keys(OLDG).some(c => c !== 'l' && q.gl[c]))) s.news = 1; // 刚从旧规则换过来，界面会说明一次
      if (!s.news && !JSON.stringify(o).includes('"k":"w","t":')) s.news = 2; // 制作台刚分出种类
      const all = { [at]: mall(o, at) }; for (const m in o.malls || {}) if (D.MALLS[m] && +m !== at && o.malls[m]) all[m] = mall(o.malls[m], +m);
      const ms = Object.keys(all).map(Number), top = all[s.cur = Math.max(...ms)], base = all[at];
      // 几张棋盘并成一张：以正在玩的那张为准，别的楼的机器搬过来，同一种材料箱留等级高的
      Object.assign(s, { task: top.task, mx: top.mx, ml: top.ml, b: base.b, store: [], inbox: [], gl: {}, orders: base.orders });
      s.slots = Math.min(SLOTS, 4 + ms.reduce((a, m) => a + all[m].slots - 4, 0));
      for (const m of ms) for (const c in all[m].gl) s.gl[c] = Math.max(s.gl[c] || 0, all[m].gl[c]);
      const mach = [], rest = [];
      for (const m of [at, ...ms.filter(x => x !== at)]) for (const x of all[m].inbox.concat(m === at ? [] : all[m].b)) if (x) (x.k === 'i' || x.k === 'x' ? rest : mach).push(x);
      const key = x => x.k + (x.t || x.c), got = new Set(s.b.filter(x => x && (x.k === 'g' || x.k === 'w')).map(key));
      for (const x of mach) if (!got.has(key(x))) { got.add(key(x)); s.inbox.push(x); }
      const parcel = x => Object.assign(x, { hp: 1, blind: 1 });
      for (const m of [at, ...ms.filter(x => x !== at)]) for (const x of all[m].store) (s.store.length < s.slots ? s.store : rest).push(x);
      for (const x of rest) s.inbox.push(x.k === 'x' ? parcel(x) : x);
      if (ms.length > 1) { // 给搬来的机器腾地方：箱子从最下面开始收起来，以后当快递一个个送
        for (let i = N - 1, need = s.inbox.filter(x => x.k === 'g' || x.k === 'w').length + 14; i >= 0 && s.b.filter(x => !x).length < need; i--) if (s.b[i] && s.b[i].k === 'x') { s.inbox.push(parcel(s.b[i])); s.b[i] = null; }
        s.news = s.news || 3;
      }
    }
    { // 该有的机器都补齐，一种只留一台
      const g0 = new Set(), w0 = new Set(), once = x => { if (!x || x.k !== 'g' && x.k !== 'w') return x; const S0 = x.k === 'g' ? g0 : w0, id = (x.ex ? '+' : '') + (x.c || x.t); if (S0.has(id) || x.k === 'w' && !x.t) return null; S0.add(id); return x; };
      s.b = s.b.map(once); s.inbox = s.inbox.filter(once);
      for (let m = 0; m <= s.cur; m++) { const M = D.MALLS[m], n = Math.floor(taskOf(s, m) / ST), F = M.floors.slice(0, n);
        for (const c of M.chains.slice(0, 2).concat(F.filter(f => f.gen).map(f => f.gen))) { if (!s.gl[c]) s.gl[c] = 1; if (!g0.has(c)) { g0.add(c); s.inbox.unshift({ k: 'g', c, id: uid++ }); } }
        for (const t of M.benches.concat(F.filter(f => f.bench).map(f => f.bench))) if (!w0.has(t)) { w0.add(t); s.inbox.unshift({ k: 'w', t, l: 1, id: uid++ }); } }
    }
    if (o.st !== ST) s.slots = Math.min(SLOTS, s.slots + 2 * s.cur);
    if (o.tix == null) { let f = 0; for (let m = 0; m <= s.cur; m++) f += Math.floor(taskOf(s, m) / ST); s.tix = TIX * f; if (f) s.tixNew = s.tix; } else s.tix = Math.floor(num(o.tix, 0)); // 加速券是后加的：以前装修好的楼层补上，界面说明一次
    s.orders = s.orders.filter(x => canMake(s, x.need[0]));
    while (s.orders.length < 3) s.orders.push(makeOrder(s));
    return s;
  }

  g.GC = { pay, buyItem, wear, W, H, N, REGEN, TEA, teaHad, teaWait, fresh, revive, enMax, regen, offline, produce, canMerge, boxesBy, move, use, sell, unsell, sellPrice, stash, unstash, slotCost, buySlot,
    have, deliver, makeOrder, upgrade, taskInfo, renovate, drainInbox, teaReady, freeTea, hint, xpNeed, maxL, bag, code, value, genCost, genLock, BMAX, benchFor, benchLv, perk, ST, GMAX, SLOTS, stepCost, daily, claim, jobReady, jobCoin, gradeOf, midOf, coinOf, partsDone, isPart, recipe, units, goodValue, tableSlots, canMake, mats, needs, leaves, home, isRaw, isMat, benchesOf, loadErr, load, unload, result, BLIND, craft, finish, left, hurry, TIX, twins, deskHas, deskPrice, buyDesk, returnDesk, dayOf, secs, isCooking, canCut, cut, taskOf, full, nextMall, buyMall };
  if (typeof module !== 'undefined') module.exports = g.GC;
})(typeof window !== 'undefined' ? window : globalThis);
