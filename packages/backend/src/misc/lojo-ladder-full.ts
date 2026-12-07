/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 阅读整套卷（路线图 2026-11-27；创始人 00:59 同意，02:40 选了 B 考场）：闯关「阅读」线不再一档一档考 10 题，
// 而是考一整套 3 篇 40 题 60 分钟，按官方换算表给分。这里只有规矩，不连数据库。
//
// 规矩：
// - 每套一人只考一次，按套号给第一套没考过的。开考用掉今天 1 次考试机会（和听力、词汇合计每天 5 次）。
// - 60 分钟从开考算，关了页面、断网时间照走；截止后再宽 90 秒，过了只按存下的答案判。
// - 分数 = 答对几题按官方学术类阅读换算表换成分；不到 10 题显示「4.0 以下」，平均时按 3.5 算（官方表只到 4.0）。
// - 段位 = 最近两套平均，往下取到半分（6.5 和 7.0 → 6.75 → 6.5）；只考了一套就按这一套，标「暂定」。
// - 交卷后不给看答案，只给每类题对了几道（答案传出去，这套卷就量不准了）。

import { ANSWER_MAX, markSet, publicGroups, publicPassage } from '@/misc/lojo-gates.js';
import type { GateFull, GateGroup } from '@/misc/lojo-gates.js';
import { ladderExamsLeft } from '@/misc/lojo-ladder.js';
import type { LadderState } from '@/misc/lojo-ladder.js';

export type { GateFull, GateFullPart } from '@/misc/lojo-gates.js';

// 阅读线（课程里的第 2 条线）
export const FULL_LINE = 2;

/* ---------- 换算、段位 ---------- */

// 官方学术类阅读：答对几题起 → 几分（剑桥雅思官方书、IELTS 官网公布的换算表）。最后一档是我们加的「4.0 以下」。
export const FULL_READING_TABLE: readonly (readonly [number, number])[] = [
	[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [0, 3.5],
];
export const FULL_BELOW = 3.5;

export function fullBand(score: number): number {
	return FULL_READING_TABLE.find(([min]) => score >= min)?.[1] ?? FULL_BELOW;
}

export function fullBandLabel(band: number): string {
	return band < 4 ? '4.0 以下' : band.toFixed(1);
}

export const floorHalf = (x: number) => Math.floor(x * 2) / 2;

// 考过的一套：哪套、哪天开考（北京时间）、答对几题、几分、什么时候交的
export type FullRecord = { set: string; day: string; score: number; total: number; band: number; at: number };
export type FullRank = { band: number; label: string; provisional: boolean; sets: string[] };

export function fullRank(records: FullRecord[]): FullRank | null {
	const last = [...records].sort((a, b) => a.at - b.at).slice(-2);
	if (last.length === 0) return null;
	const band = floorHalf(last.reduce((s, r) => s + r.band, 0) / last.length);
	return { band, label: fullBandLabel(band), provisional: last.length < 2, sets: last.map(r => r.set) };
}

/* ---------- 抽卷、开考、限时 ---------- */

// 第一套没考过的（按套号），只看阅读线的
export function fullPick(fulls: GateFull[], taken: string[]): GateFull | null {
	return [...fulls].filter(f => f.line === FULL_LINE && !taken.includes(f.id)).sort((a, b) => a.id.localeCompare(b.id))[0] ?? null;
}

export function fullCanStart(state: LadderState, today: string, next: GateFull | null): { ok: true } | { ok: false; why: 'none' | 'exams' } {
	if (next == null) return { ok: false, why: 'none' };
	if (ladderExamsLeft(state, today) <= 0) return { ok: false, why: 'exams' };
	return { ok: true };
}

export const FULL_GRACE_MS = 90_000;

export function fullDeadline(startedAt: Date, minutes: number): number {
	return startedAt.getTime() + minutes * 60 * 1000;
}

// 这时候交来的答案（或者随手存的）还收不收
export function fullAccepts(now: number, startedAt: Date, minutes: number): boolean {
	return now <= fullDeadline(startedAt, minutes) + FULL_GRACE_MS;
}

/* ---------- 给考生的卷子 ---------- */

// 没有答案、标签，文章里不标答案在哪段；配对题的例子照给（原卷上就印着）
export function publicFull(full: GateFull) {
	return {
		id: full.id, time: full.time, total: full.total,
		parts: full.parts.map(p => ({
			passage: publicPassage({ passage: p.passage })!,
			groups: publicGroups({ groups: p.groups }, name => name).map((g, i) => ({ ...g, example: p.groups[i].example ?? null })),
		})),
	};
}

/* ---------- 判分 ---------- */

// 题型叫什么，用官方的叫法。卷子上写了 kind 就用它（比如「全文主旨单选」）。
export function fullKindOf(g: GateGroup): string {
	if (g.kind != null && g.kind !== '') return g.kind;
	const en = g.instructions.en.toLowerCase();
	switch (g.type) {
		case 'judge': return g.letters[0] === 'YES' ? '作者观点 YES / NO / NOT GIVEN' : '判断 TRUE / FALSE / NOT GIVEN';
		case 'form':
			return /summary/.test(en) ? '摘要填空' : /notes/.test(en) ? '笔记填空' : /table/.test(en) ? '表格填空'
				: /flow-?chart/.test(en) ? '流程图填空' : /diagram/.test(en) ? '图表填空' : /sentence/.test(en) ? '句子填空' : '填空';
		case 'bank': return '摘要选词填空';
		case 'match':
			if (g.letters[0] === 'i') return '段落标题配对';
			if (g.options.length === 0) return '段落信息配对';
			if (/ending/.test(en)) return '句子结尾配对';
			if (/person|people/.test(en)) return '人名配对';
			return '配对';
		case 'multi': return g.items[0]?.n.length === 3 ? '选三个' : '选两个';
		case 'choice': return '单选';
		default: return '其他';
	}
}

export type FullKind = { kind: string; right: number; total: number };
// 每题对错只留在服务器：交卷后不给看答案
export type FullMark = { n: number; correct: boolean; given: string };

export function markFull(full: GateFull, answers: { n: number; value: string }[]) {
	const given = new Map(answers.map(a => [a.n, a.value.slice(0, ANSWER_MAX)]));
	const { score, items } = markSet({ groups: full.parts.flatMap(p => p.groups) }, given);
	const ok = new Map(items.map(i => [i.n, i.correct]));
	const count = (groups: GateGroup[]) => {
		const ns = groups.flatMap(g => g.items.flatMap(i => i.n));
		return { right: ns.filter(n => ok.get(n) === true).length, total: ns.length };
	};
	const kinds: FullKind[] = [];
	for (const g of full.parts.flatMap(p => p.groups)) {
		const kind = fullKindOf(g), c = count([g]);
		const had = kinds.find(k => k.kind === kind);
		if (had) { had.right += c.right; had.total += c.total; } else kinds.push({ kind, ...c });
	}
	return {
		score, total: items.length, kinds,
		parts: full.parts.map(p => count(p.groups)),
		marks: items.map((i): FullMark => ({ n: i.n, correct: i.correct, given: i.given })),
	};
}

// 结果页「先补这两块」：对得最少的两类（比例低的先；一样低，题多的先），全对的不算
export function fullWeak(kinds: FullKind[]): FullKind[] {
	return kinds.filter(k => k.right < k.total)
		.sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total)
		.slice(0, 2);
}
