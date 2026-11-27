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
	description: 'Hands in an exam (交卷, or 退出 which also hands in): marked on the answers given, or the saved ones when none are sent. Returns the marking with answers and the original text, what it means for the band (half a badge, up a band, or failed and how long to wait) and the line views.',
	limit: { duration: 60 * 60 * 1000, max: 120 },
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
	},
	required: ['attemptId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private svc: LojoLadderService) {
		super(meta, paramDef, async (ps, me) => this.svc.submit(me.id, ps.attemptId, { answers: ps.answers, picks: ps.picks }));
	}
}
