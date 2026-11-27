/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import {
	inQuiet, MAX_REMINDER_RULES, minuteOfDayIn, normalizeRefusedSlots, normalizeReminderRule, normalizeReminderRules, nudgeRecords,
	refusedFor, reminderRuleStopping, reminderRuleSummary, sameSlot, upsertReminderRule, weekdayIn,
} from '@/misc/lojo-tutor-reminders.js';
import type { StoredReminderRule } from '@/misc/lojo-tutor-reminders.js';

const item = (ruleId: string, rule: StoredReminderRule['rule'], at = '2026-11-20T10:00:00.000Z', quote = '', by: StoredReminderRule['by'] = 'learner', evidence: string | null = null): StoredReminderRule => ({ ruleId, rule, quote, at, by, evidence });

describe('学习档案 D：学员说的提醒规则', () => {
	test('a rule is quiet, off or cap; anything else is not a rule', () => {
		expect(normalizeReminderRule({ kind: 'quiet', from: '22:00', to: '08:00' })).toEqual({ kind: 'quiet', from: '22:00', to: '08:00' });
		expect(normalizeReminderRule({ kind: 'off', what: 'plan_nudge', extra: 1 })).toEqual({ kind: 'off', what: 'plan_nudge' });
		expect(normalizeReminderRule({ kind: 'cap', perDay: 0 })).toEqual({ kind: 'cap', perDay: 0 });
		for (const r of [
			null, 'quiet', [], {}, { kind: 'quiet', from: '22:00' }, { kind: 'quiet', from: '24:00', to: '08:00' }, { kind: 'quiet', from: '9:00', to: '10:00' },
			{ kind: 'quiet', from: '08:00', to: '08:00' }, { kind: 'off', what: 'everything' }, { kind: 'off' }, { kind: 'cap', perDay: 6 },
			{ kind: 'cap', perDay: -1 }, { kind: 'cap', perDay: 1.5 }, { kind: 'cap', perDay: '2' }, { kind: 'mute' },
		]) expect(normalizeReminderRule(r)).toBeNull();
	});

	test('the stored list is cleaned: one per slot (newest wins), off rules split by what, bad items dropped', () => {
		const raw = [
			item('a', { kind: 'quiet', from: '22:00', to: '08:00' }, '2026-11-18T00:00:00.000Z'),
			item('b', { kind: 'quiet', from: '23:00', to: '07:00' }, '2026-11-19T00:00:00.000Z'),
			item('c', { kind: 'off', what: 'plan_nudge' }),
			item('d', { kind: 'off', what: 'evening_review' }),
			{ ruleId: 'e', rule: { kind: 'cap', perDay: 9 }, quote: '', at: '2026-11-20T00:00:00.000Z' },
			{ ruleId: '', rule: { kind: 'cap', perDay: 1 } },
			'junk',
			{ ruleId: 'f', rule: { kind: 'cap', perDay: 1 }, quote: '  一天\n最多一次  ', at: 'not a date' },
		];
		const out = normalizeReminderRules(raw);
		expect(out.map(r => r.ruleId)).toEqual(['b', 'c', 'd', 'f']);
		expect(out[3]).toEqual({ ruleId: 'f', rule: { kind: 'cap', perDay: 1 }, quote: '一天 最多一次', at: '1970-01-01T00:00:00.000Z', by: 'learner', evidence: null });
		expect(normalizeReminderRules('rules')).toEqual([]);
		expect(normalizeReminderRules([item('q', { kind: 'cap', perDay: 1 }, undefined, 'x'.repeat(500))])[0].quote).toHaveLength(200);
	});

	test('a new rule replaces the one in its slot; a full list takes no more', () => {
		const rules = [item('a', { kind: 'quiet', from: '22:00', to: '08:00' }), item('b', { kind: 'off', what: 'plan_nudge' })];
		expect(upsertReminderRule(rules, item('c', { kind: 'quiet', from: '21:00', to: '07:00' }))).toEqual({ rules: [rules[1], item('c', { kind: 'quiet', from: '21:00', to: '07:00' })], replaced: 'a' });
		expect(upsertReminderRule(rules, item('d', { kind: 'off', what: 'all' }))?.replaced).toBeNull();
		const full = Array.from({ length: MAX_REMINDER_RULES }, (_, i) => item(`r${i}`, { kind: 'cap', perDay: 1 }));
		expect(upsertReminderRule(full, item('x', { kind: 'off', what: 'all' }))).toBeNull();
	});

	test('quiet hours, also across midnight', () => {
		const night = { from: '22:00', to: '08:00' };
		expect(inQuiet(night, 22 * 60)).toBe(true);
		expect(inQuiet(night, 3 * 60)).toBe(true);
		expect(inQuiet(night, 8 * 60)).toBe(false);
		expect(inQuiet(night, 21 * 60 + 59)).toBe(false);
		const lunch = { from: '12:00', to: '13:30' };
		expect(inQuiet(lunch, 12 * 60 + 45)).toBe(true);
		expect(inQuiet(lunch, 13 * 60 + 30)).toBe(false);
		expect(minuteOfDayIn('Asia/Shanghai', new Date('2026-11-20T14:05:00Z'))).toBe(22 * 60 + 5);
		expect(minuteOfDayIn('UTC', new Date('2026-11-20T00:00:00Z'))).toBe(0);
	});

	test('what stops a message: off first, then quiet, then the daily cap; check-ins only by off all', () => {
		const offPlan = item('p', { kind: 'off', what: 'plan_nudge' });
		const offAll = item('all', { kind: 'off', what: 'all' });
		const quiet = item('q', { kind: 'quiet', from: '22:00', to: '08:00' });
		const cap = item('c', { kind: 'cap', perDay: 2 });
		const day = { minute: 10 * 60, sentToday: 0, weekday: 5 };
		expect(reminderRuleStopping([offPlan], 'overdue', day)?.ruleId).toBe('p');
		expect(reminderRuleStopping([offPlan], 'checkin', day)).toBeNull();
		expect(reminderRuleStopping([offPlan], 'evening_review', day)).toBeNull();
		expect(reminderRuleStopping([offAll], 'checkin', day)?.ruleId).toBe('all');
		expect(reminderRuleStopping([quiet, cap, offPlan], 'weekPlanned', { minute: 23 * 60, sentToday: 5, weekday: 5 })?.ruleId).toBe('p');
		expect(reminderRuleStopping([cap, quiet], 'checkin', { minute: 23 * 60, sentToday: 5, weekday: 5 })?.ruleId).toBe('q');
		expect(reminderRuleStopping([cap, quiet], 'checkin', { minute: 9 * 60, sentToday: 1, weekday: 5 })).toBeNull();
		expect(reminderRuleStopping([cap, quiet], 'checkin', { minute: 9 * 60, sentToday: 2, weekday: 5 })?.ruleId).toBe('c');
		expect(reminderRuleStopping([item('z', { kind: 'cap', perDay: 0 })], 'weekly_review', day)?.ruleId).toBe('z');
		expect(reminderRuleStopping([], 'checkin', day)).toBeNull();
	});

	test('days: quiet and off can name weekdays (0 = Sunday); all seven is every day; bad days are not a rule', () => {
		expect(normalizeReminderRule({ kind: 'quiet', from: '09:00', to: '12:00', days: [5, 1, 3, 2, 4, 4] })).toEqual({ kind: 'quiet', from: '09:00', to: '12:00', days: [1, 2, 3, 4, 5] });
		expect(normalizeReminderRule({ kind: 'off', what: 'all', days: [6] })).toEqual({ kind: 'off', what: 'all', days: [6] });
		expect(normalizeReminderRule({ kind: 'off', what: 'all', days: [0, 1, 2, 3, 4, 5, 6] })).toEqual({ kind: 'off', what: 'all' });
		expect(normalizeReminderRule({ kind: 'off', what: 'all', days: null })).toEqual({ kind: 'off', what: 'all' });
		expect(normalizeReminderRule({ kind: 'cap', perDay: 1, days: [6] })).toEqual({ kind: 'cap', perDay: 1 });
		for (const days of [[], [7], [-1], [1.5], ['1'], 'mon', 6]) expect(normalizeReminderRule({ kind: 'off', what: 'all', days })).toBeNull();
	});

	test('rules with different days do not replace each other', () => {
		const weekdays = { kind: 'quiet' as const, from: '09:00', to: '12:00', days: [1, 2, 3, 4, 5] };
		expect(sameSlot(weekdays, { kind: 'quiet', from: '08:00', to: '11:00', days: [1, 2, 3, 4, 5] })).toBe(true);
		expect(sameSlot(weekdays, { kind: 'quiet', from: '09:00', to: '12:00' })).toBe(false);
		expect(sameSlot({ kind: 'off', what: 'all', days: [6] }, { kind: 'off', what: 'all', days: [0] })).toBe(false);
		expect(sameSlot({ kind: 'off', what: 'all', days: [6] }, { kind: 'off', what: 'plan_nudge', days: [6] })).toBe(false);
		const rules = [item('a', weekdays), item('b', { kind: 'quiet', from: '22:00', to: '08:00' })];
		const next = upsertReminderRule(rules, item('c', { kind: 'quiet', from: '13:00', to: '14:00', days: [6] }));
		expect(next?.replaced).toBeNull();
		expect(next?.rules.map(r => r.ruleId)).toEqual(['a', 'b', 'c']);
		expect(normalizeReminderRules([...rules, item('d', { kind: 'off', what: 'all', days: [6] }), item('e', { kind: 'off', what: 'all' })]).map(r => r.ruleId)).toEqual(['a', 'b', 'd', 'e']);
	});

	test('by and evidence: old rules count as the learner\'s; Momo\'s carry evidence (at most 120 characters)', () => {
		const old = { ruleId: 'o', rule: { kind: 'cap', perDay: 2 }, quote: '一天两次就够了', at: '2026-11-19T00:00:00.000Z' };
		expect(normalizeReminderRules([old])[0]).toMatchObject({ by: 'learner', evidence: null });
		const momo = { ...old, ruleId: 'm', quote: '', by: 'momo', evidence: `  11-07、11-14\n两个周六都没回 ${'x'.repeat(200)}` };
		const got = normalizeReminderRules([momo])[0];
		expect(got.by).toBe('momo');
		expect(got.evidence?.startsWith('11-07、11-14 两个周六都没回')).toBe(true);
		expect(got.evidence).toHaveLength(120);
		expect(normalizeReminderRules([{ ...old, by: 'someone', evidence: 7 }])[0]).toMatchObject({ by: 'learner', evidence: null });
	});

	test('a day rule only on its days; quiet across midnight counts by the day it starts', () => {
		const sat = item('sat', { kind: 'off', what: 'all', days: [6] });
		expect(reminderRuleStopping([sat], 'checkin', { minute: 600, sentToday: 0, weekday: 6 })?.ruleId).toBe('sat');
		expect(reminderRuleStopping([sat], 'checkin', { minute: 600, sentToday: 0, weekday: 0 })).toBeNull();
		const work = item('w', { kind: 'quiet', from: '09:00', to: '12:00', days: [1, 2, 3, 4, 5] });
		expect(reminderRuleStopping([work], 'overdue', { minute: 600, sentToday: 0, weekday: 3 })?.ruleId).toBe('w');
		expect(reminderRuleStopping([work], 'overdue', { minute: 600, sentToday: 0, weekday: 6 })).toBeNull();
		// Friday night 23:00 to 07:00: Saturday 03:00 is still in it, Friday 03:00 (Thursday night) is not
		const friNight = item('fn', { kind: 'quiet', from: '23:00', to: '07:00', days: [5] });
		expect(reminderRuleStopping([friNight], 'checkin', { minute: 23 * 60 + 30, sentToday: 0, weekday: 5 })?.ruleId).toBe('fn');
		expect(reminderRuleStopping([friNight], 'checkin', { minute: 3 * 60, sentToday: 0, weekday: 6 })?.ruleId).toBe('fn');
		expect(reminderRuleStopping([friNight], 'checkin', { minute: 3 * 60, sentToday: 0, weekday: 5 })).toBeNull();
		// Sunday night counts for Monday morning (0 = Sunday wraps to 6 = Saturday the other way)
		const sunNight = item('sn', { kind: 'quiet', from: '22:00', to: '08:00', days: [0] });
		expect(reminderRuleStopping([sunNight], 'checkin', { minute: 7 * 60, sentToday: 0, weekday: 1 })?.ruleId).toBe('sn');
		expect(reminderRuleStopping([sunNight], 'checkin', { minute: 7 * 60, sentToday: 0, weekday: 0 })).toBeNull();
		expect(weekdayIn('Asia/Shanghai', new Date('2026-11-21T17:00:00Z'))).toBe(0);
		expect(weekdayIn('America/Los_Angeles', new Date('2026-11-21T17:00:00Z'))).toBe(6);
	});

	test('the summary names the weekdays', () => {
		expect(reminderRuleSummary({ kind: 'quiet', from: '09:00', to: '12:00', days: [1, 2, 3, 4, 5] }, 'zh')).toBe('周一到周五 09:00–12:00 不主动找你');
		expect(reminderRuleSummary({ kind: 'quiet', from: '09:00', to: '12:00', days: [1, 2, 3, 4, 5] }, 'en')).toBe('No messages from 09:00 to 12:00 on Mon–Fri');
		expect(reminderRuleSummary({ kind: 'off', what: 'all', days: [6] }, 'zh')).toBe('周六不主动找你');
		expect(reminderRuleSummary({ kind: 'off', what: 'all', days: [6] }, 'en')).toBe('No messages from me on Sat');
		expect(reminderRuleSummary({ kind: 'off', what: 'plan_nudge', days: [6, 0] }, 'zh')).toBe('周六、周日不发计划提醒');
		expect(reminderRuleSummary({ kind: 'off', what: 'evening_review', days: [1, 3] }, 'en')).toBe('No evening reviews on Mon, Wed');
		expect(reminderRuleSummary({ kind: 'quiet', from: '22:00', to: '08:00', days: [0, 1, 2, 3, 4] }, 'zh')).toBe('周日到周四 22:00–次日 08:00 不主动找你');
		expect(reminderRuleSummary({ kind: 'quiet', from: '22:00', to: '08:00', days: [5, 6] }, 'en')).toBe('No messages from 22:00 to 08:00 (next day) on Fri, Sat');
	});

	test('a Momo rule the learner removed: Momo cannot add that slot again; the learner can', () => {
		const sat = { kind: 'off' as const, what: 'all' as const, days: [6] };
		const refused = normalizeRefusedSlots([{ rule: sat, at: '2026-11-21T00:00:00.000Z' }, { rule: { kind: 'nope' } }, 'x']);
		expect(refused).toEqual([{ rule: sat, at: '2026-11-21T00:00:00.000Z' }]);
		expect(refusedFor(refused, sat, 'momo')).toBe(true);
		expect(refusedFor(refused, sat, 'learner')).toBe(false);
		expect(refusedFor(refused, { kind: 'off', what: 'all', days: [0] }, 'momo')).toBe(false);
		expect(normalizeRefusedSlots('junk')).toEqual([]);
		const whats = ['plan_nudge', 'evening_review', 'weekly_review', 'all'];
		// one per slot (the newest wins), at most 20
		const many = Array.from({ length: 40 }, (_, i) => ({ rule: { kind: 'off', what: whats[i % 4], days: [i % 7] }, at: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString() }));
		expect(normalizeRefusedSlots(many)).toHaveLength(20);
		expect(normalizeRefusedSlots([{ rule: sat, at: '2026-11-20T00:00:00.000Z' }, { rule: sat, at: '2026-11-21T00:00:00.000Z' }])).toEqual([{ rule: sat, at: '2026-11-21T00:00:00.000Z' }]);
	});

	test('the one line the learner sees, in their language', () => {
		expect(reminderRuleSummary({ kind: 'quiet', from: '22:00', to: '08:00' }, 'zh')).toBe('每天 22:00–次日 08:00 不主动找你');
		expect(reminderRuleSummary({ kind: 'quiet', from: '12:00', to: '13:30' }, 'zh')).toBe('每天 12:00–13:30 不主动找你');
		expect(reminderRuleSummary({ kind: 'quiet', from: '22:00', to: '08:00' }, 'en')).toBe('No messages from 22:00 to 08:00 (next day)');
		expect(reminderRuleSummary({ kind: 'off', what: 'plan_nudge' }, 'zh')).toBe('不再发计划提醒');
		expect(reminderRuleSummary({ kind: 'cap', perDay: 0 }, 'zh')).toBe(reminderRuleSummary({ kind: 'off', what: 'all' }, 'zh'));
		expect(reminderRuleSummary({ kind: 'cap', perDay: 1 }, 'en')).toBe('At most 1 message a day from me');
		expect(reminderRuleSummary({ kind: 'cap', perDay: 3 }, 'zh')).toBe('每天最多主动找你 3 次');
	});
});

describe('学习档案：Momo 主动找过学员几次、学员怎么回的', () => {
	const t = (iso: string) => Date.parse(iso);
	const line = (kind: string, iso: string) => JSON.stringify({ kind, at: t(iso), tutorId: 'momo' });
	const from = new Date('2026-11-20T00:00:00Z');
	const to = new Date('2026-11-21T00:00:00Z');

	test('nudges in the day, oldest first, with the reply within a day and whether they muted her', () => {
		const log = [
			line('overdue', '2026-11-20T12:00:00Z'),
			line('checkin', '2026-11-20T02:00:00Z'),
			line('weekPlanned', '2026-11-19T23:59:00Z'),
			line('somethingElse', '2026-11-20T03:00:00Z'),
			'{broken',
		];
		const out = nudgeRecords(log, from, to, [t('2026-11-20T02:30:00Z'), t('2026-11-22T00:00:00Z')], null, [t('2026-11-20T13:00:00Z')]);
		expect(out).toEqual([
			{ kind: 'checkin', at: '2026-11-20T02:00:00.000Z', replied: true, replyAfterMin: 30, muted: false },
			{ kind: 'overdue', at: '2026-11-20T12:00:00.000Z', replied: false, replyAfterMin: null, muted: true },
		]);
	});

	test('switching her messages off within a day counts as muted', () => {
		const out = nudgeRecords([line('evening_review', '2026-11-20T12:00:00Z')], from, to, [], t('2026-11-20T12:05:00Z'), []);
		expect(out[0].muted).toBe(true);
		expect(nudgeRecords([line('evening_review', '2026-11-20T12:00:00Z')], from, to, [], t('2026-11-22T12:05:00Z'), [])[0].muted).toBe(false);
	});
});
