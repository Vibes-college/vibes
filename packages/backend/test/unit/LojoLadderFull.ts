/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 阅读整套卷（路线图 2026-11-27，创始人 00:59 同意、02:40 选 B 考场）：3 篇 40 题 60 分钟，按官方换算表给分，
// 段位 = 最近两套平均往下取到半分，每套一人只考一次，交卷后不给看答案、只给每类题对了几道。
// 不连数据库；卷子是编的（示例），不是哪套真卷。

import { describe, expect, test } from 'vitest';
import {
	FULL_GRACE_MS, FULL_READING_TABLE, floorHalf, fullAccepts, fullBand, fullBandLabel, fullCanStart, fullDeadline, fullKindOf,
	fullPick, fullRank, fullWeak, markFull, publicFull,
} from '@/misc/lojo-ladder-full.js';
import type { FullRecord, GateFull } from '@/misc/lojo-ladder-full.js';
import { gateShapeProblems, isGateCourse } from '@/misc/lojo-gates.js';
import type { GateCourse, GateGroup, GateItem, GatePassage } from '@/misc/lojo-gates.js';
import { ladderNew, ladderOf, ladderSpend, LADDER_DAILY } from '@/misc/lojo-ladder.js';

const D1 = '2026-11-27', D2 = '2026-11-28';
const T0 = Date.parse('2026-11-27T02:00:00Z');

/* ---------- 示例卷 ---------- */

const item = (n: number | number[], answer: string | string[], more: Partial<GateItem> = {}): GateItem => ({
	n: Array.isArray(n) ? n : [n], q: `Question ${[n].flat().join(' & ')}`, options: [], answer: [answer].flat(),
	ignoreSpaces: false, limit: null, tags: ['reading'], ...more,
});
const group = (type: GateGroup['type'], en: string, items: GateItem[], more: Partial<GateGroup> = {}): GateGroup => ({
	type, skill: 'reading', instructions: { en, zh: '示例' }, title: null, lines: [], limit: null, image: null, letters: [], options: [], items, ...more,
});
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const TF = ['TRUE', 'FALSE', 'NOT GIVEN'], YN = ['YES', 'NO', 'NOT GIVEN'];
const passage = (title: string, answers: number[]): GatePassage => ({
	title, subtitle: null, glossary: [],
	paragraphs: ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((label, i) => ({ label, heading: null, text: `Example paragraph ${label}.`, image: null, caption: null, answers: i === 0 ? answers : [] })),
});

// 13 + 13 + 14 题，9 种题型，像 R01 的搭配
const SAMPLE: GateFull = {
	id: 'X01', line: 2, module: 'academic', time: 60, score: 'academic-reading', total: 40,
	parts: [
		{
			passage: passage('Example passage one', [1, 8]),
			groups: [
				group('judge', 'Do the following statements agree with the information given in Reading Passage 1?', range(1, 7).map(n => item(n, 'TRUE')), { letters: TF }),
				group('form', 'Complete the notes below. Choose ONE WORD ONLY from the passage for each answer.', range(8, 13).map(n => item(n, `word${n}`)), { lines: range(8, 13).map(n => `(${n}) ______`), limit: { words: 1, number: false } }),
			],
		},
		{
			passage: passage('Example passage two', []),
			groups: [
				group('match', 'Choose the correct heading for each paragraph from the list of headings below.', range(14, 18).map(n => item(n, 'ii')), { letters: ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'], options: range(1, 7).map(k => `Heading ${k}`), example: { q: 'Paragraph A', answer: 'vi' } }),
				group('form', 'Complete the summary below. Choose NO MORE THAN TWO WORDS from the passage for each answer.', range(19, 22).map(n => item(n, `two words${n}`)), { lines: range(19, 22).map(n => `(${n}) ______`), limit: { words: 2, number: false } }),
				group('multi', 'Choose TWO letters, A–E.', [item([23, 24], ['B', 'D'], { options: ['a', 'b', 'c', 'd', 'e'] })]),
				group('multi', 'Choose TWO letters, A–E.', [item([25, 26], ['A', 'C'], { options: ['a', 'b', 'c', 'd', 'e'] })]),
			],
		},
		{
			passage: passage('Example passage three', []),
			groups: [
				group('judge', 'Do the following statements agree with the claims of the writer in Reading Passage 3?', range(27, 31).map(n => item(n, 'NO')), { letters: YN }),
				group('match', 'Look at the following statements and the list of people below. Match each statement with the correct person, A–F.', range(32, 36).map(n => item(n, 'C')), { letters: ['A', 'B', 'C', 'D', 'E', 'F'], options: range(1, 6).map(k => `Person ${k}`) }),
				group('match', 'Complete each sentence with the correct ending, A–F, below.', range(37, 39).map(n => item(n, 'E')), { letters: ['A', 'B', 'C', 'D', 'E', 'F'], options: range(1, 6).map(k => `ending ${k}`) }),
				group('choice', 'Choose the correct letter, A, B, C or D.', [item(40, 'B', { options: ['a', 'b', 'c', 'd'] })], { kind: '全文主旨单选' }),
			],
		},
	],
};

// 全对的答案
const ALL_RIGHT = [
	...range(1, 7).map(n => ({ n, value: 'TRUE' })), ...range(8, 13).map(n => ({ n, value: `word${n}` })),
	...range(14, 18).map(n => ({ n, value: 'ii' })), ...range(19, 22).map(n => ({ n, value: `two words${n}` })),
	{ n: 23, value: 'D' }, { n: 24, value: 'B' }, { n: 25, value: 'A' }, { n: 26, value: 'C' },
	...range(27, 31).map(n => ({ n, value: 'NO' })), ...range(32, 36).map(n => ({ n, value: 'C' })),
	...range(37, 39).map(n => ({ n, value: 'E' })), { n: 40, value: 'B' },
];

const rec = (set: string, score: number, at: number, day = D1): FullRecord => ({ set, day, score, total: 40, band: fullBand(score), at });

/* ---------- 换算 ---------- */

describe('官方换算表（学术类阅读）', () => {
	test('每一档的边上', () => {
		const cases: [number, number][] = [
			[40, 9], [39, 9], [38, 8.5], [37, 8.5], [36, 8], [35, 8], [34, 7.5], [33, 7.5], [32, 7], [30, 7], [29, 6.5], [27, 6.5],
			[26, 6], [23, 6], [22, 5.5], [19, 5.5], [18, 5], [15, 5], [14, 4.5], [13, 4.5], [12, 4], [10, 4],
		];
		for (const [score, band] of cases) expect([score, fullBand(score)]).toEqual([score, band]);
	});
	test('不到 10 题：显示「4.0 以下」，平均时按 3.5 算', () => {
		expect(fullBand(9)).toBe(3.5);
		expect(fullBand(0)).toBe(3.5);
		expect(fullBandLabel(3.5)).toBe('4.0 以下');
		expect(fullBandLabel(4)).toBe('4.0');
		expect(fullBandLabel(6.5)).toBe('6.5');
	});
	test('表从高到低、最后一档从 0 起', () => {
		expect(FULL_READING_TABLE.at(-1)![0]).toBe(0);
		expect(FULL_READING_TABLE.every(([s], i) => i === 0 || s < FULL_READING_TABLE[i - 1][0])).toBe(true);
	});
});

describe('段位：最近两套平均，往下取到半分', () => {
	test('往下取半分', () => {
		expect(floorHalf(6.75)).toBe(6.5);
		expect(floorHalf(6.25)).toBe(6);
		expect(floorHalf(7)).toBe(7);
	});
	test('还没考过：没有段位', () => {
		expect(fullRank([])).toBe(null);
	});
	test('只考了一套：就按这一套，标「暂定」', () => {
		expect(fullRank([rec('X01', 29, T0)])).toEqual({ band: 6.5, label: '6.5', provisional: true, sets: ['X01'] });
	});
	test('两套：6.5 和 7.0 平均 6.75，记 6.5', () => {
		expect(fullRank([rec('X01', 29, T0), rec('X02', 31, T0 + 1)])).toEqual({ band: 6.5, label: '6.5', provisional: false, sets: ['X01', 'X02'] });
	});
	test('三套：只看最近两套（按交卷时间，不按存的顺序）', () => {
		const r = fullRank([rec('X03', 39, T0 + 2), rec('X01', 10, T0), rec('X02', 35, T0 + 1)]);
		expect(r).toEqual({ band: 8.5, label: '8.5', provisional: false, sets: ['X02', 'X03'] });
	});
	test('两套都不到 10 题：4.0 以下', () => {
		expect(fullRank([rec('X01', 5, T0), rec('X02', 8, T0 + 1)])!.label).toBe('4.0 以下');
	});
	test('一套 4.0 以下、一套 4.5：平均 4.0', () => {
		expect(fullRank([rec('X01', 5, T0), rec('X02', 13, T0 + 1)])!.band).toBe(4);
	});
});

/* ---------- 抽卷、开考 ---------- */

describe('每套一人只考一次', () => {
	const full = (id: string): GateFull => ({ ...SAMPLE, id });
	test('按套号给第一套没考过的', () => {
		expect(fullPick([full('X02'), full('X01'), full('X03')], [])!.id).toBe('X01');
		expect(fullPick([full('X02'), full('X01'), full('X03')], ['X01'])!.id).toBe('X02');
	});
	test('都考过了：没有了', () => {
		expect(fullPick([full('X01')], ['X01'])).toBe(null);
		expect(fullPick([], [])).toBe(null);
	});
	test('只给阅读线（line 2）的整套卷', () => {
		expect(fullPick([{ ...full('X01'), line: 1 }], [])).toBe(null);
	});
	test('能开考：有没考过的卷，今天还有考试机会', () => {
		const s = ladderNew();
		expect(fullCanStart(s, D1, full('X01'))).toEqual({ ok: true });
		expect(fullCanStart(s, D1, null)).toEqual({ ok: false, why: 'none' });
		let used = s;
		for (let i = 0; i < LADDER_DAILY; i++) used = ladderSpend(used, 'reading', D1, false);
		expect(fullCanStart(used, D1, full('X01'))).toEqual({ ok: false, why: 'exams' });
		expect(fullCanStart(used, D2, full('X01'))).toEqual({ ok: true });
	});
});

describe('60 分钟，从开考算，关了页面时间照走', () => {
	test('交卷截止 = 开考 + 60 分钟', () => {
		expect(fullDeadline(new Date(T0), 60)).toBe(T0 + 60 * 60 * 1000);
	});
	test('截止后再宽 90 秒（网慢、自动交卷在路上）', () => {
		const end = fullDeadline(new Date(T0), 60);
		expect(FULL_GRACE_MS).toBe(90_000);
		expect(fullAccepts(end + FULL_GRACE_MS, new Date(T0), 60)).toBe(true);
		expect(fullAccepts(end + FULL_GRACE_MS + 1, new Date(T0), 60)).toBe(false);
		expect(fullAccepts(T0 + 1000, new Date(T0), 60)).toBe(true);
	});
});

/* ---------- 给考生的卷子 ---------- */

describe('给考生的卷子：没有答案', () => {
	const pub = publicFull(SAMPLE);
	const text = JSON.stringify(pub);
	test('3 篇，题号、题干、选项都在', () => {
		expect(pub.id).toBe('X01');
		expect(pub.time).toBe(60);
		expect(pub.total).toBe(40);
		expect(pub.parts.length).toBe(3);
		expect(pub.parts.map(p => p.groups.flatMap(g => g.items.flatMap(i => i.n)).length)).toEqual([13, 13, 14]);
		expect(pub.parts[1].groups[2].items[0].choose).toBe(2);
	});
	test('没有答案：不带 answer、tags，文章里不标答案在哪段', () => {
		expect(text).not.toContain('"answer":["');
		expect(text).not.toContain('word8');
		expect(text).not.toContain('"tags"');
		expect(pub.parts[0].passage.paragraphs[0].answers).toEqual([]);
	});
	test('配对题的例子照给（原卷上就印着）', () => {
		expect(pub.parts[1].groups[0].example).toEqual({ q: 'Paragraph A', answer: 'vi' });
		expect(pub.parts[0].groups[0].example).toBe(null);
	});
});

/* ---------- 判分 ---------- */

describe('判分：每类题对了几道', () => {
	test('全对 40/40', () => {
		const m = markFull(SAMPLE, ALL_RIGHT);
		expect(m.score).toBe(40);
		expect(m.total).toBe(40);
		expect(m.parts).toEqual([{ right: 13, total: 13 }, { right: 13, total: 13 }, { right: 14, total: 14 }]);
	});
	test('全空 0/40', () => {
		const m = markFull(SAMPLE, []);
		expect(m.score).toBe(0);
		expect(m.kinds.every(k => k.right === 0)).toBe(true);
	});
	test('题型按卷子上的顺序，同类合在一起；选两个每个字母算一题', () => {
		const wrong = new Set([1, 2, 15, 23, 27, 28, 29]);
		const m = markFull(SAMPLE, ALL_RIGHT.map(a => (wrong.has(a.n) ? { n: a.n, value: a.n === 23 ? 'E' : 'NOT GIVEN' } : a)));
		expect(m.score).toBe(33);
		expect(m.kinds).toEqual([
			{ kind: '判断 TRUE / FALSE / NOT GIVEN', right: 5, total: 7 },
			{ kind: '笔记填空', right: 6, total: 6 },
			{ kind: '段落标题配对', right: 4, total: 5 },
			{ kind: '摘要填空', right: 4, total: 4 },
			{ kind: '选两个', right: 3, total: 4 },
			{ kind: '作者观点 YES / NO / NOT GIVEN', right: 2, total: 5 },
			{ kind: '人名配对', right: 5, total: 5 },
			{ kind: '句子结尾配对', right: 3, total: 3 },
			{ kind: '全文主旨单选', right: 1, total: 1 },
		]);
		expect(m.parts).toEqual([{ right: 11, total: 13 }, { right: 11, total: 13 }, { right: 11, total: 14 }]);
	});
	test('每题对错只留给服务器（marks），里面有题号、对错、写了什么', () => {
		const m = markFull(SAMPLE, [{ n: 8, value: 'Word8' }]);
		expect(m.marks.find(x => x.n === 8)).toEqual({ n: 8, correct: true, given: 'Word8' });
		expect(m.marks.length).toBe(40);
	});
	test('先补这两块：对得最少的两类（比例低的先；一样低，题多的先），全对的不算', () => {
		expect(fullWeak([
			{ kind: 'a', right: 5, total: 7 }, { kind: 'b', right: 2, total: 5 }, { kind: 'c', right: 3, total: 4 },
			{ kind: 'd', right: 1, total: 1 }, { kind: 'e', right: 2, total: 4 }, { kind: 'f', right: 1, total: 2 },
		]).map(k => k.kind)).toEqual(['b', 'e']);
		expect(fullWeak([{ kind: 'a', right: 3, total: 3 }])).toEqual([]);
	});
});

describe('题型叫什么（官方的叫法）', () => {
	const g = (type: GateGroup['type'], en: string, more: Partial<GateGroup> = {}) => group(type, en, [item(1, 'A')], more);
	test.each([
		[g('judge', '…', { letters: TF }), '判断 TRUE / FALSE / NOT GIVEN'],
		[g('judge', '…', { letters: YN }), '作者观点 YES / NO / NOT GIVEN'],
		[g('form', 'Complete the summary below.'), '摘要填空'],
		[g('form', 'Complete the notes below.'), '笔记填空'],
		[g('form', 'Complete the table below.'), '表格填空'],
		[g('form', 'Complete the flow-chart below.'), '流程图填空'],
		[g('form', 'Label the diagram below.'), '图表填空'],
		[g('form', 'Complete the sentences below.'), '句子填空'],
		[g('bank', 'Complete the summary using the list of words, A–I, below.'), '摘要选词填空'],
		[g('match', '…', { letters: ['i', 'ii', 'iii'] }), '段落标题配对'],
		[g('match', 'Which paragraph contains the following information?', { letters: ['A', 'B', 'C'], options: [] }), '段落信息配对'],
		[g('match', 'Complete each sentence with the correct ending, A–F, below.', { options: ['x', 'y'] }), '句子结尾配对'],
		[g('match', 'Match each statement with the correct person, A–F.', { options: ['x', 'y'] }), '人名配对'],
		[g('match', 'Match each feature with the correct period.', { options: ['x', 'y'] }), '配对'],
		[g('multi', 'Choose TWO letters, A–E.'), '选两个'],
		[g('choice', 'Choose the correct letter, A, B, C or D.'), '单选'],
		[g('choice', '…', { kind: '全文主旨单选' }), '全文主旨单选'],
	])('%#', (grp, name) => {
		expect(fullKindOf(grp)).toBe(name);
	});
});

/* ---------- 导入、存档 ---------- */

const COURSE: GateCourse = { id: 'ielts', title: 'IELTS', lines: [], interchanges: [], tags: {}, sets: [] };

describe('导入：课程里可以带整套卷', () => {
	test('没有整套卷的课程照旧能导', () => {
		expect(isGateCourse(COURSE)).toBe(true);
	});
	test('带整套卷能导', () => {
		expect(isGateCourse({ ...COURSE, fulls: [SAMPLE] })).toBe(true);
	});
	test('整套卷格式不对：挡下，说是哪套', () => {
		const bad = { ...COURSE, fulls: [{ ...SAMPLE, parts: [{ passage: SAMPLE.parts[0].passage, groups: [] }] }] };
		expect(isGateCourse(bad)).toBe(false);
		expect(gateShapeProblems(bad).join('\n')).toContain('X01');
		expect(isGateCourse({ ...COURSE, fulls: [{ ...SAMPLE, time: 0 }] })).toBe(false);
		expect(isGateCourse({ ...COURSE, fulls: [{ ...SAMPLE, id: 'X01-too-long' }] })).toBe(false);
		expect(isGateCourse({ ...COURSE, fulls: [{ ...SAMPLE, parts: [{ ...SAMPLE.parts[1], groups: [{ ...SAMPLE.parts[1].groups[0], example: { q: 1 } }] }] }] })).toBe(false);
	});
});

describe('存档：考过的整套卷记在阅读线上', () => {
	test('读出来还在', () => {
		const r = rec('X01', 29, T0);
		const s = ladderOf({ lines: { reading: { ver: -1, fulls: [r] } } });
		expect(s.lines.reading.fulls).toEqual([r]);
	});
	test('旧存档没有：是空的', () => {
		expect(ladderOf({ lines: { reading: { ver: 2 } } }).lines.reading.fulls).toEqual([]);
		expect(ladderNew().lines.reading.fulls).toEqual([]);
	});
	test('坏的记录不要', () => {
		const s = ladderOf({ lines: { reading: { fulls: [rec('X01', 29, T0), { set: 1 }, null] } } });
		expect(s.lines.reading.fulls.length).toBe(1);
	});
});
