<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 阅读整套卷（2026-11-27，设计稿 B）左边的一篇文章。有段落标题题时，每段上面一个格子，可以把右边的标题拖进来；
选中文字可以划亮（再点一下去掉），划在哪只存在这台电脑上。 -->
<template>
<article ref="rootEl" :class="[$style.root, { [$style.nolab]: !labelled }]" lang="en" @mouseup="later(checkSel, 10)" @touchend="later(checkSel, 300)">
	<div :class="$style.ptag">Reading Passage {{ index + 1 }}</div>
	<h2 :class="$style.ptitle">{{ passage.title }}</h2>
	<p v-if="passage.subtitle" :class="$style.psub">{{ passage.subtitle }}</p>
	<p v-if="range[1] >= range[0]" :class="$style.phint">You should spend about 20 minutes on Questions {{ range[0] }}–{{ range[1] }}, which are based on Reading Passage {{ index + 1 }}.</p>

	<section v-for="row in rows" :key="row.key" :class="$style.para">
		<div v-if="row.slot?.kind === 'ex'" :class="[$style.drop, $style.ex]">
			<span :class="$style.exl">Example</span>
			<b>{{ row.slot.answer }}</b>
			<span>{{ row.slot.text }}</span>
		</div>
		<div
			v-else-if="row.slot?.kind === 'q'"
			:class="[$style.drop, { [$style.on]: row.slot.answer !== '', [$style.over]: over === row.slot.n, [$style.cur]: cur === row.slot.n }]"
			role="button"
			tabindex="0"
			:aria-label="fullLabels.q(String(row.slot.n))"
			@click="emit('jump', row.slot.n)"
			@keydown.enter.prevent="emit('jump', row.slot.n)"
			@keydown.space.prevent="emit('jump', row.slot.n)"
			@dragover.prevent="over = row.slot.n"
			@dragleave="over = null"
			@drop.prevent="drop(row.slot.n, $event)"
		>
			<b :class="$style.qn">{{ row.slot.n }}</b>
			<span v-if="row.slot.answer !== ''"><b>{{ row.slot.answer }}</b> {{ row.slot.text }}</span>
			<span v-else :lang="learnLang">{{ fullLabels.dropHere }}</span>
		</div>
		<div v-if="labelled" :class="$style.pl">{{ row.par.label ?? '' }}</div>
		<div>
			<h3 v-if="row.par.heading" :class="$style.ph">{{ row.par.heading }}</h3>
			<!-- 一行写完：中间不能有空白，划线按字数算 -->
			<p v-if="row.par.text" :class="$style.pt" :data-para="row.key"><template v-for="seg in row.segs" :key="seg.at"><mark v-if="seg.hl" :class="$style.hl" @click.stop="markClick(row.key, seg.at, $event)">{{ seg.text }}</mark><template v-else>{{ seg.text }}</template></template></p>
			<figure v-if="row.par.image" :class="$style.fig">
				<img :src="row.par.image" :alt="row.par.caption ?? ''" draggable="false">
				<figcaption v-if="row.par.caption">{{ row.par.caption }}</figcaption>
			</figure>
		</div>
	</section>

	<section v-if="passage.glossary.length > 0" :class="$style.gloss">
		<p v-for="g in passage.glossary" :key="g.word"><b>*{{ g.word }}</b>: {{ g.meaning }}</p>
	</section>

	<div v-if="pop" ref="popEl" :class="$style.hlpop" :style="{ top: `${pop.top}px`, left: `${pop.left}px` }" :lang="learnLang">
		<button v-if="pop.mode === 'add'" class="_button" @mousedown.prevent @click="addMark">{{ fullLabels.highlight }}</button>
		<button v-else class="_button" @mousedown.prevent @click="delMark">{{ fullLabels.unhighlight }}</button>
	</div>
</article>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { pickLetters } from '@/lojo/gates/player.js';
import type { GateAnswers, GateParagraph, GatePassage } from '@/lojo/gates/player.js';
import { addSpan, fullLabels, headingParagraph, play, removeSpanAt, textSegments } from '@/lojo/gates/full.js';
import type { FullGroup, Span } from '@/lojo/gates/full.js';
import { learnLang } from '@/lojo/learn-lang.js';

const props = defineProps<{
	passage: GatePassage;
	index: number;
	range: [number, number];
	// 这篇的段落标题题（没有就是 null）
	heading: FullGroup | null;
	answers: GateAnswers;
	marks: Record<string, Span[]>;
	cur: number | null;
	disabled?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'pick', n: number, letter: string): void;
	(ev: 'jump', n: number): void;
	(ev: 'mark', key: string, spans: Span[]): void;
}>();

const rootEl = useTemplateRef('rootEl');
const popEl = useTemplateRef('popEl');
const over = ref<number | null>(null);
const pop = ref<{ mode: 'add' | 'del'; top: number; left: number } | null>(null);

const labelled = computed(() => props.passage.paragraphs.some(p => p.label != null && p.label !== ''));

/* ---------- 段落标题的格子 ---------- */

type Slot = { kind: 'ex'; answer: string; text: string } | { kind: 'q'; n: number; answer: string; text: string };

function optionText(letter: string): string {
	const g = props.heading;
	if (g == null || letter === '') return '';
	const i = pickLetters(g).indexOf(letter);
	return i >= 0 ? g.options[i] ?? '' : '';
}

function slotFor(par: GateParagraph): Slot | null {
	const g = props.heading;
	if (g == null || par.label == null) return null;
	if (g.example != null && headingParagraph(g.example.q) === par.label) {
		return { kind: 'ex', answer: g.example.answer, text: optionText(g.example.answer) };
	}
	const item = g.items.find(i => headingParagraph(i.q) === par.label);
	if (item == null) return null;
	const v = props.answers[item.n[0]];
	const answer = typeof v === 'string' ? v : '';
	return { kind: 'q', n: item.n[0], answer, text: optionText(answer) };
}

// 每段：划线的 key（第几篇:第几段）、标题格子、切好要不要标亮的字
const rows = computed(() => props.passage.paragraphs.map((par, pi) => {
	const key = `${props.index}:${pi}`;
	return { key, par, slot: slotFor(par), segs: textSegments(par.text ?? '', props.marks[key] ?? []) };
}));

function drop(n: number, ev: DragEvent) {
	over.value = null;
	if (props.disabled) return;
	const letter = ev.dataTransfer?.getData('text/plain') ?? '';
	if (props.heading != null && pickLetters(props.heading).includes(letter)) emit('pick', n, letter);
}

/* ---------- 划亮 ---------- */

let pending: { key: string; a: number; b: number }[] = [];
let target: { key: string; at: number } | null = null;
let timer: number | null = null;

function later(fn: () => void, ms: number) {
	if (timer != null) window.clearTimeout(timer);
	timer = window.setTimeout(fn, ms);
}

const narrow = () => window.innerWidth <= 760;

function place(rect: DOMRect, mode: 'add' | 'del') {
	const top = narrow() ? rect.bottom + 10 : rect.top - 46;
	pop.value = {
		mode,
		top: Math.max(8, top),
		left: Math.min(window.innerWidth - 150, Math.max(8, rect.left + rect.width / 2 - 60)),
	};
}

function hidePop() {
	pop.value = null;
	pending = [];
	target = null;
}

// 一段里从开头到 (node, offset) 有几个字
function offsetIn(el: HTMLElement, node: Node, offset: number): number {
	const r = window.document.createRange();
	r.selectNodeContents(el);
	r.setEnd(node, offset);
	return r.toString().length;
}

function checkSel() {
	if (props.disabled || rootEl.value == null) return;
	const s = window.getSelection();
	if (s == null || s.isCollapsed || s.rangeCount === 0) return;
	const range = s.getRangeAt(0);
	if (!rootEl.value.contains(range.commonAncestorContainer)) return;
	const out: { key: string; a: number; b: number }[] = [];
	for (const el of rootEl.value.querySelectorAll<HTMLElement>('[data-para]')) {
		if (!range.intersectsNode(el)) continue;
		const len = el.textContent?.length ?? 0;
		const a = el.contains(range.startContainer) ? offsetIn(el, range.startContainer, range.startOffset) : 0;
		const b = el.contains(range.endContainer) ? offsetIn(el, range.endContainer, range.endOffset) : len;
		if (b > a && el.dataset.para) out.push({ key: el.dataset.para, a, b });
	}
	if (out.length === 0) return;
	pending = out;
	target = null;
	place(range.getBoundingClientRect(), 'add');
}

function markClick(key: string, at: number, ev: MouseEvent) {
	if (props.disabled) return;
	const s = window.getSelection();
	if (s != null && !s.isCollapsed) return;
	pending = [];
	target = { key, at };
	place((ev.currentTarget as HTMLElement).getBoundingClientRect(), 'del');
}

function addMark() {
	for (const p of pending) emit('mark', p.key, addSpan(props.marks[p.key] ?? [], p.a, p.b));
	window.getSelection()?.removeAllRanges();
	hidePop();
	play('tap', 0.2);
}

function delMark() {
	if (target != null) emit('mark', target.key, removeSpanAt(props.marks[target.key] ?? [], target.at));
	hidePop();
}

// 点到别处、滚动：收起小气泡
function onDown(ev: Event) {
	if (pop.value == null) return;
	const t = ev.target as Node | null;
	if (t != null && popEl.value?.contains(t)) return;
	hidePop();
}

function onScroll() {
	if (pop.value != null) hidePop();
}

// 手机上拖选的把手不一定触发 touchend
function onSelection() {
	if (narrow()) later(checkSel, 400);
}

onMounted(() => {
	window.document.addEventListener('pointerdown', onDown, true);
	window.document.addEventListener('scroll', onScroll, true);
	window.document.addEventListener('selectionchange', onSelection);
});

onBeforeUnmount(() => {
	if (timer != null) window.clearTimeout(timer);
	window.document.removeEventListener('pointerdown', onDown, true);
	window.document.removeEventListener('scroll', onScroll, true);
	window.document.removeEventListener('selectionchange', onSelection);
});
</script>

<style lang="scss" module>
.root {
	position: relative;
}

.ptag {
	margin-bottom: 6px;
	color: var(--fx-coral);
	font-size: 12px;
	font-weight: 800;
	letter-spacing: 0.04em;
}

.ptitle {
	margin: 0 0 6px;
	font: 900 26px/1.3 var(--fx-serif);
	color: var(--fx-navy);
}

.psub {
	margin: 0 0 6px;
	color: #3A4170;
	font-style: italic;
}

.phint {
	margin: 0 0 18px;
	color: var(--fx-mut);
	font-size: 13px;
}

.para {
	display: grid;
	grid-template-columns: 28px minmax(0, 1fr);
	gap: 0 10px;
	margin-bottom: 16px;
}

.nolab .para {
	grid-template-columns: minmax(0, 1fr);
}

.pl {
	padding-top: 1px;
	color: var(--fx-coral);
	font: 900 17px var(--fx-serif);
}

.ph {
	margin: 0 0 4px;
	font: 800 17px var(--fx-serif);
	color: var(--fx-navy);
}

.pt {
	margin: 0;
	color: #1E2540;
	font: 17px/1.75 Georgia, "Times New Roman", serif;
	white-space: pre-line;
}

.fig {
	margin: 8px 0;

	img {
		display: block;
		max-width: 100%;
		border-radius: 8px;
	}

	figcaption {
		margin-top: 4px;
		color: var(--fx-mut);
		font-size: 13px;
	}
}

.drop {
	grid-column: 1 / -1;
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: 36px;
	margin: 0 0 8px 38px;
	padding: 6px 10px;
	border: 2px dashed #CFC6B3;
	border-radius: 12px;
	background: var(--fx-cream);
	color: var(--fx-mut);
	font: 13.5px/1.4 var(--fx-ui);
	cursor: pointer;
	transition: background 0.2s, transform 0.2s;

	&.on {
		border: 2px solid var(--fx-navy);
		background: #FFF7DC;
		color: var(--fx-navy);
		box-shadow: 2px 3px 0 var(--fx-navy);
	}

	&.over {
		background: #FFF0C2;
		transform: scale(1.02);
	}

	&.cur {
		outline: 3px solid var(--fx-gold);
	}

	&.ex {
		border: 2px solid transparent;
		background: #EFE7D8;
		color: var(--fx-navy);
		cursor: default;
	}
}

.nolab .drop {
	margin-left: 0;
}

.qn {
	flex: none;
	display: grid;
	place-items: center;
	width: 26px;
	height: 26px;
	border-radius: 50%;
	background: var(--fx-navy);
	color: #fff;
	font-size: 12px;
}

.exl {
	padding: 0 8px;
	border-radius: 99px;
	background: var(--fx-paper);
	color: var(--fx-mut);
	font-size: 12px;
}

.hl {
	padding: 0 1px;
	border-radius: 2px;
	background: rgba(255, 211, 107, 0.75);
	box-shadow: 0 2px 0 var(--fx-gold);
	color: inherit;
	cursor: pointer;
}

.gloss {
	margin-top: 20px;
	padding-top: 10px;
	border-top: 1.5px dashed var(--fx-line);
	color: var(--fx-mut);
	font-size: 13px;

	p {
		margin: 0 0 4px;
	}
}

.hlpop {
	position: fixed;
	z-index: 30;
	display: flex;
	gap: 4px;
	padding: 4px;
	border-radius: 99px;
	background: var(--fx-navy);
	box-shadow: 3px 4px 0 var(--fx-coral);

	button {
		padding: 7px 12px;
		border-radius: 99px;
		color: var(--fx-gold);
		font: 13px var(--fx-ui);
		white-space: nowrap;
	}
}

@media (max-width: 760px) {
	.ptitle {
		font-size: 21px;
	}

	.pt {
		font-size: 16px;
	}

	.para {
		grid-template-columns: 20px minmax(0, 1fr);
		gap: 0 8px;
	}

	.drop {
		margin-left: 28px;
	}
}
</style>
