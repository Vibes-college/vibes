<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 阅读整套卷（2026-11-27，设计稿 B「Vibes 纸本」）右边的一组题：判断、笔记或摘要填空、配对（段落标题、人名、句子结尾、
段落信息）、选两个、单选。题目和说明照真卷子用英文；答案交给外壳（ladder-full.vue）存。每题带 data-q（题号，空格隔开），
外壳点题号时靠它找到这一题。 -->
<template>
<section :class="$style.grp" :aria-labelledby="headId">
	<div :class="$style.instr">
		<div :id="headId" :class="$style.qrange" lang="en">Questions {{ numbers[0] }}{{ numbers.length > 1 ? `–${numbers[numbers.length - 1]}` : '' }}</div>
		<p v-if="group.instructions.en" :class="$style.ins" lang="en">{{ group.instructions.en }}</p>
	</div>

	<!-- 段落标题：标题表在题目前面，可以拖进左边文章里 -->
	<div v-if="heading && group.options.length > 0" :class="[$style.olist, $style.heads]" lang="en">
		<div :class="$style.oh">{{ group.title ?? 'List of Headings' }}</div>
		<div
			v-for="(option, oi) in group.options"
			:key="oi"
			:class="$style.oi"
			:draggable="!disabled"
			@dragstart="drag($event, letters[oi])"
		><b>{{ letters[oi] }}</b> {{ option }}</div>
	</div>
	<div v-if="heading && group.example" :class="$style.qex" lang="en">
		<span :class="$style.exl">Example</span>
		<span>{{ group.example.q }}</span>
		<b :class="$style.exa">{{ group.example.answer }}</b>
	</div>

	<!-- 判断：TRUE / FALSE / NOT GIVEN（YES / NO / NOT GIVEN） -->
	<template v-if="group.type === 'judge'">
		<div v-for="item in group.items" :key="item.n[0]" :class="[$style.q, { [$style.cur]: isCur(item.n) }]" :data-q="item.n.join(' ')" role="group" :aria-labelledby="`${headId}-${item.n[0]} ${headId}-${item.n[0]}-s`">
			<div :class="$style.qhead">
				<b :id="`${headId}-${item.n[0]}`" :class="$style.qn" :aria-label="fullLabels.q(String(item.n[0]))">{{ item.n[0] }}</b>
				<p :id="`${headId}-${item.n[0]}-s`" :class="$style.stem" lang="en">{{ item.q }}</p>
				<button class="_button" :class="[$style.flag, { [$style.on]: flagged(item.n) }]" :aria-pressed="flagged(item.n)" :aria-label="fullLabels.flagAria(String(item.n[0]))" @click="emit('flag', item.n)">{{ flagged(item.n) ? fullLabels.flagOn : fullLabels.flag }}</button>
			</div>
			<!-- 选项是「按下 / 没按下」的按钮（再点一下取消），不装成单选框：单选框要用方向键选，这里用 Tab 和回车 -->
			<div :class="$style.tri">
				<button
					v-for="letter in letters"
					:key="letter"
					class="_button"
					:class="[$style.opt, { [$style.on]: answers[item.n[0]] === letter }]"
					:aria-pressed="answers[item.n[0]] === letter"
					:disabled="disabled"
					lang="en"
					@click="emit('answer', item.n[0], toggleJudge(answers[item.n[0]], letter))"
				>{{ letter }}</button>
			</div>
		</div>
	</template>

	<!-- 笔记、表格、摘要填空：一张横线纸；摘要选词（bank）在空里选字母 -->
	<div v-else-if="gapped(group.type)" :class="$style.notes" lang="en">
		<h4 v-if="group.title">{{ group.title }}</h4>
		<template v-for="(block, bi) in blocks" :key="bi">
			<div v-if="block.kind === 'line' && block.head" :class="$style.nh">{{ block.text }}</div>
			<div v-else-if="block.kind === 'line'" :class="$style.nl">
				<template v-for="(seg, si) in block.segments" :key="si">
					<span v-if="seg.type === 'text'">{{ seg.text }}</span>
					<span v-else :class="[$style.gapw, { [$style.cur]: cur === seg.n }]" :data-q="seg.n">
						<b :class="$style.gn" aria-hidden="true">{{ seg.n }}</b>
						<select v-if="group.type === 'bank'" :class="[$style.pick, { [$style.on]: textOf(seg.n) !== '' }]" :value="textOf(seg.n)" :aria-label="fullLabels.q(String(seg.n))" :disabled="disabled" @change="pick(seg.n, $event)" @focus="emit('focus', seg.n)">
							<option value="">{{ fullLabels.pick }}</option>
							<option v-for="l in letters" :key="l" :value="l">{{ l }}</option>
						</select>
						<input
							v-else
							:class="[$style.gap, { [$style.on]: textOf(seg.n) !== '' }]"
							:value="textOf(seg.n)"
							:aria-label="fullLabels.q(String(seg.n))"
							:placeholder="String(seg.n)"
							:disabled="disabled"
							autocomplete="off"
							autocapitalize="off"
							autocorrect="off"
							spellcheck="false"
							@input="type(seg.n, $event)"
							@focus="emit('focus', seg.n)"
						>
					</span>
				</template>
			</div>
			<div v-else :class="$style.tableWrap">
				<table :class="$style.table">
					<thead v-if="block.head">
						<tr><th v-for="(cell, ci) in block.head" :key="ci">{{ cellText(cell) }}</th></tr>
					</thead>
					<tbody>
						<tr v-for="(row, ri) in block.rows" :key="ri">
							<td v-for="(cell, ci) in row" :key="ci">
								<template v-for="(seg, si) in cell" :key="si">
									<span v-if="seg.type === 'text'">{{ seg.text }}</span>
									<span v-else :class="[$style.gapw, { [$style.cur]: cur === seg.n }]" :data-q="seg.n">
										<b :class="$style.gn" aria-hidden="true">{{ seg.n }}</b>
										<input
											:class="[$style.gap, { [$style.on]: textOf(seg.n) !== '' }]"
											:value="textOf(seg.n)"
											:aria-label="fullLabels.q(String(seg.n))"
											:placeholder="String(seg.n)"
											:disabled="disabled"
											autocomplete="off"
											autocapitalize="off"
											autocorrect="off"
											spellcheck="false"
											@input="type(seg.n, $event)"
											@focus="emit('focus', seg.n)"
										>
									</span>
								</template>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</template>
	</div>

	<!-- 配对：每题一行，右边下拉选 -->
	<template v-else-if="group.type === 'match'">
		<div v-for="item in group.items" :key="item.n[0]" :class="[$style.q, $style.qline, { [$style.cur]: isCur(item.n) }]" :data-q="item.n.join(' ')">
			<b :class="$style.qn" aria-hidden="true">{{ item.n[0] }}</b>
			<span :id="`${headId}-${item.n[0]}`" :class="$style.stem" lang="en">{{ item.q }}</span>
			<select :class="[$style.pick, { [$style.on]: textOf(item.n[0]) !== '' }]" :value="textOf(item.n[0])" :aria-label="`${fullLabels.q(String(item.n[0]))} · ${item.q ?? ''}`" :disabled="disabled" @change="pick(item.n[0], $event)" @focus="emit('focus', item.n[0])">
				<option value="">{{ fullLabels.pick }}</option>
				<option v-for="l in letters" :key="l" :value="l">{{ l }}</option>
			</select>
			<button class="_button" :class="[$style.flag, { [$style.on]: flagged(item.n) }]" :aria-pressed="flagged(item.n)" :aria-label="fullLabels.flagAria(String(item.n[0]))" @click="emit('flag', item.n)">{{ flagged(item.n) ? fullLabels.flagOn : fullLabels.flag }}</button>
		</div>
	</template>

	<!-- 选两个（选三个）：题号写成 23–24 -->
	<template v-else-if="group.type === 'multi'">
		<div v-for="item in group.items" :key="item.n[0]" :class="[$style.q, { [$style.cur]: isCur(item.n), [$style.shake]: shaking === itemKey(item) }]" :data-q="item.n.join(' ')" role="group" :aria-labelledby="`${headId}-${item.n[0]}`" @animationend="shaking = null">
			<div :class="$style.qhead">
				<b :class="[$style.qn, $style.wide]" aria-hidden="true">{{ item.n[0] }}–{{ item.n[item.n.length - 1] }}</b>
				<p :id="`${headId}-${item.n[0]}`" :class="$style.stem" lang="en">{{ item.q }}</p>
				<button class="_button" :class="[$style.flag, { [$style.on]: flagged(item.n) }]" :aria-pressed="flagged(item.n)" :aria-label="fullLabels.flagAria(item.n.join('–'))" @click="emit('flag', item.n)">{{ flagged(item.n) ? fullLabels.flagOn : fullLabels.flag }}</button>
			</div>
			<div :class="[$style.cnt, { [$style.full]: picks(item).length >= item.choose }]" aria-live="polite">{{ fullLabels.picked(picks(item).length, item.choose) }}</div>
			<button
				v-for="(option, oi) in item.options"
				:key="oi"
				class="_button"
				:class="[$style.chk, { [$style.on]: picks(item).includes(letterAt(oi)) }]"
				role="checkbox"
				:aria-checked="picks(item).includes(letterAt(oi))"
				:disabled="disabled"
				lang="en"
				@click="multi(item, letterAt(oi))"
			><span :class="$style.box" aria-hidden="true"></span><b>{{ letterAt(oi) }}</b><span>{{ option }}</span></button>
		</div>
	</template>

	<!-- 单选 -->
	<template v-else-if="group.type === 'choice'">
		<div v-for="item in group.items" :key="item.n[0]" :class="[$style.q, { [$style.cur]: isCur(item.n) }]" :data-q="item.n.join(' ')" role="group" :aria-labelledby="`${headId}-${item.n[0]}-n ${headId}-${item.n[0]}`">
			<div :class="$style.qhead">
				<b :id="`${headId}-${item.n[0]}-n`" :class="$style.qn" :aria-label="fullLabels.q(String(item.n[0]))">{{ item.n[0] }}</b>
				<p :id="`${headId}-${item.n[0]}`" :class="$style.stem" lang="en">{{ item.q }}</p>
				<button class="_button" :class="[$style.flag, { [$style.on]: flagged(item.n) }]" :aria-pressed="flagged(item.n)" :aria-label="fullLabels.flagAria(String(item.n[0]))" @click="emit('flag', item.n)">{{ flagged(item.n) ? fullLabels.flagOn : fullLabels.flag }}</button>
			</div>
			<button
				v-for="(option, oi) in item.options"
				:key="oi"
				class="_button"
				:class="[$style.rad, { [$style.on]: answers[item.n[0]] === letterAt(oi) }]"
				:aria-pressed="answers[item.n[0]] === letterAt(oi)"
				:disabled="disabled"
				lang="en"
				@click="emit('answer', item.n[0], letterAt(oi))"
			><span :class="$style.dot" aria-hidden="true"></span><b>{{ letterAt(oi) }}</b><span>{{ option }}</span></button>
		</div>
	</template>

	<!-- 人名、句子结尾、摘要选词的选项表：在题目后面，跟真卷子一样 -->
	<div v-if="!heading && (group.type === 'match' || group.type === 'bank') && group.options.length > 0" :class="$style.olist" lang="en">
		<div v-if="group.title && group.type === 'match'" :class="$style.oh">{{ group.title }}</div>
		<div v-for="(option, oi) in group.options" :key="oi" :class="$style.oi"><b>{{ letters[oi] }}</b> {{ option }}</div>
	</div>
</section>
</template>

<script lang="ts" setup>
import { computed, ref, useId } from 'vue';
import { formBlocks, gapped, groupNumbers, itemKey, letterAt, pickLetters } from '@/lojo/gates/player.js';
import type { FormCell, FormSegment, GateAnswers, GateItem } from '@/lojo/gates/player.js';
import { fullLabels, headingGroup, notesHeading, toggleJudge, toggleMulti } from '@/lojo/gates/full.js';
import type { FullGroup } from '@/lojo/gates/full.js';

const props = defineProps<{
	group: FullGroup;
	answers: GateAnswers;
	flags: number[];
	cur: number | null;
	disabled?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'answer', n: number, value: string | string[]): void;
	(ev: 'flag', numbers: number[]): void;
	(ev: 'focus', n: number): void;
	(ev: 'over', max: number): void;
}>();

const headId = useId();
const shaking = ref<number | null>(null);
const numbers = computed(() => groupNumbers(props.group));
const letters = computed(() => pickLetters(props.group));
const heading = computed(() => headingGroup(props.group));

type Block =
	| { kind: 'line'; head: true; text: string }
	| { kind: 'line'; head: false; segments: FormSegment[] }
	| { kind: 'table'; head: FormCell[] | null; rows: FormCell[][] };

// 笔记里没有空、不是 • 开头的一行是小标题，加粗。带空的行（比如摘要那种一整段）不是小标题：
// 先看有没有空，因为下面拼出来的 text 已经把空去掉了，光看 text 会把摘要当成标题、空就画不出来
const blocks = computed<Block[]>(() => (gapped(props.group.type) ? formBlocks(props.group.lines) : []).map(b => {
	if (b.kind === 'table') return b;
	const hasGap = b.segments.some(seg => seg.type !== 'text');
	const text = b.segments.map(seg => (seg.type === 'text' ? seg.text : '')).join('');
	return !hasGap && notesHeading(text) ? { kind: 'line', head: true, text } : { kind: 'line', head: false, segments: b.segments };
}));

const cellText = (cell: FormCell) => cell.map(seg => (seg.type === 'text' ? seg.text : '____')).join('');

function textOf(n: number): string {
	const v = props.answers[n];
	return typeof v === 'string' ? v : '';
}

function picks(item: GateItem): string[] {
	const v = props.answers[itemKey(item)];
	return Array.isArray(v) ? v : [];
}

const isCur = (ns: number[]) => props.cur != null && ns.includes(props.cur);
const flagged = (ns: number[]) => props.flags.includes(ns[0]);

function type(n: number, ev: Event) {
	emit('answer', n, (ev.target as HTMLInputElement).value);
}

function pick(n: number, ev: Event) {
	emit('answer', n, (ev.target as HTMLSelectElement).value);
}

function multi(item: GateItem, letter: string) {
	if (props.disabled) return;
	const { next, over } = toggleMulti(picks(item), letter, item.choose);
	if (over) {
		shaking.value = itemKey(item);
		emit('over', item.choose);
		return;
	}
	emit('answer', itemKey(item), next);
}

function drag(ev: DragEvent, letter: string) {
	ev.dataTransfer?.setData('text/plain', letter);
	if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'copy';
}
</script>

<style lang="scss" module>
.grp {
	margin-bottom: 28px;
}

.instr {
	margin-bottom: 12px;
}

.qrange {
	margin-bottom: 4px;
	font: 900 17px var(--fx-serif);
	color: var(--fx-navy);
}

.ins {
	margin: 0;
	font-size: 14px;
	color: #3A4170;
	white-space: pre-line;
}

.q {
	position: relative;
	margin-bottom: 12px;
	scroll-margin: 80px;

	&.cur::before {
		content: "";
		position: absolute;
		left: -14px;
		top: 2px;
		bottom: 2px;
		width: 4px;
		border-radius: 4px;
		background: var(--fx-gold);
	}
}

.qhead {
	display: flex;
	gap: 10px;
	align-items: flex-start;
}

.qn {
	flex: none;
	display: grid;
	place-items: center;
	width: 28px;
	min-width: 28px;
	height: 28px;
	padding: 0 4px;
	border-radius: 50%;
	background: var(--fx-navy);
	color: #fff;
	font-size: 13px;
	font-weight: 800;
	font-variant-numeric: tabular-nums;

	&.wide {
		width: auto;
		border-radius: 99px;
		padding: 0 8px;
	}
}

.stem {
	flex: 1;
	margin: 0;
	padding-top: 2px;
	font-size: 15px;
	min-width: 0;
}

.flag {
	flex: none;
	padding: 3px 9px;
	border: 1.5px solid var(--fx-line);
	border-radius: 99px;
	color: var(--fx-mut);
	font-size: 12px;
	white-space: nowrap;

	&.on {
		background: var(--fx-coral);
		border-color: var(--fx-coral);
		color: #fff;
		animation: fxPop 0.3s;
	}
}

.tri {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin: 8px 0 0 38px;
}

.opt {
	min-width: 64px;
	padding: 6px 12px;
	border: 2px solid var(--fx-navy);
	border-radius: 99px;
	background: var(--fx-paper);
	color: var(--fx-navy);
	font-size: 13px;
	font-weight: 700;
	letter-spacing: 0.02em;
	transition: transform 0.1s;

	&:active {
		transform: scale(0.94);
	}

	&.on {
		background: var(--fx-navy);
		color: var(--fx-gold);
		animation: fxPop 0.25s;
	}
}

.notes {
	padding: 16px 18px;
	border: 2px solid var(--fx-navy);
	border-left: 8px solid var(--fx-coral);
	border-radius: 12px;
	background: var(--fx-paper) repeating-linear-gradient(transparent 0 35px, #EFE7D8 35px 36px);
	box-shadow: 3px 4px 0 var(--fx-navy);
	font-size: 15.5px;
	line-height: 2.3;

	h4 {
		margin: 0 0 4px;
		font: 900 16px/1.5 var(--fx-serif);
	}
}

.nh {
	margin-top: 8px;
	font-weight: 800;
	line-height: 1.8;
}

.nl {
	padding-left: 8px;
}

.gapw {
	display: inline-flex;
	align-items: center;
	vertical-align: middle;
	scroll-margin: 80px;
	border-radius: 9px;

	&.cur {
		box-shadow: 0 0 0 3px var(--fx-gold);
	}
}

.gn {
	display: grid;
	place-items: center;
	min-width: 22px;
	height: 30px;
	padding: 0 4px;
	border-radius: 8px 0 0 8px;
	background: var(--fx-navy);
	color: var(--fx-gold);
	font-size: 11px;
	line-height: 1;
}

.gap {
	width: 124px;
	height: 30px;
	padding: 0 8px;
	border: 2px solid var(--fx-navy);
	border-left: 0;
	border-radius: 0 8px 8px 0;
	background: #fff;
	color: var(--fx-ink-text);
	font: 15px var(--fx-ui);
	outline: none;

	&:focus,
	&.on {
		background: #FFF7DC;
	}

	&:disabled {
		opacity: 0.7;
	}
}

.tableWrap {
	overflow-x: auto;
	margin: 6px 0;
}

.table {
	border-collapse: collapse;
	font-size: 14.5px;
	line-height: 1.6;

	th,
	td {
		padding: 6px 8px;
		border: 1.5px solid var(--fx-line);
		vertical-align: top;
		text-align: left;
	}

	th {
		background: #EFE7D8;
	}
}

.olist {
	margin: 10px 0;
	padding: 10px 14px;
	border-radius: 12px;
	background: #EFE7D8;
	font-size: 14px;
}

.oh {
	margin-bottom: 4px;
	font-size: 13.5px;
	font-weight: 800;
}

.oi {
	padding: 3px 0;

	b {
		display: inline-block;
		min-width: 26px;
	}
}

.heads .oi {
	cursor: grab;
}

.qex {
	display: flex;
	gap: 10px;
	align-items: center;
	padding: 6px 0 6px 38px;
	color: var(--fx-mut);
	font-size: 14px;
}

.exl {
	padding: 0 8px;
	border-radius: 99px;
	background: #EFE7D8;
	font-size: 12px;
}

.exa {
	color: var(--fx-coral);
}

.qline {
	display: flex;
	flex-wrap: wrap;
	gap: 10px;
	align-items: center;

	.stem {
		min-width: 160px;
		padding-top: 0;
	}
}

.pick {
	min-width: 86px;
	height: 34px;
	padding: 0 10px;
	border: 2px solid var(--fx-navy);
	border-radius: 10px;
	background: var(--fx-paper);
	color: var(--fx-navy);
	font: 700 14px var(--fx-ui);

	&.on {
		background: var(--fx-navy);
		color: var(--fx-gold);
	}
}

.cnt {
	margin: 8px 0 6px 38px;
	color: var(--fx-mut);
	font-size: 12.5px;
	font-weight: 700;

	&.full {
		color: var(--fx-green);
	}
}

.chk,
.rad {
	display: flex;
	gap: 10px;
	align-items: center;
	width: calc(100% - 38px);
	margin: 0 0 6px 38px;
	padding: 9px 12px;
	border: 2px solid var(--fx-line);
	border-radius: 12px;
	background: var(--fx-paper);
	color: var(--fx-ink-text);
	font-size: 14.5px;
	text-align: left;
	transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;

	&.on {
		border-color: var(--fx-navy);
		background: #FFF7DC;
		box-shadow: 2px 3px 0 var(--fx-navy);
	}
}

.box,
.dot {
	flex: none;
	display: grid;
	place-items: center;
	width: 18px;
	height: 18px;
	border: 2px solid var(--fx-navy);
}

.box {
	border-radius: 6px;
}

.chk.on .box {
	background: var(--fx-navy);

	&::after {
		content: "✓";
		color: var(--fx-gold);
		font-size: 12px;
		font-weight: 900;
	}
}

.dot {
	border-radius: 50%;
}

.rad.on .dot {
	background: var(--fx-gold);
	box-shadow: inset 0 0 0 3px var(--fx-paper);
}

.shake {
	animation: fxShake 0.4s;
}

@keyframes fxPop {
	50% { transform: scale(1.18); }
}

@keyframes fxShake {
	20%, 60% { transform: translateX(-6px); }
	40%, 80% { transform: translateX(6px); }
}

@media (max-width: 760px) {
	.q.cur::before {
		left: -8px;
	}

	.tri {
		margin-left: 0;
	}

	.opt {
		flex: 1;
		min-width: 0;
		padding: 10px 4px;
	}

	.chk,
	.rad {
		width: 100%;
		margin-left: 0;
		padding: 11px 12px;
	}

	.cnt,
	.qex {
		margin-left: 0;
		padding-left: 0;
	}

	.qline .stem {
		min-width: 0;
		flex-basis: calc(100% - 120px);
	}

	.pick {
		flex: 1;
		height: 40px;
	}

	.gap {
		width: 108px;
		height: 32px;
	}

	.notes {
		padding: 12px 14px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.opt.on,
	.flag.on,
	.shake {
		animation: none;
	}
}
</style>
