/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { LojoLadderService } from '@/core/LojoLadderService.js';
import { lojoLadderErrors } from '@/server/api/lojo-schemas.js';
import { TRANSLATION_MAX } from '@/misc/lojo-gates.js';

export const meta = {
	tags: ['lojo'], requireCredential: true, kind: 'write:account',
	description: 'Saves the answers so far and where the recording is (seconds), so an exam can be carried on after the page is closed. vocab picks: 0-3 = option chosen, -1 = 不认识, -2 = not answered.',
	limit: { duration: 60 * 60 * 1000, max: 2000 },
	errors: { off: lojoLadderErrors.off, noSuchAttempt: lojoLadderErrors.noSuchAttempt },
	res: { type: 'object', optional: false, nullable: false },
} as const;
export const paramDef = {
	type: 'object',
	properties: {
		attemptId: { type: 'string', format: 'misskey:id' },
		answers: {
			type: 'array', maxItems: 100,
			items: { type: 'object', properties: { n: { type: 'integer', minimum: 1, maximum: 100 }, value: { type: 'string', maxLength: TRANSLATION_MAX } }, required: ['n', 'value'] },
		},
		picks: { type: 'array', maxItems: 60, items: { type: 'integer', minimum: -2, maximum: 3 } },
		pos: { type: 'number', minimum: 0, maximum: 36000 },
	},
	required: ['attemptId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private svc: LojoLadderService) {
		super(meta, paramDef, async (ps, me) => this.svc.save(me.id, ps.attemptId, { answers: ps.answers, picks: ps.picks, pos: ps.pos }));
	}
}
