/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { LojoTutorService } from '@/core/LojoTutorService.js';

export const meta = {
	tags: ['lojo'], requireCredential: true, kind: 'write:account',
	description: '忘掉 one line of my 学习档案 at once. itemId: a line\'s id (goal.exam, topic.fav_book…), or rule.<ruleId> for one of my reminder rules. undo: send it to lojo/tutor/archive/restore within 60 seconds to put the line back.',
	limit: { duration: 60 * 60 * 1000, max: 120 },
	res: {
		type: 'object', optional: false, nullable: false,
		properties: {
			ok: { type: 'boolean', optional: false, nullable: false },
			undo: { type: 'string', optional: true, nullable: false },
			reason: { type: 'string', optional: true, nullable: false },
		},
	},
} as const;
export const paramDef = {
	type: 'object',
	properties: {
		itemId: { type: 'string', minLength: 1, maxLength: 120 },
	},
	required: ['itemId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private lojoTutorService: LojoTutorService) {
		super(meta, paramDef, async (ps, me) => {
			return await this.lojoTutorService.archiveDelete(me.id, ps.itemId);
		});
	}
}
