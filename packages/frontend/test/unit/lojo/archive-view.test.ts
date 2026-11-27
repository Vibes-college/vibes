/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 学习档案 B: the small calculations of the 「档案」 tab (lojo/archive/archiveView.ts). All data made up, like
// prototypes/mia-mastra/contracts/archive-sample.json.

import { describe, expect, test } from 'vitest';
import {
	aboutGroups, afterForget, dayCards, forgottenRows, localDay, logParts, newRows, paneEmpty, pos49, subjectCards, srcView, weekView,
} from '@/lojo/archive/archiveView.js';
import type { AShow } from '@/lojo/archive/archiveView.js';
import { archiveTable } from '@/lojo/locales/archive.js';

const ZH = archiveTable.zh;
const EN = archiveTable.en;
const NOW = new Date('2026-11-21T09:00:00+08:00');

const sections = (): AShow['sections'] => [
	{ id: 'goal', items: [{ id: 'goal.exam', text: '雅思学术类，总分要 7', at: '2026-11-17', tag: null, isNew: false, src: { kind: 'plan', at: '2026-11-17', quote: null, msgId: null, before: null, after: null, label: '任务页的计划' } }] },
	{ id: 'level', items: [
		{ id: 'level.writing', text: '写作 5.5', at: '2026-11-20T21:15:00+08:00', tag: 'est', isNew: true, src: { kind: 'say', at: '2026-11-20T21:15:00+08:00', quote: '我写作估计也就5.5', msgId: 'm2', before: null, after: null, label: null } },
		{ id: 'level.vocab', text: '词汇大约 5000', at: '2026-11-18', tag: null, isNew: false, src: { kind: 'gate', at: '2026-11-18', quote: null, msgId: null, before: null, after: null, label: '闯关 · 词汇线 5.2' } },
	] },
	{ id: 'routine', items: [{ id: 'routine.wed', text: '周三最容易断', at: '2026-11-20', tag: 'noticed', isNew: true, src: { kind: 'saw', at: '2026-11-20', quote: null, msgId: null, before: null, after: null, label: '近 3 周有 2 个周三没学' } }] },
	{ id: 'interests', items: [] },
	{ id: 'style', items: [{ id: 'style.short', text: '说话短一点', at: '2026-11-15', tag: null, isNew: false, src: null }] },
	{ id: 'milestones', items: [] },
	{ id: 'remember', items: [] },
];
const subject = (skill: AShow['subjects'][number]['skill'], o: Partial<AShow['subjects'][number]> = {}) => ({ skill, now: null, est: false, target: null, focus: false, level: null, ...o });
const show = (o: Partial<AShow> = {}): AShow => ({
	available: true, ok: true, v: 1, updatedAt: null, tidy: { state: 'none', at: null, added: 0, changed: 0 },
	sections: sections(), forgotten: [], log: [], skills: [], topics: [], days: [], week: null,
	subjects: [
		subject('listening', { now: 6.5, target: 7 }), subject('reading', { target: 7 }), subject('writing', { now: 5.5, est: true, target: 6, focus: true }),
		subject('speaking', { now: 6, est: true, target: 7 }), subject('vocab', { level: '5.2' }), subject('grammar'),
	],
	rules: [],
	...o,
});
const empty = (): AShow => show({
	sections: sections().map(s => ({ ...s, items: [] })),
	subjects: ['listening', 'reading', 'writing', 'speaking', 'vocab', 'grammar'].map(k => subject(k as never)),
});

describe('关于你: Momo\'s sections plus the reminder rules', () => {
	test('「怎么提醒你」 comes right after 「怎么跟你说话」; empty sections are left out', () => {
		const a = show({ rules: [
			{ ruleId: 'r1', text: '周一到周五 9:00–12:00 不找你', quote: '上午别找我', at: '2026-11-19T10:00:00+08:00', by: 'learner', evidence: null },
			{ ruleId: 'r2', text: '周六不提醒', quote: null, at: '2026-11-20T23:00:00+08:00', by: 'momo', evidence: '周六的提醒连着 2 次没回' },
		] });
		const g = aboutGroups(a, ZH, NOW);
		expect(g.map(x => x.id)).toEqual(['goal', 'level', 'routine', 'style', 'reminders']);
		expect(g.map(x => x.name)).toEqual(['考试和目标', '现在水平', '学习习惯', '怎么跟你说话', '怎么提醒你']);
		const [r1, r2] = g[4].items;
		expect(r1).toMatchObject({ id: 'rule.r1', text: '周一到周五 9:00–12:00 不找你', tag: null, isNew: false, src: { kind: 'say', quote: '上午别找我', msgId: null } });
		// Momo's own rule: 「Momo 看出来的」 with what she saw; new within a day
		expect(r2).toMatchObject({ id: 'rule.r2', tag: 'noticed', isNew: true, src: { kind: 'saw', label: '周六的提醒连着 2 次没回' } });
	});

	test('a learner\'s rule without words of hers has no source line', () => {
		const a = show({ sections: sections().map(s => ({ ...s, items: [] })), rules: [{ ruleId: 'r3', text: '晚上 10 点后不找你', quote: null, at: '2026-11-01T10:00:00Z', by: 'learner', evidence: null }] });
		expect(aboutGroups(a, ZH, NOW)).toEqual([{ id: 'reminders', name: '怎么提醒你', items: [{ id: 'rule.r3', text: '晚上 10 点后不找你', at: '2026-11-01T10:00:00Z', tag: null, isNew: false, src: null }] }]);
	});

	test('the overview shows the new ones; with none new, the latest three', () => {
		const g = aboutGroups(show(), ZH, NOW);
		expect(newRows(g, ZH).map(r => [r.item.id, r.cs])).toEqual([['level.writing', '现在水平 · 今天新记'], ['routine.wed', '学习习惯 · 今天新记']]);
		const old = aboutGroups(show({ sections: sections().map(s => ({ ...s, items: s.items.map(i => ({ ...i, isNew: false })) })) }), EN, NOW);
		expect(newRows(old, EN).map(r => [r.item.id, r.cs])).toEqual([['level.writing', 'Where you are'], ['routine.wed', 'Study habits'], ['level.vocab', 'Where you are']]);
	});

	test('where a line came from: the learner\'s words with a jump to the message, or a label', () => {
		const g = aboutGroups(show(), ZH, NOW);
		const said = srcView(g[1].items[0].src, ZH);
		expect(said).toEqual({ kind: 'say', icon: 'ti ti-message-circle', quote: '我写作估计也就5.5', label: null, date: '11-20', time: '21:15', msgId: 'm2' });
		expect(srcView(g[1].items[1].src, EN)).toEqual({ kind: 'gate', icon: 'ti ti-flag', quote: null, label: '闯关 · 词汇线 5.2', date: 'Nov 18', time: null, msgId: null });
		expect(srcView(null, ZH)).toBe(null);
	});
});

describe('各科: the task page\'s scores with Momo\'s words', () => {
	test('最该补 first, then subjects with a score, then without, then vocabulary and grammar', () => {
		const cards = subjectCards(show({ skills: [{ skill: 'writing', status: 'Task 2 常写不满 250 词', stuck: ['让步段'], next: '每周 2 篇', log: [] }] }), ZH);
		expect(cards.map(c => c.skill)).toEqual(['writing', 'listening', 'speaking', 'reading', 'vocab', 'grammar']);
		expect(cards[0]).toMatchObject({ name: '写作', now: 5.5, est: true, target: 6, focus: true, status: 'Task 2 常写不满 250 词', stuck: ['让步段'], next: '每周 2 篇', color: '#E8603F', dim: false, score: null });
		expect(cards[3]).toMatchObject({ skill: 'reading', score: '还没分数', status: null, dim: true });
		expect(cards[4]).toMatchObject({ skill: 'vocab', score: '词汇线 5.2', dim: false, color: 'var(--ink)' });
		expect(cards[5]).toMatchObject({ skill: 'grammar', score: '还没练', dim: true });
	});

	test('the bar runs from band 4 to band 9', () => {
		expect(pos49(4)).toBe(0);
		expect(pos49(6.5)).toBe(50);
		expect(pos49(9)).toBe(100);
		expect(pos49(3)).toBe(0);
		expect(pos49(10)).toBe(100);
	});
});

describe('改动记录 and 让 Momo 忘掉的', () => {
	test('each kind of line, with its bold part kept apart (no HTML)', () => {
		const at = '2026-11-20T03:00:00+08:00';
		expect(logParts({ at, kind: 'new', ref: 'level.listening', text: '听力 6.5', section: 'level', how: null }, ZH, 'Momo')).toEqual({ date: '11-20', pre: '新记 ', b: '听力 6.5', post: '' });
		expect(logParts({ at, kind: 'changed', ref: null, text: '目标 7', section: 'goal', how: null }, EN, 'Momo')).toEqual({ date: 'Nov 20', pre: 'Changed ', b: '目标 7', post: '' });
		expect(logParts({ at, kind: 'noticed', ref: null, text: '周三最容易断', section: 'routine', how: null }, ZH, '小桃')).toEqual({ date: '11-20', pre: '小桃 看出来：', b: '周三最容易断', post: '' });
		expect(logParts({ at, kind: 'forgot', ref: null, text: '工作单位', section: null, how: 'chat' }, ZH, 'Momo')).toEqual({ date: '11-20', pre: '忘掉 ', b: '工作单位', post: '（你让她忘的）' });
		expect(logParts({ at, kind: 'forgot', ref: null, text: null, section: 'routine', how: 'archive' }, ZH, 'Momo')).toEqual({ date: '11-20', pre: '忘掉 ', b: '学习习惯', post: '里的一条（你删的）' });
		expect(logParts({ at, kind: 'forgot', ref: null, text: null, section: null, how: 'archive' }, EN, 'Momo')).toEqual({ date: 'Nov 20', pre: 'Forgot an item (you deleted it)', b: '', post: '' });
		expect(logParts({ at: null, kind: 'new', ref: null, text: 'x', section: null, how: null }, ZH, 'Momo').date).toBe('');
	});

	test('forgotten things say only what kind and how', () => {
		const rows = forgottenRows([
			{ label: '工作单位', section: null, at: '2026-11-19', how: 'chat' },
			{ label: null, section: 'interests', at: '2026-11-18T09:00:00+08:00', how: 'archive' },
		], ZH, NOW);
		expect(rows).toEqual([{ label: '工作单位', sub: '11-19 · 你在私信里说的' }, { label: '兴趣和动机里的一条', sub: '11-18 · 你在档案里删的' }]);
		expect(forgottenRows([{ label: null, section: 'reminders', at: NOW.toISOString(), how: 'archive' }], EN, NOW)).toEqual([{ label: 'An item in Reminders', sub: 'now · you deleted it in Notes' }]);
	});

	test('forgetting a line here: gone from its section, one more forgotten, one more change, and the undo puts it all back', () => {
		const a = show({ log: [{ at: '2026-11-20', kind: 'new', ref: 'level.writing', text: '写作 5.5', section: 'level', how: null }], rules: [{ ruleId: 'r1', text: '周六不提醒', quote: null, at: '2026-11-20', by: 'momo', evidence: 'x' }] });
		const before = JSON.stringify(a);
		const { next, item } = afterForget(a, 'level.writing', NOW)!;
		expect(item.text).toBe('写作 5.5');
		expect(next.sections[1].items.map(i => i.id)).toEqual(['level.vocab']);
		expect(next.forgotten[0]).toEqual({ label: null, section: 'level', at: NOW.toISOString(), how: 'archive' });
		expect(next.log[0]).toEqual({ at: NOW.toISOString(), kind: 'forgot', ref: null, text: null, section: 'level', how: 'archive' });
		expect(next.log.length).toBe(2);
		expect(JSON.stringify(a)).toBe(before); // the old one is untouched, for the undo
		const r = afterForget(a, 'rule.r1', NOW)!;
		expect(r.next.rules).toEqual([]);
		expect(r.next.forgotten[0].section).toBe('reminders');
		expect(afterForget(a, 'level.nothing', NOW)).toBe(null);
	});

	test('the change log stays at 20', () => {
		const log = Array.from({ length: 20 }, (_, i) => ({ at: '2026-11-01', kind: 'new' as const, ref: null, text: `t${i}`, section: 'goal' as const, how: null }));
		const { next } = afterForget(show({ log }), 'goal.exam', NOW)!;
		expect(next.log.length).toBe(20);
		expect(next.log[0].kind).toBe('forgot');
	});
});

describe('这周 and 每天', () => {
	const week = { from: '2026-11-16', to: '2026-11-22', mins: [35, 25, 30, 40, 50, 0, 0], minutes: 180, done: 11,
		mix: [['listening', 5], ['writing', 2], ['vocab', 3], ['grammar', 1]] as [never, number][], change: '听写数字：错 6 个 → 错 2 个', stuck: '写作的让步段', pattern: { text: '周三最容易断', noticed: true } };

	test('the week card: head, mix in two lines, bars with today, the three lines', () => {
		const w = weekView(week, '2026-11-20', ZH, 'Momo')!;
		expect(w.range).toBe('11-16 至 11-22');
		expect(w.head).toBe('学了 3 小时 · 做完 11 件');
		expect(w.mix).toEqual(['听力 5 · 写作 2', '词汇 3 · 语法 1']);
		// as in the design: 4 px, plus up to 56 px for the longest day
		expect(w.bars.map(b => b.h)).toEqual([43, 32, 38, 49, 60, 4, 4]);
		expect(w.bars.map(b => b.today)).toEqual([false, false, false, false, true, false, false]);
		expect(w.bars.map(b => b.zero)).toEqual([false, false, false, false, false, true, true]);
		expect(w.bars.map(b => b.label).join('')).toBe('一二三四五六日');
		expect(w.stats).toEqual([
			{ k: '最大变化', pre: '听写数字：错 6 个 → ', b: '错 2 个', tag: null },
			{ k: '还卡着', pre: '写作的让步段', b: '', tag: null },
			{ k: '规律', pre: '周三最容易断', b: '', tag: 'Momo 看出来的' },
		]);
		const e = weekView({ ...week, mins: [0, 0, 0, 0, 0, 0, 0], minutes: 95, done: 1, change: null, stuck: null, pattern: null, mix: [] }, '2026-11-30', EN, 'Momo')!;
		expect(e.range).toBe('Nov 16–22');
		expect(e.head).toBe('1 h 35 min · 1 task done');
		expect(e.bars.every(b => !b.today && b.h === 4)).toBe(true);
		expect(e.stats).toEqual([]);
		expect(e.mix).toEqual([]);
		expect(weekView(null, '2026-11-20', ZH, 'Momo')).toBe(null);
	});

	test('day cards: today marked, minutes only when known, the next step opens the mini app or the task page', () => {
		const cards = dayCards([
			{ day: '2026-11-20', min: 50, text: '模考听力 6.5 记进了计划。', did: ['模考听力 · 6.5'], next: { title: '语法练一节', taskId: 't9', app: 'grammar' }, changes: [], rest: null },
			{ day: '2026-11-19', min: null, text: null, did: [], next: { title: '写一篇 Task 2', taskId: 't3', app: null }, changes: [], rest: null },
			{ day: '2026-11-14', min: 0, text: null, did: [], next: null, changes: [], rest: '这天没学。' },
		], '2026-11-20', ZH);
		expect(cards[0]).toMatchObject({ meta: '11 月 20 日 周五 · 今天', min: '50 分钟', text: '模考听力 6.5 记进了计划。', did: ['模考听力 · 6.5'], nextLbl: '明天先做', next: { title: '语法练一节', go: { label: '去语法', app: 'grammar' } } });
		expect(cards[1]).toMatchObject({ meta: '11 月 19 日 周四', min: null, nextLbl: '第二天先做', next: { title: '写一篇 Task 2', go: { label: '去任务页', app: null } } });
		expect(cards[2]).toMatchObject({ min: null, rest: '这天没学。', next: null });
		expect(dayCards([{ day: '2026-11-20', min: 50, text: null, did: [], next: null, changes: [], rest: null }], '2026-11-20', EN)[0].meta).toBe('Nov 20 · Today');
		expect(dayCards([{ day: '2026-11-20', min: 50, text: null, did: [], next: { title: 'x', taskId: null, app: 'dictation' }, changes: [], rest: null }], '2026-11-20', EN)[0].next?.go).toEqual({ label: 'Dictation', app: 'dictation' });
	});

	test('the learner\'s day is the one on this device', () => {
		expect(localDay(new Date(2026, 10, 21, 0, 30))).toBe('2026-11-21');
		expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
	});
});

describe('空的时候', () => {
	test('a new learner: every pane empty', () => {
		expect(paneEmpty(empty())).toEqual({ ov: true, me: true, sk: true, dy: true });
	});
	test('one remembered line fills 总览 and 关于你 only', () => {
		const a = empty();
		a.sections[0].items = sections()[0].items;
		expect(paneEmpty(a)).toEqual({ ov: false, me: false, sk: true, dy: true });
	});
	test('a score fills 各科 and 总览; a reminder rule counts as a line about you; a day fills 每天', () => {
		expect(paneEmpty({ ...empty(), subjects: show().subjects })).toEqual({ ov: false, me: true, sk: false, dy: true });
		expect(paneEmpty({ ...empty(), rules: [{ ruleId: 'r', text: 't', quote: null, at: '2026-11-20', by: 'learner', evidence: null }] }).me).toBe(false);
		expect(paneEmpty({ ...empty(), days: [{ day: '2026-11-20', min: 10, text: null, did: ['x'], next: null, changes: [], rest: null }] })).toEqual({ ov: false, me: true, sk: true, dy: false });
	});
});
