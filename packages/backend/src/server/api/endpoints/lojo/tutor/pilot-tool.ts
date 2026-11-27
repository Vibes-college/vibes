/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// For Mia on Mastra (prototypes/mia-mastra in the workspace): the lookups Mia's tools need, so that service never reads
// the community's own tables for them. The service sends the shared secret LOJO_TUTOR_MASTRA_SECRET; an admin may call
// it too (for checks by hand).

import { timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { LojoTutorService } from '@/core/LojoTutorService.js';
import { lojoTutorIds } from '@/misc/lojo-tutor.js';
import { ApiError } from '@/server/api/error.js';
import { RoleService } from '@/core/RoleService.js';
import { LojoAppsService } from '@/core/LojoAppsService.js';
import { LojoWordService } from '@/core/LojoWordService.js';
import { LojoPlanService, restDayNo } from '@/core/LojoPlanService.js';
import { APP_ACTION_METHODS } from '@/misc/lojo-apps-action.js';
import { SCORE_SOURCES, SKILLS, TASK_SKILLS } from '@/misc/lojo-plan-score.js';
import { LojoStudyDayService } from '@/core/LojoStudyDayService.js';
import { isDay } from '@/misc/lojo-study-day.js';

// The shared secret, compared in constant time; with no secret set, only admins get in.
function secretOk(given: string | null | undefined): boolean {
	const want = process.env.LOJO_TUTOR_MASTRA_SECRET ?? '';
	if (want.length < 16 || typeof given !== 'string') return false;
	const a = Buffer.from(given);
	const b = Buffer.from(want);
	return a.length === b.length && timingSafeEqual(a, b);
}

// 私信任务标签: Vibi's tools on the learner's plan. plan only reads; the others change it. recordScore: 学习计划第一版
// (2026-11-20), a mock / real exam / teacher's score per skill.
const PLAN_TOOLS = ['plan', 'setPlan', 'addTask', 'moveTask', 'setStatus', 'planWeek', 'replanFromToday', 'undo', 'recordScore'] as const;
// 学习档案 (AI tutor 2026-11-20 转创始人「可以开工」): A, read only — studiedOn (who studied on a day; the only tool without a
// learner) and studyDay (one learner's day); D, writes — the learner's reminder rules.
const ARCHIVE_TOOLS = ['studiedOn', 'studyDay', 'setReminderRule', 'removeReminderRule'] as const;
const WRITE_TOOLS: readonly string[] = [...PLAN_TOOLS.filter(t => t !== 'plan'), 'draftAgentTask', 'setReminderRule', 'removeReminderRule'];
const band = { type: 'number', minimum: 0, maximum: 9, nullable: true } as const;
const skillMap = { type: 'object', nullable: true, properties: { listening: band, reading: band, writing: band, speaking: band } } as const;

export const meta = {
	tags: ['lojo', 'admin'],
	requireCredential: false,
	description: 'Mia on Mastra: Mia\'s fixed prompt, the progress card, keyword search of the learner\'s chat with Mia, their wordbook, the mistakes of a quest level, the mini app tools (listApps, appSpec, appCall, recentActivity: 小程序搬出社区, 2026-11-12), and the task tab tools (plan, setPlan, addTask, moveTask, setStatus, planWeek, replanFromToday, undo: 私信任务标签, 2026-11-15; recordScore: 学习计划第一版, 2026-11-20; the writes need the turn token sent with /chat or /event), 学习档案 (2026-11-20: studiedOn and studyDay read; setReminderRule and removeReminderRule write and need the turn token; plan and prompt carry reminderRules; 2026-11-21: studyDay answers 404 NO_SUCH_LEARNER for an unknown learner and its plan has todo (today) and minutes; rules take days, by and evidence, and a slot the learner took a Momo rule out of refuses by=momo with learner_removed), and draftAgentTask (发到我的电脑, 2026-11-15: a card the learner sends from their own browser; needs the turn token too). 第 6 步 (2026-11-17): listApps takes query/category and searches the launcher\'s roster; appCall with a method other than GET (and a body) asks for a write the learner confirms on a card under the reply (needs the turn token). Needs the shared secret, or an admin.',
	errors: {
		noSuchTutor: { message: 'No such tutor.', code: 'NO_SUCH_TUTOR', id: '0b6d1b8e-3a0c-4a51-9a8e-6a0f5c2d7e11' },
		forbidden: { message: 'Forbidden.', code: 'FORBIDDEN', id: '5c1f3f0e-8f7a-4b8e-9f43-2b1d6f9a0c77' },
		noLearner: { message: 'This tool needs learnerId.', code: 'NO_LEARNER', id: '187c7c90-67dc-483c-9bbc-ef9be0142c02' },
		badDay: { message: 'day must be YYYY-MM-DD.', code: 'BAD_DAY', id: 'ed10cac0-d075-45ea-ba7a-159060967415' },
		noSuchLearner: { message: 'No such learner.', code: 'NO_SUCH_LEARNER', id: 'dff1d2f9-f6de-4ae3-bf3b-c70e80aa59f8', httpStatusCode: 404 },
	},
	res: { type: 'object', optional: false, nullable: false },
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		tool: { type: 'string', enum: ['prompt', 'progress', 'searchChat', 'wordbook', 'levelMistakes', 'listApps', 'appSpec', 'appCall', 'recentActivity', ...PLAN_TOOLS, 'draftAgentTask', ...ARCHIVE_TOOLS] },
		secret: { type: 'string', maxLength: 200, nullable: true },
		// every tool but studiedOn
		learnerId: { type: 'string', format: 'misskey:id', nullable: true },
		tutorId: { type: 'string', format: 'misskey:id', nullable: true },
		query: { type: 'string', maxLength: 1000 },
		levelId: { type: 'string', maxLength: 64, nullable: true },
		limit: { type: 'integer', minimum: 1, maximum: 20, default: 5 },
		app: { type: 'string', maxLength: 32, nullable: true },
		path: { type: 'string', maxLength: 100, nullable: true },
		params: { type: 'object', nullable: true },
		// 第 6 步: listApps narrows to one shelf; appCall's method and, for a write, its JSON body
		category: { type: 'string', maxLength: 20, nullable: true },
		method: { type: 'string', enum: [...APP_ACTION_METHODS], default: 'GET' },
		body: { type: 'object', nullable: true },
		days: { type: 'integer', minimum: 1, maximum: 90, default: 7 },
		// the task tab tools
		turnToken: { type: 'string', maxLength: 100, nullable: true },
		examDate: { type: 'string', maxLength: 10, nullable: true },
		dailyMinutes: { type: 'integer', nullable: true },
		target: { type: 'number', nullable: true },
		current: { type: 'number', nullable: true },
		restDay: { type: 'string', enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], nullable: true },
		title: { type: 'string', maxLength: 128, nullable: true },
		date: { type: 'string', maxLength: 10, nullable: true },
		minutes: { type: 'integer', nullable: true },
		kind: { type: 'string', enum: ['task', 'checkin'], nullable: true },
		ref: { type: 'string', maxLength: 32, nullable: true },
		autoDone: { type: 'object', nullable: true },
		taskId: { type: 'string', maxLength: 32, nullable: true },
		toDate: { type: 'string', maxLength: 10, nullable: true },
		status: { type: 'string', enum: ['todo', 'doing', 'done', 'removed'], nullable: true },
		weekStart: { type: 'string', maxLength: 10, nullable: true },
		changeId: { type: 'string', maxLength: 32, nullable: true },
		// 学习计划第一版 (2026-11-20): setPlan's per-skill targets and school minimums ({} clears, null/left out keeps)
		// and the question type to work on (focus); recordScore's score (date = the day of the mock or exam); addTask's
		// skill and mock
		targets: skillMap,
		minimums: skillMap,
		focus: { type: 'string', maxLength: 64, nullable: true },
		source: { type: 'string', enum: [...SCORE_SOURCES], nullable: true },
		listening: band,
		reading: band,
		writing: band,
		speaking: band,
		overall: band,
		estimated: { type: 'array', nullable: true, maxItems: 4, items: { type: 'string', enum: [...SKILLS] } },
		skill: { type: 'string', enum: [...TASK_SKILLS], nullable: true },
		mock: { type: 'boolean', nullable: true },
		// 发到我的电脑: the instruction Vibi drafts (draftAgentTask)
		instruction: { type: 'string', maxLength: 4000, nullable: true },
		// 学习档案: the learner's day (studiedOn, studyDay) and the next page of studiedOn (its next); a reminder rule, the
		// learner's words it came from, and the rule to remove
		day: { type: 'string', maxLength: 10, nullable: true },
		cursor: { type: 'string', maxLength: 32, nullable: true },
		rule: { type: 'object', nullable: true },
		quote: { type: 'string', maxLength: 1000, nullable: true },
		ruleId: { type: 'string', maxLength: 32, nullable: true },
		// 学习档案第③步 (2026-11-21): who set the rule (learner said it / momo noticed it; left out = learner) and, for momo, why
		by: { type: 'string', enum: ['learner', 'momo'], nullable: true },
		evidence: { type: 'string', maxLength: 1000, nullable: true },
	},
	required: ['tool'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private lojoTutorService: LojoTutorService,
		private roleService: RoleService,
		private lojoAppsService: LojoAppsService,
		private lojoWordService: LojoWordService,
		private lojoPlanService: LojoPlanService,
		private lojoStudyDayService: LojoStudyDayService,
	) {
		super(meta, paramDef, async (ps, me) => {
			if (!secretOk(ps.secret) && !(me != null && await this.roleService.isAdministrator(me))) throw new ApiError(meta.errors.forbidden);
			const tutorId = ps.tutorId ?? lojoTutorIds()[0];
			if (tutorId == null || !lojoTutorIds().includes(tutorId)) throw new ApiError(meta.errors.noSuchTutor);
			// A write needs this conversation's turn token: on time, for this learner, who is talking with Vibi. An admin
			// checking by hand needs none. Refused writes answer like the scheduler does, so Vibi can say why.
			if (ps.tool === 'studiedOn') {
				if (!isDay(ps.day)) throw new ApiError(meta.errors.badDay);
				return await this.lojoStudyDayService.studiedOn(ps.day, ps.cursor ?? null);
			}
			if (ps.learnerId == null) throw new ApiError(meta.errors.noLearner);
			const writes = WRITE_TOOLS.includes(ps.tool) || (ps.tool === 'appCall' && ps.method !== 'GET');
			if (writes && !(me != null && await this.roleService.isAdministrator(me))) {
				const why = await this.lojoTutorService.checkTurnToken(ps.turnToken ?? null, ps.learnerId);
				if (why != null) return { ok: false, reason: why };
			}
			const L = ps.learnerId;
			switch (ps.tool) {
				case 'studyDay': {
					if (!isDay(ps.day)) throw new ApiError(meta.errors.badDay);
					const day = await this.lojoStudyDayService.studyDay(L, ps.day);
					if (day == null) throw new ApiError(meta.errors.noSuchLearner);
					return day;
				}
				case 'setReminderRule':
					return await this.lojoTutorService.setReminderRule(L, ps.rule ?? null, ps.quote ?? '', ps.by ?? 'learner', ps.evidence ?? null);
				case 'removeReminderRule':
					return await this.lojoTutorService.removeReminderRule(L, ps.ruleId ?? '');
				case 'plan': {
					const [plan, reminderRules] = await Promise.all([this.lojoPlanService.vibiPlan(L), this.lojoTutorService.reminderRules(L)]);
					return { ...plan, reminderRules };
				}
				case 'setPlan': {
					const restDay = ps.restDay != null ? restDayNo(ps.restDay) : undefined;
					// current 0 = never taken it: the placement week first (需求 第二节「没考过雅思」); left out: what the plan had
					const current = ps.current == null ? null : ps.current === 0 ? 'unknown' : String(ps.current);
					return await this.lojoPlanService.setPlan(L, 'vibi', {
						examDate: ps.examDate ?? null, dailyMinutes: ps.dailyMinutes ?? null, target: ps.target == null ? null : String(ps.target), current, ...(restDay != null ? { restDay } : {}),
						targets: ps.targets ?? null, minimums: ps.minimums ?? null, ...(ps.focus != null ? { focus: ps.focus } : {}),
					});
				}
				case 'recordScore':
					return await this.lojoPlanService.recordScore(L, 'vibi', {
						date: ps.date ?? null, source: ps.source ?? null, listening: ps.listening ?? null, reading: ps.reading ?? null, writing: ps.writing ?? null,
						speaking: ps.speaking ?? null, overall: ps.overall ?? null, estimated: ps.estimated ?? null, taskId: ps.taskId ?? null,
					});
				case 'addTask':
					return await this.lojoPlanService.addTask(L, 'vibi', { title: ps.title ?? '', date: ps.date ?? null, minutes: ps.minutes ?? 0, kind: ps.kind ?? null, app: ps.app ?? null, ref: ps.ref ?? null, autoDone: ps.autoDone ?? null, skill: ps.skill ?? null, mock: ps.mock ?? null });
				case 'moveTask':
					return await this.lojoPlanService.moveTask(L, 'vibi', { taskId: ps.taskId ?? '', toDate: ps.toDate ?? '' });
				case 'setStatus':
					return await this.lojoPlanService.setStatus(L, 'vibi', { taskId: ps.taskId ?? '', status: ps.status ?? '' });
				case 'planWeek':
					return await this.lojoPlanService.planWeek(L, 'vibi', { weekStart: ps.weekStart ?? null });
				case 'replanFromToday':
					return await this.lojoPlanService.replanFromToday(L, 'vibi');
				case 'undo':
					return await this.lojoPlanService.undo(L, 'vibi', { changeId: ps.changeId ?? '' });
				case 'draftAgentTask':
					return await this.lojoTutorService.draftAgentTask(L, ps.instruction ?? '');
				case 'prompt': {
					const [prompt, reminderRules] = await Promise.all([this.lojoTutorService.pilotPrompt(tutorId, L), this.lojoTutorService.reminderRules(L)]);
					return { ...prompt, reminderRules };
				}
				case 'progress':
					return { card: await this.lojoTutorService.progressCard(ps.learnerId) };
				case 'searchChat':
					return { hits: await this.lojoTutorService.searchChat(tutorId, ps.learnerId, ps.query ?? '', { limit: ps.limit, minScore: 1 }) };
				case 'wordbook': {
					const facts = await this.lojoTutorService.wordbookFacts(ps.learnerId);
					// from the wordbook mini app (小程序搬出社区); a word is due when the earlier of its two cards is
					const words = await this.lojoWordService.recent(ps.learnerId, ps.limit * 4);
					const due = (w: typeof words[number]) => (w.recognize.due < w.spell.due ? w.recognize.due : w.spell.due);
					return { ...facts, recent: words.map(w => ({ text: w.text, meaning: w.meaning.slice(0, 80), due: due(w).slice(0, 10) })) };
				}
				case 'levelMistakes':
					return { mistakes: await this.lojoTutorService.questMistakes?.(ps.learnerId, ps.levelId ?? null) ?? null };
				// The mini app tools. Vibi is the only caller for now; what it may read is the directory's grants.
				// listApps: with query (the learner's words), only the matching apps, best first; total 0 = there is none
				case 'listApps':
					return await this.lojoAppsService.listFor('vibi', { query: ps.query?.slice(0, 100) ?? null, category: ps.category ?? null });
				case 'appSpec': {
					const app = ps.app ? await this.lojoAppsService.get(ps.app) : null;
					return app ? this.lojoAppsService.specFor(app, 'vibi') : { error: { code: 'NO_SUCH_APP', message: `no app ${ps.app ?? ''}` } };
				}
				case 'appCall': {
					const query: Record<string, string> = {};
					for (const [k, v] of Object.entries(ps.params ?? {})) if (v != null && typeof v !== 'object') query[k] = String(v);
					// a write is not sent: it becomes a 「确认」 card under the reply (LojoAppsService.propose)
					return await this.lojoAppsService.call('vibi', ps.learnerId, ps.app ?? '', ps.path ?? '', query, ps.method, ps.body ?? null);
				}
				case 'recentActivity':
					return { lines: await this.lojoAppsService.recent(ps.learnerId, { since: new Date(Date.now() - ps.days * 86400_000), app: ps.app ?? null, limit: ps.limit * 4 }) };
			}
		});
	}
}
