{
  const D = GD, C = GC, A = GA, $ = s => document.querySelector(s), KEY = 'fat-goose-mall-v1';
  const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const now = () => Date.now(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const meta = k => { const ch = D.CHAINS[k[0]], l = +k.slice(1); return { ch, l, name: ch.items[l - 1][0], desc: ch.items[l - 1][1] }; };

  // ---------- 读档 ----------
  let S, isNew = false, away = 0;
  const load = () => { try { const r = localStorage.getItem(KEY); return r && C.revive(r, now()); } catch (e) { return null; } };
  S = load(); if (!S) { S = C.fresh(now()); isNew = true; }
  let opened = !isNew; // 点了「开门营业」才开始存档，否则中途退出会跳过开场
  const save = () => { if (!opened) return; S.last = now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };

  // 免费奶茶喝了几杯另外记一份：换存档、恢复备份、重新开始都不会重新算，一天就是 5 杯（用户要求）
  function teaLog() {
    try {
      const t = JSON.parse(localStorage.getItem('fat-goose-tea') || 'null');
      if (t && t.d === C.dayOf(now()) && t.n > 0) { const same = S.teaD === t.d; S.teaN = same ? Math.max(S.teaN, t.n) : t.n; S.teaT = same ? Math.max(S.teaT, t.t || 0) : t.t || 0; S.teaD = t.d; }
      if (S.teaN) localStorage.setItem('fat-goose-tea', JSON.stringify({ d: S.teaD, n: S.teaN, t: S.teaT }));
    } catch (e) { }
  }
  teaLog();

  // ---------- 声音 ----------
  const sfx = window.GS; sfx.mute = S.mute; sfx.volume(S.vol);
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(e, sfx.wake, true);

  // ---------- 尺寸 ----------
  let c = 52;
  const board = $('#board'), lay = $('#lay'), selBox = $('#sel');
  // iPhone 从桌面图标打开时，系统有时把页面高度少算一个状态栏，底部会露出一截底色；这里补满整个屏幕
  const px = n => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || 0;
  function tall() {
    const e = document.documentElement, gap = screen.height - Math.min(innerHeight, e.clientHeight), on = navigator.standalone === true && innerWidth === screen.width && gap > 0 && px('--st') > 20 && gap <= px('--st') + 4;
    if (on === e.classList.contains('tall')) return; e.classList.toggle('tall', on); on ? e.style.setProperty('--h', screen.height + 'px') : e.style.removeProperty('--h');
  }
  function fit() {
    tall();
    const w = $('#wrap'); if (!w.clientWidth) return;
    c = Math.max(34, Math.floor(Math.min((w.clientWidth - 26) / 7, (w.clientHeight - 22) / 8)));
    document.documentElement.style.setProperty('--c', c + 'px'); sync(true);
  }
  const xy = i => [(i % C.W) * c, Math.floor(i / C.W) * c];
  const tf = i => { const [x, y] = xy(i); return `translate3d(${x}px,${y}px,0)`; };

  // ---------- 棋盘 ----------
  const els = new Map();
  let sel = -1, drag = null, lastAct = now();
  const deskArt = (t, l) => 'B' + t + (l < 3 ? 0 : l < 5 ? 1 : 2);
  const srcOf = it => A.item(it.k === 'w' ? deskArt(it.t, it.l) : it.k === 'g' ? 'g' + it.c : it.k === 'x' ? (it.blind ? 'y1' : 'x' + it.hp) : it.c + it.l);
  function sync(snap) {
    const live = new Set(), mark = new Set(), used = new Set();
    S.orders.map(o => o.need[0]).forEach(k => { const h = C.have(S, [k])[0]; if (h >= 0) mark.add(h); else C.needs(S, k, used).forEach(x => x.at >= 0 && mark.add(x.at)); });
    S.b.forEach((it, i) => {
      if (!it) return; live.add(it.id);
      let e = els.get(it.id);
      if (!e) { e = el('<div class="it"><img alt=""></div>'); if (it.k === 'w') e.append(el('<u></u>')); if (it.k === 'g' || it.k === 'w') e.append(el('<i></i>')); e.style.transform = tf(i); lay.append(e); els.set(it.id, e); }
      const img = e.firstChild, src = srcOf(it); if (e.k !== src) { img.src = src; e.k = src; }
      if (!(drag && drag.on && drag.id === it.id)) { if (snap) e.style.transition = 'none'; e.style.transform = tf(i); if (snap) { e.offsetWidth; e.style.transition = ''; } }
      e.classList.toggle('x', it.k === 'x'); e.classList.toggle('gen', it.k === 'g' || it.k === 'w'); e.classList.toggle('tbl', it.k === 'w'); e.classList.toggle('want', mark.has(i));
      if (it.k === 'g') { const cost = C.genCost(S, it.c); e.lastChild.textContent = S.gl[it.c]; e.classList.toggle('up', !!cost && S.coin >= cost && !C.genLock(S, it.c)); }
      if (it.k === 'w') { e.lastChild.textContent = it.l; e.classList.toggle('up', partFor(it) >= 0);
        const u = e.children[1], mk = it.mk, rd = C.result(S, it), sg = (mk ? mk.k + mk.end : rd || '') + (it.in || []).map(C.code); e.classList.toggle('mk', !!mk); if (u.k !== sg && mk) { u.k = sg; u.className = 'mk'; u.innerHTML = `<img alt="" src="${A.item(mk.k)}"><b></b>`; clock(it); } else if (u.k !== sg) { u.k = sg; u.className = rd ? 'rd' : ''; u.innerHTML = rd ? `<img alt="" src="${A.item(rd)}">` : (it.in || []).map(x => `<img alt="" src="${A.item(C.code(x))}">`).join(''); } }
    });
    for (const [id, e] of els) if (!live.has(id)) { e.remove(); els.delete(id); }
    if (sel >= 0 && !S.b[sel]) sel = -1;
    const gl = new Set(sel >= 0 && !(drag && drag.on) ? C.benchesOf(S, S.b[sel]) : []); S.b.forEach((w, i) => { if (w && w.k === 'w') els.get(w.id).classList.toggle('glow', gl.has(i)); }); // 选中的东西该拿去哪张台子，哪张就发光
    selBox.style.display = sel >= 0 ? 'block' : 'none'; if (sel >= 0) selBox.style.transform = tf(sel);
  }
  // 正在做的台子：倒计时和进度条
  const leftT = w => Math.ceil(C.left(w, now()) / 1000), leftS = w => leftT(w) ? `还要 ${leftT(w)} 秒` : '做好了，腾一格就出来';
  function clock(w) { const e = els.get(w.id), b = e && e.querySelector('u.mk b'); if (!b) return; const t = leftT(w); b.textContent = t ? t + '秒' : '好了'; b.style.setProperty('--p', Math.round(100 - 100 * C.left(w, now()) / (w.mk.dur || 1)) + '%'); }
  // 每秒看一次：到点的成品跳到棋盘上
  function cooks() {
    if (drag || busy || document.body.classList.contains('m')) return;
    const r = C.finish(S, now());
    if (r.length) {
      refresh(); sfx.done(); lastAct = now();
      r.forEach(x => { flyIn(x.at, x.from); anim(x.at, 'pop'); anim(x.from, 'hit'); sparkle(x.at); if (x.bonus != null) flyIn(x.bonus, x.at); if (x.fresh && S.tut >= 4 && !D.CHAINS[x.k[0]].wrap) found(x.k); });
    } else if (!cur) orders();
    S.b.forEach(w => w && w.mk && clock(w)); const t = $('#mkT'), w = S.b[sel]; if (t && w && w.mk) t.textContent = leftS(w);
  }
  const partFor = w => S.b.findIndex(x => C.isPart(x) && C.canMerge(x, w)); // 棋盘上正好能装到这张台子上的零件
  const anim = (i, cls) => { const it = S.b[i], e = it && els.get(it.id); if (!e) return; e.classList.remove(cls); e.offsetWidth; e.classList.add(cls); setTimeout(() => e.classList.remove(cls), 1300); };
  function flyIn(i, from) {
    const it = S.b[i], e = it && els.get(it.id); if (!e || calm) return;
    const [a, b] = xy(from), [x, y] = xy(i);
    e.style.zIndex = 8;
    e.animate([{ transform: `translate3d(${a}px,${b}px,0) scale(.4)` }, { transform: `translate3d(${(a + x) / 2}px,${(b + y) / 2 - c * .8}px,0) scale(1.15)`, offset: .55 }, { transform: tf(i) }], { duration: 300, easing: 'ease-out' }).onfinish = () => { e.style.zIndex = ''; };
  }
  // 从一个元素飞向另一个元素
  function fly(src, from, to, n = 1, size = 30) {
    if (calm) return; const R0 = $('#app').getBoundingClientRect(), a = from.getBoundingClientRect ? from.getBoundingClientRect() : from, b = to.getBoundingClientRect();
    for (let k = 0; k < n; k++) {
      const e = el(`<img class="fly" width="${size}" height="${size}" alt="">`); e.src = src; $('#app').append(e);
      const x = a.left + a.width / 2 - R0.left - size / 2, y = a.top + a.height / 2 - R0.top - size / 2, x2 = b.left + Math.min(b.width, 32) / 2 - R0.left - size / 2, y2 = b.top + b.height / 2 - R0.top - size / 2;
      const jx = (Math.random() - .5) * 70, jy = (Math.random() - .5) * 46, j = n > 1;
      e.animate([{ transform: `translate(${x}px,${y}px)` }, ...(j ? [{ transform: `translate(${x + jx}px,${y + jy}px)`, offset: .35 }] : []), { transform: `translate(${x2}px,${y2}px) scale(.7)` }], { duration: 480 + k * 55, easing: 'ease-in-out' }).onfinish = () => e.remove();
    }
  }
  const COIN = A.item('c1');

  // ---------- 顶栏 ----------
  const enT = $('#en span'), coT = $('#coin span');
  $('#en').prepend(el(A.icon('bolt'))); $('#coin').prepend(el(A.icon('coin'))); $('#menu').innerHTML = A.icon('gear');
  $('#tea img').src = A.item('w2');
  $('#toMall').insertAdjacentHTML('beforeend', A.icon('mall') + '<span class="tl">商业街</span>'); $('#toSt').innerHTML = A.icon('mall') + '商业街'; $('#store').innerHTML = A.icon('box') + '<span>仓库</span>';
  let shown = -1, roll; const big = n => n < 1e5 ? n : (n < 1e6 ? Math.floor(n / 1e3) / 10 : Math.floor(n / 1e4)) + '万'; // 位数太多小屏放不下
  function top() {
    enT.innerHTML = `${S.en}<small>/${C.enMax(S)}</small>`;
    if (shown !== S.coin) {
      cancelAnimationFrame(roll); const a = shown < 0 ? S.coin : shown, b = S.coin, t0 = performance.now();
      const step = t => { const p = Math.min(1, (t - t0) / 420); shown = Math.round(a + (b - a) * p); coT.textContent = big(shown); if (p < 1) roll = requestAnimationFrame(step); };
      if (document.hidden || a === b) { shown = b; coT.textContent = big(b); } else roll = requestAnimationFrame(step);
    }
    $('#lv b').textContent = S.lv; $('#lv').style.setProperty('--x', Math.round(100 * S.xp / C.xpNeed(S.lv)) + '%');
    const left = C.teaWait(S, now()), rdy = !left; $('#tea').classList.toggle('wait', !rdy);
    const s = Math.ceil(left / 1000); $('#tea span').textContent = rdy ? '领' : left === Infinity ? '明天' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const t = C.taskInfo(S), nm = C.nextMall(S), can = !!t && S.coin >= t.cost; // 装修的钱够了就直达店里，否则去街上
    $('#toMall').classList.toggle('hot', can || !!(nm && nm.ready && S.coin >= nm.price)); $('#toMall .tl').textContent = can ? '去装修' : '商业街'; $('#toMall').can = can;
    $('#store span').textContent = `仓库 ${S.store.length}/${S.slots}`;
  }

  // ---------- 订单 ----------
  const odEls = [];
  function orders(entering = -1) {
    S.orders.forEach((o, i) => {
      const k0 = o.need[0], ok = C.have(S, o.need), all = ok.every(x => x >= 0), coin = C.coinOf(S, o), nd = C.needs(S, k0), sig = o.g + o.need + coin + (o.hi ? 'h' : '') + nd.map(x => x.k + C.isCooking(x.at));
      let e = odEls[i];
      if (!e || e.sig !== sig) {
        const n = el(`<div class="od${o.vip ? ' vip' : ''}${o.hi ? ' big1' : ''}${entering === i ? ' in' : ''}"><button class="g" aria-label="和顾客说话"><span class="gw"><img alt=""><img class="fc" alt=""></span></button><span class="pay">${A.icon('coin')}<span>${coin}</span></span>${o.hi ? '<span class="hi">大单</span>' : ''}<div class="desk cr">${o.need.map(k => `<button class="nd" data-k="${k}" aria-label="${meta(k).name}"><img alt="" src="${A.item(k)}"></button>`).join('')}<button class="mt${nd.length > 4 ? ' sm' : ''}" aria-label="看配方">${nd.map(x => `<i${C.isCooking(x.at) ? ' class="ck"' : ''}><img alt="${meta(x.k).name}" src="${A.item(x.k)}"></i>`).join('')}</button></div><button class="go">交货</button></div>`);
        n.sig = sig; if (e) { n.was = e.g === o ? e.was : null; e.replaceWith(n); } else $('#orders').append(n); odEls[i] = e = n; n.g = o; n.style.setProperty('--bd', -(Math.random() * 3).toFixed(2) + 's'); if (entering === i) setTimeout(() => { if (odEls[i] === n) act(n, 'talk', 'tilt', 900); }, 620);
        n.querySelector('.g').onclick = () => { const G = D.GUESTS.find(x => x.id === o.g); const ls = (D.MALLS[C.home(o.need[0])].lines || {})[o.g] || G.lines; sfx.honk(); act(n, 'talk', 'hop', 1500); say(n, G.name, ls[Math.floor(Math.random() * ls.length)]); };
        n.querySelector('.go').onclick = () => give(i);
        n.querySelectorAll('.nd').forEach(b => b.onclick = () => howto(b.dataset.k)); n.querySelector('.mt').onclick = () => howto(o.need[0]);
      }
      const gi = e.querySelector('.g img'), src = A.gooseUri(o.g, all ? 'happy' : ''); if (gi.k !== src) { gi.src = src; gi.k = src; }
      const mm = !all ? nd.map(x => x.at) : []; e.classList.toggle('ok', all); e.classList.toggle('can', mm.length > 0 && mm.every(x => x >= 0 && !C.isCooking(x)));
      { const on = all ? 99 : mm.filter(x => x >= 0 && !C.isCooking(x)).length, was = e.was; e.was = on; // 她要的东西有进展，就有反应
        if (was != null && on > was) all ? act(e, 'wow', 'hop', 1300, 'heart') : act(e, 'look', 'lean', 1000); }
      e.querySelectorAll('.mt i').forEach((b, q) => b.classList.toggle('on', mm[q] >= 0 && !C.isCooking(mm[q])));
      e.querySelectorAll('.nd').forEach((b, q) => { const t = b.querySelector('.ic'); if (ok[q] >= 0 && !t) b.append(el(A.icon('check'))); else if (ok[q] < 0 && t) t.remove(); });
    });
  }
  // ---------- 排队的鹅：表情和小动作 ----------
  const ACT = {
    hop: [520, 'none', 'scale(1.08,.9)', 'translateY(-11px) scale(.95,1.06)', 'scale(1.06,.94)', 'none'],
    hop2: [900, 'none', 'scale(1.07,.92)', 'translateY(-9px)', 'scale(1.06,.94)', 'translateY(-9px)', 'scale(1.04,.96)', 'none'],
    tilt: [900, 'none', 'rotate(-8deg)', 'rotate(-8deg)', 'rotate(3deg)', 'none'],
    lean: [1000, 'none', 'translateY(3px) scale(1.06,.95)', 'translateY(3px) scale(1.06,.95)', 'none'],
    peek: [1300, 'none', 'translateX(-5px) rotate(-6deg)', 'translateX(-5px) rotate(-6deg)', 'translateX(5px) rotate(6deg)', 'translateX(5px) rotate(6deg)', 'none'],
    sway: [1800, 'none', 'rotate(-6deg)', 'rotate(6deg)', 'rotate(-6deg)', 'rotate(6deg)', 'none'],
    shake: [520, 'none', 'translateX(-3px) rotate(-3deg)', 'translateX(3px) rotate(3deg)', 'translateX(-3px) rotate(-3deg)', 'translateX(2px)', 'none'] };
  const EMO = { heart: '<path d="M12 21C-2 11 5 2 12 8C19 2 26 11 12 21Z" fill="#ff6f8e"/>', note: '<path d="M9 18V5L19 3V16" fill="none"/><ellipse cx="6.5" cy="18" rx="3.4" ry="2.7" fill="#8d5cc9"/><ellipse cx="16.5" cy="16" rx="3.4" ry="2.7" fill="#8d5cc9"/>', dots: '<circle cx="5" cy="13" r="2.4" fill="#fffaf4"/><circle cx="12" cy="13" r="2.4" fill="#fffaf4"/><circle cx="19" cy="13" r="2.4" fill="#fffaf4"/>' };
  function act(e, mood, move, ms = 900, emo) {
    const f = e.querySelector('.fc'), src = mood && A.face && A.face(e.g.g, mood); clearTimeout(e.ft); e.busy = Date.now() + ms;
    if (src) { f.src = src; f.classList.add('on'); e.ft = setTimeout(() => f.classList.remove('on'), ms); }
    if (calm) return; const g = e.querySelector('.g'), m = ACT[move]; if (m && g.animate) g.animate(m.slice(1).map(transform => ({ transform })), { duration: m[0], easing: 'ease-in-out' });
    if (emo) { const x = el(`<svg class="emo" viewBox="0 0 24 24" stroke="#6b3a26" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${EMO[emo]}</svg>`); g.append(x); setTimeout(() => x.remove(), 1300); }
  }
  function live() {
    setTimeout(live, 600 + Math.random() * 1100); if (document.hidden || cur || !$('#board').clientWidth) return;
    const L = odEls.filter(e => e && e.isConnected && !e.classList.contains('out') && !(e.busy > Date.now())), e = L[Math.floor(Math.random() * L.length)]; if (!e) return;
    const r = Math.random(), blink = () => { act(e, 'blink', '', 150); if (Math.random() < 0.3) setTimeout(() => e.isConnected && act(e, 'blink', '', 130), 290); };
    if (calm) return blink();
    if (e.classList.contains('ok')) return r < 0.35 ? act(e, 'wow', 'hop2', 900) : r < 0.6 ? act(e, 'shy', 'shake', 900, 'heart') : r < 0.8 ? act(e, 'look', 'lean', 1000) : undefined; // 货做好了，等着拿
    if (r < 0.46) return blink(); if (r < 0.62) return act(e, 'look', 'lean', 1300); if (r < 0.72) return act(e, 'look', 'peek', 1300); if (r < 0.8) return act(e, 'shy', 'sway', 1800, 'note'); if (r < 0.87) return act(e, '', 'hop', 520); if (r < 0.92) return act(e, 'blink', 'tilt', 900, 'dots');
    act(e, 'talk', 'tilt', 1000); const o = L[(L.indexOf(e) + 1) % L.length]; if (o !== e) setTimeout(() => o.isConnected && act(o, o.classList.contains('ok') ? 'shy' : 'talk', 'hop', 800), 900); // 和旁边那位聊两句
  }
  setTimeout(live, 1500);
  let sayT;
  function say(at, who, text) {
    document.querySelectorAll('.say').forEach(x => x.remove());
    const b = el('<div class="say"><b></b><span></span></div>'); b.firstChild.textContent = who; b.lastChild.textContent = text; $('#app').append(b);
    const R0 = $('#app').getBoundingClientRect(), r = at.getBoundingClientRect();
    b.style.left = Math.max(8, Math.min(R0.width - b.offsetWidth - 8, r.left - R0.left + r.width / 2 - b.offsetWidth / 2)) + 'px'; b.style.top = r.bottom - R0.top + 6 + 'px';
    clearTimeout(sayT); sayT = setTimeout(() => b.remove(), 2600);
  }
  // ---------- 制作台：材料拖上来，凑齐了在台子上点「制作」 ----------
  const WHY = { full: () => '台子放满了，点「制作」，或者先拿下来', none: (x, B) => `${B.name}用不上${meta(C.code(x)).name}`, low: x => `${meta(C.code(x)).name}级别不够，再合大一点`, high: x => `${meta(C.code(x)).name}级别太高了，配方要正好的级别`, mix: () => '和台上的材料凑不成一样东西' };
  function loadOn(a, t) {
    const x = S.b[a], B = D.BENCH[S.b[t].t], r = C.load(S, a, t);
    if (r.err) { sfx.no(); toast(WHY[r.err](x, B)); return refresh(); }
    sel = t; refresh(); anim(t, r.ready ? 'pop' : 'hit'); if (r.ready) sfx.ready(); else sfx.put();
  }
  function takeOff(t, n) { const e = C.unload(S, t, n); if (e < 0) { sfx.no(); return toast('棋盘满了，没地方放'); } sfx.tap(); refresh(); flyIn(e, t); }
  function craftAt(t) {
    const r = C.craft(S, t, now()); lastAct = now(); if (!r) return; if (r.err) { sfx.no(); return toast(`台子正忙，${leftS(S.b[t])}`); }
    if (S.tut < 4) sel = -1; refresh(); anim(t, 'pop'); sfx.work(S.b[t].t);
    if (r.kept) { flyIn(r.kept.i, t); toast(`好台子省料，省下一份${meta(C.code(r.kept.it)).name}`); }
  }
  // 用一张加速券，这张台子快 1 分钟
  function hurry(t) {
    const r = C.hurry(S, t, now()); lastAct = now();
    if (r.err === 'done') { sfx.no(); return toast('已经做好了，腾一格就出来'); }
    if (r.err) { sfx.no(); return open({ soft: 1, html: `${X}<img class="hero s" alt="" src="${A.item('fast')}"><h2>加速券用完了</h2><p>一张能让制作台快 1 分钟\n每装修完一层送 ${C.TIX} 张，也能用钻石换</p><div class="row"><button class="btn w" data-x>慢慢等</button><button class="btn" id="bf">${A.icon('dia')}去换</button></div>`, on: k => { k.querySelector('#bf').onclick = () => { close(); shop('item'); }; } }); }
    sfx.fast(); anim(t, 'hit'); sparkle(t); info(); save(); if (r.left) { sync(); toast(`快了 1 分钟，${leftS(S.b[t])}`); } else setTimeout(cooks, 260);
  }
  let busy = false;
  function give(i) {
    if (busy) return; const r = C.deliver(S, i); if (!r) return; busy = true; lastAct = now();
    const card = odEls[i], gb = card.querySelector('.g');
    r.items.forEach(x => { const e = els.get(x.it.id); if (e) fly(srcOf(x.it), e, gb, 1, c); });
    act(card, 'shy', '', 600, 'heart'); sfx.sell(r.o.hi); fly(COIN, card, $('#coin'), r.o.hi ? 12 : 6, 26); card.classList.remove('ok'); card.classList.add('out'); card.querySelector('.desk').style.visibility = 'hidden';
    if (S.tut === 2) S.tut = 3;
    sel = -1; sync(); top(); info(); save();
    setTimeout(() => { busy = false; orders(i); if (r.tea != null) anim(r.tea, 'pop'); if (r.blind) { refresh(); toast('顾客送来一个快递盲盒'); } if (r.part) { const got = C.drainInbox(S); refresh(); got.forEach(x => { flyIn(x, 3); anim(x, 'pop'); }); toast(r.part.gem ? `台子都满级了，改送 ${r.part.gem} 颗钻石` : got.length || !r.part.l ? '顾客送来一个制作台零件' : '有零件等着，先腾一格出来'); } }, calm ? 0 : 430);
    r.ups.forEach(u => queue(() => ({ html: `<img class="hero s" alt="" src="${A.gooseUri('keeper', 'happy')}"><h2>店长升到 ${u.lv} 级</h2><p>金币 +${u.coin}，体力 +30</p><div class="rc"><div class="rw"><img alt="" src="${A.item(u.part.gem ? 'dia' : 'z' + u.part.l)}"><span><b>${u.part.gem ? `钻石 +${u.part.gem}` : `送你一个${meta('z' + u.part.l).name}`}</b>${u.part.gem ? '制作台都满级了，零件换成钻石' : `拖到 ${u.part.l} 级的制作台上，台子就升级`}</span></div></div>${D.GEN_LV.includes(u.lv) ? `<p class="note">材料箱现在能升到 ${D.GEN_LV.indexOf(u.lv) + 2} 级了</p>` : ''}<button class="btn" data-x>好耶</button>`, snd: 'win', end: () => { C.drainInbox(S).forEach(x => setTimeout(() => anim(x, 'pop'))); refresh(); } })));
  }

  // ---------- 底部信息栏 ----------
  let tipN = Math.floor(Math.random() * 6);
  const TUT = ['点两下皮料架，它会掉出皮料', '把两块一样的皮料拖到一起，合成下一级', '把皮料和铆钉拖到左边的缝纫台上', '金币够了，点左边去装修商场'];
  const tips = () => D.TIPS.concat(D.SKINS.find(x => x.id === S.skin).lines, D.MALLS[S.cur].tips || [], D.MALLS[S.cur].tips || []);
  // ---------- 今日小任务 ----------
  const jobName = t => ({ order: `接待 ${t.goal} 位顾客`, make: `做好 ${t.goal} 件货`, merge: `合成 ${t.goal} 次`, tap: `点材料箱 ${t.goal} 次`, tea: `领 ${t.goal} 杯免费奶茶`, lvl: `合出一个 ${t.c} 级材料`, good: t.id === 'good' && ('hsk'.includes(t.c) ? `做 ${t.goal} 双${t.c === 'h' ? '女鞋' : D.CHAINS[t.c].name}` : `做 ${t.goal} 件${D.CHAINS[t.c].name}`) })[t.id];
  const jobKs = c => Object.keys(D.RECIPES).filter(k => k[0] === c && C.canMake(S, k)); // 某一类里现在能做的货
  const jobPic = t => t.id === 'order' ? A.gooseUri('lady', 'happy') : A.item({ make: 'd3', merge: 'l3', tap: 'gl', tea: 'w2' }[t.id] || (t.id === 'lvl' ? 'l' + t.c : jobKs(t.c)[0]));
  const prize = o => o.part ? o.part.gem ? `${o.part.gem} 颗钻石` : meta('z' + o.part.l).name : o.coin ? `${big(o.coin)} 金币` : `${o.gem} 颗钻石`;
  function jobs() {
    if (!S.day || cur) return; sfx.tap();
    const draw = k => {
      const gifts = [[C.partsDone(S) ? 'dia' : 'z1', C.partsDone(S) ? '钻石' : '制作台零件'], ['c1', big(C.jobCoin(S)) + ' 金币'], ['dia', '3 颗钻石']];
      k.innerHTML = `${X}<h2>今日小任务</h2><p>不着急，慢慢玩就能做完，半夜 12 点换新的</p><div class="rc">${S.day.t.map((t, i) => { const ok = t.n >= t.goal; return `<div class="rw${t.got ? ' on' : ok ? ' rd' : ''}"${t.id === 'good' ? ` data-w="${t.c}"` : ''}><img alt="" src="${jobPic(t)}"><span><b>${jobName(t)}</b><p class="pg"><i style="width:${Math.round(100 * t.n / t.goal)}%"></i></p><small>${t.n}/${t.goal}　奖励：${gifts[i][1]}</small></span>${t.got ? A.icon('check') : ok ? `<button class="btn g" data-c="${i}">领取</button>` : `<img class="gf" alt="" src="${A.item(gifts[i][0])}">`}</div>`; }).join('')}</div><div class="rc"><div class="rw${S.day.all ? ' on' : ' al'}"><img alt="" src="${A.item('y1')}"><span><b>${S.day.all ? '今天的都做完啦' : '三个都领完'}</b><small>${S.day.all ? '明天再来，有新的' : '再送 5 颗钻石和一个快递盲盒'}</small></span>${S.day.all ? A.icon('check') : `<em>${S.day.t.filter(t => t.got).length}/3</em>`}</div></div><button class="btn ${C.jobReady(S) ? 'w' : ''}" data-x>${C.jobReady(S) ? '先放着' : '知道了'}</button>`;
      k.querySelectorAll('[data-x]').forEach(b => b.onclick = close);
      k.querySelectorAll('[data-w]').forEach(b => b.onclick = e => { if (!e.target.closest('button')) toast('这些都算：' + jobKs(b.dataset.w).slice(0, 4).map(x => meta(x).name).join('、') + (jobKs(b.dataset.w).length > 4 ? '等等' : ''), '', null, 3000); });
      k.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
        const o = C.claim(S, +b.dataset.c); if (!o) return; o.all ? (sfx.win(), confetti()) : sfx.coin(); refresh(); draw(k); toast(o.all ? `拿到 ${prize(o)}，再送 5 颗钻石和一个盲盒` : `拿到 ${prize(o)}`);
      });
    };
    open({ soft: 1, jobs: 1, html: '', on: draw });
  }
  // 每秒看一次：新的一天换任务；刚做完的提醒去领
  function dayCheck() {
    const first = !S.day, d = C.daily(S, now());
    if (d) { if (d.old.length) setTimeout(() => toast(`昨天忘了领的奖励已经收好：${d.old.map(prize).join('、')}`, '看新任务', jobs), 600); else if (first && !cur && !Q.length) toast('以后每天有三个小任务', '看看', jobs, 6000); refresh(); }
    if (S.ping) { const t = S.ping; delete S.ping; if (!t.got && !(cur && cur.jobs)) toast(`小任务完成：${jobName(t)}`, '去领奖', jobs); if (S.b[sel] == null && !document.body.classList.contains('m')) info(); save(); }
  }
  function info() {
    const b = $('#info'), it = S.b[sel]; b.textContent = ''; b.onclick = null;
    const put = (img, title, sub, lv) => { if (img) { const i = el('<img alt="">'); i.src = img; b.append(i); } const t = el('<div class="tx"></div>'); if (title) { const h = el('<b></b>'); h.textContent = title; t.append(h); } const p = el('<span></span>'); if (lv) { const m = el('<em></em>'); m.textContent = lv; p.append(m); } p.append(sub); t.append(p); b.append(t); return t; };
    const btn = (html, cls, fn) => { const x = el(`<button class="btn ${cls}">${html}</button>`); x.onclick = e => { e.stopPropagation(); fn(e); }; b.append(x); }; // 不往外传：不然点完按钮，信息栏换成小任务，同一下会把小任务点开
    if (!it && S.tut >= 4 && S.day && C.jobReady(S)) { const t = S.day.t.find(x => x.n >= x.goal && !x.got); put(jobPic(t), '小任务做好了', jobName(t)); b.onclick = jobs; b.append(el('<button class="btn g">领奖</button>')); return; }
    if (!it) { const t = put(A.gooseUri('keeper'), '', S.tut === 3 && C.taskInfo(S) && S.coin < C.taskInfo(S).cost ? '继续接单，攒够金币就能装修商场' : S.tut === 2 && S.orders.some(o => C.have(S, o.need)[0] >= 0) ? '做好啦，点绿色「交货」' : S.tut === 2 && S.b.some(x => x && x.mk) ? '缝纫台开工了，等几秒就好' : S.tut === 2 && S.b.some(x => x && x.k === 'w' && C.result(S, x)) ? '材料齐了，点两下缝纫台，开始做' : S.tut < 4 ? TUT[S.tut] : tips()[tipN % tips().length]); t.style.fontSize = innerWidth < 350 ? '13px' : '15px'; t.style.color = 'var(--k)'; if (S.tut >= 4 && S.day) { const D3 = S.day.t, d = D3.filter(x => x.got).length, j = !S.day.all && tipN % 2 === 0 && D3.filter(x => !x.got)[(tipN >> 1) % D3.filter(x => !x.got).length]; b.onclick = jobs; b.firstChild.remove(); b.prepend(el(`<div class="jb"><img alt="" src="${j ? jobPic(j) : A.gooseUri('keeper')}"><u>${d}/3</u></div>`)); if (j) { const tx = el(`<div class="tx"><span></span><b></b><p class="pg"><i style="width:${Math.round(100 * j.n / j.goal)}%"></i></p></div>`); tx.firstChild.textContent = `今日小任务　${j.n}/${j.goal}`; tx.children[1].textContent = jobName(j); t.replaceWith(tx); } } return; }
    if (it.k === 'x') return put(srcOf(it), it.blind ? '快递盲盒' : '没拆的快递', it.blind ? '在紧挨着它的格子里合成一次就打开，里面都是好东西' : `在紧挨着它的格子里合成 ${it.hp} 次就打开，斜着不算`);
    const speedBtn = t => S.tut >= 4 && btn(`<span>加速<br><img alt="加速券" src="${A.item('fast')}">${S.tix}</span>`, 'g sp', () => hurry(t));
    if (it.k === 'w') {
      const B = D.BENCH[it.t], z = partFor(it), up = it.l < C.BMAX, on = it.in || [];
      if (on.length) { // 台子上有材料：点材料拿下来，凑齐了就能做
        const rd = C.result(S, it), t = sel, box = el('<div class="ld"></div>');
        on.forEach((x, n) => { const q = el(`<button aria-label="拿下${meta(C.code(x)).name}"><img alt="" src="${A.item(C.code(x))}"><s>×</s></button>`); q.onclick = () => takeOff(t, n); box.append(q); }); b.append(box);
        const tx = el('<div class="tx"><span></span></div>'); tx.firstChild.textContent = it.mk ? leftS(it) : rd ? meta(rd).name : '还差材料，继续拖上来'; if (it.mk) tx.firstChild.id = 'mkT'; tx.firstChild.style.fontSize = '14px'; if (on.length < 3) b.append(tx); else box.style.flex = 1;
        if (rd) it.mk ? speedBtn(t) : btn('制作', 'mk2', () => craftAt(t)); else it.mk ? speedBtn(t) : btn('配方', 'w', () => bench(it.t)); return;
      }
      if (it.mk) { put(A.item(it.mk.k), meta(it.mk.k).name, leftS(it)).querySelector('span').id = 'mkT'; S.tut < 4 ? btn('配方', 'w', () => bench(it.t)) : speedBtn(sel); return; } // 再点一次台子就是配方
      put('', B.name, z >= 0 ? '能升级了' : '把材料拖上来做东西', it.l + '级');
      if (z >= 0) btn('升级', 'g', () => fitPart(z, S.b.indexOf(it))); btn('配方', z >= 0 ? 'w' : 'g', () => bench(it.t)); return;
    }
    if (it.k === 'g') {
      const ch = D.CHAINS[it.c], l = S.gl[it.c], cost = C.genCost(S, it.c), lock = C.genLock(S, it.c);
      put('', ch.gen, `再点一下出${ch.name}`, l + '级'); if (S.tut < 2) return; btn('详情', 'w', () => boxCard(it.c));
      if (lock) btn(`<span>${lock}级店长<br>可升级</span>`, 'no', () => { sfx.no(); toast(`店长到 ${lock} 级，${ch.gen}才能升到 ${l + 1} 级`); });
      else if (cost) btn(`<span>升级<br>${cost}</span>`, S.coin >= cost ? 'g' : 'no', () => { if (C.upgrade(S, it.c)) { sfx.win(); anim(sel, 'pop'); toast(`${ch.gen}升到 ${l + 1} 级，掉的材料更好了`); refresh(); } else { sfx.no(); toast(`还差 ${cost - S.coin} 金币`); } });
      return;
    }
    const k = C.code(it), m = meta(k), i = sel;
    const whos = S.orders.map(o => o.need[0]).filter(x => C.have(S, [x])[0] < 0), who = C.isMat(it) && whos.find(x => C.leaves(S, x).includes(k));
    const pt = C.isPart(it), go = who && C.benchesOf(S, it).map(i => D.BENCH[S.b[i].t].name)[0];
    put('', m.name, pt ? S.b.some(x => x && x.k === 'w' && C.canMerge(it, x)) ? `拖到 ${m.l} 级制作台上就升级` : `没有 ${m.l} 级的台子，合大或卖掉` : who ? m.ch.goods ? '拿到包装台，包成礼盒再交货' : `${go ? `拖到${go}，` : ''}做${meta(who).name}要用` : m.desc, m.ch.goods ? '成品' : m.l === C.maxL(it.c) ? '顶级' : m.l + '级');
    if (C.canCut(S, it)) btn('拆开', 'w', () => { const r = C.cut(S, i); if (r.err) { sfx.no(); toast('棋盘满了，没地方放'); return; } sfx.box(); sel = -1; refresh(); flyIn(r.at[1], i); r.at.forEach(x => anim(x, 'pop')); toast(`拆成了两个${meta(it.c + (it.l - 1)).name}`); });
    if (m.ch.use) btn(m.ch.use === 'energy' ? `<span>喝掉<br>+${m.ch.val[m.l - 1]}</span>` : `<span>收下<br>+${m.ch.val[m.l - 1]}</span>`, 'g', () => useIt(i));
    else btn(pt ? `<span>卖掉<br>${A.icon('dia')}+${C.sellPrice(S, it)}</span>` : `<span>卖掉<br>+${C.sellPrice(S, it)}</span>`, 'w', () => {
      const e = els.get(it.id), r = C.sell(S, i); if (!r) return; pt ? fly(A.item('dia'), e, $('#menu'), 2, 24) : fly(COIN, e, $('#coin'), 2, 24); sfx.coin(); sel = -1; refresh();
      toast(pt ? `${m.name}换了 ${r.v} 颗钻石` : `卖掉了${m.name}`, '撤销', () => { if (C.unsell(S, r)) { refresh(); toast('拿回来了'); } else { sfx.no(); toast(S[r.by] < r.v ? '钱已经花掉了，拿不回来' : '棋盘满了，没地方放'); } });
    });
  }
  function useIt(i) {
    const e = els.get(S.b[i].id), src = srcOf(S.b[i]), r = C.use(S, i); if (!r) return;
    if (r.kind === 'energy') { fly(src, e, $('#en'), 1, c); sfx.sip(); } else { fly(COIN, e, $('#coin'), 5, 26); sfx.coin(); }
    sel = -1; refresh();
  }
  let toT;
  function toast(t, act, fn, ms = act ? 4200 : 2200) {
    const b = $('#toast'); b.textContent = t; b.classList.toggle('act', !!act);
    if (act) { const x = el('<button></button>'); x.textContent = act; x.onclick = () => { b.classList.remove('on', 'act'); fn(); }; b.append(x); }
    b.classList.add('on'); clearTimeout(toT); toT = setTimeout(() => b.classList.remove('on', 'act'), ms);
  }
  function refresh() { C.drainInbox(S).forEach(i => setTimeout(() => anim(i, 'pop'))); sync(); orders(); top(); info(); save(); }

  // ---------- 触摸 ----------
  const cellAt = e => { const r = lay.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / c), y = Math.floor((e.clientY - r.top) / c); return x < 0 || y < 0 || x >= C.W || y >= C.H ? -1 : y * C.W + x; };
  const inBox = (e, q) => { const r = $(q).getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
  let overEl = null, lit = [];
  // 拖到能合成的位置时，让会被震到的箱子晃起来；这次就能打开的还会发亮
  const light = at => { lit.forEach(e => e.classList.remove('near', 'open')); lit = at < 0 ? [] : C.boxesBy(S, at).map(i => { const e = els.get(S.b[i].id); e.classList.add('near'); if (S.b[i].hp === 1) e.classList.add('open'); return e; }); };
  board.addEventListener('pointerdown', e => {
    if (drag || e.button) return; const i = cellAt(e); lastAct = now(); if (i < 0) return;
    const it = S.b[i]; if (!it) { sel = -1; sync(); info(); return; }
    drag = { i, id: it.id, x: e.clientX, y: e.clientY, on: false, pid: e.pointerId, fixed: it.k === 'x' }; try { board.setPointerCapture(e.pointerId); } catch (x) { }
  });
  board.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid || drag.fixed) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, x = els.get(drag.id); if (!x) return;
    if (!drag.on) { if (Math.hypot(dx, dy) < 7) return; drag.on = true; x.classList.add('drag'); S.b.forEach(w => w && w.k === 'w' && (C.canMerge(S.b[drag.i], w) || !C.loadErr(S, S.b[drag.i], w)) && els.get(w.id).classList.add('take')); sel = -1; selBox.style.display = 'none'; lay.querySelectorAll('.glow').forEach(w => w.classList.remove('glow')); }
    const [a, b] = xy(drag.i); x.style.transform = `translate3d(${a + dx}px,${b + dy}px,0)`;
    const t = cellAt(e), o = t >= 0 && t !== drag.i && (C.canMerge(S.b[drag.i], S.b[t]) || S.b[t] && S.b[t].k === 'w' && !C.loadErr(S, S.b[drag.i], S.b[t])) ? els.get(S.b[t].id) : null;
    if (o !== overEl) { overEl && overEl.classList.remove('over'); o && o.classList.add('over'); overEl = o; light(o && S.b[t].k === S.b[drag.i].k ? t : -1); }
    $('#store').classList.toggle('over', S.b[drag.i].k === 'i' && inBox(e, '#store'));
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.pid) return; const d = drag; drag = null; lastAct = now();
    overEl && overEl.classList.remove('over'); overEl = null; light(-1); $('#store').classList.remove('over'); lay.querySelectorAll('.take').forEach(x => x.classList.remove('take'));
    const x = els.get(d.id); x && x.classList.remove('drag');
    if (e.type === 'pointercancel') return refresh();
    if (!d.on) return tap(d.i);
    if (inBox(e, '#store')) {
      if (C.stash(S, d.i)) { sfx.box(); toast('已放进仓库'); } else { sfx.no(); toast(S.b[d.i].k !== 'i' ? '工作台不能收进仓库' : '仓库满了'); }
      return refresh();
    }
    const t = cellAt(e); if (t < 0) return refresh();
    if (t !== d.i && C.isMat(S.b[d.i]) && S.b[t] && S.b[t].k === 'w') return loadOn(d.i, t);
    if (t !== d.i && C.twins(S.b[d.i], S.b[t]) && !C.canMerge(S.b[d.i], S.b[t])) { sfx.no(); toast('台上的东西先做完或拿下来，两张才能合'); return refresh(); }
    const r = C.move(S, d.i, t);
    if (r.bench) { if (r.type === 'merge') return fitted(t, r); sfx.no(); toast(r.bench.l >= C.BMAX ? `${D.BENCH[r.bench.t].name}已经满级了` : `${r.bench.l} 级的台子，要用${meta('z' + r.bench.l).name}升级`); return refresh(); }
    if (r.type === 'merge') {
      sfx.merge(r.it.l); sel = t; if (S.tut === 1) { S.tut = 2; sel = -1; } // 教学时底部留给提示语
      const ping = S.ping; refresh(); anim(t, 'pop'); sparkle(t); // 小任务完成的提示优先，别被下面的提示盖住
      if (r.opened.length) { setTimeout(sfx.box, 260); r.opened.forEach(i => { anim(i, 'pop'); sparkle(i); }); } r.hit.forEach(i => anim(i, 'hit'));
      if (ping); else if (r.opened.length && S.n.box === r.opened.length) toast('箱子开了！在箱子旁边合成，就能拆快递');
      else if (!S.n.box && !r.hit.length && S.n.merge % 4 === 2 && S.b.some(x => x && x.k === 'x')) toast('挪到箱子旁边再合成，就能拆快递');
      if (r.fresh && C.bag(r.it.c) && r.it.l >= 4) found(C.code(r.it));
    } else { if (r.type !== 'none') { sel = t; sfx.tap(); } refresh(); }
  };
  board.addEventListener('pointerup', end); board.addEventListener('pointercancel', end);
  document.addEventListener('touchmove', e => { if (!e.target.closest('#view,#card')) e.preventDefault(); }, { passive: false });
  for (const g of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(g, e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });

  // 零件装到制作台上
  function fitPart(z, w) { if (z < 0 || w < 0) return; const e = els.get(S.b[z].id), te = els.get(S.b[w].id); if (e && te) fly(srcOf(S.b[z]), e, te, 1, c); fitted(w, C.move(S, z, w)); }
  function fitted(t, r) {
    sel = t; refresh(); anim(t, 'pop'); sparkle(t); sfx.up(); r.opened.forEach(i => { anim(i, 'pop'); sparkle(i); }); r.hit.forEach(i => anim(i, 'hit'));
    const p = C.perk(r.bench.l); toast(`${D.BENCH[r.bench.t].name}升到 ${r.bench.l} 级，做得快 ${p.fast}%，多卖 ${p.sell}%，${p.save}% 机会省料`);
    if (r.gem != null) queue(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.item('dia')}"><h2>制作台全满级</h2><p>这栋楼的台子都升到顶了。\n以后的零件直接换成钻石${r.gem ? `，这次先换了 ${r.gem} 颗` : ''}</p><button class="btn" data-x>收下</button>` }));
  }
  function tap(i) {
    const it = S.b[i]; if (!it) return refresh();
    // 工作台和材料箱：第一下只选中看信息，再点才打开或出材料
    const again = sel === i;
    if ((it.k === 'w' || it.k === 'g') && !again) { sel = i; sfx.tap(); sync(); info(); anim(i, 'tap'); return; }
    if (it.k === 'w') { if (C.result(S, it)) return craftAt(i); anim(i, 'tap'); return S.tut < 3 ? undefined : bench(it.t, i); }
    if (it.k === 'g') {
      const r = C.produce(S, i); sel = i;
      if (r.err === 'energy') { sfx.no(); refresh(); return noEnergy(); }
      if (r.err === 'full') { sfx.no(); toast('棋盘满了，先合一合、卖一卖'); return refresh(); }
      sfx.out(); if (S.tut === 0) S.tut = 1; if (S.tut < 2) sel = -1; refresh(); anim(i, 'tap'); flyIn(r.to, i); return;
    }
    if (again && it.k === 'i' && D.CHAINS[it.c].use) return useIt(i);
    if (again && it.k === 'i' && S.tut >= 4) { sfx.tap(); return howto(C.code(it)); } // 再点一次：合成路线
    sel = i; sfx.tap(); sync(); info(); anim(i, it.k === 'x' ? 'hit' : 'tap');
  }
  function sparkle(i) {
    if (calm) return; const [x, y] = xy(i);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + Math.random(), s = el(`<div style="position:absolute;left:0;top:0;width:8px;height:8px;border-radius:50%;background:${['#ffd84f', '#ff7d97', '#fff'][k % 3]};z-index:8;pointer-events:none"></div>`); lay.append(s);
      const m = x + c / 2 - 4, n = y + c / 2 - 4; s.animate([{ transform: `translate(${m}px,${n}px)` }, { transform: `translate(${m + Math.cos(a) * c * .8}px,${n + Math.sin(a) * c * .8}px) scale(.2)`, opacity: .4 }], { duration: 380, easing: 'ease-out' }).onfinish = () => s.remove();
    }
  }

  // ---------- 弹窗 ----------
  const Q = []; let cur = null;
  const queue = f => { Q.push(f); if (!cur) setTimeout(next, 500); };
  function next() { if (cur || !Q.length) return; const o = Q.shift()(); if (o) open(o); else next(); }
  function open(o) {
    cur = o; const k = $('#card'); k.innerHTML = o.html; $('#dlg').classList.add('on'); if (o.snd) setTimeout(sfx[o.snd], 420); // 等前一个声音（做好了、合成）响完
    k.style.animation = 'none'; k.offsetWidth; k.style.animation = '';
    k.querySelectorAll('[data-x]').forEach(b => b.onclick = close); o.on && o.on(k); k.scrollTop = 0;
  }
  function close() { const o = cur; cur = null; $('#dlg').classList.remove('on'); o && o.end && o.end(); lastAct = now(); setTimeout(next, 120); }
  $('#dlg').onclick = e => { if (e.target.id === 'dlg' && cur && cur.soft) close(); };
  const X = '<button class="x" data-x aria-label="关闭">×</button>';

  function found(k) {
    const m = meta(k), gain = C.recipe(k) ? 10 + C.units(k) : m.l * 5; S.coin += gain; S.seen[k] = 2; save();
    queue(() => ({ snd: 'win', html: `<div class="burst"><img class="hero" alt="" src="${A.item(k)}"></div><h2>${m.name}</h2><p>${m.desc}</p><button class="btn" data-x>${A.icon('coin')}收下 +${gain}</button>`, end: () => { fly(COIN, $('#board'), $('#coin'), 5, 26); top(); } }));
  }
  function noEnergy() {
    const rdy = C.teaReady(S, now()), n = C.TEA.length - C.teaHad(S, now());
    open({ soft: 1, html: `${X}<img class="hero s" alt="" src="${A.item('w2')}"><h2>店长累了</h2><p>${rdy ? `喝杯免费奶茶，马上满血复活\n今天还有 ${n} 杯` : `体力每 2 分钟回 1 点，棋盘上的奶茶也能喝\n${n ? `免费奶茶今天还有 ${n} 杯，下一杯在做` : '今天的免费奶茶喝完了，明天再来'}`}</p><div class="row"><button class="btn ${rdy ? 'g' : 'w'}" id="nt">${rdy ? '干杯 +40' : '歇一会儿'}</button><button class="btn" id="nd">${A.icon('dia')}钻石换体力</button></div>`, on: k => { k.querySelector('#nt').onclick = () => { close(); if (rdy) drink(); }; k.querySelector('#nd').onclick = () => { close(); shop('item'); }; } });
  }
  function drink() { teaLog(); if (C.freeTea(S, now())) { teaLog(); fly(A.item('w2'), $('#tea'), $('#en'), 1, 36); sfx.sip(); const n = C.TEA.length - C.teaHad(S, now()); toast(n ? `体力 +40，今天还有 ${n} 杯` : '体力 +40，今天的喝完了'); top(); save(); } else { sfx.no(); toast(C.teaHad(S, now()) < C.TEA.length ? '下一杯还在做，越往后做得越久' : '今天 5 杯都喝完了，明天再来'); } }
  $('#tea').onclick = drink;
  // 不剧透（用户要求）：见过的、顾客正在要的才露出来；没做过的成品，要等它的材料全都见过才露面
  const known = k => !!S.seen[k] || S.orders.some(o => o.need[0] === k || C.leaves(S, o.need[0]).includes(k));
  const bare = k => known(k) || !!C.recipe(k) && C.recipe(k).every(bare);
  const face = k => bare(k) ? `<img alt="${meta(k).name}" src="${A.item(k)}">` : '<u class="qm" aria-label="还没见过">?</u>';
  // 一件成品的配方：要什么、有没有、在哪儿出
  function rows(k) {
    const at = C.mats(S, k);
    return C.recipe(k).map((x, q) => {
      const m = meta(x), on = at[q] >= 1000, it = on || S.b[at[q]];
      const B = C.recipe(x) && D.BENCH[C.benchFor(x)], note = C.isCooking(at[q]) ? '正在做' : on ? '已经放在台子上了' : it ? '有了' : B ? `先用${B.name}做，点这里看配方` : S.gl[x[0]] ? `${m.ch.gen}出${m.ch.name}，正好 ${m.l} 级` : m.ch.gen + '还没解锁';
      return `<div class="rw${it ? ' on' : ''}"${bare(x) ? ` data-k="${x}"` : ''}>${face(x)}<span><b>${bare(x) ? m.name : `没见过的${m.ch.name}`}</b>${note}</span>${it ? A.icon('check') : `<em>${B ? '成品' : m.l + '级'}</em>`}</div>`;
    }).join('');
  }
  const ready = k => C.canMake(S, k) && C.mats(S, k).every(i => i >= 0 && !C.isCooking(i));
  function recipeCard(k) {
    const m = meta(k), B = D.BENCH[C.benchFor(k)];
    open({ soft: 1, html: `${X}<img class="hero s" alt="" src="${A.item(k)}"><h2>${m.name}</h2><p>${m.desc}</p><div class="rc">${rows(k)}</div><p class="note">${C.canMake(S, k) ? `把${B.wrap ? '它们' : '材料'}拖到${B.name}上，再点「制作」，${C.secs(k, C.benchLv(S, C.benchFor(k)))} 秒做好` : '继续装修，就能做它了'}</p>${usedIn(k, '还能拿来做')}<button class="btn" data-x>知道了</button>`, on: links });
  }
  // 弹窗里点一样东西，就接着看它的路线
  const links = e => e.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { sfx.tap(); close(); howto(x.dataset.k); });
  const usesOf = k => Object.keys(D.RECIPES).filter(x => C.recipe(x).includes(k) && C.canMake(S, x) && bare(x));
  const waiting = () => S.orders.map(o => o.need[0]).filter(k => C.have(S, [k])[0] < 0).flatMap(k => [k, ...C.leaves(S, k).filter(x => C.recipe(x) && C.have(S, [x])[0] < 0)]);
  function usedIn(k, title) {
    const want = waiting(), L = usesOf(k).sort((a, b) => want.includes(b) - want.includes(a) || C.units(a) - C.units(b)), more = L.length - 6; if (!L.length) return '';
    return `<div class="chain"><h3>${title}</h3></div><div class="bl" style="margin-top:5px">${L.slice(0, 6).map(x => `<button data-k="${x}"><img alt="" src="${A.item(x)}"><span><b>${meta(x).name}</b>${want.includes(x) ? '<em>顾客在等</em>' : ''}</span>${C.recipe(x).map(y => `<i class="${y === k ? 'on' : ''}">${face(y)}</i>`).join('')}</button>`).join('')}</div>${more > 0 ? `<p class="note">还有 ${more} 款也用得上，点制作台能看到</p>` : ''}`;
  }
  // 材料箱详情：每一级各出什么、升级后怎么变
  function boxCard(c0) {
    const ch = D.CHAINS[c0], l = S.gl[c0], cost = C.genCost(S, c0), lock = C.genLock(S, c0), a = D.DROPS[l - 1], b = cost ? D.DROPS[l] : a, pc = x => Math.round((x || 0) * 100) + '%';
    open({ soft: 1, html: `${X}<img class="hero s" alt="" src="${A.item('g' + c0)}"><h2>${ch.gen}</h2><p>${l} 级，每次用 1 点体力，出一个${ch.name}</p><div class="rc">${ch.items.map((m, i) => a[i] || b[i] ? `<div class="rw">${face(c0 + (i + 1))}<span><b>${bare(c0 + (i + 1)) ? m[0] : '还没见过'}</b>${i + 1} 级</span><em>${pc(a[i])}${cost ? ` → ${pc(b[i])}` : ''}</em></div>` : '').join('')}</div>${cost ? `<p class="note">箭头后面是升到 ${l + 1} 级以后的机会。顾客正缺的低级材料会更容易出</p>${lock ? `<button class="btn no" id="bu">店长 ${lock} 级可升级</button>` : `<button class="btn ${S.coin >= cost ? 'g' : 'no'}" id="bu">升级 ${A.icon('coin')}${cost}</button>`}` : '<p class="note">已经满级了</p><button class="btn" data-x>知道了</button>'}`, on: k => {
      const u = k.querySelector('#bu'); if (u) u.onclick = () => { if (!C.upgrade(S, c0)) { sfx.no(); return toast(lock ? `店长到 ${lock} 级，${ch.gen}才能升到 ${l + 1} 级` : `还差 ${cost - S.coin} 金币`); } close(); sfx.win(); refresh(); toast(`${ch.gen}升到 ${l + 1} 级，出的材料更好了`); };
    } });
  }
  // 一张制作台：等级、怎么升级、现在能做的成品
  function bench(t, at0 = S.b.findIndex(x => x && x.k === 'w' && x.t === t)) {
    const B = D.BENCH[t], wi = at0, lv = wi >= 0 ? S.b[wi].l : C.benchLv(S, t), z = wi >= 0 ? partFor(S.b[wi]) : -1, pk = C.perk(lv), nx = C.perk(lv + 1), left = D.PART_EVERY - S.n.order % D.PART_EVERY;
    const lvl = `<p>${lv} 级　${lv > 1 ? `做得快 ${pk.fast}%，多卖 ${pk.sell}%，${pk.save}% 机会省料` : '做' + makes(B)}</p>` + (lv < C.BMAX ? `<div class="rc"><div class="rw${z >= 0 ? ' on' : ''}"><img alt="" src="${A.item('z' + lv)}"><span><b>${meta('z' + lv).name}${z >= 0 ? '' : '：还没有'}</b>升到 ${lv + 1} 级：快 ${nx.fast}%，多卖 ${nx.sell}%，省料 ${nx.save}%</span>${z >= 0 ? '<button class="btn g" id="bz">升级</button>' : `<em>${lv}级</em>`}</div></div>${z >= 0 ? '' : `<p class="note">店长升级会送零件。再接待 ${left} 位顾客也送一个，两个一样的能合成</p>`}` : '');
    const want = waiting(), all = Object.keys(D.RECIPES).filter(k => C.benchFor(k) === t);
    const open0 = all.filter(k => C.canMake(S, k)), can = open0.filter(bare).sort((a, b) => want.includes(b) - want.includes(a) || ready(b) - ready(a) || C.units(a) - C.units(b)), hid = open0.length - can.length, lock = all.length - open0.length;
    open({ soft: 1, html: `${X}<img class="hero s" alt="" src="${A.item(deskArt(t, lv))}"><h2>${B.name}</h2>${lvl}<div class="bl">${can.map(k => { const at = C.mats(S, k); return `<button data-k="${k}" class="${ready(k) ? 'rd' : ''}"><img alt="" src="${A.item(k)}"><span><b>${meta(k).name}</b>${want.includes(k) ? '<em>顾客在等</em>' : ''}</span>${C.recipe(k).map((x, q) => `<i class="${at[q] >= 0 ? 'on' : ''}">${face(x)}</i>`).join('')}</button>`; }).join('')}</div>${hid + lock ? `<p class="note">${hid ? `还有 ${hid} 款，合出更高级的材料就会露面` : ''}${hid && lock ? '\n' : ''}${lock ? `${hid ? '另外' : '还有'} ${lock} 款，继续装修就能解锁` : ''}</p>` : ''}${S.tut < 4 || wi < 0 ? '' : S.b[wi].ex ? `<button class="btn w" id="bx">退掉这张 ${A.icon('dia')}+${S.b[wi].paid}</button>` : C.deskHas(S, t) < 2 ? `<button class="btn w" id="bm">再买一张 ${A.icon('dia')}${C.deskPrice(S, t)}</button>` : ''}`, on: b => { const bm = b.querySelector('#bm'), bx = b.querySelector('#bx'); if (bm) bm.onclick = () => { close(); shop('desk'); }; if (bx) bx.onclick = () => { const r = C.returnDesk(S, wi); if (!r || r.err) { sfx.no(); return toast(r ? r.err : '这张退不了'); } close(); sel = -1; sfx.coin(); refresh(); toast(`${B.name}退掉了，拿回 ${r.gem} 颗钻石`); }; b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { close(); recipeCard(x.dataset.k); }); const u = b.querySelector('#bz'); if (u) u.onclick = () => { close(); fitPart(z, wi); }; } });
  }
  function howto(k) {
    if (C.recipe(k)) return recipeCard(k);
    // 材料和零件：整条线从 1 级排到顶，标出现在在哪、下一步合成什么、这一级能做什么
    const m = meta(k), c = k[0], n = C.maxL(c), part = c === 'z', nxt = m.l < n ? meta(c + (m.l + 1)) : null, has = S.b.filter(x => x && x.k === 'i' && C.code(x) === k).length, use = part ? '' : usedIn(k, '这一级能做');
    const line = m.ch.items.slice(0, n).map((_, i) => !bare(c + (i + 1)) ? `<span class="cell far" aria-label="${i + 1} 级，还没见过">?<i class="lv">${i + 1}</i></span>` : `<button class="cell${i + 1 === m.l ? ' here' : i + 1 > m.l ? ' far' : ''}" data-k="${c + (i + 1)}" aria-label="${m.ch.items[i][0]}"><img alt="" src="${A.item(c + (i + 1))}"><i class="lv">${i + 1}</i></button>`).join('');
    let up = ''; if (!use && !part) for (let l = m.l + 1; l <= n && !up; l++) { const g = usesOf(c + l)[0]; if (g) up = `这一级先接着合，合到 ${l} 级${bare(c + l) ? `「${meta(c + l).name}」` : ''}能做${meta(g).name}`; } if (!use && !part && !up && nxt) up = '这一级先接着合，后面能做新东西';
    const how = nxt ? `两个「${m.name}」合成${bare(c + (m.l + 1)) ? `「${nxt.name}」` : `一个 ${m.l + 1} 级的，合出来看看是什么`}${has > 1 ? '，现在就能合' : has ? `，还差 1 个` : ''}` : '已经是顶级，不能再合了';
    open({ soft: 1, html: `${X}<img class="hero s" alt="" src="${A.item(k)}"><h2>${m.name}</h2><p>${m.ch.name}　${m.l} 级</p><div class="chain"><h3>合成路线</h3><div class="arr">${line}</div></div><p class="note">${how}\n${part ? `拖到 ${m.l} 级的制作台上，台子就升到 ${m.l + 1} 级\n用不上可以卖掉，换 ${C.sellPrice(S, { c, l: m.l })} 颗钻石` : up || `材料从${m.ch.gen}里出`}</p>${use}<button class="btn" data-x>知道了</button>`, on: links });
  }
  $('#store').onclick = () => {
    const draw = k => {
      const cost = C.slotCost(S);
      k.innerHTML = `${X}<h2>仓库</h2><p>把东西拖到「仓库」按钮上就能存\n点一下放回棋盘</p>${S.inbox.length ? `<p class="note">还有 ${S.inbox.length} 件在路上，棋盘空一点就自动送来</p>` : ''}<div class="slots">${[...Array(S.slots)].map((_, i) => `<button class="cell" data-s="${i}">${S.store[i] ? `<img alt="${meta(C.code(S.store[i])).name}" src="${srcOf(S.store[i])}">` : ''}</button>`).join('')}</div>${S.slots < C.SLOTS ? `<button class="btn ${S.coin >= cost ? '' : 'no'}" id="bs">加一格 ${A.icon('coin')}${cost}</button>` : ''}`;
      k.querySelector('[data-x]').onclick = close;
      k.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { if (!S.store[b.dataset.s]) return; if (C.unstash(S, +b.dataset.s) < 0) { sfx.no(); toast('棋盘没有空位'); } else { sfx.tap(); refresh(); draw(k); } });
      const bs = k.querySelector('#bs'); if (bs) bs.onclick = () => { if (C.buySlot(S)) { sfx.coin(); refresh(); draw(k); } else { sfx.no(); toast(`还差 ${cost - S.coin} 金币`); } };
    };
    open({ soft: 1, html: '', on: draw });
  };
  const makes = B => B.more && S.cur > 2 ? B.more : B.makes; // 第 4 栋开了才提香水彩妆
  function album() {
    const CH = [...new Set(D.MALLS.slice(0, S.cur + 1).flatMap(m => m.chains.concat(m.goods)).concat('z'))].filter(x => !D.CHAINS[x].wrap), ids = x => D.CHAINS[x].items.map((_, i) => i + 1).filter(l => !(D.CHAINS[x].hide || []).includes(l)).map(l => x + l), all = CH.reduce((a, x) => a + ids(x).length, 0), got = CH.flatMap(ids).filter(k => S.seen[k]).length;
    const draw = k => {
      k.innerHTML = `${X}<h2>好物图鉴</h2><p>已收集 ${got} / ${all}${S.cur < D.MALLS.length - 1 ? '\n开了新楼，图鉴还会变厚' : ''}</p>` + CH.map(x => `<div class="chain"><h3>${D.CHAINS[x].name}</h3><div${ids(x).length === 6 ? ' class="six"' : ''}>${ids(x).map(id => { const s = S.seen[id]; return `<button class="cell${s === 1 ? ' new' : ''}" data-k="${id}">${s ? `<img alt="${meta(id).name}" src="${A.item(id)}">` : '?'}</button>`; }).join('')}</div></div>`).join('') + '<p class="note" id="ad">点一个看看介绍</p>';
      k.querySelector('[data-x]').onclick = close;
      k.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        const id = b.dataset.k, s = S.seen[id];
        if (s === 1) { S.seen[id] = 2; S.coin += 3; b.classList.remove('new'); sfx.coin(); top(); save(); } else sfx.tap();
        const m = meta(id); k.querySelector('#ad').textContent = s ? `${m.name}：${m.desc}` + (C.recipe(id) ? `\n配方：${C.recipe(id).map(x => meta(x).name).join(' + ')}` : '') : C.recipe(id) ? '还没做过，去制作台试试' : '还没见过，继续合成看看';
      });
    };
    open({ soft: 1, html: '', on: draw });
  }
  const b64 = { en: s => btoa(unescape(encodeURIComponent(s))), de: s => decodeURIComponent(escape(atob(s.trim()))) };
  // ---------- 设置 ----------
  function menu() {
    const row = (id, ic, t, sub) => `<button id="${id}">${ic}<span><b>${t}</b>${sub}</span><em>›</em></button>`, im = k => `<img alt="" src="${A.item(k)}">`;
    open({ soft: 1, html: `${X}<h2>设置</h2><div class="me"><img alt="" src="${A.gooseUri('keeper', 'happy')}"><span><b id="mn"></b>合成 ${S.n.merge} 次，做了 ${S.n.make || 0} 件\n接待 ${S.n.order} 位顾客</span></div>
      <button class="top" id="mp">${im('dia')}<span><b>钻石充值</b>体力、道具、新角色</span><i>${S.gem}</i></button>
      <div class="sl">${S.day ? row('mj', im('y1'), '今日小任务', C.jobReady(S) ? `有 ${C.jobReady(S)} 份奖励可以领` : `今天领了 ${S.day.t.filter(t => t.got).length} / 3`) : ''}${row('mi', im('basket'), '钻石兑换', '奶茶、加速券、制作台')}${row('mk', `<img alt="" src="${A.gooseUri('keeper')}">`, '店长形象', `已解锁 ${Object.keys(S.skins).length} / ${D.SKINS.length}`)}${row('ma', A.icon('book'), '好物图鉴', '见过的东西都在这里')}<div class="vl"><button id="ms" aria-label="开关声音">${im('bell')}<span><b>声音 <i id="vn"></i></b>听不到？看看手机是不是静音了</span><em><u></u></em></button><input type="range" id="vo" min="0" max="100" step="5" aria-label="音量"></div>${row('mh', A.icon('mall'), '装到手机桌面', '全屏，断网也能玩')}${row('mb', A.icon('box'), '备份存档', '换手机前存一份')}</div><p class="dim" id="vr"></p>`, on: k => {
      const vr = v => { k.querySelector('#vr').textContent = `${v ? '版本 ' + v + '　' : ''}屏幕 ${innerWidth}×${innerHeight}/${screen.height}　画面 ${$('#app').clientHeight}　上 ${px('--st')} 下 ${px('--sb')}`; }; vr(''); if (window.caches) caches.keys().then(a => vr(a.find(x => /^fgm-\d/.test(x)) || '')).catch(() => { }); // 她截图反馈画面问题时用得上
      k.querySelector('#mn').textContent = (S.name || '神秘') + '店长';
      const go = (id, f) => k.querySelector(id).onclick = () => { sfx.tap(); close(); f(); };
      go('#mp', () => shop('pay')); go('#mi', () => shop('item')); go('#mk', () => shop('skin')); go('#ma', album); go('#mb', backup); if (S.day) go('#mj', jobs);
      go('#mh', () => open({ soft: 1, html: `${X}<h2>装到手机桌面</h2>${HOME}<button class="btn" data-x>知道了</button>` }));
      // 音量：拖滑块时听一下大小；拖到最左边等于关掉，再打开会回到原来的音量
      const vo = k.querySelector('#vo'); let ping = 0, from = S.vol || 70;
      const show = () => { const v = S.mute ? 0 : S.vol; vo.value = v; vo.style.setProperty('--v', v + '%'); k.querySelector('#vn').textContent = v ? v + '%' : '关'; k.querySelector('#ms u').classList.toggle('on', v > 0); };
      const setV = v => { if (v) S.vol = v; S.mute = sfx.mute = !v; sfx.volume(S.vol); show(); }; show();
      vo.oninput = () => { setV(+vo.value); if (Date.now() - ping > 160) { ping = Date.now(); sfx.tap(); } };
      vo.onchange = () => { if (!S.mute) from = S.vol; else S.vol = from; sfx.volume(S.vol); sfx.merge(3); save(); };
      k.querySelector('#ms').onclick = () => { setV(S.mute ? S.vol || 70 : 0); sfx.merge(3); save(); };
    } });
  }
  // ---------- 钻石小铺：充值是个玩笑，没有任何真的付款，点了就送 ----------
  function shop(tab) {
    const draw = k => {
      const list = tab === 'pay' ? `<div class="pays">${D.PAY.map((p, i) => `<button data-p="${i}">${p.tag ? `<u>${p.tag}</u>` : ''}<img alt="" src="${A.item('dia')}"><b>${p.gem}</b><span>${p.name}</span><em>¥${p.yuan}</em></button>`).join('')}</div>`
        : tab === 'desk' ? `<p class="note">买来的和你那张同级。可以两张一起开工，也可以把两张空台子拖到一起，升一级</p><div class="its">${Object.keys(D.BENCH).filter(t => C.benchLv(S, t)).map(t => { const l = C.benchLv(S, t), n = C.deskHas(S, t) > 1, p = C.deskPrice(S, t); return `<div><img alt="" src="${A.item(deskArt(t, l))}"><span><b>${D.BENCH[t].name}</b>${l} 级，做${makes(D.BENCH[t])}</span><button class="btn ${!n && S.gem >= p ? 'g' : 'no'}" data-d="${t}">${n ? '有两张了' : A.icon('dia') + p}</button></div>`; }).join('')}</div>`
        : tab === 'item' ? `<div class="its">${D.SHOP.map(p => `<div><img alt="" src="${A.item(p.icon)}"><span><b>${p.name}</b>${p.desc}${p.id === 'fast' ? `，现有 ${S.tix} 张` : ''}</span><button class="btn ${S.gem >= p.gem ? 'g' : 'no'}" data-i="${p.id}">${A.icon('dia')}${p.gem}</button></div>`).join('')}</div>`
          : `<div class="sks">${D.SKINS.map(p => { const own = S.skins[p.id], on = S.skin === p.id; return `<button data-s="${p.id}" class="${on ? 'on' : own ? 'own' : ''}"><img alt="" src="${A.skinUri(p.id, on ? 'happy' : '')}"><b>${p.name}</b><em>${on ? '使用中' : own ? '换上' : A.icon('dia') + p.gem}</em></button>`; }).join('')}</div>`;
      k.innerHTML = `${X}<h2>钻石小铺</h2><p class="gm">${A.icon('dia')}<b>${S.gem}</b></p><div class="tabs">${[['pay', '充值'], ['item', '兑换'], ['desk', '制作台'], ['skin', '角色']].map(([id, t]) => `<button data-t="${id}" class="${id === tab ? 'on' : ''}">${t}</button>`).join('')}</div>${list}${tab === 'pay' && S.saved ? `<p class="note">${'已经帮你省下 ¥' + S.saved}</p>` : ''}`;
      k.querySelector('[data-x]').onclick = close;
      k.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; sfx.tap(); draw(k); k.scrollTop = 0; });
      k.querySelectorAll('[data-p]').forEach(b => b.onclick = () => order(k, +b.dataset.p));
      const poor = () => { sfx.no(); toast('钻石不够', '去充值', () => { if (cur && cur.shop) { tab = 'pay'; draw(k); } else shop('pay'); }); };
      const back = () => { const y = k.scrollTop; draw(k); k.scrollTop = y; };
      // 花钻石前都先问一句（用户要求）
      const sure = (img, name, sub, gem, ok, word = '买下') => {
        if (S.gem < gem) return poor(); sfx.tap(); const y = k.scrollTop;
        k.innerHTML = `${X}<img class="hero s" alt="" src="${img}"><h2>${word}${name}？</h2><p>${sub}</p><div class="bill"><p>花费<b class="dm">${A.icon('dia')}${gem}</b></p><p>买完还剩<b class="dm">${A.icon('dia')}${S.gem - gem}</b></p></div><div class="row"><button class="btn w" id="qn">再想想</button><button class="btn g" id="qy">确定${word}</button></div>`; k.scrollTop = 0;
        k.querySelector('[data-x]').onclick = close; k.querySelector('#qn').onclick = () => { sfx.tap(); draw(k); k.scrollTop = y; }; k.querySelector('#qy').onclick = () => ok(() => { draw(k); k.scrollTop = y; });
      };
      k.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
        const p = D.SHOP.find(x => x.id === b.dataset.i);
        sure(A.item(p.icon), p.name, p.desc, p.gem, back => {
          const r = C.buyItem(S, p.id); if (r.err) { back(); if (r.err === 'gem') return poor(); sfx.no(); return toast(r.err); }
          sfx.ready(); toast(`${p.name}：${p.desc}`); refresh(); back(); (r.at || []).forEach(i => { anim(i, 'pop'); sparkle(i); });
        }, '兑换');
      });
      k.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
        const t = b.dataset.d, l = C.benchLv(S, t); if (C.deskHas(S, t) > 1) { sfx.no(); return toast('已经有两张了'); }
        sure(A.item(deskArt(t, l)), D.BENCH[t].name, `${l} 级，和你那张同级\n不想要了可以原价退`, C.deskPrice(S, t), back => {
        const r = C.buyDesk(S, t); if (r.err) { back(); if (r.err === 'gem') return poor(); sfx.no(); return toast(r.err); }
        close(); document.body.classList.contains('m') && toCounter(); sel = r.at; sfx.win(); refresh(); anim(r.at, 'pop'); sparkle(r.at); toast(`新${D.BENCH[t].name}送到了，可以两张一起开工`);
        });
      });
      k.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
        const p = D.SKINS.find(x => x.id === b.dataset.s), had = S.skins[p.id], wear = back => {
        if (!C.wear(S, p.id)) { back(); return poor(); }
        A.me = S.skin; had ? sfx.tap() : sfx.win(); if (!had) confetti(); toast(had ? `换上了${p.name}` : `解锁了${p.name}`); refresh(); if (document.body.classList.contains('m') && !$('#view').classList.contains('st')) drawMall(); back(); };
        had ? wear(back) : sure(A.skinUri(p.id, 'happy'), p.name, (p.lines || [])[0] || '换一个店长形象', p.gem, wear, '解锁');
      });
    };
    const order = (k, i) => {
      const p = D.PAY[i]; sfx.tap();
      k.innerHTML = `${X}<h2>确认订单</h2><div class="bill"><p>商品<b>${p.name}</b></p><p>钻石<b>${p.gem}</b></p><p>应付<b>¥${p.yuan}.00</b></p></div><div class="row"><button class="btn w" id="pb">返回</button><button class="btn g" id="pg">去支付 ¥${p.yuan}</button></div>`; k.scrollTop = 0;
      k.querySelector('[data-x]').onclick = close; k.querySelector('#pb').onclick = () => draw(k);
      k.querySelector('#pg').onclick = () => {
        C.pay(S, i); save(); const me = cur; // 先到账，中途关掉也不会少
        k.innerHTML = `<div class="wt"><img alt="" src="${A.gooseUri('keeper')}"></div><h2>正在跳转支付…</h2><p>大鹅正在跑去收银台</p>`;
        setTimeout(() => {
          if (cur !== me) return; sfx.win(); confetti();
          k.innerHTML = `<div class="burst"><img class="hero s" alt="" src="${A.item('dia')}"></div><h2>不用付啦</h2><p id="bs"></p><div class="bill"><p>应付<b><s>¥${p.yuan}.00</s></b></p><p>实付<b>¥0.00</b></p></div><button class="btn" id="pk">${A.icon('dia')}收下 +${p.gem}</button>`;
          k.querySelector('#bs').textContent = '老佛爷已经替你付过了，钻石直接拿走'; k.querySelector('#pk').onclick = () => { sfx.coin(); draw(k); };
        }, 1500);
      };
    };
    open({ soft: 1, shop: 1, html: '', on: draw });
  }
  $('#menu').onclick = menu;
  function backup() {
    open({ html: `${X}<h2>备份存档</h2><p>复制这段文字存到备忘录。换手机或重装时，把它粘贴回来点「恢复」</p><textarea id="sv" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea><div class="row"><button class="btn" id="sc">复制</button><button class="btn w" id="sr">恢复</button></div><p id="sm" style="margin-top:10px;min-height:24px"></p>`, on: k => {
      const t = k.querySelector('#sv'), m = k.querySelector('#sm'), own = b64.en(JSON.stringify(S)); t.value = own; let sure = false;
      k.querySelector('#sc').onclick = async () => { t.value = own; try { await navigator.clipboard.writeText(own); } catch (e) { t.focus(); t.select(); try { document.execCommand('copy'); } catch (x) { } } m.textContent = '已复制，去备忘录粘贴吧'; };
      t.oninput = () => { sure = false; m.textContent = ''; };
      k.querySelector('#sr').onclick = () => {
        let s; try { s = C.revive(b64.de(t.value), now()); } catch (e) { m.textContent = '这段存档不完整，再复制一次试试'; return; }
        if (!sure) { sure = true; m.textContent = `存档：${s.name || '神秘'}店长，${s.lv} 级。会覆盖现在的进度，再点一次「恢复」确认`; return; }
        S = s; teaLog(); sfx.mute = S.mute; sfx.volume(S.vol); A.me = S.skin; opened = true; sel = -1; shown = -1; odEls.splice(0).forEach(x => x.remove()); close(); theme(); refresh(); if (document.body.classList.contains('m')) drawStreet(); toast('欢迎回来');
      };
    } });
  }

  // ---------- 商场 ----------
  let at = 0; // 正在看的那栋楼；只是看，柜台永远是同一张棋盘
  const theme = (m = 0) => { $('#app').dataset.mall = document.body.dataset.mall = m; document.querySelector('meta[name=theme-color]').content = getComputedStyle($('#app')).getPropertyValue('--pink').trim(); };
  const toCounter = () => { document.body.classList.remove('m'); theme(); sfx.tap(); fit(); refresh(); };
  const roofOf = () => D.MALLS[at].floors.length - 1;
  function drawMall(newT = -1) {
    $('#view').classList.remove('st'); $('#view').innerHTML = A.mall(at, C.taskOf(S, at)); theme(at);
    if (newT >= 0) { const g = $('#tk' + newT); g && g.classList.add('new'); }
    const t = at === S.cur && C.taskInfo(S), p = $('#panel'), nm = C.nextMall(S), go = at === S.cur && !t && nm;
    p.innerHTML = `<button class="big hot" id="back">${A.icon('counter')}回柜台</button><div class="tx"></div>` + (t ? `<button class="btn ${S.coin >= t.cost ? 'g' : 'no'}" id="fix">${A.icon('coin')}${big(t.cost)}</button>` : go ? '<button class="btn" id="fix">去看看</button>' : '');
    p.querySelector('.tx').innerHTML = t ? `<small>${t.F.name}</small>${t.name}<div id="steps">${[...Array(C.ST)].map((_, i) => `<i class="${i < t.k ? 'on' : ''}"></i>`).join('')}</div>` : `<small>全馆落成</small>${go ? '街上还有一栋空楼' : '今天也是热闹的一天'}`;
    $('#back').onclick = toCounter;
    if (t) $('#fix').onclick = fix; else if (go) $('#fix').onclick = () => { sfx.tap(); drawStreet(nm.m); };
  }
  // ---------- 商业街 ----------
  function drawStreet(at = S.cur) {
    theme();
    const nm = C.nextMall(S), v = $('#view');
    const info = D.MALLS.map((m, i) => { const k = C.taskOf(S, i); return { open: k >= 0, full: C.full(S, i), floors: Math.floor(Math.max(0, k) / C.ST), name: m.name, note: k >= 0 ? `装修 ${k}/${m.floors.length * C.ST}` : i && !C.full(S, i - 1) ? '先装修完上一栋' : big(m.price) + ' 金币' }; }).concat(D.SOON.map((n, i) => ({ soon: i + 1, name: n, note: '敬请期待' })));
    v.classList.add('st'); v.innerHTML = A.street(info, S.cur); sizeSt();
    const show = i => {
      const b = info[i], m = D.MALLS[i], p = $('#panel'), k = m ? C.taskOf(S, i) : -1;
      const buy = !b.soon && !b.open && nm && nm.m === i, ok = buy && nm.ready;
      p.innerHTML = `<button class="big hot" id="back">${A.icon('counter')}回柜台</button><div class="tx"><small></small><span></span></div>` + (b.open ? '<button class="btn g" id="fix">进去</button>' : ok ? `<button class="btn ${S.coin >= nm.price ? 'g' : 'no'}" id="fix">${A.icon('coin')}${big(nm.price)}</button>` : '');
      p.querySelector('small').textContent = b.open ? (C.full(S, i) ? '全馆落成' : `装修 ${k}/${m.floors.length * C.ST}`) : b.soon ? '还在打地基' : ok ? '专卖' + m.sells : '先装修完上一栋，才能买下';
      p.querySelector('.tx span').textContent = b.name;
      $('#back').onclick = toCounter;
      const f = $('#fix'); if (f) f.onclick = () => b.open ? enter(i) : buyNow(i);
    };
    v.querySelectorAll('.bd').forEach(e => { const i = +e.dataset.b, hit = () => { if (info[i].open) return enter(i); sfx.tap(); show(i); }; e.onclick = () => panned || hit(); e.onkeydown = x => { if (x.key === 'Enter' || x.key === ' ') hit(); }; });
    show(at); requestAnimationFrame(() => { const [i, j] = A.LOT[at], k = sizeSt(); v.scrollLeft = ((i - j) * 300 + 620) * k - v.clientWidth / 2; v.scrollTop = ((i + j) * 150 - 70 + 260) * k - v.clientHeight / 2; });
  }
    function enter(i) { at = i; sfx.tap(); drawMall(); const t = i === S.cur && C.taskInfo(S); scrollTo_(t ? t.f : 0); }
  function buyNow(i) {
    const nm = C.nextMall(S); if (S.coin < nm.price) { sfx.no(); toast(`还差 ${big(nm.price - S.coin)} 金币，回柜台接单吧`); return; }
    if (C.buyMall(S) !== i) return; at = i; refresh(); drawMall(); scrollTo_(0); confetti();
    queue(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.gooseUri(D.MALLS[i].host || 'cobbler', 'happy')}"><h2>${D.MALLS[i].name}归你了</h2><p>${D.MALLS[i].intro}</p><p class="note">柜台还是原来那张，新机器和几个盲盒已经送过去了</p><button class="btn" data-x>去柜台看看</button>`, end: toCounter }));
  }
  // 街区图的大小：一屏大约看到一栋半楼，上下左右都能拖
  function sizeSt() { const v = $('#view'), k = Math.max(v.clientHeight / 980, v.clientWidth / 640), g = v.firstElementChild; g.style.width = Math.round(1240 * k) + 'px'; g.style.height = Math.round(1000 * k) + 'px'; return k; }
  let panned = false, pan = null; // 电脑上用鼠标拖；手机上用系统自带的滑动
  $('#view').addEventListener('pointerdown', e => { panned = false; const v = $('#view'); pan = e.pointerType === 'mouse' && v.classList.contains('st') ? [e.clientX, e.clientY, v.scrollLeft, v.scrollTop] : null; });
  addEventListener('pointermove', e => { if (!pan) return; const dx = e.clientX - pan[0], dy = e.clientY - pan[1]; if (Math.hypot(dx, dy) > 6) panned = true; if (panned) { $('#view').scrollLeft = pan[2] - dx; $('#view').scrollTop = pan[3] - dy; } });
  addEventListener('pointerup', () => { pan = null; });
  $('#toSt').onclick = () => { sfx.tap(); drawStreet(); };
  const scrollTo_ = (f, smooth) => { const v = $('#view'), g = $('#fl' + Math.min(roofOf(), f)); if (!g) return; const r = g.getBoundingClientRect(), R0 = v.getBoundingClientRect(); v.scrollTo({ top: v.scrollTop + r.top - R0.top - (R0.height - r.height) / 2, behavior: smooth && !calm ? 'smooth' : 'auto' }); };
  function fix() {
    const t0 = C.taskInfo(S), r = C.renovate(S);
    if (!r) { sfx.no(); toast(`还差 ${big(t0.cost - S.coin)} 金币，回柜台接单吧`); return; }
    if (S.tut < 4) S.tut = 4;
    const top0 = $('#view').scrollTop; drawMall(S.task - 1); $('#view').scrollTop = top0; scrollTo_(r.t.f, true); sfx.win(); top(); save();
    if (r.half) toast('装修到一半了，送你一个快递盲盒');
    if (r.done) {
      const f = r.t.f, G = D.GIFT, M = D.MALLS[at], roof = f === roofOf(), all = !D.SOON.length && D.MALLS.every((_, i) => C.full(S, i));
      queue(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.gooseUri((M.heroes || ['lady', 'lady', 'star', 'granny', 'queen'])[f], 'happy')}"><h2>${r.done.name.split(' ')[0]}装修完成</h2><p>${r.done.story}</p><p class="note">${r.done.reward}</p><div class="rc"><div class="rw"><img alt="" src="${A.item('y1')}"><span><b>快递盲盒 ×${C.BLIND}</b>已经送到柜台，在旁边合成就能拆</span></div><div class="rw"><img alt="" src="${A.item('fast')}"><span><b>加速券 ×${C.TIX}</b>台子做东西时点「加速」，快 1 分钟</span></div></div><button class="btn" data-x>${roof ? '开香槟' : '继续'}</button>`, end: () => {
        if (roof) { confetti(); if (G.message && all) queue(() => ({ html: '<h2>给你的信</h2><p id="lt"></p><button class="btn" data-x>收好</button>', on: k => k.querySelector('#lt').textContent = G.message + (G.from ? '\n—— ' + G.from : '') })); }
        else scrollTo_(f + 1, true);
      } }));
    }
  }
  function confetti() {
    if (calm) return; const a = $('#app'), w = a.clientWidth, h = a.clientHeight;
    for (let i = 0; i < 70; i++) { const s = el(`<div class="fly" style="width:9px;height:14px;background:${['#ffd84f', '#ff6f91', '#4cc0c8', '#b98af0', '#fff'][i % 5]}"></div>`); a.append(s); const x = Math.random() * w; s.animate([{ transform: `translate(${x}px,-20px) rotate(0)` }, { transform: `translate(${x + (Math.random() - .5) * 140}px,${h + 20}px) rotate(${Math.random() * 900}deg)` }], { duration: 1800 + Math.random() * 1800, delay: Math.random() * 700, fill: 'backwards' }).onfinish = () => s.remove(); }
  }
  $('#toMall').onclick = () => { sfx.tap(); const can = $('#toMall').can; document.body.classList.add('m'); if (!can) { const n = C.nextMall(S); return drawStreet(n && n.ready && S.coin >= n.price ? n.m : S.cur); } at = S.cur; drawMall(); scrollTo_(C.taskInfo(S).f); };

  // ---------- 开场 ----------
  const ua = navigator.userAgent, inWx = /MicroMessenger/i.test(ua), solo = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
  const HOME = `<p class="note">${inWx ? '现在是在微信里打开的。请点右上角「⋯」，选「在 Safari 中打开」，再按下面的步骤做。\n\n' : ''}1. 用 Safari 打开，点分享按钮（方框里一个向上的箭头）\n2. 往下翻，选「添加到主屏幕」\n3. 以后从桌面的大鹅图标进，全屏、断网也能玩\n\n桌面版和 Safari 里的进度是分开存的，建议先装好再开玩。</p>`;
  function intro() {
    const G = D.GIFT;
    const name = () => open({ html: `<img class="hero" alt="" src="${A.gooseUri('keeper', 'happy')}"><h2>肥鹅购物广场</h2><p id="hi"></p><input id="nm" maxlength="8" placeholder="店长怎么称呼？" autocomplete="off" aria-label="店长名字"><button class="btn" id="st">开门营业</button>`, on: k => {
      k.querySelector('#hi').textContent = (G.from ? G.from + '送你一栋楼。\n' : '') + '这栋旧楼归你管了。备好材料，做出包包，招待肥鹅，把它一层层变回全城最热闹的商场。';
      const n = k.querySelector('#nm'); n.value = G.to; k.querySelector('#st').onclick = () => { S.name = n.value.trim().slice(0, 8); n.blur(); opened = true; save(); sfx.honk(); close(); refresh(); setTimeout(fit, 300); };
    } });
    if ((/iPhone|iPad|iPod/.test(ua) && !solo && self === top_()) || inWx) open({ html: `<img class="hero s" alt="" src="${A.gooseUri('keeper')}"><h2>先把大鹅装到桌面</h2>${HOME}<button class="btn w" data-x>先在这里玩</button>`, end: name });
    else name();
  }
  const top_ = () => { try { return window.top; } catch (e) { return null; } };

  function back() {
    C.regen(S, now()); away = C.offline(S, now());
    if (away > 0) { const a = away; queue(() => ({ snd: 'coin', html: `<img class="hero s" alt="" src="${A.gooseUri('keeper', 'happy')}"><h2>欢迎回来</h2><p>你不在的时候，商场自己赚了一点</p><button class="btn" data-x>${A.icon('coin')}收下 +${a}</button>`, end: () => fly(COIN, $('#board').clientWidth ? $('#board') : $('#view'), $('#coin'), 6, 26) })); }
    if (S.tixNew) { const n = S.tixNew; delete S.tixNew; queue(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.item('fast')}"><h2>送你 ${n} 张加速券</h2><p>点正在做东西的制作台，再点「加速」，\n一张快 1 分钟。</p><p class="note">1. 以后每装修完一层送 ${C.TIX} 张，钻石小铺也能换\n2. 再点一下选中的东西，能看到它的合成路线</p><button class="btn" data-x>收下</button>` })); }
    if (S.grow) { delete S.grow; queue(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.item('j10')}"><h2>商场又长大了</h2><p>你的东西、金币和装修进度都在，\n接着往下玩就行。</p><p class="note">1. 材料能一直合到 10 级，材料箱也能升到 10 级\n2. 每层楼的装修多了很多小摆设，以前装好的楼层已经全部补齐\n3. 每天有三个小任务，点屏幕最下面中间那块就能看\n4. 有些货的配方换了，点顾客要的东西就能看到\n5. 仓库可以加到 16 格</p><button class="btn" data-x>去看看</button>` })); }
    if (S.news) { const old = S.news; delete S.news; if (old === 3) queue(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.gooseUri('keeper', 'happy')}"><h2>以后只用一张柜台</h2><p>每栋楼的机器都搬到一起了，\n什么货都能在这里做，不用再跑来跑去。</p><p class="note">1. 材料箱和制作台的等级都保留\n2. 放不下的东西先存着，柜台空一点就会送过来\n3. 商业街还能随时去逛，点「回柜台」就回来</p><button class="btn" data-x>知道了</button>` })); else queue(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.item('BG1')}"><h2>制作台大翻新</h2><p>台子分了种类，还能升级。\n你的进度都在，台子已经按装修进度升好了级。</p><p class="note">1. 把材料拖到制作台上，再点「制作」\n2. 店长升级、接待顾客会送零件，拖到同级的台子上就升级\n3. 材料箱点一下看信息，再点一下才出材料\n4. 配方要正好级别的材料，高级的不能代替\n5. 装修完一层会送快递盲盒</p><button class="btn" data-x>知道了</button>` })); if (old === 1) Q.unshift(() => ({ snd: 'win', html: `<img class="hero s" alt="" src="${A.item('gd')}"><h2>商场添了制作台</h2><p>现在包和鞋都要用材料做。\n你的东西、金币和等级都在，工作台换成了材料台。</p><p class="note">1. 顾客要的包旁边，小图标就是材料\n2. 点工作台出材料，两个一样的合成下一级\n3. 材料拖到制作台上，点「制作」</p><button class="btn" data-x>开工</button>` })); }
    refresh();
  }
  // 大小一变就重新排。iPhone Air 打开后要晚一点才给出安全区，而且不发 resize，所以盯着元素本身，再隔一会儿补查几次
  const relay = () => { fit(); if ($('#view').classList.contains('st') && $('#view').clientWidth) sizeSt(); };
  addEventListener('resize', relay); addEventListener('pageshow', relay); addEventListener('scroll', () => { if (scrollY && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) scrollTo(0, 0); }); for (const t of [100, 400, 1000, 2500]) setTimeout(tall, t);
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(relay)); for (const x of ['#app', 'header', '#wrap']) ro.observe($(x)); }
  addEventListener('orientationchange', () => setTimeout(fit, 200));
  let hid = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { hid = 1; save(); } else if (hid) { hid = 0; if (drag) { drag = null; light(-1); sync(true); } back(); } });
  addEventListener('pagehide', save);
  setInterval(() => {
    if (document.hidden) return; tall(); C.regen(S, now()); top(); cooks(); if (!drag) dayCheck();
    if (!cur && !drag && now() - lastAct > 7000 && !document.body.classList.contains('m')) { lastAct = now(); if (S.b[sel] == null) { tipN++; info(); } const h = C.hint(S); if (h) h.forEach(i => anim(i, 'tip')); }
  }, 1000);

  A.me = S.skin; theme(); fit(); if (isNew) { refresh(); intro(); } else back();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(fit, 50));
  // 自动更新：打开或切回来时检查，新版在后台下载齐了再提醒；不点也没关系，下次打开就是新版
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw/.test(location.search)) && self === top_()) {
    const had = !!navigator.serviceWorker.controller; let told = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || told) return; told = true; toast('新版本到了', '马上更新', () => { save(); location.reload(); }, 15000); });
    navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); })).catch(() => { });
  }
}
