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
	description: "Starts an exam on a line (uses 1 of today's 5 chances) and hands out an unseen paper; an exam left open on that line (page closed, refreshed, offline) is handed back instead, at no cost. Answers are not included.",
	limit: { duration: 60 * 60 * 1000, max: 120 },
	errors: { off: lojoLadderErrors.off, notNow: lojoLadderErrors.notNow, notReady: lojoLadderErrors.notReady },
	res: { type: 'object', optional: false, nullable: false },
} as const;
export const paramDef = {
	type: 'object',
	properties: { line: { type: 'string', enum: ['listening', 'reading', 'vocab'] } },
	required: ['line'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private svc: LojoLadderService) {
		super(meta, paramDef, async (ps, me) => this.svc.start(me.id, ps.line));
	}
}
