/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { LojoLadderService } from '@/core/LojoLadderService.js';
import { lojoLadderErrors } from '@/server/api/lojo-schemas.js';

export const meta = {
	tags: ['lojo'], requireCredential: true, kind: 'write:account',
	description: "Moves this learner's 今天 one day on, to try the next-day retest and the waiting days. Only for the usernames in the server switch LOJO_LADDER_SKIP_DAY.",
	limit: { duration: 60 * 60 * 1000, max: 60 },
	errors: { off: lojoLadderErrors.off, noSkip: lojoLadderErrors.noSkip },
	res: { type: 'object', optional: false, nullable: false },
} as const;
export const paramDef = {
	type: 'object',
	properties: {},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private svc: LojoLadderService) {
		super(meta, paramDef, async (ps, me) => this.svc.skipDay(me.id));
	}
}
