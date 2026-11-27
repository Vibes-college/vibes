/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 学习档案 D（AI tutor 2026-11-20 转创始人「可以开工」）：学员在聊天里说「晚上十点以后别找我」「别再提醒计划了」
// 「一天最多一次」，Momo 记成一条提醒规则（pilot-tool setReminderRule）。社区每次要主动找学员前都先过这些规则。
// - 三种：quiet（这段时间不找，学员自己的时区，可以跨午夜）、off（某一类不发，或者全都不发）、cap（每天最多几次）。
// - 同一种只留一条，新的顶掉旧的；off 按 what 分开算（关计划提醒和关晚间小结是两条）。最多 10 条。
// - 存在学员自己的 registry（scope lojo/tutor，key reminderRules），学员能改自己的 registry，所以读的时候再过一遍。
// - 管理员手动 force 的（plan-poke）不看规则。
// 学习档案第③步（创始人 2026-11-21 00:54 PT「可以的，去做吧」，格式见 prototypes/mia-mastra/contracts/archive.md）：
// - quiet 和 off 可以带 days（0=周日 … 6=周六，学员时区；跨午夜的按开始那天算），不带就是每天；days 不同的两条不互相顶掉。
// - 每条记下是谁定的（by：learner 学员说的 / momo Momo 看出来的，旧的当 learner），Momo 的带 evidence（凭什么）。
// - 学员在档案里删掉的 Momo 的规矩记进 reminderRulesRefused，同一个位置 Momo 不能再加；学员自己说的照常能加。

import type { UiLang } from '@/misc/lojo-ui-lang.js';

export const REMINDER_KEY = 'reminderRules';
export const REFUSED_KEY = 'reminderRulesRefused';
export const MAX_REMINDER_RULES = 10;
export const MAX_REFUSED_SLOTS = 20;
export const EVIDENCE_MAX = 120;
export const OFF_WHATS = ['plan_nudge', 'evening_review', 'weekly_review', 'all'] as const;
export type OffWhat = typeof OFF_WHATS[number];

// days: the weekdays it holds on (0 = Sunday … 6 = Saturday, sorted, never all seven); left out = every day.
export type ReminderRule =
	| { kind: 'quiet'; from: string; to: string; days?: number[] }
	| { kind: 'off'; what: OffWhat; days?: number[] }
	| { kind: 'cap'; perDay: number };
export type RuleBy = 'learner' | 'momo';
export type StoredReminderRule = { ruleId: string; rule: ReminderRule; quote: string; at: string; by: RuleBy; evidence: string | null };
// A slot the learner took a Momo rule out of (the rule as it was, and when).
export type RefusedSlot = { rule: ReminderRule; at: string };

// What the community writes first: the daily check-in, the plan's messages (LojoPlanService.hourly) and the reviews.
export type NudgeKind = 'checkin' | 'weekPlanned' | 'overdue' | 'replanOffer' | 'evening_review' | 'weekly_review';
const OFF_GROUP: Record<NudgeKind, OffWhat | null> = {
	checkin: null, weekPlanned: 'plan_nudge', overdue: 'plan_nudge', replanOffer: 'plan_nudge', evening_review: 'evening_review', weekly_review: 'weekly_review',
};

// Every message she wrote first (kind, time, which tutor), newest first, in redis, for studyDay's nudges
// (core/LojoStudyDayService.ts). Kept 60 days, at most 60 of them; only from 学习档案 on (2026-11-20).
export const nudgesKey = (learnerId: string) => `lojoTutor:nudges:${learnerId}`;
export const NUDGES_MAX = 60;
export const NUDGES_TTL_SECONDS = 60 * 24 * 60 * 60;
export type NudgeRecord = { kind: NudgeKind; at: string; replied: boolean; replyAfterMin: number | null; muted: boolean };

// A reply or a mute this long after a nudge still counts as its answer.
export const NUDGE_ANSWER_MS = 24 * 60 * 60 * 1000;

// Each nudge between from and to with what came after it, before her next nudge and within a day: replied = the
// learner wrote to her (and how many minutes after), muted = they switched her messages off (offAt) or set a reminder
// rule (ruleTimes). An answer belongs to the latest nudge before it.
export function nudgeRecords(log: string[], from: Date, to: Date, replies: number[], offAt: number | null, ruleTimes: number[]): NudgeRecord[] {
	const list: { kind: NudgeKind; at: number }[] = [];
	for (const line of log) {
		try {
			const x = JSON.parse(line);
			if (typeof x?.at === 'number' && typeof x.kind === 'string' && x.kind in OFF_GROUP) list.push({ kind: x.kind, at: x.at });
		} catch { /* a broken line is skipped */ }
	}
	list.sort((a, b) => a.at - b.at);
	const sorted = [...replies].sort((a, b) => a - b);
	const out: NudgeRecord[] = [];
	list.forEach((n, i) => {
		if (n.at < from.getTime() || n.at >= to.getTime()) return;
		const end = Math.min(n.at + NUDGE_ANSWER_MS, list[i + 1]?.at ?? Infinity);
		const within = (t: number) => t >= n.at && t < end;
		const reply = sorted.find(t => t >= n.at);
		const replied = reply != null && within(reply);
		out.push({
			kind: n.kind,
			at: new Date(n.at).toISOString(),
			replied,
			replyAfterMin: replied ? Math.round((reply - n.at) / 60_000) : null,
			muted: (offAt != null && within(offAt)) || ruleTimes.some(within),
		});
	});
	return out;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// days as sent: undefined = every day (also null or all seven); 'bad' = not a list of weekdays.
function normalizeDays(raw: unknown): number[] | undefined | 'bad' {
	if (raw == null) return undefined;
	if (!Array.isArray(raw) || raw.length === 0) return 'bad';
	if (!raw.every(d => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)) return 'bad';
	const days = [...new Set(raw as number[])].sort((a, b) => a - b);
	return days.length === 7 ? undefined : days;
}

// One rule as Momo sends it (or as it was stored); null when it is not a rule we know.
export function normalizeReminderRule(raw: unknown): ReminderRule | null {
	if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const r = raw as Record<string, unknown>;
	if (r.kind === 'quiet' || r.kind === 'off') {
		const days = normalizeDays(r.days);
		if (days === 'bad') return null;
		const on = days == null ? {} : { days };
		if (r.kind === 'quiet') {
			if (typeof r.from !== 'string' || typeof r.to !== 'string' || !HHMM.test(r.from) || !HHMM.test(r.to) || r.from === r.to) return null;
			return { kind: 'quiet', from: r.from, to: r.to, ...on };
		}
		return typeof r.what === 'string' && (OFF_WHATS as readonly string[]).includes(r.what) ? { kind: 'off', what: r.what as OffWhat, ...on } : null;
	}
	if (r.kind === 'cap') {
		return typeof r.perDay === 'number' && Number.isInteger(r.perDay) && r.perDay >= 0 && r.perDay <= 5 ? { kind: 'cap', perDay: r.perDay } : null;
	}
	return null;
}

// The stored list, cleaned: unknown rules dropped, one per slot (the newest wins), at most MAX_REMINDER_RULES.
export function normalizeReminderRules(raw: unknown): StoredReminderRule[] {
	if (!Array.isArray(raw)) return [];
	const out: StoredReminderRule[] = [];
	for (const x of raw) {
		if (x == null || typeof x !== 'object') continue;
		const o = x as Record<string, unknown>;
		const rule = normalizeReminderRule(o.rule);
		if (rule == null || typeof o.ruleId !== 'string' || o.ruleId === '' || o.ruleId.length > 32) continue;
		const at = typeof o.at === 'string' && !Number.isNaN(Date.parse(o.at)) ? new Date(o.at).toISOString() : new Date(0).toISOString();
		const quote = typeof o.quote === 'string' ? oneLine(o.quote, 200) : '';
		const by: RuleBy = o.by === 'momo' ? 'momo' : 'learner';
		const evidence = by === 'momo' && typeof o.evidence === 'string' && oneLine(o.evidence, EVIDENCE_MAX) !== '' ? oneLine(o.evidence, EVIDENCE_MAX) : null;
		const item = { ruleId: o.ruleId, rule, quote, at, by, evidence };
		const same = out.findIndex(y => sameSlot(y.rule, rule));
		if (same >= 0) {
			if (out[same].at <= at) out[same] = item;
		} else {
			out.push(item);
		}
	}
	return out.slice(-MAX_REMINDER_RULES);
}

export const oneLine = (text: string, max: number) => text.replace(/\s+/g, ' ').trim().slice(0, max);

const daysKey = (r: ReminderRule) => r.kind === 'cap' || r.days == null ? '' : r.days.join(',');

// Rules of the same kind on the same days replace each other; off rules only when they turn off the same thing.
export function sameSlot(a: ReminderRule, b: ReminderRule): boolean {
	if (a.kind !== b.kind || daysKey(a) !== daysKey(b)) return false;
	return a.kind !== 'off' || a.what === (b as { what: OffWhat }).what;
}

// The slots the learner took Momo's rules out of, cleaned: one per slot (the newest), at most MAX_REFUSED_SLOTS.
export function normalizeRefusedSlots(raw: unknown): RefusedSlot[] {
	if (!Array.isArray(raw)) return [];
	const out: RefusedSlot[] = [];
	for (const x of raw) {
		if (x == null || typeof x !== 'object') continue;
		const o = x as Record<string, unknown>;
		const rule = normalizeReminderRule(o.rule);
		if (rule == null) continue;
		const at = typeof o.at === 'string' && !Number.isNaN(Date.parse(o.at)) ? new Date(o.at).toISOString() : new Date(0).toISOString();
		const same = out.findIndex(y => sameSlot(y.rule, rule));
		if (same >= 0) {
			if (out[same].at <= at) out[same] = { rule, at };
		} else {
			out.push({ rule, at });
		}
	}
	return out.sort((a, b) => a.at.localeCompare(b.at)).slice(-MAX_REFUSED_SLOTS);
}

// Momo may not put back a slot the learner took her rule out of; the learner's own rules always go in.
export function refusedFor(refused: RefusedSlot[], rule: ReminderRule, by: RuleBy): boolean {
	return by === 'momo' && refused.some(r => sameSlot(r.rule, rule));
}

// Adds a rule; one in the same slot goes. null when the list is full (only possible with a hand-edited registry).
export function upsertReminderRule(rules: StoredReminderRule[], item: StoredReminderRule): { rules: StoredReminderRule[]; replaced: string | null } | null {
	const old = rules.find(r => sameSlot(r.rule, item.rule)) ?? null;
	const rest = rules.filter(r => r !== old);
	if (rest.length >= MAX_REMINDER_RULES) return null;
	return { rules: [...rest, item], replaced: old?.ruleId ?? null };
}

// The minute of the day (0–1439) at `at` in the time zone.
export function minuteOfDayIn(tz: string, at: Date = new Date()): number {
	const p: Record<string, string> = {};
	for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).formatToParts(at)) p[x.type] = x.value;
	return Number(p.hour) * 60 + Number(p.minute);
}

// The weekday (0 = Sunday … 6 = Saturday) at `at` in the time zone.
export function weekdayIn(tz: string, at: Date = new Date()): number {
	const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(at);
	return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(name);
}

export function inQuiet(rule: { from: string; to: string }, minute: number): boolean {
	const from = minutesOf(rule.from);
	const to = minutesOf(rule.to);
	return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

// A quiet window on given days: one across midnight belongs to the day it starts, so its morning part is checked
// against yesterday.
function quietNow(rule: { from: string; to: string; days?: number[] }, minute: number, weekday: number): boolean {
	if (!inQuiet(rule, minute)) return false;
	if (rule.days == null) return true;
	const morningOfNight = minutesOf(rule.from) > minutesOf(rule.to) && minute < minutesOf(rule.to);
	return rule.days.includes(morningOfNight ? (weekday + 6) % 7 : weekday);
}

// The first rule that stops a message of this kind now (off, then quiet, then cap), or null when none does.
// minute and weekday: the learner's, in their time zone; sentToday: what she already wrote first today, in their day.
export function reminderRuleStopping(rules: StoredReminderRule[], kind: NudgeKind, now: { minute: number; sentToday: number; weekday: number }): StoredReminderRule | null {
	const group = OFF_GROUP[kind];
	return rules.find(r => r.rule.kind === 'off' && (r.rule.what === 'all' || r.rule.what === group) && (r.rule.days == null || r.rule.days.includes(now.weekday)))
		?? rules.find(r => r.rule.kind === 'quiet' && quietNow(r.rule, now.minute, now.weekday))
		?? rules.find(r => r.rule.kind === 'cap' && now.sentToday >= r.rule.perDay)
		?? null;
}

const OFF_TEXT: Record<UiLang, Record<OffWhat, string>> = {
	zh: { plan_nudge: '不再发计划提醒', evening_review: '不再发晚间小结', weekly_review: '不再发周末回顾', all: '不再主动找你（你找我照常回）' },
	en: { plan_nudge: 'No more plan reminders', evening_review: 'No more evening reviews', weekly_review: 'No more weekly reviews', all: 'No messages from me unless you write first' },
};

const OFF_DAYS_TEXT: Record<UiLang, Record<OffWhat, (d: string) => string>> = {
	zh: { plan_nudge: d => `${d}不发计划提醒`, evening_review: d => `${d}不发晚间小结`, weekly_review: d => `${d}不发周末回顾`, all: d => `${d}不主动找你` },
	en: { plan_nudge: d => `No plan reminders on ${d}`, evening_review: d => `No evening reviews on ${d}`, weekly_review: d => `No weekly reviews on ${d}`, all: d => `No messages from me on ${d}` },
};
const DAY_NAMES: Record<UiLang, string[]> = {
	zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
	en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

// The weekdays in words, Monday first unless Sunday starts a run (周日到周四): three or more in a row as a range
// (周一到周五, Mon–Fri), the rest one by one.
export function daysText(days: number[], lang: UiLang): string {
	const names = DAY_NAMES[lang];
	const on = new Set(days);
	// start the week after a day that is off, so a run is never cut in two (Sunday to Thursday stays one)
	const start = [1, 2, 3, 4, 5, 6, 0].find(d => !on.has((d + 6) % 7)) ?? 1;
	const order = Array.from({ length: 7 }, (_, i) => (start + i) % 7).filter(d => on.has(d));
	const runs: number[][] = [];
	for (const d of order) {
		const last = runs.at(-1);
		if (last != null && (last.at(-1)! + 1) % 7 === d) last.push(d);
		else runs.push([d]);
	}
	const parts = runs.flatMap(r => r.length >= 3 ? [lang === 'en' ? `${names[r[0]]}–${names[r.at(-1)!]}` : `${names[r[0]]}到${names[r.at(-1)!]}`] : r.map(d => names[d]));
	return parts.join(lang === 'en' ? ', ' : '、');
}

// One line for the learner (Momo repeats it; the 档案 tab shows it), in their interface language.
export function reminderRuleSummary(rule: ReminderRule, lang: UiLang): string {
	if (rule.kind === 'off') return rule.days == null ? OFF_TEXT[lang][rule.what] : OFF_DAYS_TEXT[lang][rule.what](daysText(rule.days, lang));
	if (rule.kind === 'quiet') {
		const night = rule.from > rule.to;
		if (lang === 'en') return `No messages from ${rule.from} to ${rule.to}${night ? ' (next day)' : ''}${rule.days == null ? '' : ` on ${daysText(rule.days, lang)}`}`;
		return `${rule.days == null ? '每天' : daysText(rule.days, lang)} ${rule.from}–${night ? '次日 ' : ''}${rule.to} 不主动找你`;
	}
	if (rule.perDay === 0) return OFF_TEXT[lang].all;
	return lang === 'en' ? `At most ${rule.perDay} message${rule.perDay === 1 ? '' : 's'} a day from me` : `每天最多主动找你 ${rule.perDay} 次`;
}
