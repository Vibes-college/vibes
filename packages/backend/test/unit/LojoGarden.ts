/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 成长（园）点 ✓ 时问社区「这一块挂的关过了没有」（创始人 2026-12-07：做完关回园里不自动勾，学员自己点 ✓，
// 系统只判断他过没过）。哪块挂哪一关是内容，留在园里；社区只回答三种记录：
//   套题（1.4-A）：这一套有一次交卷过线；整套卷（R01）：考过的最高分；练习地图的格子（2-2）：真过过（定级点亮的不算）和最近一次过的时间。
// 不连数据库。

import { describe, expect, test } from 'vitest';
import { growAsk, growPassed } from '@/misc/lojo-garden.js';

const facts = (o: Partial<Parameters<typeof growPassed>[1]> = {}) => ({ sets: [], fulls: [], levels: {}, ...o });

describe('growAsk：只收认得的号，去重，限量', () => {
	test('三种号各自认得', () => {
		expect(growAsk({ sets: ['1.4-A', '6.4-A', '2.9-C'], fulls: ['R01'], cells: ['2-2', '2-boss', '4-12'] })).toEqual({
			sets: ['1.4-A', '6.4-A', '2.9-C'], fulls: ['R01'], cells: ['2-2', '2-boss', '4-12'],
		});
	});
	test('不认得的扔掉，重复的只留一个，不给就是空', () => {
		expect(growAsk({ sets: ['1.4-A', '1.4-A', '1.4', 'x', ''], cells: ['L1-2', '2-2', '2-2'] })).toEqual({ sets: ['1.4-A'], fulls: [], cells: ['2-2'] });
	});
	test('每种最多 200 个', () => {
		const many = Array.from({ length: 300 }, (_, i) => `${Math.floor(i / 50) + 1}-${i % 50}`);
		expect(growAsk({ cells: many }).cells.length).toBe(200);
	});
});

describe('growPassed：套题', () => {
	test('同一套交卷过线才算', () => {
		const r = growPassed(growAsk({ sets: ['1.4-A', '1.4-G'] }), facts({ sets: [{ setId: '1.4-A', passed: true }, { setId: '1.4-G', passed: false }] }));
		expect(r.sets).toEqual(['1.4-A']);
	});
	test('同一站别的套过了，不算这一套', () => {
		const r = growPassed(growAsk({ sets: ['1.4-A'] }), facts({ sets: [{ setId: '1.4-B', passed: true }] }));
		expect(r.sets).toEqual([]);
	});
	test('还没交卷（passed 是 null）不算；先没过后过了算', () => {
		expect(growPassed(growAsk({ sets: ['1.5-A'] }), facts({ sets: [{ setId: '1.5-A', passed: null }] })).sets).toEqual([]);
		expect(growPassed(growAsk({ sets: ['1.5-A'] }), facts({ sets: [{ setId: '1.5-A', passed: false }, { setId: '1.5-A', passed: true }] })).sets).toEqual(['1.5-A']);
	});
	test('没问的套不回', () => {
		expect(growPassed(growAsk({ sets: [] }), facts({ sets: [{ setId: '1.4-A', passed: true }] })).sets).toEqual([]);
	});
});

describe('growPassed：整套卷', () => {
	test('回考过的最高分，没考过不回', () => {
		const r = growPassed(growAsk({ fulls: ['R01', 'R02'] }), facts({ fulls: [{ set: 'R01', score: 30 }, { set: 'R01', score: 34 }, { set: 'R03', score: 40 }] }));
		expect(r.fulls).toEqual([{ set: 'R01', best: 34 }]);
	});
});

describe('growPassed：练习地图的格子', () => {
	test('真过过才算，回最近一次过的时间', () => {
		const r = growPassed(growAsk({ cells: ['2-2', '2-3'] }), facts({ levels: {
			'2-2': { passedAt: '2026-12-01T00:00:00.000Z', lastPassAt: '2026-12-05T00:00:00.000Z' },
			'2-3': { lastAt: '2026-12-05T00:00:00.000Z' },
		} }));
		expect(r.cells).toEqual([{ id: '2-2', at: '2026-12-05T00:00:00.000Z' }]);
	});
	test('只有第一次过的时间（旧记录）就用它', () => {
		const r = growPassed(growAsk({ cells: ['2-9'] }), facts({ levels: { '2-9': { passedAt: '2026-11-20T00:00:00.000Z' } } }));
		expect(r.cells).toEqual([{ id: '2-9', at: '2026-11-20T00:00:00.000Z' }]);
	});
	test('定级考点亮的（placed）不算做过这一关', () => {
		const r = growPassed(growAsk({ cells: ['2-2'] }), facts({ levels: { '2-2': { passedAt: '2026-12-01T00:00:00.000Z', placed: true, stars: 1 } } }));
		expect(r.cells).toEqual([]);
	});
	test('回的顺序跟问的一样', () => {
		const lv = { passedAt: '2026-12-01T00:00:00.000Z' };
		expect(growPassed(growAsk({ cells: ['3-1', '2-2'] }), facts({ levels: { '2-2': lv, '3-1': lv } })).cells.map(c => c.id)).toEqual(['3-1', '2-2']);
	});
});
