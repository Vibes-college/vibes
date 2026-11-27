/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 闯关词汇考场的出卷和判分（2026-11-21）。前面用编的词表（示例：每个「中文意思」是一个不重复的字），
// 最后一段拿工作区里的真词表和路线图的样板 paper.mjs 对：同一个种子出的卷要一模一样。工作区不在（公开仓库、编译容器里）就跳过。

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
	LADDER_VOCAB_STATIONS, ladderVocabProblems, makeLadderVocabPaper, publicLadderVocab, scoreLadderVocab,
} from '@/misc/lojo-ladder-vocab.js';
import type { LadderVocabAnswer, LadderVocabPack, LadderWord } from '@/misc/lojo-ladder-vocab.js';

/* ---------- 编的词表（示例） ---------- */

const COMMON = new Set('的者人性化地物子一不使被之其有无大小上下中心事力感可以为所等用于对出成得过来去'.split(''));

function sampleChars(n: number): string[] {
	const out: string[] = [];
	for (let cp = 0x4E00; out.length < n; cp++) {
		const c = String.fromCodePoint(cp);
		if (!COMMON.has(c)) out.push(c);
	}
	return out;
}

const chars = sampleChars(6 * 120 + 40);
const words: LadderWord[] = [];
LADDER_VOCAB_STATIONS.forEach((station, si) => {
	for (let i = 0; i < 120; i++) words.push({ w: `w${station}x${i}`, rank: station - 999 + i, test: i < 100, opt: i >= 100, zh: chars[si * 120 + i], pos: 'n.', kind: null });
});
const pseudo = Array.from({ length: 40 }, (_, i) => `fake${i}`);
const pack: LadderVocabPack = { words, pseudo, info: Object.fromEntries(pseudo.map(w => [w, { pos: 'n.', kind: null }])) };

const paperOf = (station: number, seed: string, exclude: string[] = []) => {
	const p = makeLadderVocabPaper({ station, seed, exclude, pack });
	if (p == null) throw new Error('出不了卷');
	return p;
};

describe('出卷（示例词表）', () => {
	test('20 个真词 + 4 个假词，每题 4 个意思，真词的答案就是它的意思', () => {
		const p = paperOf(7000, 'u1|7000|1');
		expect(p.items.length).toBe(24);
		expect(p.items.filter(it => it.kind === 'fake').length).toBe(4);
		for (const it of p.items) {
			expect(it.options.length).toBe(4);
			expect(new Set(it.options).size).toBe(4);
			if (it.kind === 'real') expect(it.options[it.answer!]).toBe(words.find(x => x.w === it.w)!.zh);
			else expect(it.answer).toBe(null);
		}
		// 真词都在这一站（6001–7000 名），只出能考的（test）
		for (const it of p.items.filter(x => x.kind === 'real')) {
			const x = words.find(y => y.w === it.w)!;
			expect(x.rank > 6000 && x.rank <= 7000 && x.test).toBe(true);
		}
		// 一张卷里同一个意思只出现一次
		const all = p.items.flatMap(it => it.options);
		expect(new Set(all).size).toBe(all.length);
	});

	test('同一个种子出同一张卷，换种子换卷', () => {
		expect(paperOf(5000, 'a')).toEqual(paperOf(5000, 'a'));
		expect(paperOf(5000, 'a').items.map(i => i.w)).not.toEqual(paperOf(5000, 'b').items.map(i => i.w));
	});

	test('见过的词不再出；假词先用没见过的', () => {
		const first = paperOf(6000, 's1');
		const seen = first.items.map(i => i.w);
		const second = paperOf(6000, 's2', seen);
		for (const it of second.items) expect(seen).not.toContain(it.w);
	});

	test('没见过的词不够 20 个、站号不对、没导入词表：出不了卷', () => {
		const most = words.filter(x => x.rank > 4000 && x.rank <= 5000 && x.test).slice(0, 85).map(x => x.w);
		expect(makeLadderVocabPaper({ station: 5000, seed: 'x', exclude: most, pack })).toBe(null);
		expect(makeLadderVocabPaper({ station: 5500, seed: 'x', pack })).toBe(null);
		expect(makeLadderVocabPaper({ station: 5000, seed: 'x' })).toBe(null);
	});

	test('给学员的卷不带答案、不带真假', () => {
		const shown = publicLadderVocab(paperOf(8000, 'p'));
		expect(Object.keys(shown[0]).sort()).toEqual(['options', 'w']);
	});
});

describe('判分', () => {
	const p = paperOf(9000, 'score');
	const right = (): LadderVocabAnswer[] => p.items.map(it => (it.kind === 'real' ? it.answer : 'unknown'));

	test('真词全对、假词都点「不认识」：20 分，过', () => {
		expect(scoreLadderVocab(p, right())).toMatchObject({ realCorrect: 20, fakeClaimed: 0, score: 20, need: 17, pass: true, unknownWords: [] });
	});

	test('假词点了意思要扣分：4 个假词都点 → 16，不过', () => {
		const a = p.items.map(it => (it.kind === 'real' ? it.answer : 0));
		expect(scoreLadderVocab(p, a)).toMatchObject({ realCorrect: 20, fakeClaimed: 4, score: 16, pass: false });
	});

	test('选错、「不认识」、没答的真词都进生词本', () => {
		const a = right();
		const reals = p.items.map((it, i) => [it, i] as const).filter(([it]) => it.kind === 'real');
		const [w1, i1] = reals[0], [w2, i2] = reals[1], [w3, i3] = reals[2];
		a[i1] = ((w1.answer! + 1) % 4);
		a[i2] = 'unknown';
		a[i3] = null;
		const s = scoreLadderVocab(p, a);
		expect(s).toMatchObject({ realCorrect: 17, score: 17, pass: true });
		expect(s.unknownWords.sort()).toEqual([w1.w, w2.w, w3.w].sort());
	});

	test('答案少了也能判（没答的算不认识）', () => {
		expect(scoreLadderVocab(p, []).realCorrect).toBe(0);
		expect(scoreLadderVocab(p, []).unknownWords.length).toBe(20);
	});
});

describe('导入检查', () => {
	test('编的词表能导；格式不对的不能', () => {
		expect(ladderVocabProblems({ version: 'ladder-vocab@x', source: 'x', pack })).toEqual([]);
		expect(ladderVocabProblems({ version: 'x', pack: { words: [], pseudo: [], info: {} } }).length).toBeGreaterThan(0);
		expect(ladderVocabProblems({ version: 'x', pack: { words: [{ w: 'a' }], pseudo: [], info: {} } })[0]).toContain('words[0]');
		expect(ladderVocabProblems(null).length).toBe(1);
	});
});

/* ---------- 真词表：和样板 paper.mjs 出的卷一模一样 ---------- */

const DIR = process.env.LADDER_VOCAB_DIR ?? new URL('../../../../../../../courses/english/ielts/vocab-gates/', import.meta.url).pathname;
const hasReal = existsSync(`${DIR}/words.json`) && existsSync(`${DIR}/pseudo.json`) && existsSync(`${DIR}/paper.mjs`);

describe.skipIf(!hasReal)('真词表（工作区）', () => {
	test('同一个种子、同一个 exclude，卷子和样板一模一样；判分一样', async () => {
		const sample = await import(`${DIR}/paper.mjs`);
		const raw = JSON.parse(readFileSync(`${DIR}/words.json`, 'utf8')).words as (LadderWord & { test?: boolean; opt?: boolean; kind?: string })[];
		const ps = JSON.parse(readFileSync(`${DIR}/pseudo.json`, 'utf8'));
		const real: LadderVocabPack = {
			words: raw.filter(x => x.test || x.opt).map(x => ({ w: x.w, rank: x.rank, test: !!x.test, opt: !!x.opt, zh: x.zh, pos: x.pos, kind: x.kind ?? null })),
			pseudo: ps.words, info: ps.info,
		};
		expect(ladderVocabProblems({ version: 'v', source: 's', pack: real })).toEqual([]);
		let exclude: string[] = [];
		for (const station of LADDER_VOCAB_STATIONS) {
			for (const seed of ['u1|1', 'u2|2', `${station}|3`]) {
				const mine = makeLadderVocabPaper({ station, seed, exclude, pack: real });
				const theirs = sample.makePaper({ station, seed, exclude });
				expect(mine).toEqual(theirs);
				const answers = theirs.items.map((it: { answer: number | null }, i: number) => (i % 5 === 0 ? 'unknown' : it.answer ?? 1));
				expect(scoreLadderVocab(mine!, answers)).toEqual(sample.scorePaper(theirs, answers));
				exclude = [...exclude, ...theirs.items.map((it: { w: string }) => it.w)];
			}
		}
	});
});
