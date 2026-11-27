/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { LojoLadderService } from '@/core/LojoLadderService.js';

export const meta = {
	tags: ['lojo'], requireCredential: true, kind: 'read:account',
	description: "The new 闯关 (段位考场): listening, reading and vocab lines with the band reached, what can be taken today, waiting days, today's exam chances (5 a day across the lines) and any exam left open. on: false when the server switch LOJO_LADDER is off.",
	limit: { duration: 60 * 1000, max: 120 },
	errors: {},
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
		super(meta, paramDef, async (ps, me) => this.svc.show(me.id));
	}
}
