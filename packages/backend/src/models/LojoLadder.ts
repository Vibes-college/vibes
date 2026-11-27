/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { id } from './util/id.js';
import { MiUser } from './User.js';
import type { LadderState } from '@/misc/lojo-ladder.js';

// 闯关新样子（2026-11-21）：一个人在听力、阅读、词汇三条考场线上的段位和等待（规矩在 misc/lojo-ladder.ts）。
@Entity('lojo_ladder')
export class MiLojoLadder {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_lojo_ladder' })
	public userId: string;

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ foreignKeyConstraintName: 'FK_lojo_ladder_user' })
	public user: MiUser | null;

	@Column('jsonb')
	public data: LadderState;

	@Column('timestamp with time zone')
	public updatedAt: Date;
}

// 一场考试。开考时写下，交卷（或第二天按已经答的判）时填分数。听力、阅读的卷子在 lojo_gate_attempt（kind = 'ladder'），
// 这里记 gateAttemptId；词汇的卷子是出的，整张存在 paper 里（带答案，不给学员看）。
// progress：边做边存的答案和录音放到哪（秒），关页面、断网回来接着做；点「退出」就按这些判。
@Entity('lojo_ladder_attempt')
@Index('IDX_lojo_ladder_attempt_user_line', ['userId', 'line', 'status'])
export class MiLojoLadderAttempt {
	@PrimaryColumn({ ...id(), primaryKeyConstraintName: 'PK_lojo_ladder_attempt' })
	public id: string;

	@Column(id())
	public userId: string;

	@ManyToOne(() => MiUser, { onDelete: 'CASCADE' })
	@JoinColumn({ foreignKeyConstraintName: 'FK_lojo_ladder_attempt_user' })
	public user: MiUser | null;

	// 'listening' | 'reading' | 'vocab'
	@Column('varchar', { length: 16 })
	public line: string;

	// 这一场考哪一档（'5.5'、'7000'）
	@Column('varchar', { length: 8 })
	public band: string;

	// 1 = 第 1 场，2 = 隔天复核
	@Column('smallint')
	public round: number;

	// 没过的当天练完一组、再考的那 1 次
	@Column('boolean', { default: false })
	public retry: boolean;

	// 开考那天（北京时间，「跳到明天」挪过的）
	@Column('varchar', { length: 10 })
	public day: string;

	@Column({ ...id(), nullable: true })
	public gateAttemptId: string | null;

	@Column('jsonb', { nullable: true })
	public paper: unknown;

	@Column('jsonb', { default: {} })
	public progress: { answers?: unknown; picks?: number[]; pos?: number };

	// 'open' | 'done'
	@Column('varchar', { length: 8 })
	public status: string;

	@Column('smallint', { nullable: true })
	public score: number | null;

	@Column('smallint')
	public total: number;

	@Column('boolean', { nullable: true })
	public passed: boolean | null;

	@Column('timestamp with time zone')
	public startedAt: Date;

	@Column('timestamp with time zone', { nullable: true })
	public submittedAt: Date | null;

	// 交卷后给页面的：判分、错题、升没升、等几天
	@Column('jsonb', { nullable: true })
	public result: unknown;
}
