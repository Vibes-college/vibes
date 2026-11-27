/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 闯关「词汇考场」（5000–10000 词）出卷和判分，照工作区 courses/english/ielts/vocab-gates/paper.mjs 一行行搬过来
// （2026-11-21）。同一个种子、同一份词表出同一张卷，和样板一模一样（test/unit/LojoLadderVocab.ts 对过）。
//
// 词表和假词不在这里：wordfreq 的数据是 CC BY-SA，管理员用 content-import.mjs 导进数据库（lojo_content，
// kind = ladder-vocab，不公开），这里只有程序。
//
// 一张卷：这一站（7000 = 常用程度第 6001–7000 名）里随机 20 个真词 + 4 个假词，打乱。每题看英文选 4 个中文意思之一，
// 或者「不认识」。认识的真词个数 − 假词里点了意思的个数 ≥ 17 算这一场过。选错和「不认识」的真词进生词本。

export const LADDER_VOCAB_KIND = 'ladder-vocab';
export const LADDER_VOCAB_STATIONS = [5000, 6000, 7000, 8000, 9000, 10000] as const;
export const LADDER_VOCAB_PER_PAPER = 20;
export const LADDER_VOCAB_FAKES = 4;
export const LADDER_VOCAB_NEED = 17;

export type LadderWord = { w: string; rank: number; test: boolean; opt: boolean; zh: string; pos: string; kind: string | null };
export type LadderVocabPack = { words: LadderWord[]; pseudo: string[]; info: Record<string, { pos: string; kind?: string | null }> };
export type LadderVocabFile = { version: string; source: string; pack: LadderVocabPack };
export type LadderVocabItem = { w: string; kind: 'real' | 'fake'; options: string[]; answer: number | null };
export type LadderVocabPaper = { station: number; seed: string; items: LadderVocabItem[] };
// 选了第几个意思（0–3）、'unknown'（点了「不认识」）或 null（没答，算不认识）
export type LadderVocabAnswer = number | 'unknown' | null;
export type LadderVocabScore = { realCorrect: number; fakeClaimed: number; score: number; need: number; pass: boolean; unknownWords: string[] };

/* ---------- 词表：导入后放在内存里 ---------- */

let current: { version: string; pack: LadderVocabPack; all: LadderWord[] } | null = null;

export function setLadderVocab(file: LadderVocabFile): void {
	current = { version: file.version, pack: file.pack, all: file.pack.words.filter(x => x.test || x.opt) };
}

export function clearLadderVocab(): void {
	current = null;
}

export function ladderVocabVersion(): string | null {
	return current?.version ?? null;
}

export function ladderVocabReady(): boolean {
	return current != null;
}

// 进生词本用的意思（「n. 意思」）。词表里没有：null
export function ladderVocabMeaning(w: string): string | null {
	const x = current?.all.find(y => y.w === w);
	return x == null ? null : [x.pos, x.zh].filter(Boolean).join(' ');
}

/* ---------- 出卷 ---------- */

// 有种子的随机数：同一个种子出同一张卷（种子是「人 + 站 + 第几次」，复查时能原样重出）
export function ladderRng(seed: string): () => number {
	let h = 1779033703 ^ seed.length;
	for (const c of seed) {
		h = Math.imul(h ^ c.codePointAt(0)!, 3432918353);
		h = (h << 13) | (h >>> 19);
	}
	let a = h >>> 0;
	return () => {
		a = (a + 0x6D2B79F5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function shuffle<T>(xs: readonly T[], r: () => number): T[] {
	const a = [...xs];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(r() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

// 两个中文意思像不像：共用两个连着的汉字，或者共用一个不常见的字，就算像（避免「结束」和「终结」一起出现）
const COMMON = new Set('的者人性化地物子一不使被之其有无大小上下中心事力感可以为所等用于对出成得过来去'.split(''));
const hanzi = (s: string) => [...s].filter(c => /[一-鿿]/.test(c));
// 同一类的（乘客、顾客）去掉最后那个表示类的字再比，不然同一类的永远凑不齐 4 个
const core = (s: string) => s.split(/[；;]/).map(t => t.slice(0, -1)).join('；');

function bigrams(s: string): Set<string> {
	const r = new Set<string>();
	for (const t of s.split(/[^一-鿿]+/)) for (let i = 1; i < t.length; i++) r.add(t[i - 1] + t[i]);
	return r;
}

function alike(a: string, b: string, sameKind = false): boolean {
	if (sameKind) [a, b] = [core(a), core(b)];
	const ca = hanzi(a), cb = new Set(hanzi(b));
	if (ca.some(c => !COMMON.has(c) && cb.has(c))) return true;
	const ba = bigrams(a), bb = bigrams(b);
	return [...ba].some(x => bb.has(x));
}

function isStation(station: number): boolean {
	return (LADDER_VOCAB_STATIONS as readonly number[]).includes(station);
}

// 这一站能考的词（test），和能当错选项的词（test，加上中文核过、只是太好猜的 opt）
function band(pack: LadderVocabPack, station: number, options = false): LadderWord[] {
	return pack.words.filter(x => (x.test || (options && x.opt)) && x.rank > station - 1000 && x.rank <= station);
}

const kindOf = (x: { kind?: string | null }) => x.kind ?? null;

// 3 个错的意思：和对的、和彼此都不像；不用这张卷里别的词的意思和已经出过的选项。先挑同词性同一类的，不够再放宽。
function wrongOptions(x: LadderWord, pool: LadderWord[], banned: Set<string>, r: () => number): string[] {
	const right = x.zh, picked: string[] = [];
	const ok = (y: LadderWord, sameKind: boolean) => y.zh !== right && !banned.has(y.zh) && !alike(y.zh, right, sameKind) && picked.every(p => !alike(p, y.zh, sameKind) && p !== y.zh);
	for (const tier of ['pos+kind', 'pos', 'any']) {
		for (const y of shuffle(pool, r)) {
			if (picked.length === 3) break;
			const sameKind = kindOf(y) === kindOf(x) && kindOf(x) !== null;
			if (tier !== 'any' && y.pos !== x.pos) continue;
			if (tier === 'pos+kind' && kindOf(y) !== kindOf(x)) continue;
			if (ok(y, sameKind)) picked.push(y.zh);
		}
	}
	if (picked.length < 3) throw new Error(`no 3 wrong options for ${x.w}`);
	return picked;
}

// 假词的 4 个选项：跟它借词尾的那个真词同词性、同一类；这一站凑不齐就从全部词里挑，还凑不齐这个假词这张卷不用
function fakeOptions(pack: LadderVocabPack, w: string, pools: LadderWord[][], banned: Set<string>, r: () => number): string[] | null {
	const pos = pack.info[w]?.pos, kind = pack.info[w]?.kind ?? null;
	for (const pool of pools) {
		const options: string[] = [];
		for (const x of shuffle(pool, r)) {
			if (options.length === 4) break;
			if (x.pos === pos && kindOf(x) === kind && !banned.has(x.zh) && options.every(o => !alike(o, x.zh, kind !== null))) options.push(x.zh);
		}
		if (options.length === 4) return options;
	}
	return null;
}

// exclude：这个人见过的所有词，假词也算。词表没导入、站号不对、没见过的词不够出一张卷，都返回 null。
export function makeLadderVocabPaper(p: { station: number; seed: string; exclude?: Iterable<string>; pack?: LadderVocabPack }): LadderVocabPaper | null {
	const pack = p.pack ?? current?.pack;
	if (pack == null || !isStation(p.station)) return null;
	const all = band(pack, p.station);
	const pool = band(pack, p.station, true);
	const everything = p.pack ? pack.words.filter(x => x.test || x.opt) : current!.all;
	const seen = new Set(p.exclude ?? []);
	const r = ladderRng(`${p.station}|${p.seed}`);
	const fresh = all.filter(x => !seen.has(x.w));
	if (fresh.length < LADDER_VOCAB_PER_PAPER) return null;
	// 两个词中文一样只取一个，不然两题的答案一模一样
	const real: LadderWord[] = [], zhs = new Set<string>();
	for (const x of shuffle(fresh, r)) {
		if (real.length === LADDER_VOCAB_PER_PAPER) break;
		if (!zhs.has(x.zh)) {
			real.push(x);
			zhs.add(x.zh);
		}
	}
	if (real.length < LADDER_VOCAB_PER_PAPER) return null;
	const banned = new Set(real.map(x => x.zh));
	const items: LadderVocabItem[] = [];
	try {
		for (const x of real) {
			const wrong = wrongOptions(x, pool, banned, r);
			wrong.forEach(z => banned.add(z));
			const options = shuffle([x.zh, ...wrong], r);
			items.push({ w: x.w, kind: 'real', options, answer: options.indexOf(x.zh) });
		}
	} catch {
		return null;
	}
	// 先用没见过的假词；都见过了就接着用见过的，排在后面
	let used = 0;
	for (const w of [...shuffle(pack.pseudo.filter(w => !seen.has(w)), r), ...shuffle(pack.pseudo.filter(w => seen.has(w)), r)]) {
		if (used === LADDER_VOCAB_FAKES) break;
		const options = fakeOptions(pack, w, [pool, everything], banned, r);
		if (!options) continue;
		options.forEach(z => banned.add(z));
		items.push({ w, kind: 'fake', options, answer: null });
		used++;
	}
	if (used < LADDER_VOCAB_FAKES) return null;
	return { station: p.station, seed: p.seed, items: shuffle(items, r) };
}

// 给学员看的卷：只有英文和 4 个意思，不带哪个是真词、哪个是对的
export function publicLadderVocab(paper: LadderVocabPaper): { w: string; options: string[] }[] {
	return paper.items.map(it => ({ w: it.w, options: it.options }));
}

/* ---------- 判分 ---------- */

export function scoreLadderVocab(paper: LadderVocabPaper, answers: readonly LadderVocabAnswer[]): LadderVocabScore {
	let realCorrect = 0, fakeClaimed = 0;
	const unknownWords: string[] = [];
	paper.items.forEach((it, i) => {
		const a = answers[i] ?? null;
		const chose = typeof a === 'number' && Number.isInteger(a) && a >= 0 && a < it.options.length;
		if (it.kind === 'fake') {
			if (chose) fakeClaimed++;
			return;
		}
		if (chose && a === it.answer) realCorrect++;
		else unknownWords.push(it.w);
	});
	const score = realCorrect - fakeClaimed;
	return { realCorrect, fakeClaimed, score, need: LADDER_VOCAB_NEED, pass: score >= LADDER_VOCAB_NEED, unknownWords };
}

/* ---------- 导入检查 ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => v != null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export function ladderVocabProblems(data: unknown): string[] {
	if (!isObj(data) || !isStr(data.version) || !isObj(data.pack)) return ['要有 version、source、pack（words、pseudo、info）'];
	const pack = data.pack;
	if (!Array.isArray(pack.words) || !Array.isArray(pack.pseudo) || !isObj(pack.info)) return ['pack 要有 words（数组）、pseudo（数组）、info（对象）'];
	const out: string[] = [];
	pack.words.forEach((x: unknown, i: number) => {
		if (out.length >= 20) return;
		if (!isObj(x) || !isStr(x.w) || !Number.isInteger(x.rank) || typeof x.test !== 'boolean' || typeof x.opt !== 'boolean' || !isStr(x.zh) || !isStr(x.pos) || !(x.kind === null || isStr(x.kind))) {
			out.push(`words[${i}] 格式不对：要有 w、rank、test、opt、zh、pos、kind`);
		}
	});
	const info = pack.info as Record<string, unknown>;
	for (const w of pack.pseudo as unknown[]) {
		if (out.length >= 40) break;
		const it = isStr(w) ? info[w] : null;
		if (!isStr(w) || !isObj(it) || !isStr(it.pos)) out.push(`假词 ${String(w)} 没有 info（词性）`);
	}
	if (out.length > 0) return out;
	const words = pack.words as LadderWord[];
	for (const station of LADDER_VOCAB_STATIONS) {
		const n = words.filter(x => x.test && x.rank > station - 1000 && x.rank <= station).length;
		if (n < LADDER_VOCAB_PER_PAPER * 5) out.push(`${station} 这一站能考的词只有 ${n} 个，至少要 ${LADDER_VOCAB_PER_PAPER * 5} 个`);
	}
	if ((pack.pseudo as unknown[]).length < LADDER_VOCAB_FAKES * 10) out.push(`假词只有 ${(pack.pseudo as unknown[]).length} 个，至少要 ${LADDER_VOCAB_FAKES * 10} 个`);
	// 试出一张卷：出不来就说明选项凑不齐
	if (out.length === 0) {
		for (const station of LADDER_VOCAB_STATIONS) {
			if (makeLadderVocabPaper({ station, seed: 'check', pack: pack as LadderVocabPack }) == null) out.push(`${station} 这一站出不了卷（选项凑不齐）`);
		}
	}
	return out;
}
