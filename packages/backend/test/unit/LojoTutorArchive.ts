/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { archiveSubjects, lineLevel, normalizeArchive, ARCHIVE_SECTIONS } from '@/misc/lojo-tutor-archive.js';
import type { SkillState } from '@/misc/lojo-plan-score.js';

// The shape of prototypes/mia-mastra/contracts/archive-sample.json, cut down (all made up, like the sample).
const sample = () => ({
	_note: '示例',
	v: 1,
	updatedAt: '2026-11-21T03:02:00+08:00',
	tidy: { state: 'done', at: '2026-11-21T03:02:00+08:00', added: 3, changed: 1 },
	sections: [
		{ id: 'level', items: [
			{ id: 'level.writing', text: '写作 5.5', at: '2026-11-20', tag: 'est', isNew: true,
				src: { kind: 'say', at: '2026-11-20T21:15:00+08:00', quote: '我写作估计也就5.5', msgId: 'a2', before: '写作你自己估计现在多少？', after: '先按 5.5 记' } },
			{ id: 'level.vocab', text: '词汇大约 5000', at: '2026-11-18', tag: null, isNew: false,
				src: { kind: 'gate', at: '2026-11-18', label: '闯关 · 词汇线 5.2' } },
		] },
		{ id: 'goal', items: [
			{ id: 'goal.exam', text: '雅思学术类，总分要 7', at: '2026-11-20', tag: null, isNew: false,
				src: { kind: 'plan', at: '2026-11-20', label: '任务页的计划' } },
		] },
		{ id: 'routine', items: [
			{ id: 'routine.wed_gap', text: '周三最容易断', at: '2026-11-20', tag: 'noticed', isNew: true,
				src: { kind: 'saw', at: '2026-11-20', label: '近 3 周有 2 个周三没学' } },
		] },
		{ id: 'remember', items: [] },
	],
	forgotten: [
		{ label: '工作单位', section: null, at: '2026-11-19', how: 'chat' },
		{ label: null, section: 'interests', at: '2026-11-18', how: 'archive' },
	],
	log: [
		{ at: '2026-11-20T03:01:00+08:00', kind: 'new', ref: 'level.listening', text: '听力 6.5', section: 'level', how: null },
		{ at: '2026-11-18T09:00:00+08:00', kind: 'forgot', ref: null, text: null, section: 'interests', how: 'archive' },
	],
	skills: [
		{ skill: 'writing', status: 'Task 2 常写不满 250 词', stuck: ['让步段不会写'], next: '每周 2 篇', log: [{ at: '2026-11-20', text: '最该补的换成写作' }] },
		{ skill: 'reading', status: null, stuck: [], next: '做一次阅读摸底', log: [] },
	],
	topics: [
		{ id: 'topic.fav_book', title: '一本你喜欢的书', kind: 'speaking_p2', view: '《小王子》', words: ['a coming-of-age story'], stuck: '讲到第 2 分钟没话了' },
	],
	days: [
		{ day: '2026-11-20', min: 50, text: '模考听力 6.5 记进了计划。', did: ['模考听力 · 6.5'],
			next: { title: '语法练一节', taskId: 't9', app: 'grammar' },
			changes: [{ kind: 'new', ref: 'level.writing', text: '写作 5.5（估）' }] },
		{ day: '2026-11-14', min: 0, text: null, did: [], next: null, changes: [], rest: '这天没学。' },
	],
	week: {
		from: '2026-11-16', to: '2026-11-22', mins: [35, 25, 30, 40, 50, 0, 0], minutes: 180, done: 11,
		mix: [['listening', 5], ['writing', 2]], change: '听写数字：错 6 个 → 错 2 个', stuck: '写作的让步段',
		pattern: { text: '周三最容易断', noticed: true },
	},
});

// What Momo v0.12.0 answers for a learner with nothing yet (seen on the LAN test site 2026-11-21).
const empty = () => ({
	v: 1, updatedAt: null, tidy: { state: 'none', at: null, added: 0, changed: 0 },
	sections: ARCHIVE_SECTIONS.map(id => ({ id, items: [] })),
	forgotten: [], log: [], skills: [], topics: [], days: [], week: null,
});

describe('学习档案 B：Momo 回的档案先过一遍格式', () => {
	test('the sample comes through whole; sections in the fixed order, missing ones empty, src filled out', () => {
		const a = normalizeArchive(sample())!;
		expect(a).not.toBe(null);
		expect(a.v).toBe(1);
		expect(a.updatedAt).toBe('2026-11-21T03:02:00+08:00');
		expect(a.tidy).toEqual({ state: 'done', at: '2026-11-21T03:02:00+08:00', added: 3, changed: 1 });
		expect(a.sections.map(s => s.id)).toEqual(['goal', 'level', 'routine', 'interests', 'style', 'milestones', 'remember']);
		expect(a.sections[3].items).toEqual([]);
		const writing = a.sections[1].items[0];
		expect(writing).toEqual({
			id: 'level.writing', text: '写作 5.5', at: '2026-11-20', tag: 'est', isNew: true,
			src: { kind: 'say', at: '2026-11-20T21:15:00+08:00', quote: '我写作估计也就5.5', msgId: 'a2', before: '写作你自己估计现在多少？', after: '先按 5.5 记', label: null },
		});
		expect(a.sections[1].items[1].src).toEqual({ kind: 'gate', at: '2026-11-18', quote: null, msgId: null, before: null, after: null, label: '闯关 · 词汇线 5.2' });
		expect(a.forgotten).toEqual(sample().forgotten);
		expect(a.log).toEqual(sample().log);
		expect(a.skills).toEqual(sample().skills);
		expect(a.topics).toEqual(sample().topics);
		expect(a.days[0]).toEqual({ ...sample().days[0], rest: null });
		expect(a.days[1]).toEqual(sample().days[1]);
		expect(a.week).toEqual(sample().week);
		expect('_note' in a).toBe(false);
	});

	test('the empty answer of Momo v0.12.0 is fine', () => {
		const a = normalizeArchive(empty())!;
		expect(a).toEqual({ ...empty(), sections: ARCHIVE_SECTIONS.map(id => ({ id, items: [] })) });
	});

	test('a broken answer is null (the page then says 「档案暂时打不开」)', () => {
		for (const bad of [null, undefined, 'x', [], 42, { ...empty(), v: 2 }, { ...empty(), sections: null }, { ...empty(), sections: {} }]) {
			expect(normalizeArchive(bad)).toBe(null);
		}
	});

	test('bad rows are left out, not the page: items without text, ids outside their section, unknown kinds', () => {
		const raw = sample();
		raw.sections[0].items.push(
			{ id: 'level.empty', text: '', at: null, tag: null, isNew: false, src: null } as any,
			{ id: 'goal.wrong_place', text: '放错节了', at: null, tag: null, isNew: false, src: null } as any,
			{ id: 'level.odd', text: '来源不认识', at: null, tag: 'weird', isNew: 'yes', src: { kind: 'telepathy' } } as any,
		);
		raw.sections.push({ id: 'secrets', items: [{ id: 'secrets.x', text: 'x', at: null, tag: null, isNew: false, src: null }] } as any);
		(raw.topics as any[]).push({ id: 'level.not_a_topic', title: 't', kind: 'speaking_p1', view: null, words: [], stuck: null });
		(raw.topics as any[]).push({ id: 'topic.bad_kind', title: 't', kind: 'poetry', view: null, words: [], stuck: null });
		(raw.skills as any[]).push({ skill: 'cooking', status: null, stuck: [], next: null, log: [] });
		(raw.skills as any[]).push({ skill: 'writing', status: 'second writing', stuck: [], next: null, log: [] });
		(raw.log as any[]).push({ at: 'x', kind: 'exploded', ref: null, text: null, section: null, how: null });
		const a = normalizeArchive(raw)!;
		expect(a.sections.map(s => s.id)).toEqual(ARCHIVE_SECTIONS);
		expect(a.sections[1].items.map(i => i.id)).toEqual(['level.writing', 'level.vocab', 'level.odd']);
		expect(a.sections[1].items[2]).toMatchObject({ tag: null, isNew: false, src: null });
		expect(a.topics.map(t => t.id)).toEqual(['topic.fav_book']);
		expect(a.skills.map(s => s.skill)).toEqual(['writing', 'reading']);
		expect(a.skills[0].status).toBe('Task 2 常写不满 250 词');
		expect(a.log.length).toBe(2);
	});

	test('long text is cut and lists are capped (log 20, days 14)', () => {
		const raw = sample();
		raw.sections[0].items[0].text = '长'.repeat(5000);
		(raw as any).log = Array.from({ length: 30 }, (_, i) => ({ at: `2026-11-${10 + (i % 10)}`, kind: 'new', ref: null, text: `t${i}`, section: 'goal', how: null }));
		(raw as any).days = Array.from({ length: 20 }, (_, i) => ({ day: `2026-10-${String(i + 1).padStart(2, '0')}`, min: null, text: null, did: [], next: null, changes: [], rest: null }));
		const a = normalizeArchive(raw)!;
		expect(a.sections[1].items[0].text.length).toBeLessThanOrEqual(300);
		expect(a.log.length).toBe(20);
		expect(a.days.length).toBe(14);
	});

	test('a week without seven daily minutes is left out (null), the rest stays', () => {
		const raw = sample();
		raw.week.mins = [1, 2, 3];
		const a = normalizeArchive(raw)!;
		expect(a.week).toBe(null);
		expect(a.days.length).toBe(2);
	});
});

describe('学习档案 B：各科的分数跟任务页同一份', () => {
	const st = (p: Partial<SkillState>): SkillState => ({ target: null, min: null, current: null, estimated: false, date: null, source: null, prev: null, ...p });

	test('six subjects in order; scores, targets and 「估」 from the plan, 最该补 from the plan\'s weak skill, levels from the gates', () => {
		const skills = {
			listening: st({ current: 6.5, target: 7 }),
			reading: st({ target: 7 }),
			writing: st({ current: 5.5, estimated: true, target: 6.5 }),
			speaking: st({ target: 7 }),
		};
		expect(archiveSubjects(skills, 'writing', { vocab: '5.2', grammar: null })).toEqual([
			{ skill: 'listening', now: 6.5, est: false, target: 7, focus: false, level: null },
			{ skill: 'reading', now: null, est: false, target: 7, focus: false, level: null },
			{ skill: 'writing', now: 5.5, est: true, target: 6.5, focus: true, level: null },
			{ skill: 'speaking', now: null, est: false, target: 7, focus: false, level: null },
			{ skill: 'vocab', now: null, est: false, target: null, focus: false, level: '5.2' },
			{ skill: 'grammar', now: null, est: false, target: null, focus: false, level: null },
		]);
	});

	test('no plan: all empty, nothing marked 最该补', () => {
		const out = archiveSubjects(null, null, { vocab: null, grammar: null });
		expect(out.map(s => s.skill)).toEqual(['listening', 'reading', 'writing', 'speaking', 'vocab', 'grammar']);
		expect(out.every(s => s.now == null && s.target == null && !s.focus && !s.est)).toBe(true);
	});

	test('a line\'s level is the furthest passed station on it', () => {
		const stations = [
			{ id: '5.1', line: 5, state: 'passed' }, { id: '5.2', line: 5, state: 'passed' }, { id: '5.3', line: 5, state: 'open' },
			{ id: '6.1', line: 6, state: 'open' }, { id: '1.1', line: 1, state: 'passed' },
		];
		expect(lineLevel(stations, 5)).toBe('5.2');
		expect(lineLevel(stations, 6)).toBe(null);
		expect(lineLevel([], 5)).toBe(null);
	});
});
