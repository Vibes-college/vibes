/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 学习档案 B (founder 2026-11-21 00:54 PT「可以的，去做吧」): what the 「档案」 tab shows, worked out from
// lojo/tutor/archive/show (Momo's archive, prototypes/mia-mastra/contracts/archive.md, plus the community's scores and
// reminder rules). Plain functions with the word table passed in, so the tests can check both languages; the page is
// ArchiveTab.vue. Nothing here is stored: forgetting is sent to the server, and these functions only redraw the page.

import type { archiveTable } from '@/lojo/locales/archive.js';

export type W = typeof archiveTable.zh;

export type ASection = 'goal' | 'level' | 'routine' | 'interests' | 'style' | 'milestones' | 'remember';
// 「怎么提醒你」 is the community's reminder rules, shown as one more section
export type AGroupId = ASection | 'reminders';
export type ASkill = 'listening' | 'reading' | 'writing' | 'speaking' | 'vocab' | 'grammar';
export type ASrcKind = 'say' | 'plan' | 'score' | 'gate' | 'app' | 'word' | 'saw';
export type ASrc = { kind: ASrcKind; at: string | null; quote: string | null; msgId: string | null; before: string | null; after: string | null; label: string | null };
export type AItem = { id: string; text: string; at: string | null; tag: 'est' | 'noticed' | null; isNew: boolean; src: ASrc | null };
export type ARule = { ruleId: string; text: string; quote: string | null; at: string; by: 'learner' | 'momo'; evidence: string | null };
export type ASubject = { skill: ASkill; now: number | null; est: boolean; target: number | null; focus: boolean; level: string | null };
export type AChange = { kind: 'new' | 'changed' | 'forgot' | 'noticed'; ref: string | null; text: string | null };
export type ALog = AChange & { at: string | null; section: AGroupId | null; how: 'chat' | 'archive' | null };
export type AForgot = { label: string | null; section: AGroupId | null; at: string | null; how: 'chat' | 'archive' };
export type ASkillNote = { skill: ASkill; status: string | null; stuck: string[]; next: string | null; log: { at: string | null; text: string }[] };
export type ATopic = { id: string; title: string; kind: 'speaking_p1' | 'speaking_p2' | 'speaking_p3' | 'writing_t1' | 'writing_t2'; view: string | null; words: string[]; stuck: string | null };
export type ADay = {
	day: string; min: number | null; text: string | null; did: string[];
	next: { title: string; taskId: string | null; app: string | null } | null;
	changes: AChange[]; rest: string | null;
};
export type AWeek = {
	from: string; to: string; mins: number[]; minutes: number; done: number; mix: [ASkill, number][];
	change: string | null; stuck: string | null; pattern: { text: string; noticed: boolean } | null;
};
export type AShow = {
	available: true; ok: true; v: 1; updatedAt: string | null;
	tidy: { state: 'running' | 'done' | 'none'; at: string | null; added: number; changed: number };
	sections: { id: ASection; items: AItem[] }[];
	forgotten: AForgot[]; log: ALog[]; skills: ASkillNote[]; topics: ATopic[]; days: ADay[]; week: AWeek | null;
	subjects: ASubject[]; rules: ARule[];
};

const DAY_MS = 24 * 3600 * 1000;
const time = (at: string | null) => {
	const t = at == null ? NaN : Date.parse(at);
	return Number.isNaN(t) ? -Infinity : t;
};

/* ---------- 关于你 ---------- */

// A reminder rule as a line of the archive: the learner's own words, or what Momo saw (「Momo 看出来的」).
function ruleItem(r: ARule, now: Date): AItem {
	const blank = { at: r.at, quote: null, msgId: null, before: null, after: null, label: null };
	const src: ASrc | null = r.by === 'momo'
		? (r.evidence != null ? { ...blank, kind: 'saw', label: r.evidence } : null)
		: (r.quote != null ? { ...blank, kind: 'say', quote: r.quote } : null);
	return { id: `rule.${r.ruleId}`, text: r.text, at: r.at, tag: r.by === 'momo' ? 'noticed' : null, isNew: now.getTime() - time(r.at) < DAY_MS, src };
}

export type AGroup = { id: AGroupId; name: string; items: AItem[] };

// The sections with something in them, 「怎么提醒你」 right after 「怎么跟你说话」 (as in the design).
export function aboutGroups(a: AShow, W: W, now: Date): AGroup[] {
	const out: AGroup[] = [];
	for (const s of a.sections) {
		out.push({ id: s.id, name: W.sections[s.id], items: s.items });
		if (s.id === 'style') out.push({ id: 'reminders', name: W.sections.reminders, items: a.rules.map(r => ruleItem(r, now)) });
	}
	return out.filter(g => g.items.length > 0);
}

export const itemCount = (groups: AGroup[]) => groups.reduce((n, g) => n + g.items.length, 0);

// 总览's 「今天新记」: what Momo marked new; with nothing new, the latest three lines.
export function newRows(groups: AGroup[], W: W): { item: AItem; cs: string }[] {
	const all = groups.flatMap(g => g.items.map(item => ({ item, name: g.name })));
	const fresh = all.filter(x => x.item.isNew);
	if (fresh.length > 0) return fresh.map(x => ({ item: x.item, cs: `${x.name} · ${W.newToday}` }));
	return [...all].sort((x, y) => time(y.item.at) - time(x.item.at)).slice(0, 3).map(x => ({ item: x.item, cs: x.name }));
}

// The source line under a line, and the colour of its little icon (as the design's source icons)
export const SRC_LOOK: Record<ASrcKind, { icon: string; c: string }> = {
	say: { icon: 'ti ti-message-circle', c: 'l2' },
	plan: { icon: 'ti ti-checklist', c: 'cta' },
	score: { icon: 'ti ti-checklist', c: 'cta' },
	gate: { icon: 'ti ti-flag', c: 'gold' },
	app: { icon: 'ti ti-layout-grid', c: 'ok' },
	word: { icon: 'ti ti-bookmark', c: 'ink' },
	saw: { icon: 'ti ti-eye', c: 'l2' },
};

// Dates and times as Momo wrote them (in the learner's own time zone), not turned into this device's.
export function srcView(s: ASrc | null, W: W) {
	if (s == null) return null;
	return {
		kind: s.kind, icon: SRC_LOOK[s.kind].icon,
		quote: s.kind === 'say' ? s.quote : null,
		label: s.kind === 'say' && s.quote != null ? null : s.label,
		date: s.at != null ? W.short(s.at) : null,
		time: s.at != null ? /T(\d\d:\d\d)/.exec(s.at)?.[1] ?? null : null,
		msgId: s.kind === 'say' ? s.msgId : null,
	};
}

/* ---------- 各科 ---------- */

const ORDER: ASkill[] = ['listening', 'reading', 'writing', 'speaking', 'vocab', 'grammar'];
const COLOR: Record<ASkill, string> = { writing: '#E8603F', listening: '#2340A3', speaking: '#B8871B', reading: '#2F7D5B', vocab: 'var(--ink)', grammar: 'var(--ink)' };

export const pos49 = (v: number) => Math.max(0, Math.min(100, (v - 4) / 5 * 100));

export type ACard = ASubject & {
	name: string; color: string; dim: boolean;
	// what stands where the score would: the line's level, 「还没分数」 or 「还没练」; null when there is a score
	score: string | null;
	status: string | null; stuck: string[]; next: string | null; log: { at: string | null; text: string }[];
};

// The four skills (scores as the task page) and the two lines, with Momo's words; 最该补 first, then the scored ones.
export function subjectCards(a: AShow, W: W): ACard[] {
	const rank = (s: ASubject) => (s.focus ? 0 : s.skill === 'vocab' ? 3 : s.skill === 'grammar' ? 4 : s.now != null ? 1 : 2);
	return [...a.subjects]
		.sort((x, y) => rank(x) - rank(y) || ORDER.indexOf(x.skill) - ORDER.indexOf(y.skill))
		.map(s => {
			const note = a.skills.find(k => k.skill === s.skill);
			const line = s.skill === 'vocab' || s.skill === 'grammar';
			return {
				...s, name: W.subjects[s.skill], color: COLOR[s.skill],
				dim: s.now == null && s.level == null,
				score: s.now != null ? null : line ? (s.level != null ? W.level(s.skill, s.level) : W.notStarted) : W.noScore,
				status: note?.status ?? null, stuck: note?.stuck ?? [], next: note?.next ?? null, log: note?.log ?? [],
			};
		});
}

/* ---------- 改动记录 and 让 Momo 忘掉的 ---------- */

// One line of the change log, its bold part apart so the page never sets HTML.
export function logParts(e: ALog, W: W, name: string) {
	let tpl: string, b = e.text ?? e.ref ?? '';
	if (e.kind === 'new') tpl = W.logNew;
	else if (e.kind === 'changed') tpl = W.logChanged;
	else if (e.kind === 'noticed') tpl = W.logNoticed(name);
	else if (e.text != null && e.how !== 'archive') tpl = W.logForgotChat;
	else if (e.section != null) {
		tpl = W.logForgotIn;
		b = W.sections[e.section];
	} else tpl = W.logForgotOne;
	const i = tpl.indexOf('{b}');
	const date = e.at != null ? W.short(e.at) : '';
	return i < 0 ? { date, pre: tpl, b: '', post: '' } : { date, pre: tpl.slice(0, i), b, post: tpl.slice(i + 3) };
}

const fresh = (at: string | null, now: Date) => Math.abs(now.getTime() - time(at)) < 2 * 60 * 1000;

// 「让 Momo 忘掉的」: only what kind of thing it was and how it went, never what it said.
export function forgottenRows(list: AForgot[], W: W, now: Date) {
	return list.map(f => {
		const label = f.label ?? (f.section != null ? W.oneIn(W.sections[f.section]) : W.logForgotOne);
		const how = f.how === 'chat' ? W.fgChat : W.fgArchive;
		const when = f.at == null ? null : fresh(f.at, now) ? W.justNow : W.short(f.at);
		return { label, sub: when != null ? `${when} · ${how}` : how };
	});
}

// The page right after 「忘掉」, before the server has answered: the line is gone, one more forgotten (kind only), one
// more change. The old page is left as it was, to put back on 撤销. null when there is no such line.
export function afterForget(a: AShow, itemId: string, now: Date): { next: AShow; item: AItem } | null {
	let item: AItem | null = null, section: AGroupId | null = null;
	let { sections, rules } = a;
	if (itemId.startsWith('rule.')) {
		const r = a.rules.find(x => `rule.${x.ruleId}` === itemId);
		if (r == null) return null;
		item = ruleItem(r, now);
		section = 'reminders';
		rules = a.rules.filter(x => x !== r);
	} else {
		const s = a.sections.find(x => x.items.some(i => i.id === itemId));
		if (s == null) return null;
		item = s.items.find(i => i.id === itemId)!;
		section = s.id;
		sections = a.sections.map(x => (x === s ? { ...x, items: x.items.filter(i => i.id !== itemId) } : x));
	}
	const at = now.toISOString();
	return {
		item,
		next: {
			...a, sections, rules,
			forgotten: [{ label: null, section, at, how: 'archive' }, ...a.forgotten],
			log: [{ at, kind: 'forgot' as const, ref: null, text: null, section, how: 'archive' as const }, ...a.log].slice(0, 20),
		},
	};
}

/* ---------- 这周 and 每天 ---------- */

const dayNo = (d: string) => Math.round(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / DAY_MS);

// The learner's today, on this device (the day cards and the week's bars mark it).
export function localDay(now: Date) {
	const p = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function weekView(w: AWeek | null, today: string, W: W, name: string) {
	if (w == null) return null;
	const max = Math.max(...w.mins);
	const ti = dayNo(today) - dayNo(w.from);
	const mixed = w.mix.map(([k, n]) => `${W.subjects[k]} ${n}`);
	const mix: string[] = [];
	for (let i = 0; i < mixed.length; i += 2) mix.push(mixed.slice(i, i + 2).join(' · '));
	const stats: { k: string; pre: string; b: string; tag: string | null }[] = [];
	if (w.change != null) {
		const m = /^(.*→\s*)(.+)$/.exec(w.change);
		stats.push({ k: W.weekChange, pre: m ? m[1] : w.change, b: m ? m[2] : '', tag: null });
	}
	if (w.stuck != null) stats.push({ k: W.weekStuck, pre: w.stuck, b: '', tag: null });
	if (w.pattern != null) stats.push({ k: W.weekPattern, pre: w.pattern.text, b: '', tag: w.pattern.noticed ? W.tagNoticed(name) : null });
	return {
		range: W.weekRange(w.from, w.to),
		head: W.weekHead(w.minutes, w.done),
		mix,
		// as in the design: 4 px, plus up to 56 px for the longest day
		bars: w.mins.map((m, i) => ({ min: m, h: m > 0 && max > 0 ? Math.round(m / max * 56) + 4 : 4, zero: m <= 0, today: i === ti, label: W.weekLetters[i] ?? '' })),
		stats,
	};
}

// The day cards, newest first as Momo sends them. go: the next step's button (its mini app, or the task page).
export function dayCards(days: ADay[], today: string, W: W) {
	return days.map(d => ({
		day: d.day,
		meta: W.dayMeta(d.day, d.day === today),
		min: d.min != null && d.min > 0 ? W.min(d.min) : null,
		text: d.text, did: d.did, rest: d.rest,
		nextLbl: d.day === today ? W.nextFirst : W.nextAfter,
		next: d.next == null ? null : {
			title: d.next.title,
			go: d.next.app != null ? { label: W.goApp(W.apps[d.next.app] ?? d.next.app), app: d.next.app } : { label: W.goTasks, app: null },
		},
	}));
}

/* ---------- 空的时候 ---------- */

// Which of the four panes have nothing to show (each then shows its own empty words, as the design).
export function paneEmpty(a: AShow) {
	const me = a.sections.every(s => s.items.length === 0) && a.rules.length === 0;
	const sk = a.subjects.every(s => s.now == null && s.level == null) && a.skills.length === 0 && a.topics.length === 0;
	const dy = a.days.length === 0 && a.week == null;
	return { ov: me && sk && dy, me, sk, dy };
}
