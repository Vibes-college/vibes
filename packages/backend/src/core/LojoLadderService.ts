/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { DI } from '@/di-symbols.js';
import type { UsersRepository } from '@/models/_.js';
import { MiLojoLadder, MiLojoLadderAttempt } from '@/models/LojoLadder.js';
import { MiLojoQuestLog } from '@/models/LojoQuest.js';
import { IdService } from '@/core/IdService.js';
import { LoggerService } from '@/core/LoggerService.js';
import type Logger from '@/logger.js';
import { LojoGateService } from '@/core/LojoGateService.js';
import { LojoQuestService } from '@/core/LojoQuestService.js';
import { LojoWordService } from '@/core/LojoWordService.js';
import { LojoContentService } from '@/core/LojoContentService.js';
import { pickSet } from '@/misc/lojo-gates.js';
import { setQuestPracticeOnly } from '@/misc/lojo-quest-pack.js';
import {
	LADDER_BANDS, LADDER_DAILY, LADDER_LINES, ladderCanStart, ladderLineView, ladderNew, ladderOf, ladderPracticed, ladderReadDone, ladderResult,
	ladderSets, ladderSpend, ladderToday, ladderExamsLeft, ladderWaitLabel,
} from '@/misc/lojo-ladder.js';
import type { LadderLine, LadderOutcome, LadderState } from '@/misc/lojo-ladder.js';
import {
	FULL_LINE, fullAccepts, fullBand, fullBandLabel, fullCanStart, fullDeadline, fullPick, fullRank, fullWeak, markFull, publicFull,
} from '@/misc/lojo-ladder-full.js';
import type { FullKind, FullMark, FullRank, GateFull } from '@/misc/lojo-ladder-full.js';
import {
	LADDER_VOCAB_KIND, LADDER_VOCAB_NEED, clearLadderVocab, ladderVocabMeaning, ladderVocabProblems, ladderVocabReady, makeLadderVocabPaper,
	publicLadderVocab, scoreLadderVocab, setLadderVocab,
} from '@/misc/lojo-ladder-vocab.js';
import type { LadderVocabAnswer, LadderVocabFile, LadderVocabPaper } from '@/misc/lojo-ladder-vocab.js';
import { ApiError } from '@/server/api/error.js';
import { lojoLadderErrors } from '@/server/api/lojo-schemas.js';

// 闯关新样子（2026-11-21）：底部「闯关」点开的段位考场。规矩在 misc/lojo-ladder.ts，词汇出卷判分在 misc/lojo-ladder-vocab.ts；
// 听力、阅读的卷子、放音和判分借 LojoGateService（这几场在 lojo_gate_attempt 里记 kind 'ladder'，旧地图不算它们）。
//
// 服务器开关（环境变量，进程启动时读）：
// - LOJO_LADDER=off：退回旧地图（旧地图照旧扣心），新考场的接口都报「关着」。不写就是开着。
// - LOJO_LADDER_SKIP_DAY=<用户名>,<用户名>：能点「跳到明天」的用户名（逗号隔开）。不写就谁都不能点。正式站的名单在部署配置里。

const GATE_COURSE = 'ielts';

type GateAnswer = { n: number; value: string };
// 词汇卷每题选的：0–3 选了第几个意思，-1「不认识」，-2 没答
type Progress = { answers?: GateAnswer[]; picks?: number[]; pos?: number };
type Attempt = MiLojoLadderAttempt;
// 整套阅读卷的一场（round 0，band 记套号）：paper 里只记套号和限时，卷子在课程里
type FullPaper = { full: string; time: number };
// marks：每题对错只留在服务器，不给页面（交卷后不给看答案）
type StoredResult = { outcome: PageOutcome; score: number; total: number; passed: boolean | null; marks?: FullMark[] };
const FULL_ROUND = 0;
const isFull = (a: Attempt) => a.line === 'reading' && a.round === FULL_ROUND;

// 交卷以后给页面的：半枚、升一档（放晋级动画）、没过
type PageOutcome =
	| { kind: 'half'; band: string }
	| { kind: 'up'; from: string | null; to: string; p1: { day: string; score: number; total: number }; p2: { day: string; score: number; total: number } }
	| { kind: 'fail'; band: string; wait: number; waitLabel: string; openDay: string; voided: boolean }
	// 整套阅读卷：这套几分、段位（最近两套平均），每类题、每篇对了几道，先补哪两块，用了多久（秒）
	| { kind: 'full'; set: string; score: number; total: number; band: number; label: string; rank: FullRank; kinds: FullKind[]; weak: FullKind[]; parts: { right: number; total: number }[]; usedSec: number; late: boolean };

const pickOf = (n: number | undefined): LadderVocabAnswer => (n == null || n === -2 ? null : n === -1 ? 'unknown' : n);

function pageOutcome(o: LadderOutcome): PageOutcome {
	if (o.kind === 'half') return o;
	if (o.kind === 'up') return { kind: 'up', from: o.from, to: o.up.band, p1: o.up.p1, p2: o.up.p2 };
	return { kind: 'fail', band: o.band, wait: o.wait, waitLabel: ladderWaitLabel(o.wait), openDay: o.openDay, voided: o.voided };
}

@Injectable()
export class LojoLadderService implements OnModuleInit {
	private logger: Logger;
	private on: boolean;
	private skippers: string[];

	constructor(
		@Inject(DI.db)
		private db: DataSource,
		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,
		private idService: IdService,
		private loggerService: LoggerService,
		private lojoGateService: LojoGateService,
		private lojoQuestService: LojoQuestService,
		private lojoWordService: LojoWordService,
		private lojoContentService: LojoContentService,
	) {
		this.logger = this.loggerService.getLogger('lojo-ladder');
		this.on = process.env.LOJO_LADDER !== 'off';
		this.skippers = (process.env.LOJO_LADDER_SKIP_DAY ?? '').split(',').map(s => s.trim()).filter(s => s.length > 0);
	}

	async onModuleInit(): Promise<void> {
		// 新考场开着，旧地图就是「练习地图」：不扣心、也不要心
		setQuestPracticeOnly(this.on);
		// 词汇考场的词表（wordfreq 词频 + 意思）只在数据库里，不进开源代码，也不给页面整份下载
		this.lojoContentService.register(LADDER_VOCAB_KIND, {
			problems: ladderVocabProblems,
			apply: data => setLadderVocab(data as LadderVocabFile),
			clear: clearLadderVocab,
		});
		await this.lojoContentService.refresh(LADDER_VOCAB_KIND).catch(() => { /* table not there yet: LojoContentService tries again */ });
	}

	public get isOn(): boolean {
		return this.on;
	}

	private need(): void {
		if (!this.on) throw new ApiError(lojoLadderErrors.off);
	}

	/* ---------- 存档 ---------- */

	private async lock(em: EntityManager, userId: string, now: Date): Promise<{ row: MiLojoLadder; state: LadderState }> {
		await em.createQueryBuilder().insert().into(MiLojoLadder).values({ userId, data: ladderNew() as never, updatedAt: now }).orIgnore().execute();
		const row = await em.findOneOrFail(MiLojoLadder, { where: { userId }, lock: { mode: 'pessimistic_write' } });
		return { row, state: ladderOf(row.data) };
	}

	private async put(em: EntityManager, userId: string, state: LadderState, now: Date): Promise<void> {
		await em.update(MiLojoLadder, { userId }, { data: state as never, updatedAt: now });
	}

	private async stateOf(userId: string): Promise<LadderState> {
		const row = await this.db.getRepository(MiLojoLadder).findOneBy({ userId });
		return ladderOf(row?.data);
	}

	// 没过的那一天，没过以后练完推荐的一组了没有（小程序报上来的「练完一组」，lojo/quest/refill 记在 lojo_quest_log）
	private async practiced(userId: string, state: LadderState, line: LadderLine, today: string): Promise<boolean> {
		const l = state.lines[line];
		if (l.failAt == null || l.failDay !== today) return false;
		if (line === 'reading') return ladderPracticed(line, l, today, []);
		const rows: { ref: string; at: Date | string }[] = await this.db.getRepository(MiLojoQuestLog).createQueryBuilder('l')
			.select('l.ref', 'ref').addSelect('l.at', 'at')
			.where('l.userId = :userId', { userId })
			.andWhere('l.kind = :kind', { kind: 'set' })
			.andWhere('l.at > :since', { since: new Date(l.failAt) })
			.getRawMany();
		return ladderPracticed(line, l, today, rows.map(r => ({ app: r.ref.split(':')[0], at: new Date(r.at).getTime() })));
	}

	/* ---------- 整套阅读卷 ---------- */

	// 课程里阅读线的整套卷。有就是整套卷考法（阅读不再一档一档考 10 题）；没导入就照旧
	private async fulls(): Promise<GateFull[]> {
		const course = await this.lojoGateService.course(GATE_COURSE);
		return (course?.fulls ?? []).filter(f => f.line === FULL_LINE);
	}

	// 这个人开考过的整套卷（考完的、没考完的都算：每套只考一次）
	private async fullTaken(em: EntityManager, userId: string, state: LadderState): Promise<string[]> {
		const rows = await em.find(MiLojoLadderAttempt, { where: { userId, line: 'reading', round: FULL_ROUND }, select: { band: true } });
		return [...new Set([...rows.map(r => r.band), ...state.lines.reading.fulls.map(r => r.set)])];
	}

	private fullView(state: LadderState, fulls: GateFull[], next: GateFull | null) {
		const records = state.lines.reading.fulls;
		return {
			rank: fullRank(records),
			records: records.map(r => ({ set: r.set, day: r.day, score: r.score, total: r.total, band: r.band, label: fullBandLabel(r.band) })),
			next: next ? { set: next.id, time: next.time, total: next.total, parts: next.parts.length } : null,
			sets: fulls.length,
		};
	}

	/* ---------- 给页面看的 ---------- */

	public async show(userId: string) {
		if (!this.on) return { on: false as const };
		const now = new Date();
		await this.settle(userId, now);
		const state = await this.stateOf(userId);
		const today = ladderToday(state, now);
		const course = await this.lojoGateService.course(GATE_COURSE);
		const user = await this.usersRepository.findOneBy({ id: userId });
		const open = await this.db.getRepository(MiLojoLadderAttempt).find({ where: { userId, status: 'open' }, order: { id: 'ASC' } });
		const fulls = (course?.fulls ?? []).filter(f => f.line === FULL_LINE);
		const lines = [];
		for (const line of LADDER_LINES) {
			const practiced = await this.practiced(userId, state, line, today);
			const view = ladderLineView(state, line, today, practiced);
			const target = state.lines[line].ver + 1;
			const openId = open.find(a => a.line === line)?.id ?? null;
			// 阅读有整套卷：能不能考看还有没有没考过的那一套
			if (line === 'reading' && fulls.length > 0) {
				const next = fullPick(fulls, await this.fullTaken(this.db.manager, userId, state));
				lines.push({ ...view, ready: next != null || openId != null, open: openId, full: this.fullView(state, fulls, next) });
				continue;
			}
			const ready = line === 'vocab' ? ladderVocabReady() : course != null && ladderSets(course, line, target).length > 0;
			lines.push({ ...view, ready, open: openId, full: null });
		}
		return {
			on: true as const,
			today,
			exams: { left: ladderExamsLeft(state, today), max: LADDER_DAILY },
			skipDay: user != null && this.skippers.includes(user.username),
			offset: state.offset,
			vocab: { ready: ladderVocabReady(), source: 'wordfreq', need: LADDER_VOCAB_NEED },
			lines,
		};
	}

	/* ---------- 开考 ---------- */

	// 这条线有没开完的一场（关了页面、刷新、断网），就接着做那一场，不再用掉考试机会
	public async start(userId: string, line: LadderLine) {
		this.need();
		const now = new Date();
		await this.settle(userId, now);
		const open = await this.db.getRepository(MiLojoLadderAttempt).findOneBy({ userId, line, status: 'open' });
		if (open != null) return { resumed: true, attempt: await this.attemptOut(open), ladder: await this.show(userId) };

		if (line === 'reading') {
			const fulls = await this.fulls();
			if (fulls.length > 0) return this.startFull(userId, fulls, now);
		}

		const before = await this.stateOf(userId);
		const today = ladderToday(before, now);
		const check = ladderCanStart(before, line, today, await this.practiced(userId, before, line, today));
		if (!check.ok) throw new ApiError(lojoLadderErrors.notNow, { why: check.why });
		const band = LADDER_BANDS[line][check.band];

		// 先出卷（放音合成失败、没题，都不用掉机会），再记开考
		let gateAttemptId: string | null = null;
		let gatePaper: Awaited<ReturnType<LojoGateService['handLadder']>> | null = null;
		let vocab: LadderVocabPaper | null = null;
		if (line === 'vocab') {
			const mine = await this.db.getRepository(MiLojoLadderAttempt).find({ where: { userId, line: 'vocab' }, select: { id: true, band: true, paper: true } });
			const exclude = mine.flatMap(a => ((a.paper as LadderVocabPaper | null)?.items ?? []).map(it => it.w));
			const n = mine.filter(a => a.band === band).length + 1;
			vocab = makeLadderVocabPaper({ station: Number(band), seed: `${userId}|${band}|${n}`, exclude });
			if (vocab == null) throw new ApiError(lojoLadderErrors.notReady);
		} else {
			const course = await this.lojoGateService.course(GATE_COURSE);
			const sets = course ? ladderSets(course, line, check.band) : [];
			if (sets.length === 0) throw new ApiError(lojoLadderErrors.notReady);
			const seen = await this.lojoGateService.seen(userId, GATE_COURSE, sets.map(s => s.id));
			const set = pickSet(sets, seen);
			if (set == null) throw new ApiError(lojoLadderErrors.notReady);
			gatePaper = await this.lojoGateService.handLadder(userId, GATE_COURSE, set);
			gateAttemptId = gatePaper.attemptId;
		}

		const made = await this.db.transaction(async em => {
			const { state } = await this.lock(em, userId, now);
			// 两个页面同时点开考：后到的那个接着做先到的那一场
			const other = await em.findOneBy(MiLojoLadderAttempt, { userId, line, status: 'open' });
			if (other != null) return { attempt: other, raced: true };
			const day = ladderToday(state, now);
			// 练完一组的那一下 check 里已经看过了（retry = 练过了）
			const again = ladderCanStart(state, line, day, check.retry);
			if (!again.ok || again.band !== check.band || again.round !== check.round) throw new ApiError(lojoLadderErrors.notNow, { why: again.ok ? 'changed' : again.why });
			await this.put(em, userId, ladderSpend(state, line, day, check.retry), now);
			const values = {
				id: this.idService.gen(now.getTime()), userId, line, band, round: check.round, retry: check.retry, day,
				gateAttemptId, paper: vocab as unknown, progress: {}, status: 'open',
				score: null, total: vocab ? vocab.items.length : (gatePaper?.total ?? 0), passed: null, startedAt: now, submittedAt: null, result: null,
			};
			await em.insert(MiLojoLadderAttempt, values as never);
			return { attempt: await em.findOneByOrFail(MiLojoLadderAttempt, { id: values.id }), raced: false };
		});
		if (made.raced) return { resumed: true, attempt: await this.attemptOut(made.attempt), ladder: await this.show(userId) };
		// 考试也算今天学了（连续天数）
		await this.lojoQuestService.countDay(userId, now).catch(err => this.logger.warn(`streak after ladder ${made.attempt.id}: ${String(err)}`));
		return { resumed: false, attempt: await this.attemptOut(made.attempt, gatePaper), ladder: await this.show(userId) };
	}

	// 整套阅读卷开考：第一套没考过的，用掉今天 1 次考试机会。60 分钟从这一刻算
	private async startFull(userId: string, fulls: GateFull[], now: Date) {
		const made = await this.db.transaction(async em => {
			const { state } = await this.lock(em, userId, now);
			const other = await em.findOneBy(MiLojoLadderAttempt, { userId, line: 'reading', status: 'open' });
			if (other != null) return { attempt: other, raced: true };
			const day = ladderToday(state, now);
			const next = fullPick(fulls, await this.fullTaken(em, userId, state));
			const check = fullCanStart(state, day, next);
			if (!check.ok || next == null) throw check.ok || check.why === 'none' ? new ApiError(lojoLadderErrors.notReady) : new ApiError(lojoLadderErrors.notNow, { why: check.why });
			await this.put(em, userId, ladderSpend(state, 'reading', day, false), now);
			const paper: FullPaper = { full: next.id, time: next.time };
			const values = {
				id: this.idService.gen(now.getTime()), userId, line: 'reading', band: next.id, round: FULL_ROUND, retry: false, day,
				gateAttemptId: null, paper, progress: {}, status: 'open',
				score: null, total: next.total, passed: null, startedAt: now, submittedAt: null, result: null,
			};
			await em.insert(MiLojoLadderAttempt, values as never);
			return { attempt: await em.findOneByOrFail(MiLojoLadderAttempt, { id: values.id }), raced: false };
		});
		if (!made.raced) await this.lojoQuestService.countDay(userId, now).catch(err => this.logger.warn(`streak after full ${made.attempt.id}: ${String(err)}`));
		return { resumed: made.raced, attempt: await this.attemptOut(made.attempt), ladder: await this.show(userId) };
	}

	private async attemptOut(a: Attempt, gatePaper: Awaited<ReturnType<LojoGateService['handLadder']>> | null = null) {
		const progress = (a.progress ?? {}) as Progress;
		const base = { attemptId: a.id, line: a.line as LadderLine, band: a.band, round: a.round, retry: a.retry, day: a.day, startedAt: a.startedAt.toISOString(), progress };
		if (isFull(a)) {
			const p = a.paper as FullPaper;
			const full = (await this.fulls()).find(f => f.id === p.full);
			// deadline 和 now 都按服务器的钟：页面用两者的差倒计时，手机时间不准也不影响
			return { ...base, gate: null, vocab: null, full: full == null ? null : {
				set: full.id, time: p.time, deadline: new Date(fullDeadline(a.startedAt, p.time)).toISOString(), now: new Date().toISOString(), paper: publicFull(full),
			} };
		}
		if (a.line === 'vocab') {
			const paper = a.paper as LadderVocabPaper | null;
			return { ...base, gate: null, vocab: paper ? { items: publicLadderVocab(paper), need: LADDER_VOCAB_NEED, source: 'wordfreq' } : null, full: null };
		}
		const gate = gatePaper ?? (a.gateAttemptId ? await this.lojoGateService.paperAgain(a.userId, a.gateAttemptId) : null);
		return { ...base, gate, vocab: null, full: null };
	}

	/* ---------- 做到一半 ---------- */

	// 做到哪了随手存：关了页面、刷新、断网回来，接着做同一场
	public async save(userId: string, attemptId: string, p: Progress) {
		this.need();
		const a = await this.db.getRepository(MiLojoLadderAttempt).findOneBy({ id: attemptId, userId });
		if (a == null) throw new ApiError(lojoLadderErrors.noSuchAttempt);
		if (a.status !== 'open') return { saved: false };
		// 整套卷过了 60 分钟（再宽 90 秒）：不再收
		if (isFull(a) && !fullAccepts(Date.now(), a.startedAt, (a.paper as FullPaper).time)) return { saved: false };
		const progress: Progress = { ...(a.progress as Progress) };
		if (p.answers != null) progress.answers = p.answers;
		if (p.picks != null) progress.picks = p.picks;
		if (p.pos != null) progress.pos = p.pos;
		const done = await this.db.getRepository(MiLojoLadderAttempt).update({ id: attemptId, status: 'open' }, { progress: progress as never });
		return { saved: (done.affected ?? 0) > 0 };
	}

	/* ---------- 交卷 ---------- */

	// 点「交卷」或「退出」都是交卷：按已经答了的判。没给答案就用存下的。
	public async submit(userId: string, attemptId: string, p: Progress) {
		this.need();
		const a = await this.db.getRepository(MiLojoLadderAttempt).findOneBy({ id: attemptId, userId });
		if (a == null) throw new ApiError(lojoLadderErrors.noSuchAttempt);
		const out = await this.finish(a, p, new Date());
		return { ...out, ladder: await this.show(userId) };
	}

	// 开考那天（北京时间零点前）没回来接着做：按已经答了的判。整套卷不看零点，看 60 分钟（再宽 90 秒）到了没有
	private async settle(userId: string, now: Date): Promise<void> {
		const state = await this.stateOf(userId);
		const today = ladderToday(state, now);
		const open = await this.db.getRepository(MiLojoLadderAttempt).find({ where: { userId, status: 'open' } });
		const due = (a: Attempt) => (isFull(a) ? !fullAccepts(now.getTime(), a.startedAt, (a.paper as FullPaper).time) : a.day < today);
		for (const a of open.filter(due)) {
			await this.finish(a, {}, now).catch(err => this.logger.warn(`settle ladder ${a.id}: ${String(err)}`));
		}
	}

	// 整套阅读卷交卷：按官方换算表给分，记进阅读线，算段位。过了 60 分钟（再宽 90 秒）只按存下的答案判。不给答案
	private async finishFull(a: Attempt, p: Progress, now: Date) {
		const saved = (a.progress ?? {}) as Progress;
		const fp = a.paper as FullPaper;
		const full = (await this.fulls()).find(f => f.id === fp.full);
		// 这套卷后来被导入拿掉了：没东西可判
		if (full == null) throw new ApiError(lojoLadderErrors.noSuchAttempt);
		const late = !fullAccepts(now.getTime(), a.startedAt, fp.time);
		const answers = (late ? saved.answers : p.answers ?? saved.answers) ?? [];
		const m = markFull(full, answers);
		const deadline = fullDeadline(a.startedAt, fp.time);
		const usedSec = Math.max(0, Math.round((Math.min(now.getTime(), deadline) - a.startedAt.getTime()) / 1000));

		const stored = await this.db.transaction(async em => {
			const { state } = await this.lock(em, a.userId, now);
			const row = await em.findOneOrFail(MiLojoLadderAttempt, { where: { id: a.id }, lock: { mode: 'pessimistic_write' } });
			if (row.status !== 'open') return row.result as StoredResult;
			const band = fullBand(m.score);
			state.lines.reading.fulls.push({ set: full.id, day: row.day, score: m.score, total: m.total, band, at: now.getTime() });
			const rank = fullRank(state.lines.reading.fulls)!;
			const result: StoredResult = {
				outcome: { kind: 'full', set: full.id, score: m.score, total: m.total, band, label: fullBandLabel(band), rank, kinds: m.kinds, weak: fullWeak(m.kinds), parts: m.parts, usedSec, late },
				score: m.score, total: m.total, passed: null, marks: m.marks,
			};
			await em.update(MiLojoLadderAttempt, { id: row.id }, {
				status: 'done', score: m.score, passed: null, submittedAt: now, result: result as never, progress: { ...saved, answers } as never,
			});
			await this.put(em, a.userId, state, now);
			return result;
		});
		return {
			attemptId: a.id, line: a.line as LadderLine, band: a.band, round: a.round, retry: a.retry,
			score: stored.score, total: stored.total, passed: stored.passed, outcome: stored.outcome, gate: null, vocab: null,
		};
	}

	private async finish(a: Attempt, p: Progress, now: Date) {
		if (isFull(a)) return this.finishFull(a, p, now);
		const saved = (a.progress ?? {}) as Progress;
		const answers = p.answers ?? saved.answers ?? [];
		const picks = p.picks ?? saved.picks ?? [];

		// 先判分（听力、阅读在 LojoGateService 判，交过再交拿到的还是那一份）
		let gate: Awaited<ReturnType<LojoGateService['submit']>> | null = null;
		let vocab: ReturnType<typeof scoreLadderVocab> | null = null;
		let paper: LadderVocabPaper | null = null;
		if (a.line === 'vocab') {
			paper = a.paper as LadderVocabPaper | null;
			if (paper == null) throw new ApiError(lojoLadderErrors.noSuchAttempt);
			vocab = scoreLadderVocab(paper, paper.items.map((_, i) => pickOf(picks[i])));
		} else {
			if (a.gateAttemptId == null) throw new ApiError(lojoLadderErrors.noSuchAttempt);
			gate = await this.lojoGateService.submit(a.userId, a.gateAttemptId, answers, { ladder: true });
		}
		const score = gate ? gate.score : vocab!.score;
		const total = gate ? gate.total : paper!.items.length;
		const passed = gate ? gate.passed : vocab!.pass;

		const stored = await this.db.transaction(async em => {
			const { state } = await this.lock(em, a.userId, now);
			const row = await em.findOneOrFail(MiLojoLadderAttempt, { where: { id: a.id }, lock: { mode: 'pessimistic_write' } });
			// 交过了（两个请求同时交、或者零点后已经替他判了）：给原来那一份
			if (row.status !== 'open') return { first: false, result: row.result as StoredResult };
			const r = ladderResult(state, row.line as LadderLine, row.round as 1 | 2, { day: row.day, score, total, passed, at: now.getTime() });
			const result: StoredResult = { outcome: pageOutcome(r.outcome), score, total, passed };
			await em.update(MiLojoLadderAttempt, { id: row.id }, {
				status: 'done', score, passed, submittedAt: now, result: result as never,
				progress: { ...saved, ...(a.line === 'vocab' ? { picks } : { answers }) } as never,
			});
			await this.put(em, a.userId, r.state, now);
			return { first: true, result };
		});

		// 词汇：选错、点「不认识」、没答的真词进生词本（生词本是另一个小程序，连不上就算了，不挡交卷）
		if (stored.first && vocab != null && vocab.unknownWords.length > 0) {
			const at = now.getTime();
			const entries = vocab.unknownWords.flatMap(w => {
				const meaning = ladderVocabMeaning(w);
				return meaning == null ? [] : [{ item: { text: w, kind: 'word' as const, meaning }, source: 'vocab' as const, noteId: null, addedAt: at }];
			});
			if (entries.length > 0) {
				await this.lojoWordService.import({ id: a.userId }, entries).catch(err => this.logger.warn(`wordbook after ladder ${a.id}: ${String(err)}`));
			}
		}

		return {
			attemptId: a.id, line: a.line as LadderLine, band: a.band, round: a.round, retry: a.retry,
			score: stored.result.score, total: stored.result.total, passed: stored.result.passed, outcome: stored.result.outcome,
			// 看答案和原文：听力、阅读用考场原来的结果页；词汇是每个词的意思、选了什么
			gate,
			vocab: paper == null ? null : {
				need: LADDER_VOCAB_NEED,
				realCorrect: vocab!.realCorrect, fakeClaimed: vocab!.fakeClaimed, wordbook: vocab!.unknownWords.length,
				items: paper.items.map((it, i) => ({ w: it.w, fake: it.kind === 'fake', options: it.options, answer: it.answer, given: pickOf(picks[i]) })),
				source: 'wordfreq',
			},
		};
	}

	/* ---------- 阅读「我读完了」、「跳到明天」 ---------- */

	// 阅读没过的当天，去分级阅读读完一篇回来点「我读完了」，就能再考 1 次（分级阅读在站外，只能靠自己点）
	public async readDone(userId: string) {
		this.need();
		const now = new Date();
		await this.db.transaction(async em => {
			const { state } = await this.lock(em, userId, now);
			const next = ladderReadDone(state, 'reading', ladderToday(state, now), now.getTime());
			if (next == null) throw new ApiError(lojoLadderErrors.notNow, { why: 'cool' });
			await this.put(em, userId, next, now);
		});
		return { ladder: await this.show(userId) };
	}

	// 只给服务器开关里列着的号：这个人的「今天」往后挪一天，用来看隔天复核、等待期
	public async skipDay(userId: string) {
		this.need();
		const user = await this.usersRepository.findOneBy({ id: userId });
		if (user == null || !this.skippers.includes(user.username)) throw new ApiError(lojoLadderErrors.noSkip);
		const now = new Date();
		await this.db.transaction(async em => {
			const { state } = await this.lock(em, userId, now);
			await this.put(em, userId, { ...state, offset: state.offset + 1 }, now);
		});
		return { ladder: await this.show(userId) };
	}
}
