/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 学习档案 B（创始人 2026-11-21 00:54 PT「可以的，去做吧」，prototypes/mia-mastra/contracts/archive.md）: the
// learner's own archive page. Momo writes the words (POST /archive); the community adds the numbers (the same scores
// as the task page, the vocabulary and grammar lines from the gates) and the reminder rules. Momo's answer is checked
// here first: a broken answer is null and the page says 「档案暂时打不开」 instead of showing half a page; single bad
// rows are left out. The rest is in core/LojoTutorService.ts (archive, archiveDelete, archiveRestore).

import { SKILLS } from '@/misc/lojo-plan-score.js';
import type { Skill, SkillState } from '@/misc/lojo-plan-score.js';

export const ARCHIVE_SECTIONS = ['goal', 'level', 'routine', 'interests', 'style', 'milestones', 'remember'] as const;
export type ArchiveSection = typeof ARCHIVE_SECTIONS[number];
const SRC_KINDS = ['say', 'plan', 'score', 'gate', 'app', 'word', 'saw'] as const;
const LOG_KINDS = ['new', 'changed', 'forgot', 'noticed'] as const;
const TOPIC_KINDS = ['speaking_p1', 'speaking_p2', 'speaking_p3', 'writing_t1', 'writing_t2'] as const;
export const ARCHIVE_SKILLS = [...SKILLS, 'vocab', 'grammar'] as const;
export type ArchiveSkill = typeof ARCHIVE_SKILLS[number];

export type ArchiveSrc = {
	kind: typeof SRC_KINDS[number]; at: string | null;
	quote: string | null; msgId: string | null; before: string | null; after: string | null; label: string | null;
};
export type ArchiveItem = { id: string; text: string; at: string | null; tag: 'est' | 'noticed' | null; isNew: boolean; src: ArchiveSrc | null };
export type ArchiveChange = { kind: typeof LOG_KINDS[number]; ref: string | null; text: string | null };
export type Archive = {
	v: 1;
	updatedAt: string | null;
	tidy: { state: 'running' | 'done' | 'none'; at: string | null; added: number; changed: number };
	sections: { id: ArchiveSection; items: ArchiveItem[] }[];
	forgotten: { label: string | null; section: ArchiveSection | null; at: string | null; how: 'chat' | 'archive' }[];
	log: (ArchiveChange & { at: string | null; section: ArchiveSection | null; how: 'chat' | 'archive' | null })[];
	skills: { skill: ArchiveSkill; status: string | null; stuck: string[]; next: string | null; log: { at: string | null; text: string }[] }[];
	topics: { id: string; title: string; kind: typeof TOPIC_KINDS[number]; view: string | null; words: string[]; stuck: string | null }[];
	days: {
		day: string; min: number | null; text: string | null; did: string[];
		next: { title: string; taskId: string | null; app: string | null } | null;
		changes: ArchiveChange[]; rest: string | null;
	}[];
	week: {
		from: string; to: string; mins: number[]; minutes: number; done: number; mix: [ArchiveSkill, number][];
		change: string | null; stuck: string | null; pattern: { text: string; noticed: boolean } | null;
	} | null;
};

// What the page shows per subject (the community's half).
export type ArchiveSubject = { skill: ArchiveSkill; now: number | null; est: boolean; target: number | null; focus: boolean; level: string | null };

/* ---------- checking Momo's answer ---------- */

const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x != null && !Array.isArray(x);
const oneOf = <T extends string>(list: readonly T[], x: unknown): T | null => (typeof x === 'string' && (list as readonly string[]).includes(x) ? x as T : null);

// A string cut to max characters (by code point, so an emoji is never split); anything else, or empty, is null.
function str(x: unknown, max: number): string | null {
	if (typeof x !== 'string') return null;
	const t = x.trim();
	if (t === '') return null;
	const cps = [...t];
	return cps.length > max ? cps.slice(0, max).join('') : t;
}

const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null);
const day = (x: unknown): string | null => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);

// Rows of a list that pass, at most max; a missing list is empty.
function rows<T>(x: unknown, max: number, one: (r: Record<string, unknown>) => T | null): T[] {
	if (!Array.isArray(x)) return [];
	const out: T[] = [];
	for (const r of x) {
		if (out.length >= max) break;
		const v = obj(r) ? one(r) : null;
		if (v != null) out.push(v);
	}
	return out;
}

const strings = (x: unknown, max: number, len: number): string[] =>
	(Array.isArray(x) ? x.map(s => str(s, len)).filter((s): s is string => s != null).slice(0, max) : []);

const TEXT = 300, QUOTE = 500, LABEL = 120, AT = 40, ID = 120;

function src(x: unknown): ArchiveSrc | null {
	if (!obj(x)) return null;
	const kind = oneOf(SRC_KINDS, x.kind);
	if (kind == null) return null;
	return {
		kind, at: str(x.at, AT),
		quote: str(x.quote, QUOTE), msgId: str(x.msgId, 64), before: str(x.before, QUOTE), after: str(x.after, QUOTE),
		label: str(x.label, LABEL),
	};
}

function item(section: ArchiveSection, r: Record<string, unknown>): ArchiveItem | null {
	const id = str(r.id, ID), text = str(r.text, TEXT);
	// The id names its section (deleting goes by it); an item without words says nothing.
	if (id == null || !id.startsWith(`${section}.`) || text == null) return null;
	return { id, text, at: str(r.at, AT), tag: oneOf(['est', 'noticed'] as const, r.tag), isNew: r.isNew === true, src: src(r.src) };
}

function change(r: Record<string, unknown>): ArchiveChange | null {
	const kind = oneOf(LOG_KINDS, r.kind);
	if (kind == null) return null;
	return { kind, ref: str(r.ref, ID), text: str(r.text, TEXT) };
}

function week(x: unknown): Archive['week'] {
	if (!obj(x)) return null;
	const from = day(x.from), to = day(x.to);
	const mins = Array.isArray(x.mins) ? x.mins.map(num) : [];
	if (from == null || to == null || mins.length !== 7 || mins.some(m => m == null)) return null;
	const mix = Array.isArray(x.mix)
		? x.mix.flatMap(p => {
			const k = Array.isArray(p) ? oneOf(ARCHIVE_SKILLS, p[0]) : null;
			const n = Array.isArray(p) ? num(p[1]) : null;
			return k != null && n != null ? [[k, n] as [ArchiveSkill, number]] : [];
		}).slice(0, ARCHIVE_SKILLS.length)
		: [];
	const pattern = obj(x.pattern) && str(x.pattern.text, TEXT) != null
		? { text: str(x.pattern.text, TEXT)!, noticed: x.pattern.noticed === true } : null;
	return {
		from, to, mins: mins as number[], minutes: num(x.minutes) ?? 0, done: num(x.done) ?? 0, mix,
		change: str(x.change, TEXT), stuck: str(x.stuck, TEXT), pattern,
	};
}

// Momo's /archive answer checked and cleaned; null when it isn't an archive at all.
export function normalizeArchive(raw: unknown): Archive | null {
	if (!obj(raw) || raw.v !== 1 || !Array.isArray(raw.sections)) return null;
	const given = new Map<string, unknown>();
	for (const s of raw.sections) if (obj(s) && typeof s.id === 'string' && !given.has(s.id)) given.set(s.id, s.items);
	const tidy = obj(raw.tidy) ? raw.tidy : {};
	const seenSkill = new Set<string>();
	return {
		v: 1,
		updatedAt: str(raw.updatedAt, AT),
		tidy: {
			state: oneOf(['running', 'done', 'none'] as const, tidy.state) ?? 'none', at: str(tidy.at, AT),
			added: num(tidy.added) ?? 0, changed: num(tidy.changed) ?? 0,
		},
		sections: ARCHIVE_SECTIONS.map(id => ({ id, items: rows(given.get(id), 100, r => item(id, r)) })),
		forgotten: rows(raw.forgotten, 100, r => {
			const how = oneOf(['chat', 'archive'] as const, r.how);
			return how == null ? null : { label: str(r.label, LABEL), section: oneOf(ARCHIVE_SECTIONS, r.section), at: str(r.at, AT), how };
		}),
		log: rows(raw.log, 20, r => {
			const c = change(r);
			return c == null ? null : { at: str(r.at, AT), kind: c.kind, ref: c.ref, text: c.text, section: oneOf(ARCHIVE_SECTIONS, r.section), how: oneOf(['chat', 'archive'] as const, r.how) };
		}),
		skills: rows(raw.skills, ARCHIVE_SKILLS.length, r => {
			const skill = oneOf(ARCHIVE_SKILLS, r.skill);
			if (skill == null || seenSkill.has(skill)) return null;
			seenSkill.add(skill);
			return {
				skill, status: str(r.status, TEXT), stuck: strings(r.stuck, 10, TEXT), next: str(r.next, TEXT),
				log: rows(r.log, 20, l => { const text = str(l.text, TEXT); return text == null ? null : { at: str(l.at, AT), text }; }),
			};
		}),
		topics: rows(raw.topics, 100, r => {
			const id = str(r.id, ID), title = str(r.title, LABEL), kind = oneOf(TOPIC_KINDS, r.kind);
			if (id == null || !id.startsWith('topic.') || title == null || kind == null) return null;
			return { id, title, kind, view: str(r.view, TEXT), words: strings(r.words, 20, LABEL), stuck: str(r.stuck, TEXT) };
		}),
		days: rows(raw.days, 14, r => {
			const d = day(r.day);
			if (d == null) return null;
			const n = obj(r.next) && str(r.next.title, LABEL) != null
				? { title: str(r.next.title, LABEL)!, taskId: str(r.next.taskId, 64), app: str(r.next.app, 64) } : null;
			return {
				day: d, min: num(r.min), text: str(r.text, TEXT * 2), did: strings(r.did, 20, LABEL), next: n,
				changes: rows(r.changes, 20, change), rest: str(r.rest, TEXT),
			};
		}),
		week: week(raw.week),
	};
}

/* ---------- the community's half ---------- */

// Where vocabulary and grammar levels come from: the IELTS gate course, lines 5 (Vocabulary) and 6 (Grammar).
export const ARCHIVE_GATE = { course: 'ielts', vocab: 5, grammar: 6 } as const;

// Per subject: the four skills from the task page's scores (skillState in misc/lojo-plan-score.ts), vocabulary and
// grammar from the gates. weak: the plan's 最该补 (plan.weak.skill); null when there is none.
export function archiveSubjects(skills: Record<Skill, SkillState> | null, weak: Skill | null, levels: { vocab: string | null; grammar: string | null }): ArchiveSubject[] {
	return ARCHIVE_SKILLS.map(skill => {
		if (skill === 'vocab' || skill === 'grammar') return { skill, now: null, est: false, target: null, focus: false, level: levels[skill] };
		const s = skills?.[skill];
		return { skill, now: s?.current ?? null, est: s?.estimated ?? false, target: s?.target ?? null, focus: weak === skill, level: null };
	});
}

// The furthest passed station on a gate line (stations in the line's order, as gateProgress lists them), or null.
export function lineLevel(stations: { id: string; line: number; state: string }[], line: number): string | null {
	return stations.filter(s => s.line === line && s.state === 'passed').at(-1)?.id ?? null;
}
