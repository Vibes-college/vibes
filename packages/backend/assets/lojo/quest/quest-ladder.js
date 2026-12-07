/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */
/* 闯关新样子（2026-11-21）：底部「闯关」点开是一条路往上走，每档三格（第 1 场、隔天换卷复核、徽章），
   两场都过才升一档、放段位徽章动画。照闯关体验设计 11-20 的正式稿（汇报/quest-design/作品/闯关正式稿/试玩.html）搬，
   规矩全在服务器（lojo/quest/ladder-*，backend misc/lojo-ladder.ts），页面只照着画、照着说。
   听力、阅读的考卷是社区里的 /quest/exam/<线>（ladder-exam.vue）；词汇考卷在这里（一屏一个词）。
   quest.js 在新闯关开着时把顶栏的心、底下的卡片、Momo 的话、「开考」按钮交给这里。 */
(() => {
'use strict';

const { C, T, stars, tw, pill, DEFS, emblem, emblemHalf, bigEmblem, ico, house, EICO } = window.VibesBadge;

/* ---------- 三条线 ---------- */
const LINES = ['listening', 'reading', 'vocab'];
const META = {
	listening: { NAME: '听力', U: '', cap: '听', cerLab: '听力段位', bub: '开考 · 第 1 场', fmt: '10 题一组 · 对 8 题过' },
	reading: { NAME: '阅读', U: '', cap: '读', cerLab: '阅读段位', bub: '开考 · 一篇短文 10 题', fmt: '10 题一组 · 对 8 题过' },
	vocab: { NAME: '词汇', U: ' 词', cap: '词', cerLab: '词汇量', bub: '开考 · 24 个词一组', fmt: '20 个真词混 4 个假词' },
};
const LINE_KEY = 'vibesLadderLine';
const X0 = 195, TOP = 106;
const $ = s => document.querySelector(s);
const mmdd = d => (typeof d === 'string' && d.length >= 10 ? d.slice(5, 10) : '');

window.VibesLadder = function (ctx) {
	let SHOW = null;      // lojo/quest/ladder-show 最近一次
	let LK = 'listening';
	try { const k = localStorage.getItem(LINE_KEY); if (LINES.includes(k)) LK = k; } catch (e) { /* 存不了就从听力开始 */ }
	let items = [], camY = null, popL = null, flow = 0, SC = 1, lastSay = '';

	const M = () => META[LK];
	const V = () => { const v = SHOW?.lines?.find(l => l.line === LK) ?? null; return v?.full ? fullView(v) : v; };
	const esc = ctx.esc;
	/* 阅读改考整套卷（2026-11-27）：服务器给阅读线带 full（段位、考过的几套、下一套）。路照旧画，
	   亮到哪一档按整套卷的段位算（最近两套平均）；「第 1 场、隔天换卷复核」那套说法在阅读线上不用。 */
	function fullView(v) {
		const f = v.full, rb = f.rank?.band ?? null;
		let ver = -1;
		v.bands.forEach((b, i) => { if (rb != null && parseFloat(b) <= rb) ver = i; });
		const phase = ver >= v.bands.length - 1 ? 'all' : (f.next || v.open) ? 'k-now' : 'x-none';
		return { ...v, ver, band: ver >= 0 ? v.bands[ver] : null, target: v.bands[ver + 1] ?? null, phase, half: null, fails: 0, wait: 0, waitLabel: '', retryOpen: false, retryUsed: false, ups: [] };
	}
	const fullRankText = (f, short) => (f.rank ? `${M().NAME} ${f.rank.label}${f.rank.provisional ? (short ? ' · 暂定' : '（暂定）') : ''}` : `${M().NAME}还没有段位`);
	const fullSize = f => `${f.next.parts} 篇 ${f.next.total} 题`;
	// 词汇线把「卷子」说成「一批词」
	const W = h => LK !== 'vocab' ? h : h.replace(/隔天换卷再一场/g, '隔天换一批词再一场').replace(/ 词 (?=[一-鿿])/g, ' 词')
		.replace(/一套(<b>)?没见过的卷子/g, '一批$1没见过的词').replace(/一套卷子/g, '一批词').replace(/一套卷/g, '一批词').replace(/换卷/g, '换词');
	// 有一场没考完（关了页面、刷新、断网）时：复核那一场照旧 f-now；没过当天「再考 1 次」那一场开考后服务器记了用过，算 k-retry
	const ph = v => (v.open && v.phase === 'k-cool' ? 'k-retry' : v.phase);
	const hasOpen = () => !!V()?.open;
	const left = () => SHOW?.exams?.left ?? 0;
	const max = () => SHOW?.exams?.max ?? 5;
	const fmtScore = (r, line = LK) => (r ? (line === 'vocab' ? `${r.score} 分` : `${r.score}/${r.total}`) : '');
	const sfxAt = (s, n, v, rate) => setTimeout(() => ctx.play(n, v, rate), s * 1000);
	const buzz = ms => { try { if (ctx.soundOn() && navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* 不支持震动 */ } };
	function sfx(k) {
		const P = ctx.play;
		if (k === 'ok') P('tap', 0.45, 1.25);
		else if (k === 'no') P('scratch', 0.4, 0.9);
		else if (k === 'pass') { P('pass', 0.6); sfxAt(0.25, 'lighton', 0.35, 1); buzz(15); }
		else if (k === 'fail') { P('fail', 0.4); sfxAt(0.35, 'latch', 0.5, 0.85); buzz([20, 40, 20]); }
		else if (k === 'up') {
			P('whoosh', 0.45, 0.8);
			[0.65, 0.8, 0.95].forEach((t, i) => sfxAt(t, 'latch', 0.35 + i * 0.1, 1 + i * 0.12));
			sfxAt(1.12, 'stamp', 0.8, 0.8); sfxAt(1.15, 'chest', 0.7, 1); sfxAt(1.45, 'whoosh', 0.4, 1.3); sfxAt(1.85, 'tap', 0.6, 1.6); sfxAt(2.1, 'tap', 0.6, 1.9);
			[0, 1, 2, 3].forEach(i => sfxAt(3.35 + i * 0.15, 'tick', 0.5, 1 + i * 0.15));
			sfxAt(3.9, 'lighton', 0.45, 1.1);
			setTimeout(() => { const a = $('#app'); a.classList.add('lad-shake'); buzz(30); setTimeout(() => a.classList.remove('lad-shake'), 400); }, 1120);
		} else if (k === 'land') { P('stamp', 0.7); sfxAt(0.2, 'milestone', 0.5, 1); buzz(20); }
		else P(k, 0.5);
	}
	const say = h => { h = W(h); lastSay = h; ctx.miaSay(h); };

	/* ---------- 读服务器 ---------- */
	function set(show) {
		SHOW = show?.on ? show : null;
		if (SHOW && !SHOW.lines.some(l => l.line === LK)) LK = 'listening';
	}
	function load() { return ctx.api('lojo/quest/ladder-show', {}).then(r => { set(r); return r; }); }
	const take = r => { if (r?.ladder) set(r.ladder); };

	/* ---------- 中间那块：一条路 ---------- */
	function buildItems(v) {
		items = [];
		v.bands.forEach((l, bi) => {
			const side = bi % 2 ? 1 : -1;
			items.push({ t: 'node', role: 'k', l, bi, x: X0 + side * 52 });
			items.push({ t: 'node', role: 'f', l, bi, x: X0 - side * 30 });
			items.push({ t: 'badge', l, bi, x: X0 + side * 6 });
		});
		let y = 0;
		items.forEach((it, i) => { if (i) y -= it.t === 'badge' ? 132 : items[i - 1].t === 'badge' ? 96 : 74; it.y = y; });
	}
	function states(v, bi) {
		if (bi <= v.ver) return { k: 'done', f: 'done', b: 'on' };
		if (bi === v.ver + 1) return { 'k-now': { k: 'now', f: 'lock', b: 'off' }, 'k-retry': { k: 'now', f: 'lock', b: 'off' }, 'k-cool': { k: 'cool', f: 'lock', b: 'off' }, 'f-wait': { k: 'done', f: 'pend', b: 'half' }, 'f-now': { k: 'done', f: 'now', b: 'half' } }[ph(v)] ?? { k: 'lock', f: 'lock', b: 'off' };
		return { k: 'lock', f: 'lock', b: 'off' };
	}
	function anchorItem(v) {
		if (ph(v) === 'all') return items[items.length - 1];
		const bi = v.ver + 1, st = states(v, bi);
		return items.find(it => it.bi === bi && it.t === 'node' && it.role === (st.k === 'done' ? 'f' : 'k')) ?? items[0];
	}
	const face = (x, y, s) => `<image href="${esc(ctx.momoSrc())}" x="${x - 2 * s}" y="${y - 2 * s}" width="${50 * s}" height="${50 * s * 196 / 202}" style="filter:drop-shadow(0 1px 1.5px rgba(20,30,82,.4))"/>`;
	const reading = () => LK === 'reading';
	const prac1 = () => (reading() ? '读完一篇' : '练完一组');

	function headOf(v) {
		const t = v.target, U = M().U, NAME = M().NAME, f = v.full;
		if (f) {
			const title = f.rank ? fullRankText(f, true) : `${NAME} · 整套卷`;
			if (v.open) return { bg: C.coral, fg: '#fff', sfg: '#FFE3D9', title, sub: '有一套没交卷 · 计时一直在走' };
			if (f.next) return { bg: C.coral, fg: '#fff', sfg: '#FFE3D9', title, sub: `${fullSize(f)} · ${f.next.time} 分钟 · 照真考的样子` };
			return { bg: C.navy, fg: C.gold, sfg: '#C9D3F5', title, sub: `${f.sets} 套都考过了 · 新的一套在出卷` };
		}
		const coolSub = v.retryOpen ? `先${prac1()}（约 15 分钟）能再考 1 次` : v.retryUsed ? '今天的再考 1 次用过了 · 到日子再来' : '到日子再来 · 这几天可以去练习场多练练';
		return {
			'k-now': { bg: C.coral, fg: '#fff', sfg: '#FFE3D9', title: `晋级 ${t}${U} · 第 1 场`, sub: '今天考 · 隔天换卷再过一场，才升一档' },
			'k-retry': { bg: C.coral, fg: '#fff', sfg: '#FFE3D9', title: `晋级 ${t}${U} · 再考 1 次`, sub: `${prac1()}了 · 换一套没见过的卷子` },
			'k-cool': { bg: C.paper, fg: C.coral, sfg: C.muted, title: `晋级 ${t}${U} · ${v.waitLabel}`, sub: coolSub },
			'f-wait': { bg: C.ink, fg: '#fff', sfg: '#C9D3F5', title: `晋级 ${t}${U} · 明天复核`, sub: '第 1 场过了 · 明天换一套卷子考第 2 场' },
			'f-now': { bg: C.ink, fg: '#fff', sfg: '#C9D3F5', title: `晋级 ${t}${U} · 第 2 场`, sub: `今天复核 · 再过这一场，就升到 ${t}${U}` },
			all: { bg: C.navy, fg: C.gold, sfg: '#C9D3F5', title: `${NAME} ${v.bands[v.bands.length - 1]}${U} · 全部拿下`, sub: '整条路都走完了' },
		}[ph(v)];
	}

	function roadSVG(v, Hv) {
		const m = M(), phase = ph(v);
		let back = '', g = '', over = '';
		back += `<path d="M-30 ${Hv - 110} C 70 ${Hv - 150}, 100 ${Hv - 40}, 40 ${Hv + 30}" fill="none" stroke="#DCE6EA" stroke-width="16" stroke-linecap="round"/>`;
		[[22, 200], [318, 250], [30, 470], [300, 520]].filter(([, yy]) => yy < Hv - 20).forEach(([x, yy]) => { back += `<path d="M${x} ${yy} q10 -7 20 0 t20 0 t20 0" fill="none" stroke="#D9C9A6" stroke-width="2" stroke-linecap="round" opacity=".8"/>`; });
		const sOf = it => { const st = states(v, it.bi); return it.t === 'badge' ? st.b : st[it.role]; };
		const reached = s => ['done', 'on', 'now', 'cool', 'pend', 'half'].includes(s);
		for (let i = 1; i < items.length; i++) {
			const a = items[i - 1], b = items[i], my = (a.y + b.y) / 2, solid = reached(sOf(b));
			g += `<path d="M${a.x} ${a.y} C ${a.x} ${my}, ${b.x} ${my}, ${b.x} ${b.y}" fill="none" stroke="${solid ? C.navy : '#CFC6B3'}" stroke-width="${solid ? 2.6 : 2.2}" ${solid ? '' : 'stroke-dasharray="5 6"'} stroke-linecap="round"/>`;
		}
		const cur = anchorItem(v);
		items.forEach(it => {
			const s = sOf(it);
			if (it.t === 'node') {
				const { x, y } = it, r = s === 'now' ? 31 : 25, isT = it.bi === v.ver + 1;
				const sty = { done: ['#fff', C.navy, '#D9CDB4'], now: [it.role === 'f' ? C.ink : C.coral, C.navy, it.role === 'f' ? '#14256E' : C.coralD], pend: [C.ink, C.navy, '#14256E'], cool: ['url(#hc)', C.coral, '#F2B6A2'], lock: ['#F1EBDF', '#C9C0AE', '#E0D7C4'] }[s];
				const act = s === 'now' ? 'exam' : s === 'cool' ? 'cool' : '';
				g += `<g class="${act ? 'tap' : ''}" ${act ? `data-act="${act}"` : ''}>`;
				if (s === 'now') g += `<circle cx="${x}" cy="${y + 2}" r="${r + 9}" fill="none" stroke="${it.role === 'f' ? C.ink : C.coral}" stroke-width="5" opacity=".28"/>`;
				g += `<circle cx="${x}" cy="${y + 5}" r="${r}" fill="${sty[2]}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${sty[0]}" stroke="${sty[1]}" stroke-width="${s === 'lock' ? 2 : 2.2}"/>`;
				if (s === 'done') g += `<circle cx="${x}" cy="${y}" r="${r - 7}" fill="none" stroke="${C.coral}" stroke-width="2.4"/>` + ico.check(x, y);
				if (s === 'now') g += it.role === 'f' ? ico.cal(x, y) : ico.pencil(x, y);
				if (s === 'pend') g += ico.cal(x, y);
				if (s === 'cool') g += ico.glass(x, y);
				if (s === 'lock') g += ico.lock(x, y, '#C9C0AE');
				g += '</g>';
				const lab = { pend: ['明天复核', C.ink], cool: [v.waitLabel, C.coral] }[s];
				if (lab && lab[0]) g += pill(x, y + r + 17, lab[0], lab[1], '#fff', 10.5);
				if (isT && it !== cur && !v.full) {
					const out = x < X0 ? -1 : 1;
					const t2 = ({ k: { now: phase === 'k-retry' ? '再考 1 次' : '今天能考', cool: '差一点', done: v.half ? fmtScore(v.half) : '✓' }, f: { lock: '隔天 · 换卷', pend: '隔天 · 换卷', now: '今天 · 换卷' } }[it.role][s] || '');
					g += T(x + out * (r + 10), y + 4, it.role === 'k' ? '第 1 场' : '第 2 场', { fs: 11, a: out < 0 ? 'end' : 'start', fill: s === 'lock' ? '#A39B8A' : C.navy })
						+ T(x + out * (r + 10), y + 18, t2, { fs: 9.5, a: out < 0 ? 'end' : 'start', fill: C.muted, fw: 700 });
				}
				if (s === 'now') {
					const txt = W(v.full ? (v.open ? '接着考 · 没交卷的那一套' : `开考 · 整套 ${fullSize(v.full)}`) : v.open ? '接着考 · 没考完的那一场' : it.role === 'f' ? '复核 · 换一套卷' : phase === 'k-retry' ? '再考 1 次 · 换卷' : m.bub);
					const w = Math.round(tw(txt, 12)) + 10, col = it.role === 'f' ? C.ink : C.coral;
					const bx = x + (it.role === 'k' ? (x > X0 ? 14 : -14) : (x > X0 ? -10 : 10)), Lw = w / 2 - (bx - x) - 8, R = w / 2 + (bx - x) - 8;
					over += `<g class="bob tap" data-act="exam"><path d="M${bx - w / 2} ${y - r - 50} h${w} a10 10 0 0 1 10 10 v14 a10 10 0 0 1 -10 10 h-${R} l-8 8 l-8 -8 h-${Lw} a10 10 0 0 1 -10 -10 v-14 a10 10 0 0 1 10 -10z" fill="#fff" stroke="${C.navy}" stroke-width="1.8" stroke-linejoin="round"/>` + T(bx, y - r - 28, txt, { fs: 12, fill: col }) + '</g>';
				}
			} else {
				const { x, y, l } = it;
				g += `<g class="bdg"><g class="pp${popL === l ? ' pop' : ''}">` + (s === 'half' ? emblemHalf(l, x, y, 0.58) : emblem(l, x, y, 0.58, s)) + '</g></g>';
				if (popL === l) g += `<circle class="ring" cx="${x}" cy="${y}" r="40" fill="none" stroke="${C.gold}" stroke-width="5"/>`;
				if (s === 'on') g += stars(x, y + 40, 2, 11);
				if (s === 'half') g += stars(x, y + 40, 1, 11);
				const o = x > X0 ? 1 : -1;
				g += T(x + o * 48, y + 5, `${m.cap} ${l}`, { fs: 11, a: o > 0 ? 'start' : 'end', fill: s === 'off' ? '#A39B8A' : C.navy });
			}
		});
		// Momo 和练习场：跟着今天这一站
		if (phase !== 'all') {
			const cool = phase === 'k-cool', lft = cur.x < X0;
			const mx = lft ? cur.x + 44 : cur.x - 92;
			over += `<ellipse cx="${mx + 23}" cy="${cur.y + 30}" rx="20" ry="4" fill="${C.navy}" opacity=".15"/>` + face(mx, cur.y - 18, 0.98);
			const hx = lft ? 20 : 310, hy = cool ? cur.y - 104 : cur.y - 24;
			const pc = cool ? C.coral : '#B9B1A1', ex = lft ? hx + 58 : hx + 2;
			g += (cool ? `<path d="M${cur.x + (lft ? -14 : 14)} ${cur.y - 28} C ${cur.x + (lft ? -20 : 20)} ${cur.y - 70}, ${hx + 30} ${hy + 80}, ${hx + 30} ${hy + 66}"`
				: `<path d="M${cur.x + (lft ? -36 : 36)} ${cur.y + 4} C ${cur.x + (lft ? -50 : 50)} ${cur.y + 4}, ${ex + (lft ? 14 : -14)} ${hy + 28}, ${ex} ${hy + 28}"`)
				+ ` fill="none" stroke="${pc}" stroke-width="${cool ? 2.6 : 2}" stroke-dasharray="2 5" stroke-linecap="round"/>`;
			g += `<g class="tap" data-act="prac">${house(hx, hy, cool, false, LK)}</g>`;
			if (cool && v.retryOpen) over += `<g class="tap" data-act="prac">${pill(hx + 30, hy - 16, `先${reading() ? '读一篇' : '练一组'} ›`, C.coral, '#fff', 11)}</g>`;
		}
		// 今天这一站放在中间偏下；屏幕够高就再往下放，让这一档的徽章露在顶部那张卡下面（底下留出 Momo 和练习场）
		const bd = items.find(it => it.t === 'badge' && it.bi === cur.bi) ?? cur;
		const want = Math.max(TOP + (Hv - TOP) * 0.53, Math.min(Hv - 64, TOP + (cur.y - bd.y) + 52)) - cur.y;
		const start = camY == null ? want : camY;
		// 顶部那张卡：左边小徽章 = 现在的段位，点开看段位页；右边「锦囊」去攻略
		const head = headOf(v);
		let hd = `<g class="hdr${flow ? ' new' : ''}"><rect x="14" y="46" width="362" height="54" rx="16" fill="${C.navy}" transform="translate(3 3)"/><rect x="14" y="46" width="362" height="54" rx="16" fill="${head.bg}" stroke="${C.navy}" stroke-width="1.6"/>`;
		hd += `<g class="tap" data-act="rank"><circle cx="45" cy="73" r="22" fill="#fff" stroke="${C.navy}" stroke-width="1.5"/>${emblem(v.band ?? v.bands[0], 45, 72, 0.37, v.ver < 0 ? 'off' : 'on', true)}<circle cx="61" cy="88" r="7.5" fill="${C.gold}" stroke="${C.navy}" stroke-width="1.3"/>${T(61, 91.5, '›', { fs: 11, fw: 900 })}</g>`;
		hd += T(76, 70, head.title, { fs: 17, fill: head.fg, a: 'start', fw: 900 }) + T(76, 89, head.sub, { fs: 10.5, fill: head.sfg, a: 'start', fw: 700 });
		hd += `<g class="tap" data-act="tips"><rect x="300" y="58" width="64" height="30" rx="11" fill="#fff" stroke="${C.navy}" stroke-width="1.5"/>` + ico.book(318, 73) + T(345, 77.5, '锦囊', { fs: 11.5 }) + '</g></g>';
		return { svg: W(`<defs>${DEFS}<clipPath id="ladPv"><rect x="0" y="${TOP}" width="390" height="${Hv - TOP}"/></clipPath></defs><g clip-path="url(#ladPv)">${back}<g id="ladCam" style="transform:translateY(${start}px)">${g}${over}</g></g>${hd}`), start, want };
	}
	function tabsHTML() {
		return '<div class="lad-tabs">' + LINES.map(k => {
			const lv = SHOW.lines.find(l => l.line === k), tag = lv?.open ? '接着考' : lv?.full ? (lv.full.next ? '今天' : '') : lv?.tag ?? '';
			return `<button class="${k === LK ? 'on' : ''}" data-tab="${k}">${META[k].NAME}${tag ? `<i class="${tag === '复核' || tag === '✓' ? 'blue' : ''}">${esc(tag)}</i>` : ''}</button>`;
		}).join('') + '<button class="off" data-tab="writing">写作</button><button class="off" data-tab="speaking">口语</button></div>';
	}
	function draw(opts = {}) {
		const box = $('#ladder'), v = V();
		if (!box || !v) return;
		buildItems(v);
		const Wb = box.clientWidth || 390, Hc = box.clientHeight || 520;
		SC = Math.min(1, Wb / 390);
		const Hv = Hc / SC;
		const p = roadSVG(v, Hv);
		box.innerHTML = tabsHTML() + `<div class="lad-svgwrap"><svg class="lad-road" width="${Math.round(390 * SC)}" height="${Hc}" viewBox="0 0 390 ${Hv}">${p.svg}</svg></div>`;
		camY = p.want;
		if (p.start !== p.want) {
			const cam = $('#ladCam'), go = () => { cam.style.transform = `translateY(${p.want}px)`; };
			if (opts.camDelay) setTimeout(() => requestAnimationFrame(go), opts.camDelay); else requestAnimationFrame(() => requestAnimationFrame(go));
		}
		popL = null; flow = 0;
		if ($('#ladRank').classList.contains('on')) $('#ladRank .lad-rbody').innerHTML = W(rankSVG(v) + histHTML(v));
	}

	/* ---------- 底下的卡片 ---------- */
	function dock() {
		const v = V(), go = $('#go'), m = M();
		const setD = (h3, span, btn, cls) => { $('#todayH').textContent = W(h3); $('#todayS').textContent = W(span); go.textContent = btn; go.className = 'go' + (cls ? ' ' + cls : ''); go.disabled = false; };
		$('#boardBtn').style.display = 'none';
		const sk = $('#ladSkip'); if (sk) sk.hidden = !SHOW?.skipDay;
		if (!v) { setD('闯关', '', '…', 'lad-off'); go.disabled = true; $('#todayE').textContent = ''; return; }
		const t = v.target, U = m.U, phase = ph(v), f = v.full;
		if (f) {
			$('#todayE').textContent = `${fullRankText(f, false)} · 今天还能考 ${left()} 次（各站合计）`;
			if (v.open) setD(`${m.NAME} · 没交卷的那一套`, '接着做 · 不再用掉考试机会 · 计时一直在走', '接着考');
			else if (f.next) setD(`${m.NAME} · 整套卷`, `${fullSize(f)} · ${f.next.time} 分钟 · 每套只考一次`, '开考');
			else setD(`${m.NAME} · ${f.sets} 套都考过了`, '新的一套在出卷 · 先去练习场读读', '去练习场', 'lad-green');
			if (!v.open && f.next && left() <= 0) { go.className = 'go lad-off'; go.textContent = '今天的考试机会用完了'; }
			return;
		}
		$('#todayE').textContent = (v.band != null ? `${m.NAME}已验证${U ? '' : '到'} ${v.band}${U ? '词' : ''}` : `${m.NAME}还没有段位`) + ` · 今天还能考 ${left()} 次（各站合计）`;
		if (v.open) setD(`${m.NAME} ${t}${U} · 没考完的那一场`, '接着上次没做完的那一场 · 不再用掉考试机会', '接着考');
		else if (phase === 'all') setD(`${m.NAME} · 全部拿下`, `${v.bands[v.bands.length - 1]}${U} 已验证`, '看我的段位', 'lad-ink');
		else if (phase === 'k-now') setD(`晋级赛 · ${m.NAME} ${t}${U}`, '第 1 场 · ' + m.fmt, '开考');
		else if (phase === 'k-retry') setD(`${m.NAME} ${t}${U} · 再考 1 次`, '第 1 场 · 换一套没见过的卷子', '开考');
		else if (phase === 'k-cool') setD(`${m.NAME} ${t}${U} · ${v.waitLabel}`, v.retryOpen ? `${prac1()}，今天还能再考 1 次` : v.retryUsed ? '多练练，换个日子再来' : '这几天可以去练习场多练练', '去练习场', 'lad-green');
		else if (phase === 'f-wait') setD(`${m.NAME} ${t}${U} · 明天复核`, '今天可以去练习场热身', '去练习场', 'lad-green');
		else if (phase === 'f-now') setD('晋级赛 · 第 2 场', '复核 · 换一套没见过的卷子', '开考', 'lad-ink');
		const exam = !v.open && ['k-now', 'k-retry', 'f-now'].includes(phase);
		if (exam && left() <= 0) { go.className = 'go lad-off'; go.textContent = '今天的考试机会用完了'; }
		else if ((exam || v.open) && !v.ready) { go.className = 'go lad-off'; go.textContent = '卷子还在准备'; go.disabled = true; }
	}

	/* ---------- Momo 说的话 ---------- */
	const hello = v => (v.ver < 0
		? `从 <b>${M().NAME} ${v.target}${M().U}</b> 开始。晋级要过两场：今天一场，隔天换卷再一场。`
		: `你现在是 <b>${M().NAME} ${v.band}${M().U}</b>。晋级 ${v.target}${M().U} 要过两场：今天一场，隔天换卷再一场。`);
	function line() {
		const v = V();
		if (!v) return '';
		const t = v.target, U = M().U, wl = v.waitLabel, phase = ph(v), f = v.full;
		let h;
		if (f) {
			if (v.open) h = '上次那一套还没交卷，<b>接着做</b>，不再用掉考试机会。计时一直在走。';
			else if (!f.next) h = `${f.sets} 套整套卷都考过了。新的一套在出卷，先去练习场读读。`;
			else if (left() <= 0) h = '今天 5 次考试机会用完了（所有站加起来算），<b>明天回满</b>。先去练习场练练吧。';
			else if (!f.rank) h = `阅读现在考<b>整套卷</b>：${fullSize(f)}，${f.next.time} 分钟，照雅思真考的样子。考完按官方换算表给分。`;
			else if (f.rank.provisional) h = `你现在是 <b>${fullRankText(f, false)}</b>。再考一套，取最近两套的平均，段位就定下来。`;
			else h = `你现在是 <b>${fullRankText(f, false)}</b>。段位看最近两套的平均，每套卷子只考一次。`;
			return h;
		}
		if (v.open) h ='上次那一场还没交卷，<b>接着做</b>，不再用掉考试机会。';
		else if (phase === 'k-now') h = v.fails ? `${t}${U} 又开了。这次换一套<b>没见过的卷子</b>。` : hello(v);
		else if (phase === 'k-retry') h = `${prac1()}了。今天还能再考 1 次，换一套<b>没见过的卷子</b>。`;
		else if (phase === 'k-cool') {
			h = v.retryUsed ? `这一站<b>${wl}</b>。多练练再来。`
				: v.retryOpen ? (LK === 'vocab' ? '差一点。不认识的词放进生词本了；先练一组，今天还能再考 1 次。' : `差一点。这一站<b>${wl}</b>；想今天再考，先${prac1()}（约 15 分钟）。`)
					: `这一站<b>${wl}</b>。这几天可以去练习场多练练。`;
		} else if (phase === 'f-wait') h = `第 1 场过了！<b>明天换一套卷子</b>再考第 2 场，两场都过才升到 ${t}${U}。`;
		else if (phase === 'f-now') h = `今天复核：换一套<b>没见过的卷子</b>。再过这一场，就升到 ${t}${U}。`;
		else h = `<b>${M().NAME} ${v.bands[v.bands.length - 1]}${U}</b> 拿下了！整条路都走完了。`;
		if (!v.open && ['k-now', 'k-retry', 'f-now'].includes(phase) && left() <= 0) h = '今天 5 次考试机会用完了（所有站加起来算），<b>明天回满</b>。先去练习场练练吧。';
		return W(h);
	}

	/* ---------- 点哪里做什么 ---------- */
	function go() {
		const v = V();
		if (!v) return;
		const phase = ph(v), f = v.full;
		if (f && !v.open) {
			if (!f.next) { openPrac(); return; }
			if (left() <= 0) { say('今天 5 次考试机会用完了（所有站加起来算），<b>明天回满</b>。先去练习场练练吧。'); ctx.play('warn', 0.6); return; }
		}
		if (f) { ctx.unlockAudio(); ctx.go('/quest/exam/' + LK); return; }
		if (!v.open && phase === 'all') { openRank(); return; }
		if (!v.open && (phase === 'k-cool' || phase === 'f-wait')) { openPrac(); return; }
		if (!v.open && left() <= 0) { say('今天 5 次考试机会用完了（所有站加起来算），<b>明天回满</b>。先去练习场练练吧。'); ctx.play('warn', 0.6); return; }
		if (!v.ready) { ctx.toast('这一站的卷子还在准备，过两天再来'); return; }
		ctx.unlockAudio();
		if (LK === 'vocab') openVocab();
		else ctx.go('/quest/exam/' + LK);
	}
	function switchLine(k) {
		if (k === LK) return;
		LK = k;
		try { localStorage.setItem(LINE_KEY, k); } catch (e) { /* 存不了就这一次 */ }
		closeAll();
		camY = null;
		sfx('page');
		ctx.render();
	}
	function onRoadClick(e) {
		const tab = e.target.closest('[data-tab]');
		if (tab) {
			const k = tab.dataset.tab;
			if (!LINES.includes(k)) { ctx.play('tap', 0.4); say('写作、口语<b>正在修路</b>，先走听力、阅读、词汇。'); return; }
			switchLine(k); return;
		}
		const a = e.target.closest('[data-act]');
		if (!a) return;
		const k = a.dataset.act, v = V();
		if (k === 'exam') go();
		else if (k === 'prac') openPrac();
		else if (k === 'rank') openRank();
		else if (k === 'tips') { ctx.play('tap'); ctx.go('https://vibes.college/guides/'); }
		else if (k === 'cool' && v) say(v.retryOpen ? `这一站<b>${v.waitLabel}</b>；想今天再考，先去练习场${reading() ? '读一篇' : '练一组'}。` : `这一站<b>${v.waitLabel}</b>。`);
	}

	/* ---------- 结果小卡 ---------- */
	let resAct = null;
	function showRes(html, act) { resAct = act ?? null; $('#ladRes').innerHTML = W(html); $('#ladRes').classList.add('on'); $('#ladScrim').classList.add('on'); }
	function closeRes() { $('#ladRes').classList.remove('on'); $('#ladScrim').classList.remove('on'); }
	function onResClick(e) {
		const b = e.target.closest('[data-r]');
		if (!b) return;
		const r = b.dataset.r, act = resAct;
		closeRes();
		ctx.play('tap', 0.4);
		if (r === 'prac') setTimeout(openPrac, 250);
		else if (act && typeof act[r] === 'function') act[r]();
	}
	const failIcon = '<svg width="76" height="76" viewBox="-38 -38 76 76"><defs><pattern id="ladHc2" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#F2B6A2" stroke-width="2.4"/></pattern></defs><circle r="30" cy="4" fill="#F2B6A2"/>'
		+ `<circle r="30" fill="url(#ladHc2)" stroke="${C.coral}" stroke-width="2.4"/>${ico.glass(0, 0)}</svg>`;

	// 交卷以后（词汇在这里交；听力、阅读从考卷页回来）：半枚 / 没过 / 升一档
	function showOutcome(r) {
		const o = r.outcome, U = M().U;
		const vocab = r.line === 'vocab';
		const need = vocab ? (r.vocab?.need ?? SHOW?.vocab?.need ?? 17) : (r.need ?? 8);
		if (!o) return;
		if (o.kind === 'half') {
			sfx('pass');
			const t = o.band;
			const passS = vocab ? `得 ${r.score} 分（过线 ${need}）。` : `对 ${r.score} 题。`;
			const body = LK === 'vocab' ? `${passS}<br>明天换一套没见过的卷子再考一场，过了就亮全。` : `${passS}${t} 的徽章亮了一半。<br>明天换一套没见过的卷子，再过一场，才算真的升到 ${t}。`;
			say(`第 1 场过了！<b>明天换一套卷子</b>再考第 2 场，两场都过才升到 ${t}${U}。`);
			showRes(`<div class="lad-row"><svg width="92" height="92" viewBox="0 0 92 92">${emblemHalf(t, 46, 48, 0.72, true)}</svg><div><h4>${t}${U} 亮了一半</h4><p>${body}</p></div></div><div class="btns"><button class="main" data-r="close">好，明天复核</button></div>`);
			return;
		}
		if (o.kind === 'fail') {
			sfx('fail');
			const v = V(), can = !!v?.retryOpen, rev = r.round === 2, wl = o.waitLabel;
			const failS = vocab ? `得 ${r.score} 分，要 ${need} 分。` + (r.vocab?.wordbook ? `${r.vocab.wordbook} 个不认识的词已经放进生词本。` : '') : `对 ${r.score} 题，要对 ${need} 题。`;
			say(rev ? `复核没过，第一次那个「过」也作废了。<b>${wl}</b>，重新从第 1 场来。`
				: !can ? `又没过，这一站<b>${wl}</b>。等的天数会变长，考过了就重新算。`
					: vocab ? (r.vocab?.wordbook ? '差一点。不认识的词放进生词本了；先练一组，今天还能再考 1 次。' : '差一点。先练一组，今天还能再考 1 次。')
						: `差一点。这一站<b>${wl}</b>；想今天再考，先${prac1()}（约 15 分钟）。`);
			const h4 = rev ? '复核差一点' : can ? '这次差一点' : '又差一点';
			const tail = can ? `如果当天想再考，先去练习场${reading() ? '读完一篇' : '练完一组'}（约 15 分钟，${reading() ? '读完' : '练完'}才算），能再考 1 次。` : '又没过，要等的天数会变长：明天、2 天后、4 天后、一周后。考过了就重新算。';
			const btns = can ? `<button data-r="close">${o.wait <= 1 ? '明天再来' : '到日子再来'}</button><button class="grn" data-r="prac">去练习场</button>` : '<button class="main" data-r="close">好</button>';
			showRes(`<div class="lad-row">${failIcon}<div><h4>${h4}</h4><p>${failS}${o.voided ? '第一次的「过」也作废。' : ''}<br>这一站${/^\d/.test(wl) ? ' ' : ''}${wl}。${tail}<br><small>每次重考都换一套没见过的卷子。</small></p></div></div><div class="btns">${btns}</div>`);
			return;
		}
		if (o.kind === 'up') ceremony(o, r.line);
	}

	/* ---------- 段位页（点左上角小徽章） ---------- */
	function rankSVG(v) {
		const cx = 195, cy = 150, m = M(), U = m.U, LV = v.bands, phase = ph(v);
		const cur = v.band, nxt = v.target;
		let g = `<defs>${DEFS}<radialGradient id="ladFade"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".7" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="ladRm"><circle cx="${cx}" cy="${cy}" r="150" fill="url(#ladFade)"/></mask></defs>`;
		let rays = '';
		for (let i = 0; i < 18; i++) { const a0 = i * 20 * Math.PI / 180, a1 = (i * 20 + 10) * Math.PI / 180, R = 170; rays += `<path d="M${cx} ${cy} L${cx + R * Math.cos(a0)} ${cy + R * Math.sin(a0)} L${cx + R * Math.cos(a1)} ${cy + R * Math.sin(a1)}Z"/>`; }
		if (cur != null) g += `<g mask="url(#ladRm)" fill="#F7DE9C" opacity=".55">${rays}</g>`;
		g += T(cx, 38, LK === 'vocab' ? '词汇量 · 我的段位' : `${m.NAME} · 我的段位`, { fs: 12, fill: C.muted, fw: 700 });
		g += emblem(cur ?? LV[0], cx, cy, 1.3, cur != null ? 'on' : 'off');
		const last = v.ups?.length ? v.ups[v.ups.length - 1] : null;
		const fr = v.full?.rank ?? null;
		const dl = v.full ? (fr ? (fr.provisional ? `${fr.label} · 暂定 · 再考 1 套就定下来` : `${fr.label} · 最近两套的平均`) : '还没有段位 · 考完一整套就有')
			: cur == null ? '还没有段位 · 两场都过才亮' : (LK === 'vocab' ? `大约 ${cur} 词以上 · ` : '') + (last ? `${mmdd(last.p2.day)} 隔天复核通过` : '已验证');
		g += stars(cx, cy + 84, cur != null ? 2 : 0, 16) + T(cx, cy + 102, dl, { fs: 10.5, fill: C.muted, fw: 700 });
		const y0 = 280;
		const slot = (x, w, kind, t1, t2) => {
			if (kind === 'wait') return `<rect x="${x}" y="${y0 + 44}" width="${w}" height="56" rx="14" fill="#fff" stroke="#B9B1A1" stroke-width="1.6" stroke-dasharray="5 4"/>` + ico.cal(x + 22, y0 + 72, '#F1EBDF') + T(x + 40, y0 + 67, t1, { fs: 13, fill: '#8C8576', a: 'start', fw: 900 }) + T(x + 40, y0 + 85, t2, { fs: 10.5, fill: '#A39B8A', a: 'start', fw: 700 });
			const sh = { go: [C.coralD, C.coral, '#fff', '#FFE3D9'], rev: ['#14256E', C.ink, '#fff', '#C9D3F5'], done: ['#D9CDB4', '#fff', C.navy, C.green], cool: ['#F2B6A2', 'url(#hc)', C.coralD, C.coralD] }[kind];
			let s = `<rect x="${x}" y="${y0 + 48}" width="${w}" height="56" rx="14" fill="${sh[0]}"/><rect x="${x}" y="${y0 + 44}" width="${w}" height="56" rx="14" fill="${sh[1]}" stroke="${kind === 'cool' ? C.coral : C.navy}" stroke-width="1.6"/>`;
			s += kind === 'go' ? ico.pencil(x + 22, y0 + 72) : kind === 'rev' ? ico.cal(x + 22, y0 + 72) : kind === 'cool' ? ico.glass(x + 22, y0 + 72) : `<circle cx="${x + 22}" cy="${y0 + 72}" r="12" fill="none" stroke="${C.coral}" stroke-width="2.2"/>` + ico.check(x + 22, y0 + 72);
			return s + T(x + 40, y0 + 67, t1, { fs: 13, fill: sh[2], a: 'start', fw: 900 }) + T(x + 40, y0 + 85, t2, { fs: 10.5, fill: sh[3], a: 'start', fw: 800 });
		};
		if (v.full) {
			// 整套卷：段位 = 最近两套的平均（往下取到半分），下面两格是最近考的两套
			const rs = [...v.full.records].slice(-2), nx = v.full.next;
			g += `<rect x="14" y="${y0}" width="362" height="118" rx="18" fill="${C.navy}" transform="translate(3 4)"/><rect x="14" y="${y0}" width="362" height="118" rx="18" fill="${C.paper}" stroke="${C.navy}" stroke-width="1.8"/>`;
			g += emblem(cur ?? LV[0], 66, y0 + 58, 0.5, cur != null ? 'on' : 'off');
			g += T(118, y0 + 30, '段位 = 最近两套的平均', { fs: 17, a: 'start', fw: 900, serif: true });
			const rec = (x, w, r) => slot(x, w, 'done', `${r.label} 分`, `${mmdd(r.day)} · ${r.score}/${r.total}`);
			g += rs.length === 0 ? slot(118, 122, nx ? 'go' : 'wait', '第 1 套', nx ? '今天 · 能考' : '在出卷') + slot(250, 114, 'wait', '第 2 套', '换一套卷')
				: rs.length === 1 ? rec(118, 122, rs[0]) + slot(250, 114, nx ? 'go' : 'wait', '再考 1 套', nx ? '段位就定下来' : '在出卷')
					: rec(118, 122, rs[0]) + rec(250, 114, rs[1]);
		} else if (nxt) {
			g += `<rect x="14" y="${y0}" width="362" height="118" rx="18" fill="${C.navy}" transform="translate(3 4)"/><rect x="14" y="${y0}" width="362" height="118" rx="18" fill="${C.paper}" stroke="${C.navy}" stroke-width="1.8"/>`;
			const half = phase.startsWith('f');
			g += half ? emblemHalf(nxt, 66, y0 + 58, 0.5) : emblem(nxt, 66, y0 + 58, 0.5, phase === 'k-cool' ? 'off' : 'on');
			g += T(118, y0 + 30, `晋级 ${nxt}${U}`, { fs: 19, a: 'start', fw: 900, serif: true }) + T(LK === 'vocab' ? 236 : 212, y0 + 30, '两场都过，才升一档', { fs: 10.5, fill: C.muted, a: 'start', fw: 700 });
			const p1d = v.half ? `${mmdd(v.half.day)} · ${fmtScore(v.half)}` : '✓';
			g += {
				'k-now': slot(118, 122, 'go', '第 1 场', '今天 · 能考') + slot(250, 114, 'wait', '第 2 场', '隔天 · 换卷'),
				'k-retry': slot(118, 122, 'go', '第 1 场', '再考 1 次') + slot(250, 114, 'wait', '第 2 场', '隔天 · 换卷'),
				'k-cool': slot(118, 122, 'cool', '第 1 场', v.waitLabel) + slot(250, 114, 'wait', '第 2 场', '隔天 · 换卷'),
				'f-wait': slot(118, 122, 'done', '第 1 场', p1d) + slot(250, 114, 'wait', '第 2 场', '明天 · 换卷'),
				'f-now': slot(118, 122, 'done', '第 1 场', p1d) + slot(250, 114, 'rev', '第 2 场', '今天 · 复核'),
			}[phase] ?? '';
		}
		const ry = 470, n = LV.length, xs = i => 32 + i * 326 / (n - 1);
		g += `<line x1="${xs(0)}" y1="${ry}" x2="${xs(n - 1)}" y2="${ry}" stroke="#D8CCB4" stroke-width="5" stroke-linecap="round"/>`;
		if (v.ver > 0) g += `<line x1="${xs(0)}" y1="${ry}" x2="${xs(v.ver)}" y2="${ry}" stroke="${C.navy}" stroke-width="5" stroke-linecap="round"/>`;
		LV.forEach((l, i) => {
			const half = i === v.ver + 1 && phase.startsWith('f');
			g += half ? emblemHalf(l, xs(i), ry, 0.32, true) : emblem(l, xs(i), ry, 0.32, i <= v.ver ? 'on' : 'off', true);
			if (l === nxt) g += `<circle cx="${xs(i)}" cy="${ry}" r="20" fill="none" stroke="${C.coral}" stroke-width="2.6" stroke-dasharray="4 3"/>` + face(xs(i) - 13, ry - 60, 0.56);
		});
		g += T(cx, ry + 38, LK === 'vocab' ? `得 ${SHOW?.vocab?.need ?? 17} 分算过 · 卷子按词表自动抽，每次都不一样` : v.full ? '整套 3 篇 40 题 · 60 分钟 · 按官方换算表给分 · 每套只考一次' : '10 题一组 · 对 8 题过 · 每次都换没见过的卷子', { fs: 10, fill: C.muted, fw: 700 });
		return `<svg width="390" height="540" viewBox="0 0 390 540">${g}</svg>`;
	}
	function histHTML(v) {
		const m = M(), ups = [...(v.ups ?? [])].reverse();
		if (v.full) {
			// 整套卷：考过的每一套，新的在上面。徽章按路上那几档画（4.0 以下灰着，8.5、9.0 用 8.0 那枚）
			const recs = [...v.full.records].reverse(), on = b => v.bands.filter(x => parseFloat(x) <= b).pop();
			if (!recs.length) return '<div class="lad-hist"><h5>考过的整套卷</h5><div class="none">还没考过整套卷</div></div>';
			return '<div class="lad-hist"><h5>考过的整套卷</h5>' + recs.map(r => `<div><svg width="26" height="26" viewBox="-13 -13 26 26">${emblem(on(r.band) ?? v.bands[0], 0, 0, 0.26, on(r.band) ? 'on' : 'off', true)}</svg><b>${m.NAME} ${esc(r.label)}</b><span>对 ${r.score}/${r.total} 题</span><em>${mmdd(r.day)}</em></div>`).join('') + '</div>';
		}
		if (!ups.length) return '<div class="lad-hist"><h5>升档记录</h5><div class="none">还没有升档记录</div></div>';
		return '<div class="lad-hist"><h5>升档记录</h5>' + ups.map(u => `<div><svg width="26" height="26" viewBox="-13 -13 26 26">${emblem(u.band, 0, 0, 0.26, 'on', true)}</svg><b>${m.NAME} ${esc(u.band)}${m.U}</b><span>两场都过</span><em>${mmdd(u.p2.day)}</em></div>`).join('') + '</div>';
	}
	function openRank() {
		const v = V();
		if (!v) return;
		$('#ladRank .lad-rbody').innerHTML = W(rankSVG(v) + histHTML(v));
		$('#ladRank').scrollTop = 0;
		$('#ladRank').classList.add('on');
		sfx('open');
	}

	/* ---------- 练习场 ---------- */
	function openPrac() {
		const v = V();
		if (!v) return;
		const p = v.practice, t = v.target ?? v.bands[v.bands.length - 1], phase = ph(v);
		const unlock = v.retryOpen;
		let title, t1, t2, hint;
		if (LK === 'reading') {
			title = '练习场 · 分级阅读一篇'; t1 = `读一篇 ${p?.grade ?? ''} 档：约 15 分钟`;
			t2 = `去分级阅读选 ${p?.grade ?? ''} 档，读完一篇、做完后面的小题，再回来点「我读完了」。`;
			hint = unlock ? '读完这一篇，今天能再考 1 次' : '热热身，不影响考试次数';
		} else if (LK === 'vocab') {
			const vl = (p?.href ?? '').match(/\/apps\/vocab\/([\d.]+)/)?.[1] ?? '';
			title = '练习场 · 词汇线一组（20 题）'; t1 = '练一组：约 15 分钟';
			t2 = `① 先复习<a href="#" data-p="wordbook">生词本</a>：考试里点了「不认识」、认错的词已经放进去了<br>② 再去词汇线 ${vl} 答满一组 20 题，答满才算。`;
			hint = unlock ? '答满这一组，今天能再考 1 次' : '热热身，不影响考试次数';
		} else {
			title = `练习场 · ${p?.app === 'synonym-match' ? '同义词连连看' : '听写'}一组`; t1 = '练一组：约 15 分钟';
			t2 = '至少做 10 题、练 2 分钟以上才算一组，练一半不算。';
			hint = unlock ? '练完这一组，今天能再考 1 次' : '热热身，不影响考试次数';
		}
		if (phase === 'k-retry' && !v.open) hint = `${prac1()}了 ✓ 今天还能再考 1 次`;
		let btns = `<button class="lad-btn grn" data-p="go">${LK === 'reading' ? '去读一篇 ›' : '去练一组 ›'}</button>`;
		if (LK === 'reading' && unlock) btns += '<button class="lad-btn" data-p="read">我读完了</button>';
		if (phase === 'k-retry' && !v.open) btns += '<button class="lad-btn coral" data-p="exam">回考场 · 再考 1 次</button>';
		btns += '<button class="lad-btn" data-p="x">回到路上</button>';
		const sc = $('#ladPrac');
		sc.innerHTML = `<div class="lad-eh"><button class="x" data-p="x" aria-label="关掉">✕</button><h4>${esc(title)}</h4></div>`
			+ `<div class="lad-ecard"><svg width="86" height="74" viewBox="-6 -4 74 70">${house(0, 0, false, true, LK, 2.4)}</svg><div class="t1">${t1}</div><div class="t2">${t2}</div></div>`
			+ `<div class="lad-hint">${hint}</div>${btns}`;
		sc.classList.add('on');
		sfx('open');
	}
	function onPracClick(e) {
		const b = e.target.closest('[data-p]');
		if (!b) return;
		e.preventDefault();
		const k = b.dataset.p, v = V(), p = v?.practice;
		if (k === 'x') { $('#ladPrac').classList.remove('on'); ctx.play('page', 0.5); return; }
		if (k === 'wordbook') { ctx.play('tap'); ctx.gearGo('/apps/wordbook/'); return; }
		if (k === 'go' && p) { ctx.play('tap'); ctx.gearGo(p.href); return; }
		if (k === 'exam') { $('#ladPrac').classList.remove('on'); go(); return; }
		if (k === 'read') {
			b.disabled = true;
			ctx.api('lojo/quest/ladder-read-done', {}).then(r => {
				take(r); $('#ladPrac').classList.remove('on'); ctx.render();
				say('读完一篇了。这次换一套<b>没见过的卷子</b>，今天还能再考 1 次。');
				sfx('pass');
			}).catch(e2 => { b.disabled = false; ctx.toast(ctx.errText(e2)); });
		}
	}

	/* ---------- 词汇考卷：一屏一个词，每题都有「不认识」 ---------- */
	const VX = { a: null, picks: [], pos: 0, saveT: 0, busy: false, done: false };
	const vx = () => $('#ladVx');
	function vxTitle(v, round) { return `${M().NAME} ${v.target}${M().U} · ${round === 2 ? '第 2 场 · 复核' : '第 1 场'}`; }
	function openVocab() {
		const v = V();
		if (!v) return;
		VX.a = null; VX.done = false; VX.busy = false;
		const t = +v.target, round = ph(v).startsWith('f') ? 2 : 1, need = SHOW?.vocab?.need ?? 17;
		const eLine = v.open ? '接着上次没做完的那一场 · 不再用掉考试机会' : `用掉 1 次考试机会 · 今天还剩 ${Math.max(0, left() - 1)} 次`;
		vx().innerHTML = `<div class="lad-eh"><button class="x" data-v="x" aria-label="关掉">✕</button><h4>${esc(vxTitle(v, round))}</h4></div>`
			+ `<div class="lad-ecard"><svg width="74" height="64" viewBox="0 0 74 64">${EICO.vocab}</svg><div class="t1">看英文选中文意思 · 每题都有「不认识」</div>`
			+ `<div class="t2">从第 ${t - 999}–${t} 个常用词里抽 · 每次都没见过<br>20 个真词混 4 个假词 · 得 ${need} 分算过（认对 1 个真词 +1，给假词选了意思 −1）</div></div>`
			+ `<div class="lad-eline">${eLine}</div><div class="lad-hint"></div><button class="lad-btn coral" data-v="start">${v.open ? '接着做' : '开考'}</button><div class="lad-src">词频：wordfreq</div>`;
		vx().classList.add('on');
		sfx('open');
	}
	function vxStart(btn) {
		if (VX.busy) return;
		VX.busy = true; btn.disabled = true;
		ctx.api('lojo/quest/ladder-start', { line: 'vocab' }).then(r => {
			VX.busy = false;
			take(r);
			ctx.drawHearts(left());
			const a = r.attempt;
			if (!a?.vocab?.items?.length) { ctx.toast('这一批词没拿到，再点一次试试'); btn.disabled = false; return; }
			VX.a = a;
			const n = a.vocab.items.length, saved = a.progress?.picks ?? [];
			VX.picks = [...Array(n)].map((_, i) => (Number.isInteger(saved[i]) ? saved[i] : -2));
			const first = VX.picks.findIndex(x => x === -2);
			VX.pos = Number.isInteger(a.progress?.pos) && a.progress.pos >= 0 && a.progress.pos < n ? a.progress.pos : first < 0 ? n - 1 : first;
			if (first < 0) { vxSubmit(); return; }
			vxQ();
		}).catch(e => {
			VX.busy = false; btn.disabled = false;
			if (e?.code === 'LADDER_NOT_NOW') { vx().classList.remove('on'); ctx.refresh(); ctx.toast(e?.info?.why === 'exams' ? '今天的考试机会用完了' : '这一站现在不能考'); return; }
			ctx.toast(ctx.errText(e));
		});
	}
	function vxQ() {
		const a = VX.a, items = a.vocab.items, n = items.length, i = VX.pos, it = items[i], pk = VX.picks[i];
		const done = VX.picks.filter(x => x !== -2).length;
		vx().innerHTML = `<div class="lad-eh"><button class="x" data-v="quit" aria-label="交卷退出">✕</button><button class="back" data-v="back" ${i === 0 ? 'disabled' : ''} aria-label="上一个">‹</button><h4></h4><span class="n">${i + 1} / ${n}</span></div>`
			+ `<div class="lad-vbar"><i style="width:${Math.round(done / n * 100)}%"></i></div>`
			+ `<div class="lad-word">${esc(it.w)}</div><div class="lad-wsub">选它的中文意思</div>`
			+ '<div class="lad-opts">' + it.options.map((o, k) => `<button class="lad-opt${pk === k ? ' pick' : ''}" data-v="pick" data-k="${k}">${esc(o)}</button>`).join('')
			+ `<button class="lad-opt idk${pk === -1 ? ' pick' : ''}" data-v="pick" data-k="-1">不认识</button></div>`
			+ '<div class="lad-src">词频：wordfreq</div>';
	}
	function vxSave() {
		clearTimeout(VX.saveT);
		VX.saveT = setTimeout(() => {
			if (!VX.a || VX.done) return;
			ctx.api('lojo/quest/ladder-save', { attemptId: VX.a.attemptId, picks: VX.picks, pos: VX.pos }).catch(() => { /* 下一题再存；交卷时整份带上 */ });
		}, 600);
	}
	function vxPick(k) {
		if (!VX.a || VX.done) return;
		VX.picks[VX.pos] = k;
		sfx('tap');
		[...vx().querySelectorAll('.lad-opt')].forEach(b => b.classList.toggle('pick', +b.dataset.k === k));
		const n = VX.picks.length;
		setTimeout(() => {
			if (VX.done) return;
			let nx = -1;
			for (let j = 1; j <= n; j++) { const q = (VX.pos + j) % n; if (VX.picks[q] === -2) { nx = q; break; } }
			if (nx < 0) { vxSubmit(); return; }
			VX.pos = nx; vxSave(); vxQ();
		}, 180);
	}
	function vxQuit() {
		const done = VX.picks.filter(x => x !== -2).length, n = VX.picks.length;
		showRes(`<div class="lad-row"><div><h4>现在退出就交卷</h4><p>已经答了 ${done}/${n} 个，没答的词不得分。</p></div></div><div class="btns"><button data-r="close">接着做</button><button class="coral" data-r="hand">交卷</button></div>`, { hand: () => vxSubmit() });
	}
	function vxSubmit() {
		if (!VX.a || VX.done) return;
		VX.done = true; clearTimeout(VX.saveT);
		const a = VX.a;
		ctx.api('lojo/quest/ladder-submit', { attemptId: a.attemptId, picks: VX.picks }).then(r => {
			take(r);
			vxResult(r);
		}).catch(e => {
			VX.done = false;
			if (e?.code === 'NO_SUCH_ATTEMPT') { vx().classList.remove('on'); ctx.refresh(); ctx.toast('这一场已经交过了'); return; }
			ctx.toast(ctx.errText(e));
		});
	}
	function vxResult(r) {
		const v = V(), items = r.vocab?.items ?? [];
		const dots = items.map(x => (x.fake ? (x.given === 'unknown' || x.given == null ? 'ok' : 'fk') : (x.given === x.answer ? 'ok' : 'no')));
		vx().innerHTML = `<div class="lad-eh"><h4>${esc(v ? vxTitle({ ...v, target: r.band }, r.round) : '')}</h4></div>`
			+ `<div class="lad-ecard"><svg width="74" height="64" viewBox="0 0 74 64">${EICO.vocab}</svg><div class="t1">交卷了</div><div class="lad-dots n20"></div><div class="lad-score"></div></div>`
			+ '<div class="lad-src">词频：wordfreq</div>';
		const box = vx().querySelector('.lad-dots');
		dots.forEach((d, i) => setTimeout(() => {
			const el = document.createElement('i'); el.className = d; el.textContent = d === 'ok' ? '✓' : d === 'fk' ? '−' : '✕'; box.appendChild(el);
			sfx(d === 'ok' ? 'ok' : 'no');
		}, 120 + i * 55));
		const t = 240 + dots.length * 55;
		setTimeout(() => { vx().querySelector('.lad-score').textContent = `${r.score} 分（过线 ${r.vocab?.need ?? 17}）`; }, t);
		setTimeout(() => {
			vx().classList.remove('on');
			camY = null; ctx.render();
			showOutcome(r);
			VX.a = null;
		}, t + 700);
	}
	function onVxClick(e) {
		const b = e.target.closest('[data-v]');
		if (!b || b.disabled) return;
		const k = b.dataset.v;
		if (k === 'x') { vx().classList.remove('on'); ctx.play('page', 0.5); return; }
		if (k === 'start') { ctx.unlockAudio(); vxStart(b); return; }
		if (k === 'quit') { vxQuit(); return; }
		if (k === 'back') { if (VX.pos > 0) { VX.pos--; ctx.play('page', 0.4); vxQ(); } return; }
		if (k === 'pick') vxPick(+b.dataset.k);
	}

	/* ---------- 升级动画：旧徽章变成新徽章，写清从几分升到几分 ---------- */
	let cerTo = null, cerFrom = null, cerT = 0;
	function fitCer() {
		const a = $('#app').getBoundingClientRect(), s = Math.min(1, a.height / 690, a.width / 390), top = Math.max(0, (a.height - 690 * s) / 2);
		const c = $('#ladCer');
		c.style.setProperty('--cinS', s); c.style.setProperty('--cinT', top + 'px'); c.style.setProperty('--raysY', (top + 230 * s) + 'px');
		return { s, top, w: a.width, h: a.height };
	}
	function ceremony(o, line) {
		if (line && line !== LK) { LK = line; try { localStorage.setItem(LINE_KEY, line); } catch (e) { /* 只管这一次 */ } }
		const v = V(), m = M(), LV = v?.bands ?? [], to = o.to, from = o.from;
		cerTo = to; cerFrom = from;
		const cer = $('#ladCer');
		cer.className = ''; $('#ladCEm').style.transform = '';
		fitCer();
		$('#ladOldE').innerHTML = from != null ? bigEmblem(from, false, false) : emblem(to, 150, 130, 1.5, 'off', true);
		$('#ladNewE').innerHTML = bigEmblem(to, true, LK === 'vocab');
		$('#ladCTag').textContent = `${m.NAME} · 晋级成功`;
		$('#ladCLab').textContent = m.cerLab;
		$('#ladCNum').innerHTML = (from != null ? `<span class="o">${esc(from)}</span><svg width="44" height="24" viewBox="0 0 44 24"><path d="M2 12 h34 M28 4 l9 8 l-9 8" fill="none" stroke="#FFD36B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>` : '') + `<span class="n">${esc(to)}</span>`;
		$('#ladCSub').textContent = `两场都过：${mmdd(o.p1?.day)} 第 1 场 ${fmtScore(o.p1)} · ${mmdd(o.p2?.day)} 复核 ${fmtScore(o.p2)}`;
		const n = LV.length, xs = i => 24 + i * 316 / Math.max(1, n - 1), fi = from != null ? LV.indexOf(from) : -1, ti = LV.indexOf(to), ry = 46;
		let s = `<line x1="${xs(0)}" y1="${ry}" x2="${xs(n - 1)}" y2="${ry}" stroke="#D8CCB4" stroke-width="5" stroke-linecap="round"/>`;
		if (ti > 0) s += `<rect class="fill" x="${xs(0)}" y="${ry - 2.5}" width="${xs(ti) - xs(0)}" height="5" rx="2.5" fill="${C.navy}" style="--from:${fi > 0 ? (xs(fi) - xs(0)) / (xs(ti) - xs(0)) : 0}"/>`;
		LV.forEach((l, i) => {
			if (i === ti) s += emblem(l, xs(i), ry, 0.3, 'off', true) + `<g class="lit">${emblem(l, xs(i), ry, 0.3, 'on', true)}</g>`;
			else s += emblem(l, xs(i), ry, 0.3, i <= fi ? 'on' : 'off', true);
		});
		if (ti >= 0) s += T(xs(ti), ry + 30, '你在这', { fs: 9.5, fill: C.coral });
		$('#ladCTier').innerHTML = `<svg width="356" height="96" viewBox="0 0 356 96">${s}</svg>`;
		const cols = [C.coral, C.gold, C.mint, '#7FB8E0', C.must, '#fff', C.green];
		let cf = '';
		for (let i = 0; i < 44; i++) { const a = Math.random() * Math.PI * 2, d = 110 + Math.random() * 130; cf += `<i class="cf" style="background:${cols[i % cols.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--r:${(Math.random() * 540 - 270) | 0}deg;${i % 3 === 0 ? 'width:7px;height:7px;border-radius:50%;' : ''}"></i>`; }
		$('#ladConf').innerHTML = cf;
		cer.classList.add('on'); void cer.offsetWidth; cer.classList.add('play');
		sfx('up');
	}
	function endCeremony() {
		const cer = $('#ladCer');
		if (!cer.classList.contains('on') || cer.classList.contains('leave')) return;
		const to = cerTo, from = cerFrom, m = M(), U = m.U;
		const v = V();
		if (v) buildItems(v);
		const it = items.find(x => x.t === 'badge' && x.l === to);
		const f = fitCer(), em = $('#ladCEm');
		cer.classList.add('leave');
		if (it && camY != null) {
			// 新徽章飞回路上那一格（路已经按新状态画好了）
			const x = (f.w - 390 * SC) / 2 + it.x * SC, y = 84 + (it.y + camY) * SC;
			const px = 195 + (x - f.w / 2) / f.s, py = (y - f.top) / f.s;
			em.style.transform = `translate(${px - 195}px,${py - 230}px) scale(${(0.58 * SC) / (1.5 * f.s)})`;
		} else em.style.opacity = '0';
		clearTimeout(cerT);
		cerT = setTimeout(() => {
			cer.className = ''; em.style.transform = ''; em.style.opacity = '';
			popL = to; flow = 1;
			ctx.render({ camDelay: 650 });
			sfx('land');
			const vv = V(), nt = vv?.target;
			say(!nt ? `<b>${m.NAME} ${to}${U}</b> 拿下了！整条路都走完了。` : `拿下 <b>${m.NAME} ${to}${U}</b> 了！下一档 ${nt}${U}，一样要过两场。`);
			ctx.toast(`${m.cerLab} ${from != null ? from + ' → ' : ''}${to}`);
		}, 640);
	}

	/* ---------- 从听力、阅读考卷页回来：结果在 sessionStorage ---------- */
	const DONE_KEY = 'vibes.ladder.done';
	function after() {
		let rec = null;
		try { rec = JSON.parse(sessionStorage.getItem(DONE_KEY) || 'null'); sessionStorage.removeItem(DONE_KEY); } catch (e) { rec = null; }
		if (!rec || !SHOW || Date.now() - (rec.at ?? 0) > 10 * 60e3 || !LINES.includes(rec.line)) return false;
		if (rec.line !== LK) { LK = rec.line; try { localStorage.setItem(LINE_KEY, LK); } catch (e) { /* 只管这一次 */ } camY = null; }
		closeAll();
		ctx.render();
		setTimeout(() => showOutcome(rec), 250);
		return true;
	}

	/* ---------- 跳到明天（只给服务器名单上的号） ---------- */
	function skipDay(btn) {
		btn.disabled = true;
		ctx.api('lojo/quest/ladder-skip-day', {}).then(r => {
			take(r); closeAll(); camY = null; ctx.render();
			ctx.toast(`到了第二天 · 考试机会回满 ${max()} 次`);
		}).catch(e => ctx.toast(ctx.errText(e))).finally(() => { btn.disabled = false; });
	}

	function closeAll() {
		closeRes();
		['#ladVx', '#ladPrac', '#ladRank'].forEach(s => $(s)?.classList.remove('on'));
	}
	const busy = () => ['#ladVx', '#ladPrac', '#ladRank', '#ladRes', '#ladCer'].some(s => $(s)?.classList.contains('on'));

	/* ---------- 接上页面 ---------- */
	$('#ladder').addEventListener('click', onRoadClick);
	$('#ladRes').addEventListener('click', onResClick);
	$('#ladScrim').addEventListener('click', () => { if (!VX.a) closeRes(); });
	$('#ladPrac').addEventListener('click', onPracClick);
	$('#ladVx').addEventListener('click', onVxClick);
	$('#ladRank .close').addEventListener('click', () => { $('#ladRank').classList.remove('on'); ctx.play('page', 0.5); });
	$('#ladCGo').addEventListener('click', endCeremony);
	$('#ladCSkip').addEventListener('click', endCeremony);
	$('#ladSkip')?.addEventListener('click', e => skipDay(e.currentTarget));
	(function rays() {
		let r = '';
		for (let i = 0; i < 24; i++) { const a0 = i * 15 * Math.PI / 180, a1 = (i * 15 + 7) * Math.PI / 180, R = 350; r += `<path d="M0 0 L${R * Math.cos(a0)} ${R * Math.sin(a0)} L${R * Math.cos(a1)} ${R * Math.sin(a1)}Z"/>`; }
		$('#ladRays').innerHTML = `<defs><radialGradient id="ladRg"><stop offset="0" stop-color="#FFD36B" stop-opacity=".55"/><stop offset=".45" stop-color="#FFD36B" stop-opacity=".18"/><stop offset="1" stop-color="#FFD36B" stop-opacity="0"/></radialGradient></defs><g fill="url(#ladRg)">${r}</g>`;
	})();
	let rz = 0;
	addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (SHOW && document.body.classList.contains('lad')) draw(); }, 150); });

	return {
		on: () => !!SHOW, set, load, draw, dock, line, go, after, busy, max, left,
		lastSay: () => lastSay,
	};
};
})();
