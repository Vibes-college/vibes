/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 学习档案 A（AI tutor 2026-11-20 转创始人「可以开工」）：Momo 夜里整理档案时问社区「这天谁学了」（studiedOn）和
// 「这个人这天学了什么」（studyDay）。这里只放不碰数据库的计算，查表在 core/LojoStudyDayService.ts。

import { addDays, checkinsOn } from '@/misc/lojo-plan.js';
import type { CheckinRow, TaskRow } from '@/misc/lojo-plan.js';

export const STUDY_DAY_MAX_BYTES = 8 * 1024;
export const STUDIED_ON_PAGE = 500;
export const STUDY_DAY_LIMITS = { mistakes: 20, wordsAdded: 30, apps: 40 } as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function isDay(d: unknown): d is string {
	return typeof d === 'string' && DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
}

// Every instant that is on day d in some time zone (UTC−12 to UTC+14), to narrow the tables before each learner's own
// time zone decides.
export function anyZoneWindow(d: string): { lo: Date; hi: Date } {
	return { lo: new Date(Date.parse(`${d}T00:00:00Z`) - 14 * 3600_000), hi: new Date(Date.parse(`${addDays(d, 1)}T00:00:00Z`) + 12 * 3600_000) };
}

type PlanTask = { id: string; title: string; skill: string | null; minutes: number };
const brief = (t: Pick<TaskRow, 'id' | 'title' | 'skill' | 'minutes'>): PlanTask => ({ id: t.id, title: t.title, skill: t.skill ?? null, minutes: t.minutes });
const open = (t: TaskRow) => t.status === 'todo' || t.status === 'doing';

// The plan on day d (the learner's day [from, to)): what was ticked that day (done), and what was first planned for
// that day (origDate) and not done by its end (missed). Not by the current date: unfinished tasks move on to today
// whenever the plan is loaded (rollover), so that date depends on when you ask. A task carried over from an earlier day
// counts on its own first day only; one moved by hand also counts on its first day (approximate).
// Today has not ended, so it misses nothing yet: what is still open goes to todo instead (学习档案 C, 2026-11-21), with
// tasks from earlier days that the task page will carry to today. Days after today have neither.
export function planDay(tasks: TaskRow[], checkins: CheckinRow[], d: string, restDay: number, from: Date, to: Date, today: string): { done: PlanTask[]; missed: PlanTask[]; todo: PlanTask[] } {
	const inDay = (t: Date | null) => t != null && t >= from && t < to;
	const byId = new Map(tasks.map(t => [t.id, t]));
	const done: PlanTask[] = [];
	for (const t of tasks) if (t.kind === 'task' && t.status === 'done' && inDay(t.doneAt)) done.push(brief(t));
	for (const c of checkins) {
		const t = byId.get(c.taskId);
		if (t != null && c.date === d && inDay(c.doneAt)) done.push(brief(t));
	}
	if (d > today) return { done, missed: [], todo: [] };
	const checkedBy = (t: TaskRow, end: Date | null) => checkins.some(c => c.taskId === t.id && c.date === d && c.doneAt != null && (end == null || c.doneAt < end));
	if (d === today) {
		const todo = tasks.filter(t => t.kind === 'task' && open(t) && t.date <= d).map(brief);
		for (const t of checkinsOn(tasks, d, restDay)) if (!checkedBy(t, null)) todo.push(brief(t));
		return { done, missed: [], todo };
	}
	const notDoneBy = (t: TaskRow) => open(t) || (t.status === 'done' && (t.doneAt == null || t.doneAt >= to));
	const missed: PlanTask[] = [];
	for (const t of tasks) {
		if (t.kind !== 'task' || t.status === 'removed') continue;
		if (t.origDate === d && notDoneBy(t)) missed.push(brief(t));
	}
	for (const t of checkinsOn(tasks, d, restDay)) if (!checkedBy(t, to)) missed.push(brief(t));
	return { done, missed, todo: [] };
}

// One line per finished set in a mini app (lojo_app_activity): what, right/total, the note.
export function appLine(r: { what: string; right: number | null; total: number | null; note: string }): string {
	const score = r.right != null && r.total != null ? ` ${r.right}/${r.total}` : '';
	return `${r.what}${score}${r.note ? `；${r.note}` : ''}`.replace(/\s+/g, ' ').slice(0, 160);
}

// Keeps the answer under STUDY_DAY_MAX_BYTES: the apps go first (the latest kept), then the mistakes; cut says how many
// went (only when some did).
export function fitStudyDay<T extends { apps: unknown[]; mistakes: unknown[]; cut?: { apps: number; mistakes: number } }>(day: T, max = STUDY_DAY_MAX_BYTES): T {
	const size = (x: unknown) => Buffer.byteLength(JSON.stringify(x));
	if (size(day) <= max) return day;
	const out = { ...day, apps: [...day.apps], mistakes: [...day.mistakes], cut: { apps: 0, mistakes: 0 } };
	while (size(out) > max && out.apps.length > 0) { out.apps.shift(); out.cut.apps++; }
	while (size(out) > max && out.mistakes.length > 0) { out.mistakes.pop(); out.cut.mistakes++; }
	return out;
}
