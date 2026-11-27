/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 闯关新样子的规矩（2026-11-21）：两场一档、隔天复核、没过等几天、练完一组再考 1 次、每天 5 次、跳到明天、听读分线抽卷。
// 不连数据库；套题是编的（示例）。

import { describe, expect, test } from 'vitest';
import {
	LADDER_BANDS, LADDER_DAILY, ladderCanStart, ladderExamsLeft, ladderLineView, ladderNew, ladderOf, ladderPhase,
	ladderPractice, ladderPracticed, ladderReadDone, ladderResult, ladderSets, ladderSpend, ladderToday, ladderWaitLabel,
} from '@/misc/lojo-ladder.js';
import type { LadderLine, LadderState } from '@/misc/lojo-ladder.js';
import type { GateCourse, GateSet } from '@/misc/lojo-gates.js';
import { addDays } from '@/misc/lojo-quest.js';

const D1 = '2026-11-21', D2 = '2026-11-22', D3 = '2026-11-23', D4 = '2026-11-24';
const AT = Date.parse('2026-11-21T04:00:00Z');

const res = (s: LadderState, line: LadderLine, round: 1 | 2, day: string, passed: boolean) =>
	ladderResult(s, line, round, { day, score: passed ? 9 : 5, total: 10, passed, at: AT });

// 开考 + 交卷，一步走完（看规矩，不看卷子）
function exam(s: LadderState, line: LadderLine, today: string, passed: boolean, practiced = false) {
	const c = ladderCanStart(s, line, today, practiced);
	if (!c.ok) throw new Error(`不能考：${c.why}`);
	const spent = ladderSpend(s, line, today, c.retry);
	return res(spent, line, c.round, today, passed);
}

describe('一开始', () => {
	test('人人从最低一档考起：听读 4.0、词汇 5000', () => {
		const s = ladderNew();
		expect(ladderLineView(s, 'listening', D1, false).target).toBe('4.0');
		expect(ladderLineView(s, 'reading', D1, false).target).toBe('4.0');
		expect(ladderLineView(s, 'vocab', D1, false).target).toBe('5000');
		expect(ladderLineView(s, 'vocab', D1, false).band).toBe(null);
		expect(ladderPhase('listening', s.lines.listening, D1, false)).toBe('k-now');
	});

	test('坏的、旧的存档读出来是新存档', () => {
		expect(ladderOf(null)).toEqual(ladderNew());
		expect(ladderOf({ lines: { vocab: { ver: 2 } } }).lines.vocab.ver).toBe(2);
		expect(ladderOf({ lines: { vocab: { ver: 2 } } }).lines.vocab.ups).toEqual([]);
	});
});

describe('两场一档', () => {
	test('第 1 场过了亮半枚，当天不能复核，隔天能', () => {
		const { state, outcome } = exam(ladderNew(), 'listening', D1, true);
		expect(outcome.kind).toBe('half');
		expect(state.lines.listening.half).toEqual({ day: D1, score: 9, total: 10 });
		expect(ladderPhase('listening', state.lines.listening, D1, false)).toBe('f-wait');
		expect(ladderCanStart(state, 'listening', D1, false)).toEqual({ ok: false, why: 'wait' });
		expect(ladderPhase('listening', state.lines.listening, D2, false)).toBe('f-now');
		expect(ladderCanStart(state, 'listening', D2, false)).toMatchObject({ ok: true, round: 2, retry: false });
	});

	test('复核也过了才升一档，记下两场', () => {
		let s = exam(ladderNew(), 'reading', D1, true).state;
		const r = exam(s, 'reading', D3, true);
		s = r.state;
		expect(r.outcome).toEqual({ kind: 'up', from: null, up: { band: '4.0', p1: { day: D1, score: 9, total: 10 }, p2: { day: D3, score: 9, total: 10 } } });
		expect(s.lines.reading.ver).toBe(0);
		expect(ladderLineView(s, 'reading', D3, false)).toMatchObject({ band: '4.0', target: '4.5', phase: 'k-now' });
		// 升了一档，当天就能考下一档的第 1 场
		const next = exam(s, 'reading', D3, true);
		expect(next.outcome).toEqual({ kind: 'half', band: '4.5' });
	});

	test('复核没过：第 1 场的「过」作废，明天再开，从第 1 场来', () => {
		const s = exam(ladderNew(), 'listening', D1, true).state;
		const r = exam(s, 'listening', D2, false);
		expect(r.outcome).toMatchObject({ kind: 'fail', voided: true, wait: 1, openDay: D3 });
		expect(r.state.lines.listening.half).toBe(null);
		expect(ladderCanStart(r.state, 'listening', D3, false)).toMatchObject({ ok: true, round: 1 });
	});

	test('最高一档拿到了就是全部拿下', () => {
		let s = ladderNew();
		let day = D1;
		for (let i = 0; i < LADDER_BANDS.vocab.length; i++) {
			s = exam(s, 'vocab', day, true).state;
			day = addDays(day, 1);
			s = exam(s, 'vocab', day, true).state;
		}
		expect(s.lines.vocab.ver).toBe(5);
		expect(ladderPhase('vocab', s.lines.vocab, day, false)).toBe('all');
		expect(ladderCanStart(s, 'vocab', day, false)).toEqual({ ok: false, why: 'all' });
		expect(s.lines.vocab.ups.map(u => u.band)).toEqual(['5000', '6000', '7000', '8000', '9000', '10000']);
	});
});

describe('没过', () => {
	test('第一次没过：明天再开；没练不能再考', () => {
		const r = exam(ladderNew(), 'listening', D1, false);
		expect(r.outcome).toMatchObject({ kind: 'fail', wait: 1, openDay: D2, voided: false });
		expect(ladderPhase('listening', r.state.lines.listening, D1, false)).toBe('k-cool');
		expect(ladderCanStart(r.state, 'listening', D1, false)).toEqual({ ok: false, why: 'cool' });
		expect(ladderLineView(r.state, 'listening', D1, false)).toMatchObject({ wait: 1, waitLabel: '明天再开', retryOpen: true, tag: '明天' });
		expect(ladderCanStart(r.state, 'listening', D2, false)).toMatchObject({ ok: true, round: 1, retry: false });
	});

	test('没过的当天练完一组：能再考 1 次，只有 1 次', () => {
		const r1 = exam(ladderNew(), 'listening', D1, false);
		expect(ladderPhase('listening', r1.state.lines.listening, D1, true)).toBe('k-retry');
		const c = ladderCanStart(r1.state, 'listening', D1, true);
		expect(c).toMatchObject({ ok: true, round: 1, retry: true });
		const r2 = exam(r1.state, 'listening', D1, false, true);
		// 又没过：等 2 天；今天的再考用过了，练了也不能再考
		expect(r2.outcome).toMatchObject({ kind: 'fail', wait: 2, openDay: D3 });
		expect(ladderPhase('listening', r2.state.lines.listening, D1, true)).toBe('k-cool');
		expect(ladderLineView(r2.state, 'listening', D1, true)).toMatchObject({ retryOpen: false, retryUsed: true, waitLabel: '2 天后再开' });
	});

	test('等待期中间那几天：练了也不能提前考', () => {
		let s = exam(ladderNew(), 'reading', D1, false).state;
		s = exam(s, 'reading', D2, false).state; // 第二次没过：等 2 天，D4 再开
		expect(s.lines.reading.openDay).toBe(D4);
		expect(ladderPhase('reading', s.lines.reading, D3, true)).toBe('k-cool');
		expect(ladderCanStart(s, 'reading', D3, true)).toEqual({ ok: false, why: 'cool' });
		expect(ladderLineView(s, 'reading', D3, true).retryOpen).toBe(false);
		expect(ladderCanStart(s, 'reading', D4, false)).toMatchObject({ ok: true });
	});

	test('等的天数：1、2、4、7、7', () => {
		let s = ladderNew();
		const waits: number[] = [];
		let day = D1;
		for (let i = 0; i < 5; i++) {
			const r = exam(s, 'vocab', day, false);
			if (r.outcome.kind !== 'fail') throw new Error('应该没过');
			waits.push(r.outcome.wait);
			s = r.state;
			day = r.outcome.openDay;
		}
		expect(waits).toEqual([1, 2, 4, 7, 7]);
	});

	test('升一档才重新算等的天数（第 1 场过了、复核没过不算）', () => {
		let s = exam(ladderNew(), 'listening', D1, false).state; // fails 1
		s = exam(s, 'listening', D2, true).state; // 第 1 场过
		const r = exam(s, 'listening', D3, false); // 复核没过：fails 2，等 2 天
		expect(r.outcome).toMatchObject({ kind: 'fail', wait: 2, voided: true });
		let t = exam(ladderNew(), 'listening', D1, false).state;
		t = exam(t, 'listening', D2, true).state;
		t = exam(t, 'listening', D3, true).state; // 升一档
		expect(t.lines.listening.fails).toBe(0);
		expect(exam(t, 'listening', D3, false).outcome).toMatchObject({ wait: 1 });
	});

	test('等的天数怎么说', () => {
		expect(ladderWaitLabel(1)).toBe('明天再开');
		expect(ladderWaitLabel(2)).toBe('2 天后再开');
		expect(ladderWaitLabel(4)).toBe('4 天后再开');
		expect(ladderWaitLabel(7)).toBe('一周后再开');
	});

	test('零点后才判的卷算开考那天：没过的那天已经过去，不能再练完再考', () => {
		const spent = ladderSpend(ladderNew(), 'vocab', D1, false);
		const r = ladderResult(spent, 'vocab', 1, { day: D1, score: 3, total: 20, passed: false, at: AT });
		expect(r.state.lines.vocab.openDay).toBe(D2);
		expect(ladderPhase('vocab', r.state.lines.vocab, D2, true)).toBe('k-now');
	});
});

describe('每天 5 次考试机会', () => {
	test('三条线合计，第 6 次不能考，第二天又有 5 次', () => {
		let s = ladderNew();
		const lines: LadderLine[] = ['listening', 'reading', 'vocab', 'listening', 'reading'];
		// 都第 1 场过，再在另外两条线上没过……这里只看次数：每场开考扣 1 次
		for (const line of lines) {
			const c = ladderCanStart(s, line, D1, false);
			expect(c.ok).toBe(true);
			s = ladderSpend(s, line, D1, false);
		}
		expect(ladderExamsLeft(s, D1)).toBe(0);
		expect(ladderCanStart(s, 'vocab', D1, false)).toEqual({ ok: false, why: 'exams' });
		expect(ladderExamsLeft(s, D2)).toBe(LADDER_DAILY);
		s = ladderSpend(s, 'vocab', D2, false);
		expect(ladderExamsLeft(s, D2)).toBe(4);
	});
});

describe('跳到明天', () => {
	test('今天往后挪：复核、等待、每天 5 次都跟着变', () => {
		let s = exam(ladderNew(), 'listening', D1, true).state;
		s = ladderSpend(s, 'reading', D1, false);
		const now = new Date(AT); // 北京 11-21 中午
		expect(ladderToday(s, now)).toBe(D1);
		s = { ...s, offset: s.offset + 1 };
		const today = ladderToday(s, now);
		expect(today).toBe(D2);
		expect(ladderPhase('listening', s.lines.listening, today, false)).toBe('f-now');
		expect(ladderExamsLeft(s, today)).toBe(LADDER_DAILY);
	});

	test('北京时间零点换天', () => {
		const s = ladderNew();
		expect(ladderToday(s, new Date('2026-11-21T15:59:59Z'))).toBe(D1);
		expect(ladderToday(s, new Date('2026-11-21T16:00:00Z'))).toBe(D2);
	});
});

describe('抽卷只算这一条线的套题（示例套题）', () => {
	const set = (id: string, station: string, lines: number[]): GateSet => ({ id, station, set: id.slice(-1), lines } as unknown as GateSet);
	const course = {
		sets: [
			set('1.1-A', '1.1', [1]), set('1.4-A', '1.4', [1]), set('1.4-D', '1.4', [1, 2]), set('1.4-G', '1.4', [2]),
			set('2.1-A', '2.1', [2]), set('2.5-A', '2.5', [2]),
		],
	} as unknown as GateCourse;

	test('听力 5.5 只用 1.4 的纯听力套题', () => {
		expect(ladderSets(course, 'listening', 3).map(s => s.id)).toEqual(['1.4-A']);
	});
	test('阅读 5.5 只用 1.4 的纯阅读套题（G–K）', () => {
		expect(ladderSets(course, 'reading', 3).map(s => s.id)).toEqual(['1.4-G']);
	});
	test('阅读 4.0 是 2.1，6.0 是 2.5', () => {
		expect(ladderSets(course, 'reading', 0).map(s => s.id)).toEqual(['2.1-A']);
		expect(ladderSets(course, 'reading', 4).map(s => s.id)).toEqual(['2.5-A']);
		expect(ladderSets(course, 'listening', 0).map(s => s.id)).toEqual(['1.1-A']);
		expect(ladderSets(course, 'listening', 9)).toEqual([]);
	});
});

describe('练习场挂哪里（路线图站表 11-20）', () => {
	test('听力：4.0–5.0 听写，5.5–6.5 同义词连连看，7.0–8.0 听写；听写、连连看练完一组都算', () => {
		expect(ladderPractice('listening', '4.0')).toEqual({ app: 'dictation', href: '/apps/dictation/', grade: null, self: false, counts: ['dictation', 'synonym-match'] });
		expect(ladderPractice('listening', '5.0').app).toBe('dictation');
		expect(ladderPractice('listening', '5.5')).toMatchObject({ app: 'synonym-match', href: '/apps/synonym/' });
		expect(ladderPractice('listening', '6.5').app).toBe('synonym-match');
		expect(ladderPractice('listening', '7.0').app).toBe('dictation');
		expect(ladderPractice('listening', '8.0').app).toBe('dictation');
	});
	test('阅读：去分级阅读按档选难度，读完自己点「我读完了」', () => {
		expect(ladderPractice('reading', '4.0')).toEqual({ app: 'read', href: 'https://vibes.college/read/artisan/', grade: 5, self: true, counts: [] });
		expect(ladderPractice('reading', '5.5').grade).toBe(6);
		expect(ladderPractice('reading', '6.0').grade).toBe(6);
		expect(ladderPractice('reading', '6.5').grade).toBe(7);
		expect(ladderPractice('reading', '7.5').grade).toBe(8);
	});
	test('词汇：5000 → 词汇线 5.4 的练习页 … 10000 → 5.9；只算词汇线', () => {
		expect(ladderPractice('vocab', '5000')).toEqual({ app: 'vocab', href: '/apps/vocab/5.4?tab=practice', grade: null, self: false, counts: ['vocab'] });
		expect(ladderPractice('vocab', '10000').href).toBe('/apps/vocab/5.9?tab=practice');
	});
});

describe('练完一组才能再考 1 次', () => {
	const failed = (line: LadderLine) => exam(ladderNew(), line, D1, false).state;
	const after = AT + 60_000, before = AT - 60_000;

	test('没过以后练的才算；别的小程序、没过以前练的都不算', () => {
		const l = failed('listening').lines.listening;
		expect(ladderPracticed('listening', l, D1, [])).toBe(false);
		expect(ladderPracticed('listening', l, D1, [{ app: 'dictation', at: before }])).toBe(false);
		expect(ladderPracticed('listening', l, D1, [{ app: 'vocab', at: after }])).toBe(false);
		expect(ladderPracticed('listening', l, D1, [{ app: 'synonym-match', at: after }])).toBe(true);
		expect(ladderPracticed('vocab', failed('vocab').lines.vocab, D1, [{ app: 'vocab', at: after }])).toBe(true);
	});

	test('第二天、等待期里练了也不算', () => {
		const l = failed('listening').lines.listening;
		expect(ladderPracticed('listening', l, D2, [{ app: 'dictation', at: after }])).toBe(false);
	});

	test('阅读：没过的当天点「我读完了」才算，别的线不能点', () => {
		const s = failed('reading');
		expect(ladderPracticed('reading', s.lines.reading, D1, [{ app: 'dictation', at: after }])).toBe(false);
		const done = ladderReadDone(s, 'reading', D1, after);
		expect(done).not.toBe(null);
		expect(ladderPracticed('reading', done!.lines.reading, D1, [])).toBe(true);
		expect(ladderCanStart(done!, 'reading', D1, true)).toMatchObject({ ok: true, retry: true });
		expect(ladderReadDone(s, 'reading', D2, after)).toBe(null);
		expect(ladderReadDone(failed('listening'), 'listening', D1, after)).toBe(null);
		expect(ladderReadDone(ladderNew(), 'reading', D1, after)).toBe(null);
	});
});
