/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 闯关新样子（2026-11-21 上）：听力、阅读、词汇三条考场线，一档一档往上考段位。这里只有规矩，不连数据库。
//
// 规矩（创始人 2026-11-20、11-21 定，路线图转来）：
// - 每一档考两场。第 1 场过了亮半枚徽章；最早隔天换一套没见过的卷子复核，复核也过了才升一档、放晋级动画。
//   复核没过，第 1 场的「过」也作废。
// - 没过：这一站明天再开；没过的当天练完推荐的一组，能再考 1 次（每站每天最多 1 次；等待期中间那几天练了也不能提前考）。
//   又没过：等 1、2、4、7 天；升了一档重新算。
// - 每天 5 次考试机会（心），三条线合计，开考就用掉 1 次。
// - 一天按北京时间零点算。「跳到明天」（只给创始人的号）把这个人的「今天」往后挪一天。
// - 人人从最低一档考起：听力、阅读 4.0，词汇 5000。

import { addDays, dayOf, daysBetween } from '@/misc/lojo-quest.js';
import type { GateCourse, GateSet } from '@/misc/lojo-gates.js';
import type { FullRecord } from '@/misc/lojo-ladder-full.js';

export const LADDER_LINES = ['listening', 'reading', 'vocab'] as const;
export type LadderLine = typeof LADDER_LINES[number];
export type LadderGateLine = Exclude<LadderLine, 'vocab'>;

const BAND = ['4.0', '4.5', '5.0', '5.5', '6.0', '6.5', '7.0', '7.5', '8.0'];
export const LADDER_BANDS: Record<LadderLine, readonly string[]> = {
	listening: BAND,
	reading: BAND,
	vocab: ['5000', '6000', '7000', '8000', '9000', '10000'],
};

// 听力、阅读每一档用哪一站的题。阅读 5.5 用 1.4 ↔ 2.4 换乘站只考阅读的那几套（G–K）。
const STATIONS: Record<LadderGateLine, readonly string[]> = {
	listening: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9'],
	reading: ['2.1', '2.2', '2.3', '1.4', '2.5', '2.6', '2.7', '2.8', '2.9'],
};
const GATE_LINE: Record<LadderGateLine, number> = { listening: 1, reading: 2 };

export const LADDER_WAIT = [1, 2, 4, 7] as const;
export const LADDER_DAILY = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isLadderLine(v: unknown): v is LadderLine {
	return typeof v === 'string' && (LADDER_LINES as readonly string[]).includes(v);
}

export function ladderStation(line: LadderGateLine, band: number): string | null {
	return STATIONS[line][band] ?? null;
}

// 这一档能抽的卷：只算这一条线的套题（一半听力一半阅读的 1.4 D–F 两条线都不用）
export function ladderSets(course: GateCourse, line: LadderGateLine, band: number): GateSet[] {
	const station = ladderStation(line, band), n = GATE_LINE[line];
	if (station == null) return [];
	return course.sets.filter(s => s.station === station && s.lines.length === 1 && s.lines[0] === n);
}

/* ---------- 存档 ---------- */

export type LadderRound = { day: string; score: number; total: number };
export type LadderUp = { band: string; p1: LadderRound; p2: LadderRound };
export type LadderLineState = {
	// 已经拿到的那一档（LADDER_BANDS 的下标），-1 = 还没有
	ver: number;
	// 第 1 场过了，等复核
	half: LadderRound | null;
	// 连着没过几次（升一档清零）
	fails: number;
	failDay: string | null;
	failAt: number | null;
	// 这一站哪天再开
	openDay: string | null;
	// 哪天用过「练完一组再考 1 次」
	retryDay: string | null;
	// 阅读：没过以后点「我读完了」的时间（分级阅读在站外，记不下是谁读完的，先靠自己点）
	readAt: number | null;
	ups: LadderUp[];
	// 阅读整套卷（2026-11-27 起）：考过的每一套，段位按最近两套算（misc/lojo-ladder-full.ts）
	fulls: FullRecord[];
};
export type LadderState = {
	v: 1;
	lines: Record<LadderLine, LadderLineState>;
	// 今天开过几场（三条线合计）
	examDay: string | null;
	exams: number;
	// 「跳到明天」跳过几天
	offset: number;
};

const newLine = (): LadderLineState => ({ ver: -1, half: null, fails: 0, failDay: null, failAt: null, openDay: null, retryDay: null, readAt: null, ups: [], fulls: [] });

export function ladderNew(): LadderState {
	return { v: 1, lines: { listening: newLine(), reading: newLine(), vocab: newLine() }, examDay: null, exams: 0, offset: 0 };
}

const isFullRecord = (r: unknown): r is FullRecord => {
	const x = r as Partial<FullRecord> | null;
	return x != null && typeof x === 'object' && typeof x.set === 'string' && typeof x.day === 'string'
		&& typeof x.score === 'number' && typeof x.total === 'number' && typeof x.band === 'number' && typeof x.at === 'number';
};

// 数据库里读出来的存档：缺的补上，坏的不要
export function ladderOf(raw: unknown): LadderState {
	const s = ladderNew();
	if (raw == null || typeof raw !== 'object') return s;
	const r = raw as Partial<LadderState>;
	for (const line of LADDER_LINES) {
		const l = r.lines?.[line];
		if (l != null && typeof l === 'object') s.lines[line] = { ...newLine(), ...l, ups: Array.isArray(l.ups) ? l.ups : [], fulls: Array.isArray(l.fulls) ? l.fulls.filter(isFullRecord) : [] };
	}
	if (typeof r.examDay === 'string') s.examDay = r.examDay;
	if (typeof r.exams === 'number') s.exams = r.exams;
	if (typeof r.offset === 'number') s.offset = r.offset;
	return s;
}

const copy = (s: LadderState): LadderState => JSON.parse(JSON.stringify(s));

export function ladderToday(state: LadderState, now: Date): string {
	return dayOf(new Date(now.getTime() + state.offset * DAY_MS));
}

export function ladderExamsLeft(state: LadderState, today: string): number {
	return state.examDay === today ? Math.max(0, LADDER_DAILY - state.exams) : LADDER_DAILY;
}

/* ---------- 现在在哪一步 ---------- */

// k-now 能考第 1 场 · k-retry 练完一组能再考 1 次 · k-cool 没过等着 · f-wait 第 1 场过了等复核 · f-now 今天能复核 · all 全部拿下
export type LadderPhase = 'k-now' | 'k-retry' | 'k-cool' | 'f-wait' | 'f-now' | 'all';

// 今天还能不能「练完一组再考 1 次」：只有没过的那一天，每站每天 1 次
export function ladderRetryOpen(l: LadderLineState, today: string): boolean {
	return l.openDay != null && l.openDay > today && l.failDay === today && l.retryDay !== today;
}

// practiced：没过以后练完了推荐的一组
export function ladderPhase(line: LadderLine, l: LadderLineState, today: string, practiced: boolean): LadderPhase {
	if (l.ver >= LADDER_BANDS[line].length - 1) return 'all';
	if (l.half != null) return l.half.day < today ? 'f-now' : 'f-wait';
	if (l.openDay != null && l.openDay > today) return ladderRetryOpen(l, today) && practiced ? 'k-retry' : 'k-cool';
	return 'k-now';
}

export type LadderStartCheck =
	| { ok: true; round: 1 | 2; retry: boolean; band: number }
	| { ok: false; why: 'all' | 'cool' | 'wait' | 'exams' };

export function ladderCanStart(state: LadderState, line: LadderLine, today: string, practiced: boolean): LadderStartCheck {
	const l = state.lines[line];
	const phase = ladderPhase(line, l, today, practiced);
	if (phase === 'all') return { ok: false, why: 'all' };
	if (phase === 'k-cool') return { ok: false, why: 'cool' };
	if (phase === 'f-wait') return { ok: false, why: 'wait' };
	if (ladderExamsLeft(state, today) <= 0) return { ok: false, why: 'exams' };
	return { ok: true, round: phase === 'f-now' ? 2 : 1, retry: phase === 'k-retry', band: l.ver + 1 };
}

// 开考：用掉今天 1 次考试机会；「再考 1 次」记下今天用过了
export function ladderSpend(state: LadderState, line: LadderLine, today: string, retry: boolean): LadderState {
	const s = copy(state);
	s.exams = s.examDay === today ? s.exams + 1 : 1;
	s.examDay = today;
	if (retry) s.lines[line].retryDay = today;
	return s;
}

/* ---------- 练习场：没过的当天练完一组，能再考 1 次 ---------- */

// 每条线没过以后去哪练（路线图站表 11-20）。counts：这些小程序报上来的「练完一组」（lojo/quest/refill，至少 10 题、2 分钟）
// 才算；阅读的分级阅读在站外，self = 读完自己点「我读完了」。
export type LadderPractice = { app: 'dictation' | 'synonym-match' | 'read' | 'vocab'; href: string; grade: number | null; self: boolean; counts: string[] };
const VOCAB_LINE: Record<string, string> = { 5000: '5.4', 6000: '5.5', 7000: '5.6', 8000: '5.7', 9000: '5.8', 10000: '5.9' };

export function ladderPractice(line: LadderLine, target: string): LadderPractice {
	if (line === 'reading') {
		const n = parseFloat(target);
		return { app: 'read', href: 'https://vibes.college/read/artisan/', grade: n <= 5 ? 5 : n <= 6 ? 6 : n <= 7 ? 7 : 8, self: true, counts: [] };
	}
	if (line === 'vocab') return { app: 'vocab', href: `/apps/vocab/${VOCAB_LINE[target] ?? '5.9'}?tab=practice`, grade: null, self: false, counts: ['vocab'] };
	// 听力 5.5–6.5 常错在题目换了说法认不出：同义词连连看；别的档去听写
	const n = parseFloat(target);
	const synonym = n >= 5.5 && n <= 6.5;
	return { app: synonym ? 'synonym-match' : 'dictation', href: synonym ? '/apps/synonym/' : '/apps/dictation/', grade: null, self: false, counts: ['dictation', 'synonym-match'] };
}

// sets：这个人报上来的练完的组（小程序名、时间）。只看没过以后、没过的那一天。
export function ladderPracticed(line: LadderLine, l: LadderLineState, today: string, sets: { app: string; at: number }[]): boolean {
	if (!ladderRetryOpen(l, today) || l.failAt == null) return false;
	const failAt = l.failAt;
	if (line === 'reading') return l.readAt != null && l.readAt > failAt;
	const counts = ladderPractice(line, LADDER_BANDS[line][l.ver + 1] ?? '').counts;
	return sets.some(x => x.at > failAt && counts.includes(x.app));
}

// 阅读点「我读完了」：只有没过的那一天、还没用过再考的时候能点。不能点：null
export function ladderReadDone(state: LadderState, line: LadderLine, today: string, at: number): LadderState | null {
	if (line !== 'reading' || !ladderRetryOpen(state.lines.reading, today)) return null;
	const s = copy(state);
	s.lines.reading.readAt = at;
	return s;
}

/* ---------- 交卷以后 ---------- */

export type LadderOutcome =
	| { kind: 'half'; band: string }
	| { kind: 'up'; up: LadderUp; from: string | null }
	| { kind: 'fail'; band: string; wait: number; openDay: string; voided: boolean };

// day：这一场开考的那一天（过了零点才交、或者零点后按已经答的判，都算开考那天）
export function ladderResult(state: LadderState, line: LadderLine, round: 1 | 2, r: { day: string; score: number; total: number; passed: boolean; at: number }): { state: LadderState; outcome: LadderOutcome } {
	const s = copy(state);
	const l = s.lines[line];
	const bands = LADDER_BANDS[line];
	const band = bands[l.ver + 1] ?? bands[bands.length - 1];
	const mark: LadderRound = { day: r.day, score: r.score, total: r.total };
	if (r.passed && round === 1) {
		l.half = mark;
		return { state: s, outcome: { kind: 'half', band } };
	}
	if (r.passed && round === 2 && l.half != null) {
		const up: LadderUp = { band, p1: l.half, p2: mark };
		const from = l.ver >= 0 ? bands[l.ver] : null;
		l.ver++;
		l.ups.push(up);
		l.half = null;
		l.fails = 0;
		l.failDay = null;
		l.failAt = null;
		l.openDay = null;
		l.retryDay = null;
		l.readAt = null;
		return { state: s, outcome: { kind: 'up', up, from } };
	}
	const voided = l.half != null;
	l.fails++;
	const wait = LADDER_WAIT[Math.min(l.fails - 1, LADDER_WAIT.length - 1)];
	l.half = null;
	l.failDay = r.day;
	l.failAt = r.at;
	l.openDay = addDays(r.day, wait);
	return { state: s, outcome: { kind: 'fail', band, wait, openDay: l.openDay, voided } };
}

/* ---------- 给页面的 ---------- */

// 等的天数怎么说（试玩稿的 coolLabel）
export function ladderWaitLabel(days: number): string {
	return days <= 1 ? '明天再开' : days >= 7 ? '一周后再开' : `${days} 天后再开`;
}

// 线路标签上的小字（试玩稿的 tabTag）
function tagOf(phase: LadderPhase, wait: number): string {
	switch (phase) {
		case 'k-now': case 'k-retry': return '今天';
		case 'f-now': return '复核';
		case 'f-wait': return '明天';
		case 'k-cool': return wait <= 1 ? '明天' : wait >= 7 ? '一周后' : `${wait} 天后`;
		case 'all': return '✓';
	}
}

export type LadderLineView = {
	line: LadderLine; phase: LadderPhase; bands: readonly string[];
	ver: number; band: string | null; target: string | null;
	half: LadderRound | null; fails: number;
	wait: number; waitLabel: string; tag: string;
	// 没过的当天：还能不能练完一组再考 1 次
	retryOpen: boolean; retryUsed: boolean; practiced: boolean;
	practice: LadderPractice | null;
	ups: LadderUp[];
};

export function ladderLineView(state: LadderState, line: LadderLine, today: string, practiced: boolean): LadderLineView {
	const l = state.lines[line];
	const bands = LADDER_BANDS[line];
	const phase = ladderPhase(line, l, today, practiced);
	const wait = l.openDay != null && l.openDay > today ? daysBetween(today, l.openDay) : 0;
	return {
		line, phase, bands, ver: l.ver,
		band: l.ver >= 0 ? bands[l.ver] : null,
		target: bands[l.ver + 1] ?? null,
		half: l.half, fails: l.fails,
		wait, waitLabel: wait > 0 ? ladderWaitLabel(wait) : '', tag: tagOf(phase, wait),
		retryOpen: ladderRetryOpen(l, today), retryUsed: l.failDay === today && l.retryDay === today, practiced,
		practice: bands[l.ver + 1] != null ? ladderPractice(line, bands[l.ver + 1]) : null,
		ups: l.ups,
	};
}
