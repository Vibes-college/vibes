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
	description: 'Reading only: on the day of a failed exam, the learner says they finished one graded reading article (off this site), which allows 1 more exam that day.',
	limit: { duration: 60 * 60 * 1000, max: 30 },
	errors: { off: lojoLadderErrors.off, notNow: lojoLadderErrors.notNow },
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
		super(meta, paramDef, async (ps, me) => this.svc.readDone(me.id));
	}
}
