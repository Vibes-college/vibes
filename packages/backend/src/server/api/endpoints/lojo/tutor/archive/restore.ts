/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { LojoTutorService } from '@/core/LojoTutorService.js';

export const meta = {
	tags: ['lojo'], requireCredential: true, kind: 'write:account',
	description: '撤销 a 忘掉 in my 学习档案: the line goes back as it was. reason when not: expired (after 60 seconds), unknown, taken (something new was written in its place meanwhile) or unavailable.',
	limit: { duration: 60 * 60 * 1000, max: 120 },
	res: {
		type: 'object', optional: false, nullable: false,
		properties: {
			ok: { type: 'boolean', optional: false, nullable: false },
			reason: { type: 'string', optional: true, nullable: false },
		},
	},
} as const;
export const paramDef = {
	type: 'object',
	properties: {
		undo: { type: 'string', minLength: 1, maxLength: 240 },
	},
	required: ['undo'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private lojoTutorService: LojoTutorService) {
		super(meta, paramDef, async (ps, me) => {
			return await this.lojoTutorService.archiveRestore(me.id, ps.undo);
		});
	}
}
