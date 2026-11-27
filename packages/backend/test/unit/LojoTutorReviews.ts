/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { emptyReviewReply, reviewDecision, reviewKey, reviewKindAt } from '@/misc/lojo-tutor-reviews.js';
import type { StoredReminderRule } from '@/misc/lojo-tutor-reminders.js';

const SH = 'Asia/Shanghai';
// Shanghai is UTC+8: 2026-11-20 is a Friday, 2026-11-22 a Sunday
const at = (local: string) => new Date(`${local}+08:00`);
const rule = (r: StoredReminderRule['rule']): StoredReminderRule => ({ ruleId: 'r1', rule: r, quote: 'q', at: '2026-11-20T00:00:00.000Z', by: 'learner', evidence: null });
const base = { tz: SH, muted: false, proactiveTimes: [] as number[], perDay: 5, rules: [] as StoredReminderRule[], hasSomething: true };

describe('学习档案 C：晚上复盘、周末回顾', () => {
	test('the evening review is 20:00–21:00, the weekly review Sunday 19:00–20:00, in the learner\'s time zone', () => {
		expect(reviewKindAt(SH, at('2026-11-20T19:59:00'))).toBe(null);
		expect(reviewKindAt(SH, at('2026-11-20T20:00:00'))).toBe('evening_review');
		expect(reviewKindAt(SH, at('2026-11-20T20:59:00'))).toBe('evening_review');
		expect(reviewKindAt(SH, at('2026-11-20T21:00:00'))).toBe(null);
		expect(reviewKindAt(SH, at('2026-11-20T19:30:00'))).toBe(null);
		expect(reviewKindAt(SH, at('2026-11-22T19:00:00'))).toBe('weekly_review');
		expect(reviewKindAt(SH, at('2026-11-22T20:10:00'))).toBe('evening_review');
		// 20:30 in Shanghai is 04:30 in Los Angeles
		expect(reviewKindAt('America/Los_Angeles', at('2026-11-20T20:30:00'))).toBe(null);
		expect(reviewKindAt('America/Los_Angeles', new Date('2026-11-21T04:30:00Z'))).toBe('evening_review');
	});

	test('once a day for the evening, once a week (from Monday) for the weekly one', () => {
		expect(reviewKey('evening_review', 'u1', SH, at('2026-11-20T20:10:00'))).toBe('lojoTutor:review:evening_review:u1:2026-11-20');
		expect(reviewKey('weekly_review', 'u1', SH, at('2026-11-22T19:10:00'))).toBe('lojoTutor:review:weekly_review:u1:2026-11-16');
	});

	test('sent when the day has something and nothing stops it', () => {
		expect(reviewDecision({ ...base, kind: 'evening_review', now: at('2026-11-20T20:10:00') })).toEqual({ ok: true, reason: 'ok' });
		expect(reviewDecision({ ...base, kind: 'evening_review', now: at('2026-11-20T20:10:00'), hasSomething: false }).reason).toBe('nothing to review');
		expect(reviewDecision({ ...base, kind: 'evening_review', now: at('2026-11-20T20:10:00'), muted: true }).reason).toBe('muted');
	});

	test('counts in the 5 a day with the other first messages', () => {
		const four = [10, 11, 12, 13].map(h => at(`2026-11-20T${h}:00:00`).getTime());
		const yesterday = at('2026-11-19T22:00:00').getTime();
		const now = at('2026-11-20T20:10:00');
		expect(reviewDecision({ ...base, kind: 'evening_review', now, proactiveTimes: [yesterday, ...four] }).ok).toBe(true);
		expect(reviewDecision({ ...base, kind: 'evening_review', now, proactiveTimes: [...four, at('2026-11-20T15:00:00').getTime()] }).reason).toBe('daily limit');
		expect(reviewDecision({ ...base, kind: 'evening_review', now, perDay: 2, proactiveTimes: four.slice(0, 2) }).reason).toBe('daily limit');
	});

	test('the learner\'s reminder rules stop it', () => {
		const now = at('2026-11-20T20:10:00');
		const sunday = at('2026-11-22T19:10:00');
		const stopped = (r: StoredReminderRule['rule'], kind: 'evening_review' | 'weekly_review' = 'evening_review', when = now) => reviewDecision({ ...base, kind, now: when, rules: [rule(r)] }).reason;
		expect(stopped({ kind: 'off', what: 'evening_review' })).toBe('rule');
		expect(stopped({ kind: 'off', what: 'all' })).toBe('rule');
		expect(stopped({ kind: 'off', what: 'weekly_review' })).toBe('ok');
		expect(stopped({ kind: 'off', what: 'weekly_review' }, 'weekly_review', sunday)).toBe('rule');
		expect(stopped({ kind: 'off', what: 'evening_review', days: [6] })).toBe('ok');
		expect(stopped({ kind: 'off', what: 'evening_review', days: [5] })).toBe('rule');
		expect(stopped({ kind: 'off', what: 'all', days: [0] }, 'weekly_review', sunday)).toBe('rule');
		expect(stopped({ kind: 'quiet', from: '20:00', to: '20:30' })).toBe('rule');
		expect(stopped({ kind: 'quiet', from: '20:00', to: '20:30' }, 'evening_review', at('2026-11-20T20:40:00'))).toBe('ok');
		expect(stopped({ kind: 'quiet', from: '19:00', to: '23:00', days: [1, 2, 3, 4, 5] })).toBe('rule');
		expect(stopped({ kind: 'quiet', from: '19:00', to: '23:00', days: [1, 2, 3, 4, 5] }, 'weekly_review', sunday)).toBe('ok');
		const two = [10, 11].map(h => at(`2026-11-20T${h}:00:00`).getTime());
		expect(reviewDecision({ ...base, kind: 'evening_review', now, proactiveTimes: two, rules: [rule({ kind: 'cap', perDay: 2 })] }).reason).toBe('rule');
	});

	test('an empty answer from Momo means she has nothing to send', () => {
		expect(emptyReviewReply([])).toBe(true);
		expect(emptyReviewReply({ messages: [] })).toBe(true);
		expect(emptyReviewReply({ messages: [' ', ''] })).toBe(true);
		expect(emptyReviewReply({ messages: ['今天听写 8/10，挺稳。'] })).toBe(false);
		expect(emptyReviewReply({ message: 'hi' })).toBe(false);
		expect(emptyReviewReply(null)).toBe(false);
	});
});
