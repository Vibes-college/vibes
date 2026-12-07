/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 闯关新样子（2026-11-21）的听力、阅读考卷页用的：服务器给的样子、存答案的格式、页面上的字。
// 规矩全在服务器（packages/backend/src/misc/lojo-ladder.ts），这里只照着显示。
import { itemKey } from './player.js';
import type { GateAnswer, GateAnswers, GateAttempt, GateGroup, GateResult } from './player.js';
import type { FullAttempt, FullOutcome, FullView } from './full.js';
import { learnLang } from '@/lojo/learn-lang.js';
import { misskeyApi } from '@/utility/misskey-api.js';

export type LadderLine = 'listening' | 'reading' | 'vocab';
export type LadderPhase = 'k-now' | 'k-retry' | 'k-cool' | 'f-wait' | 'f-now' | 'all';

export type LadderLineView = {
	line: LadderLine;
	phase: LadderPhase;
	band: string | null;
	target: string | null;
	ready: boolean;
	open: string | null;
	// 阅读有整套卷时（2026-11-27）：段位、考过的几套、下一套
	full?: FullView | null;
};

export type LadderShow =
	| { on: false }
	| { on: true; today: string; exams: { left: number; max: number }; lines: LadderLineView[] };

export type LadderAttempt = {
	attemptId: string;
	line: LadderLine;
	band: string;
	round: number;
	retry: boolean;
	day: string;
	startedAt: string;
	progress: { answers?: GateAnswer[]; picks?: number[]; pos?: number };
	gate: GateAttempt | null;
	// 整套卷（阅读，2026-11-27）：卷子和服务器的钟；这时 gate 是 null
	full?: FullAttempt | null;
};

export type LadderRound = { day: string; score: number; total: number };

export type LadderOutcome =
	| { kind: 'half'; band: string }
	| { kind: 'up'; from: string | null; to: string; p1: LadderRound; p2: LadderRound }
	| { kind: 'fail'; band: string; wait: number; waitLabel: string; openDay: string; voided: boolean }
	| FullOutcome;

export type LadderSubmitted = {
	attemptId: string;
	line: LadderLine;
	band: string;
	round: number;
	retry: boolean;
	score: number;
	total: number;
	// 整套卷没有过不过，只有分数和段位
	passed: boolean | null;
	outcome: LadderOutcome;
	gate: GateResult | null;
};

// 交完卷回到闯关页：闯关页读这一条，放结果卡、半枚徽章或晋级动画（quest-ladder.js）
export const LADDER_DONE_KEY = 'vibes.ladder.done';

export function ladderShow(): Promise<LadderShow> {
	return misskeyApi('lojo/quest/ladder-show', {}) as unknown as Promise<LadderShow>;
}

// 开考（用掉今天 1 次考试机会）；这条线有没交的一场，就把那一场原样给回来，不再用机会
export function ladderStart(line: LadderLine): Promise<{ resumed: boolean; attempt: LadderAttempt }> {
	return misskeyApi('lojo/quest/ladder-start', { line }) as unknown as Promise<{ resumed: boolean; attempt: LadderAttempt }>;
}

export function ladderSave(attemptId: string, p: { answers?: GateAnswer[]; pos?: number }): Promise<unknown> {
	return misskeyApi('lojo/quest/ladder-save', { attemptId, ...p });
}

export function ladderSubmit(attemptId: string, answers: GateAnswer[]): Promise<LadderSubmitted> {
	return misskeyApi('lojo/quest/ladder-submit', { attemptId, answers }) as unknown as Promise<LadderSubmitted>;
}

// 存下的答案（每个题号一条）放回页面上的样子：多选题的几个字母放回它的第一个题号下面（answersPayload 倒过来）
export function answersFromPayload(groups: GateGroup[], saved: GateAnswer[] | undefined): GateAnswers {
	const out: GateAnswers = {};
	if (!Array.isArray(saved)) return out;
	const byN = new Map(saved.map(a => [a.n, a.value]));
	const multi = new Set<number>();
	for (const group of groups) {
		if (group.type !== 'multi') continue;
		for (const item of group.items) {
			const letters = item.n.map(n => byN.get(n) ?? '').filter(v => v !== '');
			for (const n of item.n) multi.add(n);
			if (letters.length > 0) out[itemKey(item)] = letters;
		}
	}
	for (const [n, value] of byN) {
		if (!multi.has(n) && value !== '') out[n] = value;
	}
	return out;
}

// 阅读：开考那一刻起算，关了页面也照样走
export function readingDeadline(startedAt: string, minutes: number | null | undefined): number {
	return Date.parse(startedAt) + (minutes ?? 20) * 60 * 1000;
}

const zh = {
	pageTitle: '闯关',
	line: { listening: '听力', reading: '阅读', vocab: '词汇' } as Record<LadderLine, string>,
	eyebrow: (line: string, band: string) => `${line} · 晋级 ${band}`,
	round1: '第 1 场',
	round2: '第 2 场 · 换卷复核',
	retry: '再考 1 次',
	round2Note: '这一场过了，才升一档；没过，第 1 场也不算了。',
	ruleResume: '关了页面、刷新、断网：回来接着做这一场，不再用考试机会。当天（北京时间零点前）没回来，按已经答了的判。',
	ruleQuit: '点「退出」就算交卷，按已经答了的判。',
	start: '开考',
	cost: (left: number, max: number) => `用掉今天 1 次考试机会（还剩 ${left}/${max} 次）`,
	resume: '接着考',
	resumeNote: '这一场还没交卷，接着做，不用再花考试机会。',
	back: '回到路上',
	quit: '退出',
	confirmQuit: '退出就算交卷，按已经答了的判。确定退出吗？',
	confirmQuitBlanks: (n: number) => `还有 ${n} 题没填。退出就算交卷，按已经答了的判。确定退出吗？`,
	meta: (total: number, pass: number) => `${total} 题，答对 ${pass} 题过`,
	off: '新闯关还没开。',
	notNow: '这一站现在还不能考，回到路上看看哪天开。',
	noExams: '今天的考试机会用完了，明天再来。',
	notReady: '这一档的卷子还没备好。',
	paperGone: '这一场的卷子找不到了，回到路上重新开考。',
	failed: '没连上服务器，检查一下网络再试。',
};

type Labels = typeof zh;

const en: Labels = {
	pageTitle: 'Quest',
	line: { listening: 'Listening', reading: 'Reading', vocab: 'Vocabulary' },
	eyebrow: (line, band) => `${line} · up to ${band}`,
	round1: 'Round 1',
	round2: 'Round 2 · a new paper',
	retry: 'One more try',
	round2Note: 'Pass this one to go up a band. If you don’t, round 1 no longer counts.',
	ruleResume: 'Closed the page, refreshed, lost the connection: come back and carry on with the same exam, at no extra chance. If you don’t come back before midnight (Beijing time), it is marked on the answers given.',
	ruleQuit: 'Tapping “Quit” hands the paper in, marked on the answers given.',
	start: 'Start the exam',
	cost: (left, max) => `Uses 1 of today’s exam chances (${left}/${max} left)`,
	resume: 'Carry on',
	resumeNote: 'This exam isn’t handed in yet. Carry on; it costs no new chance.',
	back: 'Back to the road',
	quit: 'Quit',
	confirmQuit: 'Quitting hands the paper in, marked on the answers given. Quit now?',
	confirmQuitBlanks: n => `${n} ${n === 1 ? 'question is' : 'questions are'} still blank. Quitting hands the paper in, marked on the answers given. Quit now?`,
	meta: (total, pass) => `${total} questions, ${pass} to pass`,
	off: 'The new quest isn’t open yet.',
	notNow: 'This exam isn’t open right now. Check the road for when it opens.',
	noExams: 'You have used today’s exam chances. Come back tomorrow.',
	notReady: 'The papers for this band aren’t ready yet.',
	paperGone: 'This exam’s paper can’t be found. Go back to the road and start again.',
	failed: 'Couldn’t reach the server. Check your connection and try again.',
};

export const ladderLabels: Labels = learnLang === 'zh' ? zh : en;
