/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import * as Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { DI } from '@/di-symbols.js';
import { IdService } from '@/core/IdService.js';
import { LoggerService } from '@/core/LoggerService.js';
import { RegistryApiService } from '@/core/RegistryApiService.js';
import { LojoGateService } from '@/core/LojoGateService.js';
import { LojoPlanService } from '@/core/LojoPlanService.js';
import { LojoWordService } from '@/core/LojoWordService.js';
import { addDays, startOfDay, validTz } from '@/misc/lojo-plan.js';
import { questNodeOf, questQuestionOf } from '@/misc/lojo-quest-content.js';
import { questLevelName } from '@/misc/lojo-quest-learner.js';
import { displayAnswer } from '@/misc/lojo-quest.js';
import type { MiLojoQuestAnswer } from '@/models/LojoQuest.js';
import type { GateItemResult } from '@/misc/lojo-gates.js';
import { anyZoneWindow, appLine, fitStudyDay, STUDIED_ON_PAGE, STUDY_DAY_LIMITS } from '@/misc/lojo-study-day.js';
import { normalizeReminderRules, nudgeRecords, nudgesKey, REMINDER_KEY } from '@/misc/lojo-tutor-reminders.js';
import type { NudgeRecord } from '@/misc/lojo-tutor-reminders.js';
import type Logger from '@/logger.js';

const SCOPE = ['lojo', 'tutor'];
const oneLine = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

// What counts as studying on a day (studiedOn): a quest or gate answer, a finished set in a mini app (lojo_app_activity:
// the wordbook reports its review rounds there too), a plan task or check-in ticked, a score recorded. Chatting with
// Momo alone does not. Each row: the learner and when.
// When a quest try happened: when it ended if it was finished (passed, failed); when it started if it was left (quit is
// set when the next try starts, maybe days later) or is still open. A try is timed, so its answers are near its start.
const QUEST_AT = `CASE WHEN "status" IN ('quit', 'open') THEN "createdAt" ELSE coalesce("endedAt", "createdAt") END`;

const STUDY_ROWS = `
	SELECT "userId", ${QUEST_AT} AS "at" FROM "lojo_quest_attempt" WHERE ("createdAt" >= $1 AND "createdAt" < $2 OR "endedAt" >= $1 AND "endedAt" < $2) AND jsonb_array_length("answers") > 0
	UNION ALL SELECT "userId", "submittedAt" FROM "lojo_gate_attempt" WHERE "submittedAt" >= $1 AND "submittedAt" < $2
	UNION ALL SELECT "userId", "at" FROM "lojo_app_activity" WHERE "at" >= $1 AND "at" < $2
	UNION ALL SELECT "userId", "doneAt" FROM "lojo_plan_task" WHERE "status" = 'done' AND "doneAt" >= $1 AND "doneAt" < $2
	UNION ALL SELECT "userId", "doneAt" FROM "lojo_plan_checkin" WHERE "doneAt" >= $1 AND "doneAt" < $2
	UNION ALL SELECT "userId", "createdAt" FROM "lojo_plan_score" WHERE "removedAt" IS NULL AND "createdAt" >= $1 AND "createdAt" < $2`;

// 学习档案 A（AI tutor 2026-11-20 转创始人「可以开工」）: for Momo's nightly notes, through pilot-tool (the shared secret,
// read only). The day is always the learner's own: their plan's time zone, else LOJO_TUTOR_TZ (Asia/Shanghai).
@Injectable()
export class LojoStudyDayService {
	private readonly tz = process.env.LOJO_TUTOR_TZ || 'Asia/Shanghai';
	private logger: Logger;

	constructor(
		@Inject(DI.db)
		private db: DataSource,
		@Inject(DI.redis)
		private redisClient: Redis.Redis,
		private idService: IdService,
		private registryApiService: RegistryApiService,
		private lojoGateService: LojoGateService,
		private lojoPlanService: LojoPlanService,
		private lojoWordService: LojoWordService,
		loggerService: LoggerService,
	) {
		this.logger = loggerService.getLogger('lojo-study-day');
	}

	// The learners who studied on day d in their own time zone, by id, STUDIED_ON_PAGE at a time; next: pass it as cursor
	// for the next page (null on the last).
	public async studiedOn(d: string, cursor: string | null): Promise<{ learners: { learnerId: string; tz: string; lastAt: string }[]; next: string | null }> {
		const { lo, hi } = anyZoneWindow(d);
		const rows: { userId: string; tz: string; lastAt: Date }[] = await this.db.query(
			`SELECT s."userId", coalesce(p."tz", $3) AS "tz", max(s."at") AS "lastAt"
			FROM (${STUDY_ROWS}) s
			LEFT JOIN "lojo_plan" p ON p."userId" = s."userId"
			WHERE (s."at" AT TIME ZONE coalesce(p."tz", $3))::date = $4::date AND ($5::varchar IS NULL OR s."userId" > $5)
			GROUP BY s."userId", p."tz"
			ORDER BY s."userId"
			LIMIT ${STUDIED_ON_PAGE + 1}`,
			[lo, hi, this.tz, d, cursor],
		);
		const page = rows.slice(0, STUDIED_ON_PAGE);
		return {
			learners: page.map(r => ({ learnerId: r.userId, tz: r.tz, lastAt: new Date(r.lastAt).toISOString() })),
			next: rows.length > STUDIED_ON_PAGE ? page[page.length - 1].userId : null,
		};
	}

	// One learner's day d: quest and gate tries, their mistakes, the wordbook, the mini apps, the plan, and the messages
	// she wrote first with what came after them. About 8 KB at most (fitStudyDay). null: no such local learner.
	public async studyDay(learnerId: string, d: string) {
		const known: unknown[] = await this.db.query('SELECT 1 FROM "user" WHERE "id" = $1 AND "host" IS NULL AND NOT "isDeleted"', [learnerId]);
		if (known.length === 0) return null;
		const planTz = await this.lojoPlanService.tzOf(learnerId);
		const tz = planTz ?? (validTz(this.tz) ? this.tz : 'Asia/Shanghai');
		const from = startOfDay(d, tz);
		const to = startOfDay(addDays(d, 1), tz);
		const [quest, words, apps, plan, nudges] = await Promise.all([
			this.questOn(learnerId, from, to),
			this.wordsOn(learnerId, d, from, to),
			this.db.query('SELECT "app","what","right","total","note","at" FROM "lojo_app_activity" WHERE "userId" = $1 AND "at" >= $2 AND "at" < $3 ORDER BY "at"', [learnerId, from, to]) as Promise<{ app: string; what: string; right: number | null; total: number | null; note: string; at: Date }[]>,
			this.lojoPlanService.dayRecord(learnerId, d, from, to),
			this.nudgesBetween(learnerId, from, to),
		]);
		return fitStudyDay({
			day: d,
			tz,
			quest: quest.tries,
			mistakes: quest.mistakes,
			words,
			apps: apps.slice(-STUDY_DAY_LIMITS.apps).map(r => ({ app: r.app, line: appLine(r), at: new Date(r.at).toISOString() })),
			plan,
			nudges,
		});
	}

	// 学习档案 C: whether the evening review has something to look back on: any study that day, or task-page tasks (done,
	// still to do or missed), or a score recorded.
	public dayHasSomething(day: NonNullable<Awaited<ReturnType<LojoStudyDayService['studyDay']>>>): boolean {
		const p = day.plan;
		return day.quest.length > 0 || day.apps.length > 0 || (day.words != null && (day.words.added.length > 0 || day.words.reviewed > 0))
			|| (p != null && (p.done.length + p.todo.length + p.missed.length + p.scores.length > 0));
	}

	// 学习档案 C: whether the weekly review has something: study on any day from..to (the learner's days), or task-page
	// tasks or check-ins on them.
	public async activeBetween(learnerId: string, fromDay: string, toDay: string, tz: string): Promise<boolean> {
		const from = startOfDay(fromDay, tz);
		const to = startOfDay(addDays(toDay, 1), tz);
		const [studied, tasks]: [unknown[], unknown[]] = await Promise.all([
			this.db.query(`SELECT 1 FROM (${STUDY_ROWS}) s WHERE s."userId" = $3 LIMIT 1`, [from, to, learnerId]),
			this.db.query(
				`SELECT 1 FROM "lojo_plan_task" WHERE "userId" = $1 AND "status" <> 'removed'
				AND ("kind" = 'task' AND "date" BETWEEN $2 AND $3 OR "kind" = 'checkin' AND "date" <= $3 AND ("endDate" IS NULL OR "endDate" >= $2)) LIMIT 1`,
				[learnerId, fromDay, toDay],
			),
		]);
		return studied.length > 0 || tasks.length > 0;
	}

	// Quest levels and gate stations tried that day (QUEST_AT). status: passed, failed, quit (left for another try), open
	// (still going); a gate station is passed or failed.
	private async questOn(learnerId: string, from: Date, to: Date) {
		const [attempts, gates]: [
			{ levelId: string; questionIds: string[]; answers: MiLojoQuestAnswer[]; status: string; createdAt: Date; endedAt: Date | null }[],
			{ course: string; kind: string; station: string; score: number | null; total: number; passed: boolean | null; submittedAt: Date; data: { items?: GateItemResult[] } }[],
		] = await Promise.all([
			this.db.query(
				`SELECT "levelId","questionIds","answers","status","createdAt","endedAt" FROM "lojo_quest_attempt"
				WHERE "userId" = $1 AND ${QUEST_AT} >= $2 AND ${QUEST_AT} < $3 AND jsonb_array_length("answers") > 0
				ORDER BY ${QUEST_AT}`,
				[learnerId, from, to],
			),
			this.db.query(
				'SELECT "course","kind","station","score","total","passed","submittedAt","data" FROM "lojo_gate_attempt" WHERE "userId" = $1 AND "submittedAt" >= $2 AND "submittedAt" < $3 ORDER BY "submittedAt"',
				[learnerId, from, to],
			),
		]);
		type Try = { levelId: string; title: string; status: string; passed: boolean; correct: number; total: number; at: string };
		type Mistake = { levelId: string; question: string; picked: string; answer: string | null };
		const tries: Try[] = [];
		const mistakes: Mistake[] = [];
		for (const a of attempts) {
			const node = questNodeOf(a.levelId);
			tries.push({
				levelId: a.levelId, title: questLevelName(a.levelId), status: a.status, passed: a.status === 'passed',
				correct: a.answers.filter(x => x.correct).length, total: Array.isArray(a.questionIds) ? a.questionIds.length : a.answers.length,
				at: (a.status === 'quit' || a.status === 'open' ? a.createdAt : a.endedAt ?? a.createdAt).toISOString(),
			});
			for (const x of a.answers) {
				if (x.correct || x.half) continue;
				const q = questQuestionOf(node, x.qid);
				mistakes.push({
					levelId: a.levelId,
					question: oneLine(q?.question ?? x.qid, 120),
					picked: x.timeout ? '(time out)' : oneLine(q ? displayAnswer(q, x.given) : x.given, 80),
					answer: q ? oneLine(displayAnswer(q), 80) : null,
				});
			}
		}
		const courses = new Map<string, Awaited<ReturnType<LojoGateService['course']>>>();
		for (const g of gates) {
			if (!courses.has(g.course)) courses.set(g.course, await this.lojoGateService.course(g.course).catch(() => null));
			const line = courses.get(g.course)?.lines.find(l => String(l.n) === g.station.split('.')[0]);
			const levelId = `${g.kind}:${g.course}:${g.station}`;
			tries.push({
				levelId, title: [courses.get(g.course)?.title, line?.name, g.station].filter(x => x).join(' '), status: g.passed === true ? 'passed' : 'failed', passed: g.passed === true,
				correct: g.score ?? 0, total: g.total, at: new Date(g.submittedAt).toISOString(),
			});
			for (const it of g.data?.items ?? []) {
				if (it.correct) continue;
				mistakes.push({ levelId, question: oneLine(it.q ?? `#${it.n}`, 120), picked: oneLine(it.given ?? '', 80), answer: oneLine(it.expected ?? '', 80) });
			}
		}
		tries.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
		return { tries, mistakes: mistakes.slice(0, STUDY_DAY_LIMITS.mistakes) };
	}

	// The wordbook mini app (LojoWordService): words added that day, cards reviewed that day, cards due by its end. null
	// when the app does not answer.
	private async wordsOn(learnerId: string, d: string, from: Date, to: Date): Promise<{ added: { text: string; meaning: string }[]; reviewed: number; due: number } | null> {
		try {
			// as Date#getTimezoneOffset: the minutes from the learner's clock to UTC (Beijing −480)
			const tzOffset = Math.round((from.getTime() - Date.parse(`${d}T00:00:00Z`)) / 60_000);
			const [recent, stats] = await Promise.all([
				this.lojoWordService.recent(learnerId, 200),
				this.lojoWordService.stats(learnerId, { tzOffset, dueBefore: to, reviewsFrom: from, reviewsTo: new Date(to.getTime() - 1) }),
			]);
			const added = recent.filter(w => { const t = Date.parse(w.createdAt); return t >= from.getTime() && t < to.getTime(); }).reverse();
			return {
				added: added.slice(0, STUDY_DAY_LIMITS.wordsAdded).map(w => ({ text: w.text, meaning: oneLine(w.meaning, 40) })),
				reviewed: stats.reviewsBetween ?? 0,
				due: stats.dueBefore ?? 0,
			};
		} catch (err) {
			this.logger.warn(`studyDay: wordbook for ${learnerId} failed: ${err}`);
			return null;
		}
	}

	// The messages she wrote first between from and to (LojoTutorService.markWroteFirst keeps them in redis).
	private async nudgesBetween(learnerId: string, from: Date, to: Date): Promise<NudgeRecord[]> {
		const log = await this.redisClient.lrange(nudgesKey(learnerId), 0, -1).catch(() => [] as string[]);
		const sent: { at: number; tutorId: string }[] = [];
		for (const l of log) {
			try {
				const x = JSON.parse(l);
				if (typeof x?.at === 'number' && x.at >= from.getTime() && x.at < to.getTime() && typeof x.tutorId === 'string') sent.push(x);
			} catch { /* a broken line is skipped */ }
		}
		if (sent.length === 0) return [];
		// a reply: the learner's next message to her (time from the message id)
		const [rows, settings, rulesItem] = await Promise.all([
			this.db.query(
				'SELECT "id" FROM "chat_message" WHERE "fromUserId" = $1 AND "toUserId" = ANY($2) AND "id" >= $3 ORDER BY "id" LIMIT 500',
				[learnerId, [...new Set(sent.map(x => x.tutorId))], this.idService.gen(Math.min(...sent.map(x => x.at)) - 1000)],
			) as Promise<{ id: string }[]>,
			this.registryApiService.getItem(learnerId, null, SCOPE, 'settings'),
			this.registryApiService.getItem(learnerId, null, SCOPE, REMINDER_KEY),
		]);
		const offAt = (settings?.value as { proactive?: unknown } | null)?.proactive === false ? settings!.updatedAt.getTime() : null;
		const ruleTimes = normalizeReminderRules(rulesItem?.value).map(r => Date.parse(r.at));
		return nudgeRecords(log, from, to, rows.map(r => this.idService.parse(r.id).date.getTime()), offAt, ruleTimes);
	}
}
