/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 阅读整套卷考场（路线图 2026-11-27，B 版）里不碰页面的规矩：计时和提醒、哪题做了、交卷前的清单、划线、结果页。
import { afterEach, describe, expect, test } from 'vitest';
import {
	addSpan,
	bandText,
	clampSplit,
	clockEvents,
	confirmList,
	deadlineFrom,
	doneNumbers,
	firedAt,
	fullLabels,
	headingGroup,
	headingParagraph,
	kindName,
	kindRows,
	loadLocal,
	mmss,
	notesHeading,
	partOf,
	partRanges,
	removeSpanAt,
	saveLocal,
	setNumber,
	textSegments,
	timeStage,
	toggleJudge,
	toggleMulti,
} from '@/lojo/gates/full.js';
import type { FullGroup } from '@/lojo/gates/full.js';
import type { GateItem } from '@/lojo/gates/player.js';

// 卷子照服务器给的样子；句子是为测试编的（真卷的文章和答案不进公开代码）
const item = (n: number[], more: Partial<GateItem> = {}) => ({ n, q: null, options: [], choose: n.length, limit: null, ...more }) as GateItem;
const group = (type: FullGroup['type'], items: GateItem[], more: Partial<FullGroup> = {}) => ({
	type, skill: 'reading', instructions: { en: '', zh: '' }, title: null, lines: [], limit: null, image: null, letters: [], options: [], items, example: null, ...more,
}) as unknown as FullGroup;

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// 3 篇：13、13、14 题，和真卷一样的搭配
const PARTS = [
	{ groups: [
		group('judge', range(1, 7).map(n => item([n])), { letters: ['TRUE', 'FALSE', 'NOT GIVEN'] }),
		group('form', [], { lines: ['Market days', '• a cart pulled by (8) ______', '• goods kept in a (9) ______ (10) ______', '(11) ______ | (12) ______ | (13) ______'] }),
	] },
	{ groups: [
		group('match', range(14, 18).map((n, i) => item([n], { q: `Paragraph ${'BCDEF'[i]}` })), { letters: ['i', 'ii', 'iii', 'iv', 'v', 'vi'], options: ['a', 'b', 'c', 'd', 'e', 'f'], example: { q: 'Paragraph A', answer: 'vi' } }),
		group('form', [], { lines: ['Rain is stored in (19) ______, (20) ______, (21) ______ and (22) ______.'] }),
		group('multi', [item([23, 24], { options: ['a', 'b', 'c', 'd', 'e'] })]),
		group('multi', [item([25, 26], { options: ['a', 'b', 'c', 'd', 'e'] })]),
	] },
	{ groups: [
		group('judge', range(27, 31).map(n => item([n])), { letters: ['YES', 'NO', 'NOT GIVEN'] }),
		group('match', range(32, 36).map(n => item([n])), { letters: ['A', 'B', 'C', 'D', 'E', 'F'] }),
		group('match', range(37, 39).map(n => item([n])), { letters: ['A', 'B', 'C', 'D', 'E', 'F'] }),
		group('choice', [item([40], { options: ['a', 'b', 'c', 'd'] })]),
	] },
];
const ALL = PARTS.flatMap(p => p.groups);

describe('阅读整套卷考场', () => {
	afterEach(() => window.localStorage.clear());

	test('套号读成第几套', () => {
		expect(setNumber('R01')).toBe(1);
		expect(setNumber('R12')).toBe(12);
		expect(setNumber('X')).toBe(null);
	});

	test('每篇管哪几题，某题在第几篇', () => {
		const ranges = partRanges(PARTS);
		expect(ranges).toEqual([[1, 13], [14, 26], [27, 40]]);
		expect(partOf(ranges, 1)).toBe(0);
		expect(partOf(ranges, 26)).toBe(1);
		expect(partOf(ranges, 40)).toBe(2);
		expect(partOf(ranges, 41)).toBe(-1);
	});

	test('哪几题算做了：空格去掉空白后不空；选两个的题，选 1 个算第一题做了，选满 2 个两题都算', () => {
		expect(doneNumbers(ALL, {}).size).toBe(0);
		const done = doneNumbers(ALL, { 1: 'TRUE', 8: '  ', 9: 'groove', 23: ['B'], 25: ['A', 'D'], 40: 'C' });
		expect([...done].sort((a, b) => a - b)).toEqual([1, 9, 23, 25, 26, 40]);
	});

	test('判断题：点同一个就是取消', () => {
		expect(toggleJudge(undefined, 'TRUE')).toBe('TRUE');
		expect(toggleJudge('TRUE', 'TRUE')).toBe('');
		expect(toggleJudge('TRUE', 'FALSE')).toBe('FALSE');
	});

	test('选两个：最多 2 个，满了再点别的不加、要提醒；点已选的就去掉', () => {
		expect(toggleMulti([], 'B', 2)).toEqual({ next: ['B'], over: false });
		expect(toggleMulti(['B'], 'A', 2)).toEqual({ next: ['A', 'B'], over: false });
		expect(toggleMulti(['A', 'B'], 'C', 2)).toEqual({ next: ['A', 'B'], over: true });
		expect(toggleMulti(['A', 'B'], 'A', 2)).toEqual({ next: ['B'], over: false });
		expect(toggleMulti(undefined, 'E', 2)).toEqual({ next: ['E'], over: false });
	});

	test('倒计时的样子：10 分钟起变色，5 分钟起变红、出提示条，1 分钟起跳得更快', () => {
		expect(timeStage(3600)).toBe('ok');
		expect(timeStage(601)).toBe('ok');
		expect(timeStage(600)).toBe('warn');
		expect(timeStage(301)).toBe('warn');
		expect(timeStage(300)).toBe('low');
		expect(timeStage(61)).toBe('low');
		expect(timeStage(60)).toBe('crit');
		expect(timeStage(0)).toBe('crit');
	});

	test('提醒只响一次：跨过 10、5、1 分钟各提醒一次，最后 10 秒每秒滴一下；回来时已经过了的不补', () => {
		expect(firedAt(3600)).toEqual([]);
		expect(firedAt(400)).toEqual([600]);
		expect(firedAt(30)).toEqual([600, 300, 60]);

		let fired = firedAt(3600);
		let r = clockEvents(601, 600, fired);
		expect(r.events).toEqual(['ten']);
		fired = r.fired;
		expect(clockEvents(600, 599, fired).events).toEqual([]);
		r = clockEvents(301, 300, fired);
		expect(r.events).toEqual(['five']);
		fired = r.fired;
		r = clockEvents(61, 60, fired);
		expect(r.events).toEqual(['one']);
		fired = r.fired;
		expect(clockEvents(11, 10, fired).events).toEqual(['tick']);
		expect(clockEvents(1, 0, fired).events).toEqual([]);
		// 锁屏回来一下子从 9 分跳到 4 分：只提醒 5 分钟这一次
		expect(clockEvents(540, 240, firedAt(540)).events).toEqual(['five']);
		// 同一秒里没变：不提醒
		expect(clockEvents(600, 600, []).events).toEqual([]);
	});

	test('钟：分和秒都补成两位；截止时间按服务器的钟算，手机时间不准也不影响', () => {
		expect(mmss(3600)).toBe('60:00');
		expect(mmss(299)).toBe('04:59');
		expect(mmss(0)).toBe('00:00');
		expect(mmss(-5)).toBe('00:00');
		expect(mmss(59.4)).toBe('00:59');
		// 服务器说现在 10:00:00、截止 11:00:00；手机的钟快了 5 分钟
		const phone = Date.parse('2026-11-27T10:05:00Z');
		expect(deadlineFrom('2026-11-27T11:00:00Z', '2026-11-27T10:00:00Z', phone)).toBe(phone + 3600_000);
	});

	test('交卷前的清单：没做的、标了回头看的，按题号排', () => {
		const ranges = partRanges(PARTS);
		const done = new Set(range(1, 40).filter(n => ![18, 22, 35].includes(n)));
		expect(confirmList(ranges, done, new Set([31, 15]))).toEqual({ blanks: [18, 22, 35], flagged: [15, 31] });
		expect(confirmList(ranges, new Set(range(1, 40)), new Set())).toEqual({ blanks: [], flagged: [] });
	});

	test('交卷前的话：没做几题、回头看几题', () => {
		const L = fullLabels;
		expect(L.confirmText(3, 2, 40)).toContain('还有 3 题没做');
		expect(L.confirmText(3, 2, 40)).toContain('2 题标了回头看');
		expect(L.confirmText(0, 0, 40)).toBe('40 题都做了。');
		expect(L.confirmText(0, 1, 40)).toContain('还有 1 题标了回头看');
	});

	test('标题配对：认得出这一组，题目里的「Paragraph B」就是文章第 B 段', () => {
		expect(headingGroup(PARTS[1].groups[0])).toBe(true);
		expect(headingGroup(PARTS[2].groups[1])).toBe(false);
		expect(headingParagraph('Paragraph B')).toBe('B');
		expect(headingParagraph('paragraph  g')).toBe('G');
		expect(headingParagraph('Section 2')).toBe(null);
		expect(headingParagraph(null)).toBe(null);
	});

	test('笔记填空：没有空格、也不是 • 开头的一行是小标题', () => {
		expect(notesHeading('Market days')).toBe(true);
		expect(notesHeading('• a cart pulled by (8) ______')).toBe(false);
		expect(notesHeading('• a plain point')).toBe(false);
		expect(notesHeading('Rain is stored in (19) ______.')).toBe(false);
		expect(notesHeading('')).toBe(false);
	});

	test('划线：连着的、叠着的并成一段；点一段就去掉那一段；切成要不要标亮的几截', () => {
		let spans = addSpan([], 10, 20);
		expect(spans).toEqual([[10, 20]]);
		spans = addSpan(spans, 30, 35);
		spans = addSpan(spans, 18, 31);
		expect(spans).toEqual([[10, 35]]);
		spans = addSpan(spans, 0, 3);
		expect(spans).toEqual([[0, 3], [10, 35]]);
		expect(addSpan(spans, 5, 5)).toEqual(spans);
		expect(addSpan([], 9, 4)).toEqual([[4, 9]]);
		expect(removeSpanAt(spans, 12)).toEqual([[0, 3]]);
		expect(removeSpanAt(spans, 5)).toEqual(spans);
		expect(textSegments('abcdefghij', [[2, 4], [7, 20]])).toEqual([
			{ text: 'ab', hl: false, at: 0 },
			{ text: 'cd', hl: true, at: 2 },
			{ text: 'efg', hl: false, at: 4 },
			{ text: 'hij', hl: true, at: 7 },
		]);
		expect(textSegments('abc', [])).toEqual([{ text: 'abc', hl: false, at: 0 }]);
	});

	test('左右分栏拖到哪：文章那边最少 30%、最多 72%', () => {
		expect(clampSplit(0.1)).toBe(0.3);
		expect(clampSplit(0.5)).toBe(0.5);
		expect(clampSplit(0.9)).toBe(0.72);
		expect(clampSplit(Number.NaN)).toBe(0.5);
	});

	test('回头看、每篇用时、划线存在这台电脑上，换一场不串', () => {
		expect(loadLocal('a1')).toEqual({ flags: [], times: [0, 0, 0], marks: {} });
		saveLocal('a1', { flags: [3, 15], times: [1000, 0, 0], marks: { '0:2': [[1, 4]] } });
		expect(loadLocal('a1')).toEqual({ flags: [3, 15], times: [1000, 0, 0], marks: { '0:2': [[1, 4]] } });
		expect(loadLocal('a2')).toEqual({ flags: [], times: [0, 0, 0], marks: {} });
		window.localStorage.setItem('vibes.full.a3', '{bad json');
		expect(loadLocal('a3')).toEqual({ flags: [], times: [0, 0, 0], marks: {} });
		window.localStorage.setItem('vibes.full.a4', JSON.stringify({ flags: 'x', times: [1, 'y'], marks: null }));
		expect(loadLocal('a4')).toEqual({ flags: [], times: [1, 0, 0], marks: {} });
	});

	test('分数：不到 4 分写「4.0 以下」，别的写一位小数', () => {
		expect(bandText(6.5)).toBe('6.5');
		expect(bandText(7)).toBe('7.0');
		expect(bandText(3.5)).toBe('4.0 以下');
	});

	test('每类题：按卷子上的顺序，对得最少的两类标「先补」', () => {
		const kinds = [
			{ kind: '判断 TRUE / FALSE / NOT GIVEN', right: 6, total: 7 },
			{ kind: '笔记填空', right: 3, total: 6 },
			{ kind: '段落标题配对', right: 1, total: 5 },
		];
		const rows = kindRows(kinds, [kinds[2], kinds[1]]);
		expect(rows.map(r => [r.kind, r.pct, r.weak])).toEqual([
			['判断 TRUE / FALSE / NOT GIVEN', 86, false],
			['笔记填空', 50, true],
			['段落标题配对', 20, true],
		]);
		expect(kindName('段落标题配对')).toBe('段落标题配对');
	});
});
