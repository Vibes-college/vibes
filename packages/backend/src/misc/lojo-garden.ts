/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 成长（园，/apps/yuan/）点 ✓ 时问社区：这一块挂的关，这个人过了没有（创始人 2026-12-07：做完关回园里不自动勾，
// 学员自己点 ✓，系统只判断他过没过）。哪块挂哪一关、过线是多少分是内容，留在园里（courses/english/ielts/yuan/weeks.json）；
// 社区只回答三种记录：
//   sets  套题（1.4-A）：这一套有一次交卷过线（lojo_gate_attempt，闯关和天梯都算）
//   fulls 整套卷（R01）：考过的最高分（lojo_ladder 阅读那条线的 fulls）
//   cells 练习地图的格子（2-2）：真过过（定级考点亮的不算），和最近一次过的时间（同一格挂两周时，园拿它判断第二周有没有再过一次）

export const GROW_ASK_MAX = 200;

const SET = /^\d{1,2}\.\d{1,2}-[A-Z]$/;
const FULL = /^[LR]\d{2}$/;
const CELL = /^\d{1,2}-(\d{1,2}|boss)$/;

export type GrowAsk = { sets: string[]; fulls: string[]; cells: string[] };
export type GrowLevel = { passedAt?: string; lastPassAt?: string; lastAt?: string; placed?: boolean; stars?: number };
export type GrowFacts = {
	sets: { setId: string; passed: boolean | null }[];
	fulls: { set: string; score: number }[];
	levels: Record<string, GrowLevel | undefined>;
};
export type GrowPassed = { sets: string[]; fulls: { set: string; best: number }[]; cells: { id: string; at: string }[] };

function pick(list: unknown, re: RegExp): string[] {
	if (!Array.isArray(list)) return [];
	const out: string[] = [];
	for (const x of list) {
		if (typeof x === 'string' && re.test(x) && !out.includes(x)) out.push(x);
		if (out.length >= GROW_ASK_MAX) break;
	}
	return out;
}

export function growAsk(ps: { sets?: unknown; fulls?: unknown; cells?: unknown }): GrowAsk {
	return { sets: pick(ps.sets, SET), fulls: pick(ps.fulls, FULL), cells: pick(ps.cells, CELL) };
}

export function growPassed(ask: GrowAsk, facts: GrowFacts): GrowPassed {
	const passedSets = new Set(facts.sets.filter(a => a.passed === true).map(a => a.setId));

	const fulls: GrowPassed['fulls'] = [];
	for (const set of ask.fulls) {
		const scores = facts.fulls.filter(f => f.set === set).map(f => f.score);
		if (scores.length > 0) fulls.push({ set, best: Math.max(...scores) });
	}

	const cells: GrowPassed['cells'] = [];
	for (const id of ask.cells) {
		const l = facts.levels[id];
		// a real pass clears `placed` (LojoQuestService), so placed + passedAt is a level the placement test lit
		if (l == null || l.passedAt == null || l.placed) continue;
		const at = [l.passedAt, l.lastPassAt].filter((t): t is string => typeof t === 'string').sort().at(-1)!;
		cells.push({ id, at });
	}

	return { sets: ask.sets.filter(s => passedSets.has(s)), fulls, cells };
}
