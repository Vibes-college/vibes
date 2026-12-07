/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 闯关页（assets/lojo/quest/quest-ladder.js）阅读线改考整套卷以后（2026-11-27）：服务器给阅读线带 full，
// 页面上的字、按钮、点了去哪都照整套卷说；听力、词汇照旧。脚本照页面那样装进来，页面元素用假的接住。

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { beforeEach, describe, expect, test } from 'vitest';

const dir = fileURLToPath(new URL('../../assets/lojo/quest/', import.meta.url));
const read = (f: string) => readFileSync(dir + f, 'utf-8');

type El = {
	textContent: string; innerHTML: string; className: string; disabled: boolean; hidden: boolean; scrollTop: number;
	style: Record<string, string>; dataset: Record<string, string>;
	classList: { add: (c: string) => void; remove: (c: string) => void; contains: (c: string) => boolean; toggle: (c: string) => void };
	querySelector: (s: string) => El; querySelectorAll: () => El[]; addEventListener: () => void; closest: () => null;
};

function el(): El {
	const cls = new Set<string>();
	const kids = new Map<string, El>();
	return {
		textContent: '', innerHTML: '', className: '', disabled: false, hidden: false, scrollTop: 0, style: {}, dataset: {},
		classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: c => (cls.has(c) ? cls.delete(c) : cls.add(c)) },
		querySelector(s) { if (!kids.has(s)) kids.set(s, el()); return kids.get(s)!; },
		querySelectorAll: () => [], addEventListener: () => {}, closest: () => null,
	};
}

const BAND = ['4.0', '4.5', '5.0', '5.5', '6.0', '6.5', '7.0', '7.5', '8.0'];
const base = (line: string) => ({
	line, phase: 'k-now', bands: BAND, ver: -1, band: null, target: '4.0', half: null, fails: 0, wait: 0, waitLabel: '', tag: '今天',
	retryOpen: false, retryUsed: false, practiced: false, practice: { grade: 'A', href: '/apps/reader' }, ups: [], ready: true, open: null as string | null, full: null as unknown,
});
const next = { set: 'R01', time: 60, total: 40, parts: 3 };
const rec = (set: string, day: string, score: number, band: number, label: string) => ({ set, day, score, total: 40, band, label });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Lad = Record<string, (...a: any[]) => any>;
let els: Map<string, El>;
let went: string[];
let said: string[];
let store: Record<string, string>;

function boot(line: string, show: unknown): Lad {
	els = new Map();
	went = []; said = [];
	store = { vibesLadderLine: line };
	const document = { querySelector: (s: string) => { if (!els.has(s)) els.set(s, el()); return els.get(s)!; } };
	const window: Record<string, unknown> = {};
	const sandbox = {
		window, document, navigator: {},
		localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
		setTimeout: () => 0, requestAnimationFrame: () => 0, addEventListener: () => {},
	};
	vm.createContext(sandbox);
	vm.runInContext(read('quest-badge.js'), sandbox, { filename: 'quest-badge.js' });
	vm.runInContext(read('quest-ladder.js'), sandbox, { filename: 'quest-ladder.js' });
	const noop = () => {};
	const ctx = {
		esc: (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
		go: (u: string) => { went.push(u); }, miaSay: (h: string) => { said.push(h); },
		play: noop, toast: (t: string) => { said.push('toast:' + t); }, unlockAudio: noop, soundOn: () => false, momoSrc: () => '',
		render: noop, refresh: noop, drawHearts: noop, gearGo: noop, errText: () => '', api: () => Promise.resolve({}),
	};
	const lad = (window.VibesLadder as (c: typeof ctx) => Lad)(ctx);
	lad.set(show);
	return lad;
}

const q = (s: string) => { if (!els.has(s)) els.set(s, el()); return els.get(s)!; };
const text = (s: string) => q(s).textContent;
const show = (reading: unknown, left = 5) => ({ on: true, skipDay: false, exams: { left, max: 5 }, lines: [base('listening'), reading, { ...base('vocab'), bands: ['5000', '6000'], target: '5000' }] });
const reading = (full: unknown, extra: Record<string, unknown> = {}) => ({ ...base('reading'), full, ...extra });

describe('阅读线：还没考过整套卷', () => {
	let lad: Lad;
	beforeEach(() => { lad = boot('reading', show(reading({ rank: null, records: [], next, sets: 1 }))); });

	test('底下的卡片说整套卷，按钮是开考', () => {
		lad.dock();
		expect(text('#todayH')).toBe('阅读 · 整套卷');
		expect(text('#todayS')).toBe('3 篇 40 题 · 60 分钟 · 每套只考一次');
		expect(text('#go')).toBe('开考');
		expect(text('#todayE')).toBe('阅读还没有段位 · 今天还能考 5 次（各站合计）');
	});

	test('Momo 说整套卷，不说「两场」', () => {
		const h = lad.line();
		expect(h).toContain('整套卷');
		expect(h).toContain('3 篇 40 题，60 分钟');
		expect(h).not.toContain('两场');
	});

	test('路上的气泡写整套卷，不画「第 1 场、第 2 场」', () => {
		lad.draw();
		const svg = q('#ladder').innerHTML;
		expect(svg).toContain('开考 · 整套 3 篇 40 题');
		expect(svg).toContain('阅读 · 整套卷');
		expect(svg).not.toContain('一篇短文');
		expect(svg).not.toContain('第 2 场');
		expect(svg).not.toContain('隔天 · 换卷');
	});

	test('点开考去考卷页', () => {
		lad.go();
		expect(went).toEqual(['/quest/exam/reading']);
	});
});

describe('阅读线：旧闯关的状态不再拦人', () => {
	test('旧状态是「差一点、等几天」，整套卷照样能考', () => {
		const lad = boot('reading', show(reading({ rank: null, records: [], next, sets: 1 }, { phase: 'k-cool', wait: 2, waitLabel: '2 天后', tag: '2 天后' })));
		lad.go();
		expect(went).toEqual(['/quest/exam/reading']);
		lad.dock();
		expect(text('#go')).toBe('开考');
	});

	test('旧状态是「明天复核」，整套卷照样能考', () => {
		const lad = boot('reading', show(reading({ rank: null, records: [], next, sets: 1 }, { phase: 'f-wait', ver: 2, band: '5.0', target: '5.5' })));
		lad.go();
		expect(went).toEqual(['/quest/exam/reading']);
	});
});

describe('阅读线：考过以后', () => {
	test('考了 1 套：段位写「暂定」', () => {
		const lad = boot('reading', show(reading({ rank: { band: 6.5, label: '6.5', provisional: true, sets: ['R01'] }, records: [rec('R01', '2026-11-27', 30, 7, '7.0')], next: { ...next, set: 'R02' }, sets: 2 })));
		lad.dock();
		expect(text('#todayE')).toBe('阅读 6.5（暂定） · 今天还能考 5 次（各站合计）');
		expect(lad.line()).toContain('阅读 6.5（暂定）');
		expect(lad.line()).toContain('再考一套');
		lad.draw();
		expect(q('#ladder').innerHTML).toContain('阅读 6.5 · 暂定');
	});

	const two = () => reading({ rank: { band: 6, label: '6.0', provisional: false, sets: ['R01', 'R02'] }, records: [rec('R01', '2026-11-27', 30, 7, '7.0'), rec('R02', '2026-11-28', 18, 5, '5.0')], next: null, sets: 2 });

	test('段位页：写怎么算、列出考过的每一套', () => {
		const lad = boot('reading', show(two()));
		q('#ladRank').classList.add('on');
		lad.draw();
		const body = q('#ladRank .lad-rbody').innerHTML;
		expect(body).toContain('段位 = 最近两套的平均');
		expect(body).toContain('6.0 · 最近两套的平均');
		expect(body).toContain('考过的整套卷');
		expect(body).toContain('对 30/40 题');
		expect(body).toContain('对 18/40 题');
		expect(body).toContain('整套 3 篇 40 题 · 60 分钟');
		expect(body).not.toContain('两场都过');
		expect(body).not.toContain('升档记录');
	});

	test('几套都考过了：按钮去练习场，不进考卷页', () => {
		const lad = boot('reading', show(two()));
		lad.dock();
		expect(text('#todayH')).toBe('阅读 · 2 套都考过了');
		expect(text('#go')).toBe('去练习场');
		lad.go();
		expect(went).toEqual([]);
		lad.draw();
		const svg = q('#ladder').innerHTML;
		expect(svg).toContain('阅读 6.0');
		expect(svg).toContain('2 套都考过了');
		expect(svg).not.toContain('开考 · 整套');
	});

	test('8.5、9.0 也有地方放：路走到头，标题照样写真实的分', () => {
		const lad = boot('reading', show(reading({ rank: { band: 9, label: '9.0', provisional: false, sets: ['R01', 'R02'] }, records: [rec('R01', '2026-11-27', 40, 9, '9.0'), rec('R02', '2026-11-28', 39, 9, '9.0')], next: { ...next, set: 'R03' }, sets: 3 })));
		lad.draw();
		expect(q('#ladder').innerHTML).toContain('阅读 9.0');
		lad.go();
		expect(went).toEqual(['/quest/exam/reading']);
	});
});

describe('阅读线：考试机会、没交卷', () => {
	test('今天的机会用完了：不进考卷页，按钮写明', () => {
		const lad = boot('reading', show(reading({ rank: null, records: [], next, sets: 1 }), 0));
		lad.go();
		expect(went).toEqual([]);
		expect(said.join()).toContain('明天回满');
		lad.dock();
		expect(text('#go')).toBe('今天的考试机会用完了');
	});

	test('有一套没交卷：机会用完了也能接着考', () => {
		const lad = boot('reading', show(reading({ rank: null, records: [], next: null, sets: 1 }, { open: 'att1' }), 0));
		lad.dock();
		expect(text('#go')).toBe('接着考');
		expect(text('#todayS')).toContain('计时一直在走');
		lad.go();
		expect(went).toEqual(['/quest/exam/reading']);
		lad.draw();
		expect(q('#ladder').innerHTML).toContain('接着考 · 没交卷的那一套');
	});
});

describe('听力线照旧', () => {
	test('没有 full 的线：字和以前一样', () => {
		const lad = boot('listening', show(reading({ rank: null, records: [], next, sets: 1 })));
		lad.dock();
		expect(text('#todayH')).toBe('晋级赛 · 听力 4.0');
		expect(text('#todayS')).toBe('第 1 场 · 10 题一组 · 对 8 题过');
		lad.draw();
		const svg = q('#ladder').innerHTML;
		expect(svg).toContain('开考 · 第 1 场');
		expect(svg).toContain('第 2 场');
		lad.go();
		expect(went).toEqual(['/quest/exam/listening']);
	});
});
