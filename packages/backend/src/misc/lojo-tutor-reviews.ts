/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 学习档案 C（创始人 2026-11-21 00:54 PT「可以的，去做吧」，contracts/archive.md）: Momo's evening review and weekly
// review. The community decides when (the learner's time zone) and whether (the day's limit of first messages, the
// learner's reminder rules); Momo writes it through /event and may answer [] for nothing to say. The rest is in
// core/LojoTutorService.ts (reviewTick). Only what needs no database is here.

import { mondayOf, todayIn } from '@/misc/lojo-plan.js';
import { proactiveSentToday } from '@/misc/lojo-tutor.js';
import { minuteOfDayIn, reminderRuleStopping, weekdayIn } from '@/misc/lojo-tutor-reminders.js';
import type { StoredReminderRule } from '@/misc/lojo-tutor-reminders.js';

export type ReviewKind = 'evening_review' | 'weekly_review';

// Evening review 20:00–21:00 every day; weekly review Sunday 19:00–20:00. Both in the learner's time zone.
export function reviewKindAt(tz: string, now: Date): ReviewKind | null {
	const hour = Math.floor(minuteOfDayIn(tz, now) / 60);
	if (hour === 20) return 'evening_review';
	if (hour === 19 && weekdayIn(tz, now) === 0) return 'weekly_review';
	return null;
}

// Set once sent (or Momo had nothing to say), so the next 15-minute round in the same hour leaves it: per learner per
// day for the evening one, per week (its Monday) for the weekly one.
export const REVIEW_KEY_SECONDS = 8 * 24 * 60 * 60;
export function reviewKey(kind: ReviewKind, learnerId: string, tz: string, now: Date): string {
	const today = todayIn(tz, now);
	return `lojoTutor:review:${kind}:${learnerId}:${kind === 'weekly_review' ? mondayOf(today) : today}`;
}

// hasSomething: the evening one needs a day with study or task-page tasks; the weekly one a week with either.
export function reviewDecision(p: {
	kind: ReviewKind; now: Date; tz: string; muted: boolean; proactiveTimes: number[]; perDay: number; rules: StoredReminderRule[]; hasSomething: boolean;
}): { ok: boolean; reason: string } {
	if (p.muted) return { ok: false, reason: 'muted' };
	const sentToday = proactiveSentToday(p.proactiveTimes, p.now, p.tz);
	if (sentToday >= p.perDay) return { ok: false, reason: 'daily limit' };
	if (reminderRuleStopping(p.rules, p.kind, { minute: minuteOfDayIn(p.tz, p.now), sentToday, weekday: weekdayIn(p.tz, p.now) }) != null) return { ok: false, reason: 'rule' };
	if (!p.hasSomething) return { ok: false, reason: 'nothing to review' };
	return { ok: true, reason: 'ok' };
}

// Momo's answer [] (or no messages with words in them): send nothing. Anything else goes through normalizeTutorReply.
export function emptyReviewReply(raw: unknown): boolean {
	if (Array.isArray(raw)) return raw.length === 0;
	if (raw == null || typeof raw !== 'object') return false;
	const r = raw as Record<string, unknown>;
	return Array.isArray(r.messages) && r.messages.every(m => typeof m !== 'string' || m.trim() === '');
}
