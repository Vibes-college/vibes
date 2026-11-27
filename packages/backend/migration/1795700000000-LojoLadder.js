/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 闯关新样子（创始人 2026-11-21「可以」）：听力、阅读、词汇三条考场线的段位（lojo_ladder），和每一场考试（lojo_ladder_attempt）。
// 规矩在 misc/lojo-ladder.ts，服务在 core/LojoLadderService.ts。
export class LojoLadder1795700000000 {
	name = 'LojoLadder1795700000000';

	async up(queryRunner) {
		await queryRunner.query(`CREATE TABLE "lojo_ladder" ("userId" character varying(32) NOT NULL, "data" jsonb NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_lojo_ladder" PRIMARY KEY ("userId"))`);
		await queryRunner.query(`ALTER TABLE "lojo_ladder" ADD CONSTRAINT "FK_lojo_ladder_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
		await queryRunner.query(`CREATE TABLE "lojo_ladder_attempt" ("id" character varying(32) NOT NULL, "userId" character varying(32) NOT NULL, "line" character varying(16) NOT NULL, "band" character varying(8) NOT NULL, "round" smallint NOT NULL, "retry" boolean NOT NULL DEFAULT false, "day" character varying(10) NOT NULL, "gateAttemptId" character varying(32), "paper" jsonb, "progress" jsonb NOT NULL DEFAULT '{}', "status" character varying(8) NOT NULL, "score" smallint, "total" smallint NOT NULL, "passed" boolean, "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "submittedAt" TIMESTAMP WITH TIME ZONE, "result" jsonb, CONSTRAINT "PK_lojo_ladder_attempt" PRIMARY KEY ("id"))`);
		await queryRunner.query(`CREATE INDEX "IDX_lojo_ladder_attempt_user_line" ON "lojo_ladder_attempt" ("userId", "line", "status")`);
		await queryRunner.query(`ALTER TABLE "lojo_ladder_attempt" ADD CONSTRAINT "FK_lojo_ladder_attempt_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
	}

	async down(queryRunner) {
		await queryRunner.query(`ALTER TABLE "lojo_ladder_attempt" DROP CONSTRAINT "FK_lojo_ladder_attempt_user"`);
		await queryRunner.query(`DROP INDEX "public"."IDX_lojo_ladder_attempt_user_line"`);
		await queryRunner.query(`DROP TABLE "lojo_ladder_attempt"`);
		await queryRunner.query(`ALTER TABLE "lojo_ladder" DROP CONSTRAINT "FK_lojo_ladder_user"`);
		await queryRunner.query(`DROP TABLE "lojo_ladder"`);
	}
}
