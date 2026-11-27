/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */
/* 闯关新样子（2026-11-21）的段位徽章和路上的小图标：只画图、不碰页面，quest-ladder.js 用。
   画法照搬闯关体验设计 11-20 的正式稿（汇报/quest-design/作品/闯关正式稿/试玩.html），分数越高徽章越「贵」：
   4 沙色圆章、5 薄荷盾、6 金盾带翅、7 珊瑚宝石带翅、8 深蓝盾金冠；词汇 5000–10000 配这五族，9000 在珊瑚上加一颗金星。 */
(() => {
'use strict';

const C = { navy: '#141E52', ink: '#2340A3', coral: '#E8603F', coralD: '#B9472C', must: '#ECB637', gold: '#FFD36B', cream: '#F6F1E7', paper: '#FFFDF8', muted: '#6E7088', green: '#3E9E7A', mint: '#CFE6DA' };
const F = 'font-family:\'Hiragino Maru Gothic ProN\',\'PingFang SC\',sans-serif';
const SERIF = 'font-family:\'Songti SC\',serif';

/* ---------- 画图小工具 ---------- */
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.fs || 11}" font-weight="${o.fw || 800}" fill="${o.fill || C.navy}" text-anchor="${o.a || 'middle'}" style="${o.serif ? SERIF : F}" ${o.extra || ''}>${s}</text>`;
const stars = (x, y, n, fs = 10) => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="middle" letter-spacing="1" style="${F}"><tspan fill="#C99520">${'★'.repeat(n)}</tspan><tspan fill="#D8CCB4">${'★'.repeat(2 - n)}</tspan></text>`;
// 估字宽（svg 里没法先量）：汉字 1 个字号，空格 .3，「·」.4，别的 .6
const tw = (s, fs) => [...s].reduce((a, c) => a + (/[　-鿿＀-￯]/.test(c) ? fs : c === ' ' ? fs * 0.3 : c === '·' ? fs * 0.4 : fs * 0.6), 0);
const pill = (x, y, s, bg, fg = '#fff', fs = 10) => { const w = Math.round(tw(s, fs)) + 12; const x0 = x - w / 2; return `<g><rect x="${x0}" y="${y - fs + 1}" width="${w}" height="${fs + 6}" rx="${(fs + 6) / 2}" fill="${bg}" stroke="${C.navy}" stroke-width="1.2"/>${T(x, y + 2, s, { fs, fill: fg })}</g>`; };
const DEFS = '<pattern id="hc" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#F2B6A2" stroke-width="2.4"/></pattern>';

/* ---------- 段位徽章 ---------- */
const VF = { '5000': 0, '6000': 1, '7000': 2, '8000': 3, '9000': 3, '10000': 4 };
const FAM = l => { if (l in VF) return VF[l]; const n = parseFloat(l); return n < 5 ? 0 : n < 6 ? 1 : n < 7 ? 2 : n < 8 ? 3 : 4; };
const FC = [{ fill: '#EADFC8', deep: '#CDBB98', ink: '#141E52' }, { fill: '#CFE6DA', deep: '#3E9E7A', ink: '#141E52' }, { fill: '#FFD36B', deep: '#ECB637', ink: '#141E52' }, { fill: '#E8603F', deep: '#B9472C', ink: '#FFFFFF' }, { fill: '#141E52', deep: '#FFD36B', ink: '#FFD36B' }];
const SHIELD = 'M0 -44 L38 -30 L36 8 Q30 34 0 46 Q-30 34 -36 8 L-38 -30Z';
const SHIELD_IN = 'M0 -34 L29 -23 L27.5 6 Q23 26 0 35.5 Q-23 26 -27.5 6 L-29 -23Z';
const GEM = 'M-24 -40 L24 -40 L42 -14 L0 44 L-42 -14Z';
const WING = 'M-34 -22 Q-60 -34 -74 -12 Q-62 -14 -56 -8 Q-70 -4 -72 12 Q-58 4 -50 6 Q-58 14 -56 26 Q-44 14 -34 12Z';
const CROWN = 'M-26 -40 L-30 -70 L-14 -56 L0 -76 L14 -56 L30 -70 L26 -40Z';
const hasWings = l => { const f = FAM(l); return f === 2 || f === 3; };
const wingFill = l => FAM(l) === 2 ? '#FFF1C9' : '#F7B9A6';

// state：'on' 亮、'off' 灰；mini：小尺寸不画翅膀
function emblem(l, cx, cy, s, state, mini) {
	const f = FAM(l), c = FC[f], off = state === 'off';
	const fill = off ? '#F1EBDF' : c.fill, deep = off ? '#DDD3C0' : c.deep, stc = off ? '#C9C0AE' : C.navy, sw = off ? 2.4 : 3;
	const body = f === 0 ? '<circle r="40"/>' : f === 3 ? `<path d="${GEM}"/>` : `<path d="${SHIELD}"/>`;
	let g = '';
	if (!off) {
		if (!mini && hasWings(l)) g += `<g transform="translate(4 5)" fill="${C.navy}"><path d="${WING}"/><path d="${WING}" transform="scale(-1 1)"/></g>`;
		if (f === 4) g += `<path d="${CROWN}" transform="translate(4 5)" fill="${C.navy}"/>`;
		g += `<g transform="translate(4 5)" fill="${C.navy}">${body}</g>`;
	}
	if (!mini && hasWings(l)) g += `<g fill="${off ? '#F1EBDF' : wingFill(l)}" stroke="${stc}" stroke-width="${sw - 0.6}" stroke-linejoin="round"><path d="${WING}"/><path d="${WING}" transform="scale(-1 1)"/></g>`;
	if (f === 4) g += `<path d="${CROWN}" fill="${off ? '#F1EBDF' : C.gold}" stroke="${stc}" stroke-width="${sw - 0.4}" stroke-linejoin="round"/>` + (off ? '' : `<circle cx="0" cy="-60" r="3.6" fill="${C.coral}" stroke="${C.navy}" stroke-width="1.4"/>`);
	g += `<g fill="${fill}" stroke="${stc}" stroke-width="${sw}" stroke-linejoin="round">${body}</g>`;
	const inner = f === 0 ? '<circle r="31"/>' : f === 3 ? '<path d="M0 34 L-31 -12 L-18 -31 L18 -31 L31 -12Z"/>' : `<path d="${SHIELD_IN}"/>`;
	if (!off) g += `<g fill="none" stroke="${f === 4 ? C.gold : deep}" stroke-width="2.2" stroke-dasharray="${f === 0 ? '3 3' : 'none'}">${inner}</g>`;
	if (f === 3 && !off) g += '<path d="M-24 -40 L-12 -14 L0 -40 L12 -14 L24 -40 M-42 -14 L42 -14" fill="none" stroke="#F7B9A6" stroke-width="1.4" opacity=".55"/>';
	if (!off) { // 左上一道高光，每一族一个小记号
		if (f === 0) g += `<g fill="${c.deep}">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * Math.PI / 4; return `<circle cx="${(35.5 * Math.cos(a)).toFixed(1)}" cy="${(35.5 * Math.sin(a)).toFixed(1)}" r="1.7"/>`; }).join('')}</g>`;
		if (f === 1) g += `<path d="M-12 26 L0 33 L12 26" fill="none" stroke="${c.deep}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
		if (f === 2) g += '<path d="M0 -40 l3 6 l-3 6 l-3 -6z" fill="#fff" opacity=".9"/>';
		g += f === 0 ? '<path d="M-27 -14 A30 30 0 0 1 -6 -30" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>'
			: f === 3 ? '<path d="M-30 -16 L-20 -33" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".5"/>'
			: `<path d="M-27 -20 L-26 2" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="${f === 4 ? 0.25 : 0.55}"/>`;
	}
	if (l === '9000' && !off) g += `<path d="M0 -52 l3.2 6.6 l7.2 1 l-5.2 5 l1.3 7.2 l-6.5 -3.4 l-6.5 3.4 l1.3 -7.2 l-5.2 -5 l7.2 -1z" fill="${C.gold}" stroke="${C.navy}" stroke-width="1.6" stroke-linejoin="round"/>`;
	const efs = l.length >= 5 ? 19 : l.length === 4 ? 23 : 30;
	g += `<text x="0" y="${f === 3 ? 2 : (efs * 0.36).toFixed(1)}" font-size="${efs}" font-weight="900" text-anchor="middle" fill="${off ? '#A39B8A' : c.ink}" style="${F}">${l}</text>`;
	return `<g transform="translate(${cx} ${cy}) scale(${s})">${g}</g>`;
}
// 过了第 1 场：下半截亮（像灌满一半），上半截灰
let hid = 0;
function emblemHalf(l, cx, cy, s, mini) {
	const id = 'lhh' + (hid++);
	const x0 = cx - 150 * s, wv = 25 * s;
	let d = `M${x0} ${cy + 4 * s}`;
	for (let i = 0; i < 12; i++) d += ` q${wv / 2} ${(i % 2 ? 6 : -6) * s} ${wv} 0`;
	d += ` V${cy + 160 * s} H${x0}Z`;
	let wl = `M${x0} ${cy + 4 * s}`;
	for (let i = 0; i < 12; i++) wl += ` q${wv / 2} ${(i % 2 ? 6 : -6) * s} ${wv} 0`;
	const body = FAM(l) === 0 ? `<circle cx="${cx}" cy="${cy}" r="${40 * s}"/>` : `<path d="${FAM(l) === 3 ? GEM : SHIELD}" transform="translate(${cx} ${cy}) scale(${s})"/>`;
	return `<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><path d="${d}"/></clipPath><clipPath id="${id}b" clipPathUnits="userSpaceOnUse">${body}</clipPath>` + emblem(l, cx, cy, s, 'off', mini)
		+ `<g clip-path="url(#${id})">${emblem(l, cx, cy, s, 'on', true)}</g><path d="${wl}" fill="none" stroke="#fff" stroke-width="${Math.max(1.2, 3 * s)}" opacity=".85" clip-path="url(#${id}b)"/>`;
}
// 升级动画里的大徽章：翅膀单独画，好让它「展开」；词汇线新徽章下面挂一条「大约 N 词以上」
function bigEmblem(l, animWings, vocab) {
	let w = '';
	if (hasWings(l)) {
		const wf = wingFill(l), wc = animWings ? 'wing' : '';
		w = '<g transform="translate(150 130) scale(1.5)">'
			+ `<g transform="translate(4 5)"><g class="${wc}"><path d="${WING}" fill="${C.navy}"/></g></g>`
			+ `<g transform="translate(4 5) scale(-1 1)"><g class="${wc}"><path d="${WING}" fill="${C.navy}"/></g></g>`
			+ `<g class="${wc}"><path d="${WING}" fill="${wf}" stroke="${C.navy}" stroke-width="2.4" stroke-linejoin="round"/></g>`
			+ `<g transform="scale(-1 1)"><g class="${wc}"><path d="${WING}" fill="${wf}" stroke="${C.navy}" stroke-width="2.4" stroke-linejoin="round"/></g></g></g>`;
	}
	let rb = '';
	if (vocab && animWings) {
		const txt = `大约 ${l} 词以上`, rw = tw(txt, 15) + 34;
		rb = `<g transform="translate(150 190) scale(.9)"><path d="M${-rw / 2 - 14} -2 h16 v24 h-16 l7 -12z" fill="#B9472C" stroke="${C.navy}" stroke-width="2" stroke-linejoin="round" transform="translate(0 4)"/><path d="M${rw / 2 + 14} -2 h-16 v24 h16 l-7 -12z" fill="#B9472C" stroke="${C.navy}" stroke-width="2" stroke-linejoin="round" transform="translate(0 4)"/><rect x="${-rw / 2}" y="-12" width="${rw}" height="28" rx="4" fill="${C.coral}" stroke="${C.navy}" stroke-width="2.2"/>${T(0, 7, txt, { fs: 15, fill: '#fff', fw: 900 })}</g>`;
	}
	return w + emblem(l, 150, 130, 1.5, 'on', true) + rb;
}

/* ---------- 路上的小图标 ---------- */
const ico = {
	pencil: (x, y, c = '#fff') => `<g transform="translate(${x} ${y})"><path d="M-9 9 L-7 2 L5 -10 L10 -5 L-2 7Z" fill="${c}" stroke="${C.navy}" stroke-width="1.6" stroke-linejoin="round"/><path d="M-7 2 L-2 7" stroke="${C.navy}" stroke-width="1.4"/><path d="M3 -8 L8 -3" stroke="${C.navy}" stroke-width="1.4"/></g>`,
	cal: (x, y, c = '#fff') => `<g transform="translate(${x} ${y})"><rect x="-10" y="-8" width="20" height="18" rx="3.5" fill="${c}" stroke="${C.navy}" stroke-width="1.6"/><path d="M-10 -2 h20" stroke="${C.navy}" stroke-width="1.6"/><path d="M-5 -11 v5 M5 -11 v5" stroke="${C.navy}" stroke-width="1.8" stroke-linecap="round"/><path d="M-4 4 a4 4 0 1 0 4 -4" fill="none" stroke="${C.navy}" stroke-width="1.5"/><path d="M0 -2.4 l2.4 1.6 l-2.4 1.6z" fill="${C.navy}"/></g>`,
	lock: (x, y, c = '#BDB4A2') => `<g transform="translate(${x} ${y})"><rect x="-8" y="-2" width="16" height="12" rx="3" fill="${c}"/><path d="M-5 -2 v-4 a5 5 0 0 1 10 0 v4" fill="none" stroke="${c}" stroke-width="2.4"/></g>`,
	glass: (x, y, c = C.coral) => `<g transform="translate(${x} ${y})"><path d="M-7 -11 h14 M-7 11 h14" stroke="${C.navy}" stroke-width="2" stroke-linecap="round"/><path d="M-5.5 -11 Q-5.5 -3 0 0 Q-5.5 3 -5.5 11 M5.5 -11 Q5.5 -3 0 0 Q5.5 3 5.5 11" fill="#fff" stroke="${C.navy}" stroke-width="1.6"/><path d="M-3.5 9.5 Q0 4 3.5 9.5Z" fill="${c}"/></g>`,
	check: (x, y) => `<path d="M${x - 8} ${y} l5.5 5.5 l10 -11" fill="none" stroke="${C.coral}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,
	book: (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 -6 Q-5 -9 -11 -8 v15 Q-5 6 0 9 Q5 6 11 7 v-15 Q5 -9 0 -6Z" fill="#fff" stroke="${C.navy}" stroke-width="1.6" stroke-linejoin="round"/><path d="M0 -6 v15" stroke="${C.navy}" stroke-width="1.4"/></g>`,
};
// 练习场小屋窗口里的图标：听力 = 耳机、阅读 = 打开的书、词汇 = 单词卡
const HUTICO = {
	listening: (x, y) => `<path d="M${x + 22} ${y + 33} v-6 a8 8 0 0 1 16 0 v6" fill="none" stroke="${C.navy}" stroke-width="2"/><rect x="${x + 19}" y="${y + 30}" width="5" height="8" rx="2" fill="${C.navy}"/><rect x="${x + 36}" y="${y + 30}" width="5" height="8" rx="2" fill="${C.navy}"/>`,
	reading: (x, y) => `<path d="M${x + 30} ${y + 24} q-6 -4 -13 -3 v16 q7 -1 13 3 q6 -4 13 -3 v-16 q-7 -1 -13 3z" fill="#fff" stroke="${C.navy}" stroke-width="2" stroke-linejoin="round"/><path d="M${x + 30} ${y + 24} v16" stroke="${C.navy}" stroke-width="1.8"/><path d="M${x + 20} ${y + 28} h6 M${x + 20} ${y + 32} h6 M${x + 34} ${y + 28} h6 M${x + 34} ${y + 32} h6" stroke="${C.coral}" stroke-width="1.6" stroke-linecap="round"/>`,
	vocab: (x, y) => `<rect x="${x + 24}" y="${y + 19}" width="16" height="21" rx="3" fill="#CFE6DA" stroke="${C.navy}" stroke-width="1.8" transform="rotate(12 ${x + 32} ${y + 30})"/><rect x="${x + 19}" y="${y + 19}" width="16" height="21" rx="3" fill="#fff" stroke="${C.navy}" stroke-width="2"/><text x="${x + 27}" y="${y + 34}" font-size="10" font-weight="900" text-anchor="middle" fill="${C.coral}" style="${F}">Aa</text>`,
};
function house(x, y, hot, noLab, line, sw = 2) {
	const aw = hot ? C.coral : C.green;
	let g = `<rect x="${x + 4}" y="${y + 10}" width="52" height="34" fill="#fff" stroke="${C.navy}" stroke-width="${sw}"/>`;
	g += `<path d="M${x - 2} ${y} h64 l-3 12 h-58z" fill="${aw}" stroke="${C.navy}" stroke-width="${sw}" stroke-linejoin="round"/>`;
	for (let i = 0; i < 4; i++) g += `<path d="M${x + 3 + i * 15} ${y + 12} q7.5 8 15 0" fill="#fff" stroke="${C.navy}" stroke-width="1.6"/>`;
	g += (HUTICO[line] ?? HUTICO.listening)(x, y);
	if (!noLab) g += T(x + 30, y + 60, '练习场', { fs: 12.5, fill: hot ? C.coral : C.navy });
	return g;
}
// 考卷封面上的大图标
const EICO = {
	listening: '<path d="M14 40 v-8 a23 23 0 0 1 46 0 v8" fill="none" stroke="#141E52" stroke-width="4" stroke-linecap="round"/><rect x="6" y="34" width="16" height="24" rx="7" fill="#E8603F" stroke="#141E52" stroke-width="2.4"/><rect x="52" y="34" width="16" height="24" rx="7" fill="#E8603F" stroke="#141E52" stroke-width="2.4"/><path d="M30 46 q3 -6 0 -12 M36 50 q6 -10 0 -20 M42 46 q3 -6 0 -12" fill="none" stroke="#ECB637" stroke-width="2.4" stroke-linecap="round"/>',
	reading: '<path d="M37 14 Q24 6 8 8 v42 Q24 48 37 56 Q50 48 66 50 v-42 Q50 6 37 14Z" fill="#fff" stroke="#141E52" stroke-width="2.6" stroke-linejoin="round"/><path d="M37 14 v42" stroke="#141E52" stroke-width="2.4"/><path d="M15 20 h15 M15 28 h15 M15 36 h11 M44 20 h15 M44 28 h15 M44 36 h11" stroke="#E8603F" stroke-width="2.4" stroke-linecap="round"/>',
	vocab: `<rect x="20" y="6" width="40" height="50" rx="6" fill="#CFE6DA" stroke="#141E52" stroke-width="2.4" transform="rotate(10 40 31)"/><rect x="12" y="8" width="40" height="50" rx="6" fill="#fff" stroke="#141E52" stroke-width="2.6"/><text x="32" y="40" font-size="21" font-weight="900" text-anchor="middle" fill="#E8603F" style="${F}">Aa</text>`,
};

window.VibesBadge = { C, F, SERIF, T, stars, tw, pill, DEFS, FAM, hasWings, emblem, emblemHalf, bigEmblem, ico, house, EICO };
})();
