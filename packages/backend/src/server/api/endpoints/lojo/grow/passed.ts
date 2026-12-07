/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { DI } from '@/di-symbols.js';
import { MiLojoGateAttempt } from '@/models/LojoGate.js';
import { MiLojoLadder } from '@/models/LojoLadder.js';
import { MiLojoQuest } from '@/models/LojoQuest.js';
import { ladderOf, LADDER_LINES } from '@/misc/lojo-ladder.js';
import { GROW_ASK_MAX, growAsk, growPassed } from '@/misc/lojo-garden.js';
import type { GrowFacts } from '@/misc/lojo-garden.js';

// 成长（园）点 ✓ 时问：这几块挂的关，我过了哪些（misc/lojo-garden.ts）。只读，不改任何记录。
const list = (pattern: string) => ({ type: 'array', maxItems: GROW_ASK_MAX, items: { type: 'string', pattern } }) as const;

export const meta = {
	tags: ['lojo'], requireCredential: true, kind: 'read:account',
	description: 'Which of the asked gates the learner has passed: question sets that were handed in above the pass mark, the best score on each full paper, and practice-map levels really passed (not lit by the placement test) with the latest pass time.',
	res: {
		type: 'object', optional: false, nullable: false,
		properties: {
			sets: { type: 'array', optional: false, nullable: false, items: { type: 'string', optional: false, nullable: false } },
			fulls: {
				type: 'array', optional: false, nullable: false,
				items: {
					type: 'object', optional: false, nullable: false,
					properties: {
						set: { type: 'string', optional: false, nullable: false },
						best: { type: 'number', optional: false, nullable: false },
					},
				},
			},
			cells: {
				type: 'array', optional: false, nullable: false,
				items: {
					type: 'object', optional: false, nullable: false,
					properties: {
						id: { type: 'string', optional: false, nullable: false },
						at: { type: 'string', optional: false, nullable: false, format: 'date-time' },
					},
				},
			},
		},
	},
} as const;
export const paramDef = {
	type: 'object',
	properties: {
		course: { type: 'string', minLength: 1, maxLength: 32 },
		sets: list('^\\d{1,2}\\.\\d{1,2}-[A-Z]$'),
		fulls: list('^[LR]\\d{2}$'),
		cells: list('^\\d{1,2}-(\\d{1,2}|boss)$'),
	},
	required: ['course'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.db)
		private db: DataSource,
	) {
		super(meta, paramDef, async (ps, me) => {
			const ask = growAsk(ps);
			const facts: GrowFacts = { sets: [], fulls: [], levels: {} };
			if (ask.sets.length > 0) {
				facts.sets = await this.db.getRepository(MiLojoGateAttempt).find({
					select: { setId: true, passed: true },
					where: { userId: me.id, course: ps.course, setId: In(ask.sets), passed: true },
				});
			}
			if (ask.fulls.length > 0) {
				const row = await this.db.getRepository(MiLojoLadder).findOneBy({ userId: me.id });
				if (row != null) {
					const state = ladderOf(row.data);
					facts.fulls = LADDER_LINES.flatMap(l => state.lines[l].fulls);
				}
			}
			if (ask.cells.length > 0) {
				const row = await this.db.getRepository(MiLojoQuest).findOneBy({ userId: me.id });
				if (row != null) facts.levels = row.levels as GrowFacts['levels'];
			}
			return growPassed(ask, facts);
		});
	}
}
