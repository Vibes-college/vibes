/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 阅读整套卷考场（路线图 2026-11-27；创始人 02:40 选了 B「Vibes 纸本」）里不碰页面的部分：卷子的样子、计时和提醒、
// 哪题做了、交卷前的清单、划线、存在这台电脑上的东西、页面上的字。
// 规矩全在服务器（packages/backend/src/misc/lojo-ladder-full.ts），这里只照着显示。
import { answersPayload, formGaps, groupNumbers } from './player.js';
import type { GateAnswers, GateGroup, GatePassage } from './player.js';
import { learnLang } from '@/lojo/learn-lang.js';

/* ---------- 服务器给的样子 ---------- */

export type FullGroup = GateGroup & { example: { q: string; answer: string } | null };
export type FullPart = { passage: GatePassage; groups: FullGroup[] };
export type FullPaper = { id: string; time: number; total: number; parts: FullPart[] };
// 开考或接着考：deadline 和 now 都是服务器的钟
export type FullAttempt = { set: string; time: number; deadline: string; now: string; paper: FullPaper };
export type FullRank = { band: number; label: string; provisional: boolean; sets: string[] };
export type FullRecord = { set: string; day: string; score: number; total: number; band: number; label: string };
export type FullNext = { set: string; time: number; total: number; parts: number };
// 闯关页上阅读这条线：段位、考过的几套、下一套
export type FullView = { rank: FullRank | null; records: FullRecord[]; next: FullNext | null; sets: number };
export type FullKind = { kind: string; right: number; total: number };
export type FullOutcome = {
	kind: 'full';
	set: string;
	score: number;
	total: number;
	band: number;
	label: string;
	rank: FullRank;
	kinds: FullKind[];
	weak: FullKind[];
	parts: { right: number; total: number }[];
	usedSec: number;
	late: boolean;
};

/* ---------- 卷子 ---------- */

// 「R01」是第 1 套
export function setNumber(id: string): number | null {
	const m = /(\d+)$/.exec(id);
	return m ? Number(m[1]) : null;
}

// 每篇管哪几题：[第一题, 最后一题]
export function partRanges(parts: { groups: Pick<GateGroup, 'type' | 'items' | 'lines'>[] }[]): [number, number][] {
	return parts.map(p => {
		const ns = p.groups.flatMap(g => groupNumbers(g));
		return ns.length === 0 ? [0, -1] : [Math.min(...ns), Math.max(...ns)];
	});
}

export function partOf(ranges: [number, number][], n: number): number {
	return ranges.findIndex(([a, b]) => n >= a && n <= b);
}

export const rangeNumbers = ([a, b]: [number, number]): number[] => (b < a ? [] : Array.from({ length: b - a + 1 }, (_, i) => a + i));

// 段落标题配对（List of Headings，i、ii、iii…）：题目是「Paragraph B」，文章里第 B 段可以直接放标题
export const headingGroup = (g: Pick<GateGroup, 'type' | 'letters'>): boolean => g.type === 'match' && g.letters[0] === 'i';

export function headingParagraph(q: string | null): string | null {
	const m = /^\s*paragraph\s+([a-z])\s*$/i.exec(q ?? '');
	return m ? m[1].toUpperCase() : null;
}

// 笔记填空里，没有空格、不是 • 开头、不是表格的一行是小标题（加粗）
export function notesHeading(line: string): boolean {
	const t = line.trim();
	return t !== '' && !/^[•\-–]/.test(t) && formGaps([t]).length === 0 && !t.includes(' | ');
}

/* ---------- 作答 ---------- */

// 哪几题算做了（选两个的题：选 1 个算第一题做了，选满 2 个两题都算）
export function doneNumbers(groups: GateGroup[], answers: GateAnswers): Set<number> {
	return new Set(answersPayload(groups, answers).filter(a => a.value !== '').map(a => a.n));
}

// 判断题：点同一个就是取消
export const toggleJudge = (current: string | string[] | undefined, value: string): string => (current === value ? '' : value);

// 选两个：最多 max 个，满了再点别的不加（over 为真，页面上提醒一下）；点已选的就去掉
export function toggleMulti(current: string | string[] | undefined, letter: string, max: number): { next: string[]; over: boolean } {
	const now = Array.isArray(current) ? current : [];
	if (now.includes(letter)) return { next: now.filter(l => l !== letter), over: false };
	if (now.length >= max) return { next: [...now], over: true };
	return { next: [...now, letter].sort(), over: false };
}

// 交卷前的清单：没做的、标了回头看的，按题号排
export function confirmList(ranges: [number, number][], done: Set<number>, flags: Set<number>): { blanks: number[]; flagged: number[] } {
	const all = ranges.flatMap(rangeNumbers);
	return {
		blanks: all.filter(n => !done.has(n)),
		flagged: all.filter(n => flags.has(n)),
	};
}

/* ---------- 计时 ---------- */

export type TimeStage = 'ok' | 'warn' | 'low' | 'crit';

// 10 分钟起变色，5 分钟起变红、出提示条，1 分钟起跳得更快
export function timeStage(left: number): TimeStage {
	if (left <= 60) return 'crit';
	if (left <= 300) return 'low';
	if (left <= 600) return 'warn';
	return 'ok';
}

export type ClockEvent = 'ten' | 'five' | 'one' | 'tick';
const MARKS: [number, ClockEvent][] = [[600, 'ten'], [300, 'five'], [60, 'one']];

// 开考或回来那一刻已经过了的提醒（不补）
export const firedAt = (left: number): number[] => MARKS.map(([t]) => t).filter(t => left < t);

// 从 prev 秒走到 next 秒：跨过 10、5、1 分钟各提醒一次（一下子跨过几个，只提醒最近的那个），最后 10 秒每秒滴一下
export function clockEvents(prev: number, next: number, fired: number[]): { events: ClockEvent[]; fired: number[] } {
	if (!(next < prev)) return { events: [], fired };
	const crossed = MARKS.filter(([t]) => !fired.includes(t) && next <= t && prev > t);
	const events: ClockEvent[] = [];
	if (crossed.length > 0) events.push(crossed[crossed.length - 1][1]);
	if (next >= 1 && next <= 10) events.push('tick');
	return { events, fired: crossed.length > 0 ? [...fired, ...crossed.map(([t]) => t)] : fired };
}

// 「04:59」：分和秒都补成两位，60 分钟写「60:00」
export function mmss(sec: number): string {
	const s = Math.max(0, Math.floor(sec));
	return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// 截止时间换成这台设备的钟：按服务器说的「还剩多久」算，手机时间不准也不影响
export function deadlineFrom(deadline: string, serverNow: string, localNow: number): number {
	return localNow + (Date.parse(deadline) - Date.parse(serverNow));
}

/* ---------- 划线（文章里一段的字，从第几个到第几个） ---------- */

export type Span = [number, number];

// 加一段：连着的、叠着的并成一段
export function addSpan(spans: Span[], a: number, b: number): Span[] {
	let lo = Math.min(a, b), hi = Math.max(a, b);
	if (lo === hi) return spans;
	const keep: Span[] = [];
	for (const s of spans) {
		if (s[0] <= hi && s[1] >= lo) {
			lo = Math.min(lo, s[0]);
			hi = Math.max(hi, s[1]);
		} else {
			keep.push(s);
		}
	}
	return [...keep, [lo, hi] as Span].sort((x, y) => x[0] - y[0]);
}

// 点一段就去掉那一段
export const removeSpanAt = (spans: Span[], at: number): Span[] => spans.filter(([a, b]) => !(at >= a && at < b));

// 切成要不要标亮的几截；at 是这一截从第几个字起
export function textSegments(text: string, spans: Span[]): { text: string; hl: boolean; at: number }[] {
	const out: { text: string; hl: boolean; at: number }[] = [];
	let i = 0;
	for (const [a0, b0] of [...spans].sort((x, y) => x[0] - y[0])) {
		const a = Math.max(i, Math.min(a0, text.length)), b = Math.min(b0, text.length);
		if (b <= a) continue;
		if (a > i) out.push({ text: text.slice(i, a), hl: false, at: i });
		out.push({ text: text.slice(a, b), hl: true, at: a });
		i = b;
	}
	if (i < text.length) out.push({ text: text.slice(i), hl: false, at: i });
	return out;
}

// 左右分栏：文章那边最少 30%、最多 72%
export function clampSplit(x: number): number {
	if (!Number.isFinite(x)) return 0.5;
	return Math.min(0.72, Math.max(0.3, x));
}

/* ---------- 存在这台电脑上的：回头看、每篇用时、划线 ---------- */

export type FullLocal = { flags: number[]; times: number[]; marks: Record<string, Span[]> };

const localKey = (attemptId: string) => `vibes.full.${attemptId}`;

export function loadLocal(attemptId: string, parts = 3): FullLocal {
	const empty: FullLocal = { flags: [], times: Array(parts).fill(0), marks: {} };
	let raw: unknown;
	try {
		raw = JSON.parse(window.localStorage.getItem(localKey(attemptId)) ?? 'null');
	} catch {
		return empty;
	}
	if (raw == null || typeof raw !== 'object') return empty;
	const v = raw as Record<string, unknown>;
	const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
	const flags = Array.isArray(v.flags) ? v.flags.filter((x): x is number => Number.isInteger(x)) : [];
	const times = empty.times.map((_, i) => (Array.isArray(v.times) ? num(v.times[i]) : 0));
	const marks: Record<string, Span[]> = {};
	if (v.marks != null && typeof v.marks === 'object') {
		for (const [k, list] of Object.entries(v.marks as Record<string, unknown>)) {
			if (!Array.isArray(list)) continue;
			const ok = list.filter((s): s is Span => Array.isArray(s) && s.length === 2 && Number.isInteger(s[0]) && Number.isInteger(s[1]) && s[0] < s[1]);
			if (ok.length > 0) marks[k] = ok;
		}
	}
	return { flags, times, marks };
}

export function saveLocal(attemptId: string, data: FullLocal): void {
	try {
		window.localStorage.setItem(localKey(attemptId), JSON.stringify(data));
	} catch { /* 存不了：只是这台电脑上不记 */ }
}

export function dropLocal(attemptId: string): void {
	try {
		window.localStorage.removeItem(localKey(attemptId));
	} catch { /* 没关系 */ }
}

/* ---------- 声音（跟着闯关的开关） ---------- */

const SOUND_KEY = 'vibesQuestSound';

export function soundOn(): boolean {
	try {
		return window.localStorage.getItem(SOUND_KEY) !== '0';
	} catch {
		return true;
	}
}

export function setSound(on: boolean): void {
	try {
		window.localStorage.setItem(SOUND_KEY, on ? '1' : '0');
	} catch { /* 存不了就只管这一次 */ }
}

export type FullSound = 'tap' | 'page' | 'warn' | 'tick' | 'stamp' | 'pass';

export function play(name: FullSound, volume = 0.6): void {
	if (!soundOn()) return;
	try {
		const a = new Audio(`/lojo-assets/quest/sounds/${name}.mp3`);
		a.volume = volume;
		a.play().catch(() => { /* 现在不让放：不出声 */ });
	} catch { /* 没有声音也能考 */ }
}

/* ---------- 结果 ---------- */

// 题型的英文叫法（服务器给的是中文）
const KIND_EN: Record<string, string> = {
	'判断 TRUE / FALSE / NOT GIVEN': 'True / False / Not Given',
	'作者观点 YES / NO / NOT GIVEN': 'Yes / No / Not Given',
	'摘要填空': 'Summary completion',
	'笔记填空': 'Note completion',
	'表格填空': 'Table completion',
	'流程图填空': 'Flow-chart completion',
	'图表填空': 'Diagram labelling',
	'句子填空': 'Sentence completion',
	'填空': 'Completion',
	'摘要选词填空': 'Summary completion (word box)',
	'段落标题配对': 'Matching headings',
	'段落信息配对': 'Matching information',
	'句子结尾配对': 'Matching sentence endings',
	'人名配对': 'Matching features',
	'配对': 'Matching',
	'选两个': 'Multiple choice (two answers)',
	'选三个': 'Multiple choice (three answers)',
	'单选': 'Multiple choice',
	'其他': 'Other',
};

export const kindName = (kind: string): string => (learnLang === 'zh' ? kind : KIND_EN[kind] ?? kind);

export type KindRow = { kind: string; name: string; right: number; total: number; pct: number; weak: boolean };

// 每类题按卷子上的顺序；对得最少的两类（服务器挑的）标「先补」
export function kindRows(kinds: FullKind[], weak: FullKind[]): KindRow[] {
	const weakNames = new Set(weak.map(w => w.kind));
	return kinds.map(k => ({
		kind: k.kind,
		name: kindName(k.kind),
		right: k.right,
		total: k.total,
		pct: k.total > 0 ? Math.round((k.right / k.total) * 100) : 0,
		weak: weakNames.has(k.kind),
	}));
}

/* ---------- 页面上的字 ---------- */

const zh = {
	kicker: '雅思学术类阅读 · 整套卷',
	setTitle: (n: number | null) => (n == null ? '整套卷' : `第 ${n} 套`),
	momo: 'Momo：这套是你的第一把尺子，量一次就作数。不会的先跳过，最后 5 分钟我叫你。',
	facts: (parts: number, total: number, time: number) => [`${parts} 篇文章`, `${total} 道题`, `${time} 分钟`],
	rulesTitle: '开考前看一眼',
	rules: [
		'每人只能考一次。开考后不能重来，这次的分数直接算进段位。',
		'60 分钟三篇共用，不能暂停。先做哪篇、哪篇多花时间，你自己定。',
		'中途离开，时间照走。切到别的 App、锁屏、关掉页面，倒计时都不停，回来接着做。',
		'到 0 自动交卷。没做的题算错。',
		'交卷后能看到分数和每类题对了几道，不给看答案。答案传出去，这套卷就量不准了。',
	],
	tip: '建议用电脑，找一段不被打扰的 60 分钟。手机也能考，文章和题目要来回切。',
	hold: '按住 1 秒开考',
	holdShort: '按住 1 秒才会开考，防止手滑',
	cost: (left: number, max: number) => `用掉今天 1 次考试机会（还剩 ${left}/${max} 次）`,
	notNow: '先不考，回闯关',
	starting: '正在发卷…',
	resuming: '这一场还没交卷，接着做（时间一直在走）。',
	allDone: '题库里的整套卷你都考过了，新卷子还在出。',
	noExams: '今天的考试机会用完了，明天再来。',
	rankNow: (label: string, provisional: boolean) => `现在的阅读段位：${label}${provisional ? '（暂定）' : ''}`,
	taken: '考过的',
	takenRow: (set: number | null, score: number, total: number, label: string) => `第 ${set ?? '?'} 套 · 对 ${score}/${total} · ${label}`,

	barTitle: (n: number | null) => `阅读 · ${n == null ? '整套卷' : `第 ${n} 套`}`,
	left: '剩',
	done: (d: number, total: number) => `已做 ${d}/${total}`,
	soundOff: '关掉提示音',
	soundOnLabel: '打开提示音',
	soundToastOn: '提示音开了',
	soundToastOff: '提示音关了（提醒还会用颜色和文字）',
	handIn: '交卷',
	part: (i: number) => `第 ${i + 1} 篇`,
	range: (a: number, b: number) => `${a}–${b} 题`,
	legendDone: '做了',
	legendBlank: '没做',
	legendFlag: '回头看',
	tabPassage: '文章',
	tabQuestions: '题目',
	tabNav: (d: number, total: number) => `题号 ${d}/${total}`,
	navTitle: '题号',
	close: '关上',
	flag: '⚑ 回头看',
	flagOn: '⚑ 已标回头看',
	nextPart: (i: number) => `去第 ${i + 1} 篇 →`,
	finish: '做完了，交卷',
	gutter: '拖动调整文章和题目的宽度',
	q: (n: string) => `第 ${n} 题`,
	flagAria: (n: string) => `第 ${n} 题标记回头看`,
	timerAria: '剩余时间',
	partsAria: '切换文章',

	alertTitle: '还剩 5 分钟',
	alertText: (blanks: number) => (blanks > 0 ? `还有 ${blanks} 题没做，到 0 会自动交卷。先把空着的填上。` : '题都做了，到 0 会自动交卷。可以回头看看标了的题。'),
	toastTen: '还剩 10 分钟。还没做的题先挑有把握的',
	toastFive: '还剩 5 分钟',
	toastOne: '还剩 1 分钟，到 0 会自动交卷',
	away: (m: number, s: number, left: string) => `你离开了 ${m > 0 ? `${m} 分 ` : ''}${s} 秒，时间照走。还剩 ${left}`,
	multiOver: (max: number) => `最多选 ${max} 个。想换一个，先点掉一个已选的`,
	picked: (k: number, max: number) => `已选 ${k} / ${max}`,
	pick: '选一个',
	example: '例',
	dropHere: '把标题拖到这里，或在右边选',
	highlight: '🖍 划亮',
	unhighlight: '去掉高亮',
	saveFailed: '答案没存上，网络好了会再存',

	confirmTitle: '确定交卷？',
	confirmText: (blanks: number, flagged: number, total: number) => {
		if (blanks > 0) return `还有 ${blanks} 题没做${flagged > 0 ? `，${flagged} 题标了回头看` : ''}。没做的算错。`;
		if (flagged > 0) return `${total} 题都做了，还有 ${flagged} 题标了回头看。`;
		return `${total} 题都做了。`;
	},
	chipBlank: '没做',
	chipFlag: '回头看',
	confirmNote: (left: string) => `交了就不能改。现在还剩 ${left}，点上面的题号可以回去看。`,
	keep: '再看看',
	submitting: '正在交卷…',
	timeUp: '时间到',
	timeUpText: '已经自动交卷，正在算分…',
	retry: '再试一次',
	submitFailed: '没交上，检查一下网络再试。答案都存着。',

	resultKicker: (n: number | null) => `阅读 · ${n == null ? '整套卷' : `第 ${n} 套`} · 交卷了`,
	right: '答对',
	scoreOf: (total: number) => `/ ${total} 题`,
	used: (used: string, all: string) => `用时 ${used} / ${all}`,
	late: '时间到时只收到了存下的答案，按那些判的分。',
	bandTitle: '这套对应',
	bandNote: '按官方「答对几题 → 几分」换算表',
	stampProvisional: '暂定段位',
	stampRank: '阅读段位',
	rankTitle: (label: string, provisional: boolean) => `段位 ${label}${provisional ? ' 暂定' : ''}`,
	provisional: '暂定',
	rankOne: '你只做了一套，段位先按这一套算。再做一套，段位就是最近两套的平均，向下取到半分。比如 6.5 和 7.0，平均 6.75，段位记 6.5。',
	rankTwo: '段位是最近两套的平均，向下取到半分。比如 6.5 和 7.0，平均 6.75，段位记 6.5。',
	kindsTitle: '每类题对了几道',
	weakTag: '← 先补',
	weakTitle: '先补这两块',
	weakOne: '先补这一块',
	weakNone: '每类题都全对了。',
	weakGo: '去练习地图练这类题',
	weakRow: (name: string, r: number, t: number) => `${name} · 对了 ${r}/${t}`,
	partsTitle: '三篇各用了多久',
	partRow: (i: number) => `第 ${i + 1} 篇`,
	partRight: (r: number, t: number) => `对 ${r}/${t}`,
	partTimeNone: '—',
	lockTitle: '为什么不给看答案',
	lockText: '这套卷不给看答案。它要拿来量你的真实水平，答案传出去，大家就都量不准了。哪类题丢分，上面都列了。',
	legal: '这里的分数只是这套卷按官方换算表算出来的，不代表正式考试的成绩。',
	backQuest: '回闯关',
	practice: '去练习地图',
	below: '4.0 以下',
	failed: '没连上服务器，检查一下网络再试。',
};

type Labels = typeof zh;

const en: Labels = {
	kicker: 'IELTS Academic Reading · Full test',
	setTitle: n => (n == null ? 'Full test' : `Test ${n}`),
	momo: 'Momo: this is your first ruler, and it counts the first time. Skip what you can’t do; I’ll tell you when 5 minutes are left.',
	facts: (parts, total, time) => [`${parts} passages`, `${total} questions`, `${time} minutes`],
	rulesTitle: 'Before you start',
	rules: [
		'One go per person. Once it starts it can’t be redone, and the score goes straight into your band.',
		'60 minutes for all three passages, no pausing. You choose the order and where to spend time.',
		'The clock keeps running if you leave: switching apps, locking the screen or closing the page doesn’t stop it. Come back and carry on.',
		'At 0 the paper is handed in for you. Blank questions are marked wrong.',
		'Afterwards you see your score and how many of each question type you got right, but not the answers. If answers got out, this test couldn’t measure anyone.',
	],
	tip: 'A computer is best. Find 60 minutes without interruptions. A phone works too, switching between passage and questions.',
	hold: 'Hold 1 second to start',
	holdShort: 'Hold for 1 second to start, so a slip doesn’t start it',
	cost: (left, max) => `Uses 1 of today’s exam chances (${left}/${max} left)`,
	notNow: 'Not now, back to Quest',
	starting: 'Handing out the paper…',
	resuming: 'This test isn’t handed in yet. Carry on (the clock kept running).',
	allDone: 'You have taken every full test we have. New ones are being written.',
	noExams: 'You have used today’s exam chances. Come back tomorrow.',
	rankNow: (label, provisional) => `Your reading band now: ${label}${provisional ? ' (provisional)' : ''}`,
	taken: 'Taken',
	takenRow: (set, score, total, label) => `Test ${set ?? '?'} · ${score}/${total} · ${label}`,

	barTitle: n => `Reading · ${n == null ? 'Full test' : `Test ${n}`}`,
	left: '',
	done: (d, total) => `${d}/${total} done`,
	soundOff: 'Turn off alert sounds',
	soundOnLabel: 'Turn on alert sounds',
	soundToastOn: 'Alert sounds on',
	soundToastOff: 'Alert sounds off (alerts still show in colour and text)',
	handIn: 'Hand in',
	part: i => `Passage ${i + 1}`,
	range: (a, b) => `Q${a}–${b}`,
	legendDone: 'Done',
	legendBlank: 'Blank',
	legendFlag: 'Review',
	tabPassage: 'Passage',
	tabQuestions: 'Questions',
	tabNav: (d, total) => `Q ${d}/${total}`,
	navTitle: 'Questions',
	close: 'Close',
	flag: '⚑ Review',
	flagOn: '⚑ Marked for review',
	nextPart: i => `To passage ${i + 1} →`,
	finish: 'Done, hand in',
	gutter: 'Drag to resize the passage and the questions',
	q: n => `Question ${n}`,
	flagAria: n => `Mark question ${n} for review`,
	timerAria: 'Time left',
	partsAria: 'Switch passage',

	alertTitle: '5 minutes left',
	alertText: blanks => (blanks > 0 ? `${blanks} still blank. At 0 it is handed in for you. Fill in the blanks first.` : 'All done. At 0 it is handed in for you. Check the ones you marked.'),
	toastTen: '10 minutes left. Do the ones you’re sure of first',
	toastFive: '5 minutes left',
	toastOne: '1 minute left. At 0 it is handed in for you',
	away: (m, s, left) => `You were away ${m > 0 ? `${m} min ` : ''}${s} s; the clock kept running. ${left} left`,
	multiOver: max => `Pick at most ${max}. To change one, tap a picked one off first`,
	picked: (k, max) => `${k} / ${max} picked`,
	pick: 'Pick one',
	example: 'Example',
	dropHere: 'Drop a heading here, or pick it on the right',
	highlight: '🖍 Highlight',
	unhighlight: 'Remove highlight',
	saveFailed: 'Answers not saved yet; we’ll try again when the connection is back',

	confirmTitle: 'Hand in now?',
	confirmText: (blanks, flagged, total) => {
		if (blanks > 0) return `${blanks} still blank${flagged > 0 ? `, ${flagged} marked for review` : ''}. Blanks are marked wrong.`;
		if (flagged > 0) return `All ${total} done, ${flagged} marked for review.`;
		return `All ${total} done.`;
	},
	chipBlank: 'Blank',
	chipFlag: 'Review',
	confirmNote: left => `You can’t change it after this. ${left} left; tap a number above to go back.`,
	keep: 'Keep checking',
	submitting: 'Handing in…',
	timeUp: 'Time’s up',
	timeUpText: 'Handed in for you. Working out your score…',
	retry: 'Try again',
	submitFailed: 'Couldn’t hand it in. Check your connection and try again. Your answers are saved.',

	resultKicker: n => `Reading · ${n == null ? 'Full test' : `Test ${n}`} · handed in`,
	right: 'Right',
	scoreOf: total => `/ ${total}`,
	used: (used, all) => `Time used ${used} / ${all}`,
	late: 'When time ran out only your saved answers had arrived, so those were marked.',
	bandTitle: 'This test is',
	bandNote: 'From the official raw score → band table',
	stampProvisional: 'Provisional',
	stampRank: 'Reading band',
	rankTitle: (label, provisional) => `Band ${label}${provisional ? ' (provisional)' : ''}`,
	provisional: 'provisional',
	rankOne: 'You’ve taken one test, so your band is this one for now. After another, it is the average of your last two, rounded down to a half band: 6.5 and 7.0 average 6.75, which counts as 6.5.',
	rankTwo: 'Your band is the average of your last two tests, rounded down to a half band: 6.5 and 7.0 average 6.75, which counts as 6.5.',
	kindsTitle: 'Right answers by question type',
	weakTag: '← work on this',
	weakTitle: 'Work on these two first',
	weakOne: 'Work on this first',
	weakNone: 'Every question type was all right.',
	weakGo: 'Practise this type on the practice map',
	weakRow: (name, r, t) => `${name} · ${r}/${t} right`,
	partsTitle: 'Time on each passage',
	partRow: i => `Passage ${i + 1}`,
	partRight: (r, t) => `${r}/${t} right`,
	partTimeNone: '—',
	lockTitle: 'Why no answers',
	lockText: 'This test doesn’t show answers. It measures where you really are; if answers got out, it couldn’t measure anyone. The question types you lost marks on are listed above.',
	legal: 'This score is this test’s result on the official table. It is not an official IELTS result.',
	backQuest: 'Back to Quest',
	practice: 'Practice map',
	below: 'Below 4.0',
	failed: 'Couldn’t reach the server. Check your connection and try again.',
};

export const fullLabels: Labels = learnLang === 'zh' ? zh : en;

// 不到 4 分写「4.0 以下」（官方表只到 4.0），别的写一位小数
export const bandText = (band: number): string => (band < 4 ? fullLabels.below : band.toFixed(1));
