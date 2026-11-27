/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { anyZoneWindow, appLine, fitStudyDay, isDay, planDay } from '@/misc/lojo-study-day.js';
import type { CheckinRow, TaskRow } from '@/misc/lojo-plan.js';

const task = (id: string, over: Partial<TaskRow>): TaskRow => ({
	id, userId: 'u', title: id, kind: 'task', stage: 0, origDate: '2026-11-20', date: '2026-11-20', endDate: null, minutes: 20,
	app: null, ref: null, autoDone: null, itemId: null, status: 'todo', doneBy: null, doneAt: null,
	by: 'tutor', pinned: false, askedAt: null, offDate: null, createdAt: new Date('2026-11-15T00:00:00Z'), skill: null, guide: null, mock: null,
	...over,
});

// 2026-11-20 in Shanghai
const from = new Date('2026-11-19T16:00:00Z');
const to = new Date('2026-11-20T16:00:00Z');

describe('学习档案 A：这天学了什么', () => {
	test('a day is YYYY-MM-DD and a real date', () => {
		expect(isDay('2026-11-20')).toBe(true);
		expect(isDay('2024-02-29')).toBe(true);
		for (const d of ['2026-02-30', '2026-11-20T00:00', '20261120', '', null, 20261120]) expect(isDay(d)).toBe(false);
	});

	test('the window that holds the day in every time zone', () => {
		expect(anyZoneWindow('2026-11-20')).toEqual({ lo: new Date('2026-11-19T10:00:00Z'), hi: new Date('2026-11-21T12:00:00Z') });
	});

	test('the plan on a past day: ticked that day, and first planned for that day but not done by its end', () => {
		const tasks = [
			task('doneToday', { status: 'done', doneAt: new Date('2026-11-20T02:00:00Z'), skill: 'listening' }),
			task('doneLate', { status: 'done', doneAt: new Date('2026-11-21T02:00:00Z') }),
			task('rolledOver', { origDate: '2026-11-20', date: '2026-11-22' }),
			task('stillTodo', {}),
			task('carriedIn', { origDate: '2026-11-18', date: '2026-11-20' }),
			task('removed', { status: 'removed' }),
			task('otherDay', { origDate: '2026-11-19', date: '2026-11-19', status: 'done', doneAt: new Date('2026-11-20T03:00:00Z') }),
			task('read', { kind: 'checkin', date: '2026-11-01', endDate: '2026-12-31' }),
			task('words', { kind: 'checkin', date: '2026-11-01', endDate: '2026-12-31' }),
		];
		const checkins: CheckinRow[] = [{ taskId: 'read', userId: 'u', date: '2026-11-20', doneAt: new Date('2026-11-20T12:00:00Z'), doneBy: 'u' }];
		const out = planDay(tasks, checkins, '2026-11-20', -1, from, to, '2026-11-21');
		expect(out.done.map(t => t.id)).toEqual(['doneToday', 'otherDay', 'read']);
		expect(out.done[0]).toEqual({ id: 'doneToday', title: 'doneToday', skill: 'listening', minutes: 20 });
		expect(out.missed.map(t => t.id)).toEqual(['doneLate', 'rolledOver', 'stillTodo', 'words']);
		expect(out.todo).toEqual([]);
	});

	test('today: what is still to do goes to todo, nothing is missed before the day ends', () => {
		const tasks = [
			task('doneToday', { status: 'done', doneAt: new Date('2026-11-20T02:00:00Z'), minutes: 15 }),
			task('stillTodo', { minutes: 25 }),
			task('doing', { status: 'doing' }),
			task('notRolledYet', { origDate: '2026-11-18', date: '2026-11-18' }),
			task('tomorrow', { origDate: '2026-11-21', date: '2026-11-21' }),
			task('removed', { status: 'removed' }),
			task('read', { kind: 'checkin', date: '2026-11-01', endDate: '2026-12-31', minutes: 10 }),
			task('words', { kind: 'checkin', date: '2026-11-01', endDate: '2026-12-31', minutes: 5 }),
		];
		const checkins: CheckinRow[] = [{ taskId: 'read', userId: 'u', date: '2026-11-20', doneAt: new Date('2026-11-20T12:00:00Z'), doneBy: 'u' }];
		const out = planDay(tasks, checkins, '2026-11-20', -1, from, to, '2026-11-20');
		expect(out.done.map(t => [t.id, t.minutes])).toEqual([['doneToday', 15], ['read', 10]]);
		expect(out.missed).toEqual([]);
		expect(out.todo.map(t => [t.id, t.minutes])).toEqual([['stillTodo', 25], ['doing', 20], ['notRolledYet', 20], ['words', 5]]);
	});

	test('a day after today misses nothing yet', () => {
		const out = planDay([task('later', { date: '2026-11-25', origDate: '2026-11-25' })], [], '2026-11-25', -1, from, to, '2026-11-21');
		expect(out).toEqual({ done: [], missed: [], todo: [] });
	});

	test('one line per mini-app set', () => {
		expect(appLine({ what: '听写 · 数字', right: 8, total: 10, note: '' })).toBe('听写 · 数字 8/10');
		expect(appLine({ what: '生词本复习', right: null, total: 12, note: '记住 9\n个' })).toBe('生词本复习；记住 9 个');
		expect(appLine({ what: 'x'.repeat(300), right: null, total: null, note: '' })).toHaveLength(160);
	});

	test('a day too big loses the oldest apps first, then the last mistakes, and says how many', () => {
		const small = { day: '2026-11-20', apps: ['a'], mistakes: ['m'] };
		expect(fitStudyDay(small)).toBe(small);
		const big = { day: '2026-11-20', apps: Array.from({ length: 40 }, (_, i) => ({ app: 'dictation', line: `${i} ${'x'.repeat(100)}` })), mistakes: Array.from({ length: 20 }, (_, i) => ({ question: `${i} ${'q'.repeat(100)}` })) };
		const fit = fitStudyDay(big, 1500);
		expect(Buffer.byteLength(JSON.stringify(fit))).toBeLessThanOrEqual(1500);
		expect(fit.cut!.apps).toBe(40);
		expect(fit.cut!.mistakes).toBeGreaterThan(0);
		expect(fit.mistakes.length).toBe(20 - fit.cut!.mistakes);
		expect((fit.mistakes[0] as { question: string }).question.startsWith('0 ')).toBe(true);
		const some = fitStudyDay(big, 4000);
		expect(some.cut).toEqual({ apps: some.cut!.apps, mistakes: 0 });
		expect(some.apps.at(-1)).toEqual(big.apps.at(-1));
		expect(big.apps).toHaveLength(40);
	});
});
