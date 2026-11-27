/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { LojoTutorService } from '@/core/LojoTutorService.js';

export const meta = {
	tags: ['lojo'], requireCredential: true, kind: 'read:account',
	description: 'My 学习档案 (the 档案 tab of the chat with Momo, contracts/archive.md): what Momo remembers about me with where each line came from, what I had her forget, her change log, per subject how it goes, topics, the last 14 days and this week; plus my scores per subject (the same as the task page; vocabulary and grammar from the gates) as subjects and my reminder rules as rules. available false: my replies do not come from Momo (no tab). ok false: Momo could not be reached or answered wrongly; the page says it cannot open now.',
	limit: { duration: 60 * 1000, max: 60 },
	res: { type: 'object', optional: false, nullable: false },
} as const;
export const paramDef = { type: 'object', properties: {}, required: [] } as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private lojoTutorService: LojoTutorService) {
		super(meta, paramDef, async (ps, me) => {
			return await this.lojoTutorService.archive(me.id);
		});
	}
}
