<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 阅读整套卷（2026-11-27，创始人 02:40 选了设计稿 B「Vibes 纸本」）：开考前一张卡（按住 1 秒开考）、考场、交卷后的结果。
考场铺满整个屏幕（挂到 body 上，不被页面框住）：顶上计时和交卷，三篇文章切换，左文章右题目（手机上来回切），题号条，
交卷前列出没做的和标了回头看的。60 分钟从开考算，关了页面也照走；到 0 自动交卷。答案边做边存到服务器，
回头看、每篇用时、划线只存在这台电脑上。 -->
<template>
<div ref="rootEl" :class="$style.host">
	<!-- 开考前 -->
	<section v-if="stage === 'intro' || stage === 'starting'" :class="$style.ibox">
		<template v-if="autoResume && error == null">
			<p :class="$style.ikick">{{ fullLabels.kicker }}</p>
			<p :class="$style.itip" role="status">{{ fullLabels.resuming }}</p>
		</template>
		<template v-else>
			<p :class="$style.ikick">{{ fullLabels.kicker }}</p>
			<h1 :class="$style.ititle">{{ fullLabels.setTitle(next ? setNumber(next.set) : null) }}</h1>
			<div :class="$style.momo"><span :class="$style.mav" aria-hidden="true">M</span><p>{{ fullLabels.momo }}</p></div>

			<p v-if="full.rank" :class="$style.rankNow">{{ fullLabels.rankNow(full.rank.label, full.rank.provisional) }}</p>
			<div v-if="full.records.length > 0" :class="$style.taken">
				<b>{{ fullLabels.taken }}</b>
				<span v-for="r in full.records" :key="r.set">{{ fullLabels.takenRow(setNumber(r.set), r.score, r.total, r.label) }}</span>
			</div>

			<template v-if="next">
				<div :class="$style.ifacts">
					<div v-for="(f, i) in facts" :key="i"><b>{{ f[0] }}</b>{{ f[1] }}</div>
				</div>
				<p :class="$style.irulesTitle">{{ fullLabels.rulesTitle }}</p>
				<ol :class="$style.irules">
					<li v-for="(r, i) in fullLabels.rules" :key="i">{{ r }}</li>
				</ol>
				<p :class="$style.itip">{{ fullLabels.tip }}</p>
			</template>

			<p v-if="error" :class="$style.ierr" role="alert">{{ error }}</p>
			<p v-else-if="next == null" :class="$style.ierr" role="status">{{ fullLabels.allDone }}</p>
			<p v-else-if="exams.left <= 0" :class="$style.ierr" role="status">{{ fullLabels.noExams }}</p>

			<template v-if="canStart">
				<button
					type="button"
					:class="[$style.startBtn, { [$style.hold]: holding }]"
					:disabled="stage === 'starting'"
					@pointerdown="holdDown"
					@pointerup="holdUp"
					@pointerleave="holdUp"
					@pointercancel="holdUp"
					@contextmenu.prevent
					@click="clickStart"
					@keydown.enter.prevent="start"
					@keydown.space.prevent="start"
				>
					<span :class="$style.sfill" aria-hidden="true"></span>
					<span :class="$style.stxt">{{ stage === 'starting' ? fullLabels.starting : fullLabels.hold }}</span>
				</button>
				<p :class="$style.icost" role="status">{{ holdHint ? fullLabels.holdShort : fullLabels.cost(exams.left, exams.max) }}</p>
			</template>
			<MkA to="/quest" :class="$style.ilater">{{ fullLabels.notNow }}</MkA>
		</template>
	</section>

	<!-- 交卷后 -->
	<XResult v-else-if="stage === 'result' && outcome" :outcome="outcome" :minutes="minutes" :partTimes="partTimes"/>

	<!-- 考场 -->
	<Teleport to="body">
		<div
			v-if="shown && stage === 'exam' && paper"
			ref="appEl"
			:class="[$style.app, { [$style.tWarn]: clockStage === 'warn', [$style.tLow]: clockStage === 'low', [$style.tCrit]: clockStage === 'crit', [$style.narrow]: narrow, [$style.viewQ]: view === 'q', [$style.viewP]: view === 'p', [$style.navOpen]: navOpen }]"
			tabindex="-1"
			@keydown="onKey"
		>
			<header :class="$style.top">
				<div :class="$style.brand"><span :class="$style.logo" aria-hidden="true">V</span><span :class="$style.ttl">{{ fullLabels.barTitle(setNumber(setId)) }}</span></div>
				<div :class="$style.timer" role="timer" :aria-label="fullLabels.timerAria">
					<span :class="$style.tl">{{ fullLabels.left }}</span><b>{{ mmss(left) }}</b>
					<span :class="$style.tbar" aria-hidden="true"><i :style="{ width: `${timePct}%` }"></i></span>
				</div>
				<div :class="$style.acts">
					<span :class="$style.prog">{{ fullLabels.done(doneCount, total) }}</span>
					<button type="button" class="_button" :class="[$style.snd, { [$style.off]: !sound }]" :aria-label="sound ? fullLabels.soundOff : fullLabels.soundOnLabel" :aria-pressed="sound" @click="toggleSound">♪</button>
					<button ref="submitEl" type="button" class="_button" :class="$style.submit" :disabled="locked" @click="openConfirm">{{ fullLabels.handIn }}</button>
				</div>
			</header>

			<!-- 读屏软件念的是下面那行（只念一次）；这条横幅里的字跟着空题数变，不念 -->
			<div v-if="left <= 300" :key="alertKey" :class="$style.alert">
				<b :class="$style.aw">{{ fullLabels.alertTitle }}</b><span>{{ fullLabels.alertText(blanks.length) }}</span>
			</div>

			<nav :class="$style.parts" :aria-label="fullLabels.partsAria">
				<button
					v-for="(r, i) in ranges"
					:key="i"
					type="button"
					class="_button"
					:class="[$style.ptab, { [$style.on]: i === part }]"
					:aria-current="i === part ? 'true' : undefined"
					@click="showPart(i, true)"
				>
					<span>{{ fullLabels.part(i) }}</span>
					<span :class="$style.pr">{{ fullLabels.range(r[0], r[1]) }}</span>
					<span :class="$style.pc">{{ partDone[i] }}/{{ partCount[i] }}</span>
					<i :class="$style.pbar" aria-hidden="true"><i :style="{ width: `${partCount[i] > 0 ? (partDone[i] / partCount[i]) * 100 : 0}%` }"></i></i>
				</button>
				<span :class="$style.plg" aria-hidden="true">
					<i :class="[$style.lgd, $style.done]"></i>{{ fullLabels.legendDone }}
					<i :class="$style.lgd"></i>{{ fullLabels.legendBlank }}
					<i :class="[$style.lgd, $style.flagged]"></i>{{ fullLabels.legendFlag }}
				</span>
			</nav>

			<div :class="$style.mtabs">
				<button type="button" class="_button" :class="[$style.mt, { [$style.on]: view === 'p' }]" :aria-pressed="view === 'p'" @click="setView('p')">{{ fullLabels.tabPassage }}</button>
				<button type="button" class="_button" :class="[$style.mt, { [$style.on]: view === 'q' }]" :aria-pressed="view === 'q'" @click="setView('q')">{{ fullLabels.tabQuestions }}</button>
				<button type="button" class="_button" :class="$style.navBtn" :aria-expanded="navOpen" @click="navOpen = !navOpen">{{ fullLabels.tabNav(doneCount, total) }}</button>
			</div>

			<footer :class="$style.nav" :aria-label="fullLabels.navTitle">
				<div :class="$style.navhead">
					<b>{{ fullLabels.navTitle }}</b>
					<span :class="$style.lg" aria-hidden="true">
						<i :class="[$style.lgd, $style.done]"></i>{{ fullLabels.legendDone }}
						<i :class="$style.lgd"></i>{{ fullLabels.legendBlank }}
						<i :class="[$style.lgd, $style.flagged]"></i>{{ fullLabels.legendFlag }}
					</span>
					<button type="button" class="_button" :class="$style.navClose" @click="navOpen = false">{{ fullLabels.close }}</button>
				</div>
				<div :class="$style.navgrid">
					<div v-for="(r, p) in ranges" :key="p" :class="$style.ng">
						<button type="button" class="_button" :class="$style.ngl" @click="showPart(p, true)">{{ fullLabels.part(p) }} <span :class="$style.ngc">{{ partDone[p] }}/{{ partCount[p] }}</span></button>
						<div :class="$style.nrow">
							<button
								v-for="n in rangeNumbers(r)"
								:key="n"
								type="button"
								class="_button"
								:class="[$style.nb, { [$style.done]: done.has(n), [$style.flagged]: flagSet.has(n), [$style.cur]: cur === n }]"
								:aria-label="fullLabels.q(String(n))"
								@click="jump(n)"
							>{{ n }}</button>
						</div>
					</div>
				</div>
			</footer>
			<div v-if="navOpen" :class="$style.navShade" @click="navOpen = false"></div>

			<main ref="splitEl" :class="$style.split" :style="{ '--pw': `${split}fr`, '--qw': `${1 - split}fr` }">
				<section ref="pEl" :class="$style.passage" lang="en">
					<XPassage
						v-for="(p, i) in paper.parts"
						v-show="i === part"
						:key="i"
						:passage="p.passage"
						:index="i"
						:range="ranges[i]"
						:heading="headings[i]"
						:answers="answers"
						:marks="marks"
						:cur="cur"
						:disabled="locked"
						@pick="onAnswer"
						@jump="jump"
						@mark="onMark"
					/>
				</section>
				<div
					:class="$style.gutter"
					role="separator"
					aria-orientation="vertical"
					:aria-label="fullLabels.gutter"
					:aria-valuenow="Math.round(split * 100)"
					aria-valuemin="30"
					aria-valuemax="72"
					tabindex="0"
					@pointerdown="gutterDown"
					@keydown.left.prevent="split = clampSplit(split - 0.04)"
					@keydown.right.prevent="split = clampSplit(split + 0.04)"
				></div>
				<section ref="qEl" :class="$style.qs" lang="en">
					<div v-for="(p, i) in paper.parts" v-show="i === part" :key="i" :data-part="i">
						<XGroup
							v-for="(g, gi) in p.groups"
							:key="gi"
							:group="g"
							:answers="answers"
							:flags="flags"
							:cur="cur"
							:disabled="locked"
							@answer="onAnswer"
							@flag="onFlag"
							@focus="n => { cur = n; }"
							@over="max => toast(fullLabels.multiOver(max))"
						/>
						<div :class="$style.qend">
							<button v-if="i < paper.parts.length - 1" type="button" class="_button" :class="$style.nextpart" @click="showPart(i + 1, true)">{{ fullLabels.nextPart(i + 1) }}</button>
							<button v-else type="button" class="_button" :class="$style.nextpart" :disabled="locked" @click="openConfirm">{{ fullLabels.finish }}</button>
						</div>
					</div>
				</section>
			</main>

			<!-- 交卷前 -->
			<div v-if="confirmOpen" :class="$style.modal" @click.self="closeConfirm">
				<div :class="$style.mbox" role="dialog" aria-modal="true" :aria-labelledby="`${uid}-cf`">
					<h3 :id="`${uid}-cf`">{{ fullLabels.confirmTitle }}</h3>
					<p>{{ fullLabels.confirmText(blanks.length, flagged.length, total) }}</p>
					<div :class="$style.cflist">
						<div v-if="blanks.length > 0" :class="$style.cfr">
							<span>{{ fullLabels.chipBlank }}</span>
							<button v-for="n in blanks" :key="n" type="button" class="_button" :class="$style.cfn" :aria-label="fullLabels.q(String(n))" @click="jump(n)">{{ n }}</button>
						</div>
						<div v-if="flagged.length > 0" :class="$style.cfr">
							<span>{{ fullLabels.chipFlag }}</span>
							<button v-for="n in flagged" :key="n" type="button" class="_button" :class="[$style.cfn, $style.fl]" :aria-label="fullLabels.q(String(n))" @click="jump(n)">{{ n }}</button>
						</div>
					</div>
					<p :class="$style.mnote">{{ fullLabels.confirmNote(mmss(left)) }}</p>
					<div :class="$style.mbtns">
						<button ref="keepEl" type="button" class="_button" :class="$style.keep" @click="closeConfirm">{{ fullLabels.keep }}</button>
						<button type="button" class="_button" :class="$style.danger" :disabled="busy" @click="submit('hand')">{{ busy ? fullLabels.submitting : fullLabels.handIn }}</button>
					</div>
				</div>
			</div>

			<!-- 时间到 -->
			<div v-if="timeUpOpen" :class="$style.timeup" role="alert">
				<div :class="$style.tubox">
					<b>{{ fullLabels.timeUp }}</b>
					<span>{{ timeUpFailed ? fullLabels.submitFailed : fullLabels.timeUpText }}</span>
					<button v-if="timeUpFailed" ref="retryEl" type="button" class="_button" :class="$style.danger" @click="submit('timeUp')">{{ fullLabels.retry }}</button>
				</div>
			</div>

			<div :class="[$style.toast, { [$style.on]: toastOn }]" role="status" aria-live="polite">{{ toastText }}</div>
			<div :class="$style.sr" aria-live="assertive">{{ announce }}</div>
		</div>
	</Teleport>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue';
import XGroup from './ladder-full.group.vue';
import XPassage from './ladder-full.passage.vue';
import XResult from './ladder-full.result.vue';
import { gateErrorCode } from '@/lojo/gates/api.js';
import {
	clampSplit, clockEvents, confirmList, deadlineFrom, doneNumbers, dropLocal, firedAt, fullLabels, headingGroup, loadLocal, mmss, partOf,
	partRanges, play, rangeNumbers, saveLocal, setNumber, setSound, soundOn, timeStage,
} from '@/lojo/gates/full.js';
import type { FullOutcome, FullPaper, Span } from '@/lojo/gates/full.js';
import { answersFromPayload, ladderSave, ladderStart, ladderSubmit } from '@/lojo/gates/ladder.js';
import type { LadderLineView, LadderSubmitted } from '@/lojo/gates/ladder.js';
import { answersPayload, groupNumbers } from '@/lojo/gates/player.js';
import type { GateAnswers } from '@/lojo/gates/player.js';

const props = defineProps<{
	// 闯关页上阅读这条线（带 full）
	view: LadderLineView;
	exams: { left: number; max: number };
}>();

const emit = defineEmits<{
	// 服务器给回来的是老的一档一档的卷子（整套卷导入前开考、还没交的那一场）：交回老考法
	(ev: 'legacy'): void;
	// 交上了，但服务器按老考法判的：照老考法回闯关页放结果
	(ev: 'handed', r: LadderSubmitted): void;
}>();

type Stage = 'intro' | 'starting' | 'exam' | 'result';

const uid = useId();
const rootEl = useTemplateRef('rootEl');
const appEl = useTemplateRef('appEl');
const splitEl = useTemplateRef('splitEl');
const pEl = useTemplateRef('pEl');
const qEl = useTemplateRef('qEl');
const keepEl = useTemplateRef('keepEl');
const submitEl = useTemplateRef('submitEl');
const retryEl = useTemplateRef('retryEl');

const full = computed(() => props.view.full ?? { rank: null, records: [], next: null, sets: 0 });
const next = computed(() => full.value.next);
// 这一场还没交：不看开考前那张卡，直接接着做
const autoResume = computed(() => props.view.open != null);
const canStart = computed(() => next.value != null && props.exams.left > 0);

const stage = ref<Stage>('intro');
const error = ref<string | null>(null);
// 页面在 KeepAlive 里：离开这一页时考场不留在 body 上
const shown = ref(true);

/* ---------- 卷子和作答 ---------- */

const paper = shallowRef<FullPaper | null>(null);
let attemptId: string | null = null;
const setId = ref('');
const minutes = ref(60);
const answers = ref<GateAnswers>({});
const flags = ref<number[]>([]);
const marks = ref<Record<string, Span[]>>({});
// 每篇用了几秒（只在这台电脑上记）
let times: number[] = [];

const groups = computed(() => paper.value?.parts.flatMap(p => p.groups) ?? []);
const ranges = computed(() => partRanges(paper.value?.parts ?? []));
const headings = computed(() => (paper.value?.parts ?? []).map(p => p.groups.find(g => headingGroup(g)) ?? null));
const total = computed(() => paper.value?.total ?? 0);
const done = computed(() => doneNumbers(groups.value, answers.value));
const doneCount = computed(() => ranges.value.flatMap(rangeNumbers).filter(n => done.value.has(n)).length);
const partCount = computed(() => ranges.value.map(r => rangeNumbers(r).length));
const partDone = computed(() => ranges.value.map(r => rangeNumbers(r).filter(n => done.value.has(n)).length));
const flagSet = computed(() => new Set(flags.value));
const checklist = computed(() => confirmList(ranges.value, done.value, flagSet.value));
const blanks = computed(() => checklist.value.blanks);
const flagged = computed(() => checklist.value.flagged);
// 要打字的空：打字时不出点击声
const typed = computed(() => new Set(groups.value.filter(g => g.type === 'form').flatMap(g => groupNumbers(g))));
// 「3 篇文章」拆成大字的数和后面的字
const facts = computed(() => {
	const n = next.value;
	if (n == null) return [];
	return fullLabels.facts(n.parts, n.total, n.time).map(f => {
		const at = f.indexOf(' ');
		return at < 0 ? [f, ''] : [f.slice(0, at), f.slice(at + 1)];
	});
});

/* ---------- 计时 ---------- */

let deadline = 0;
const now = ref(Date.now());
const left = computed(() => (stage.value === 'exam' || stage.value === 'result' ? Math.max(0, Math.ceil((deadline - now.value) / 1000)) : 0));
const clockStage = computed(() => timeStage(left.value));
const timePct = computed(() => (minutes.value > 0 ? Math.min(100, (left.value / (minutes.value * 60)) * 100) : 0));
let ticker: number | null = null;
let fired: number[] = [];
let prevLeft = 0;
let lastTick: number | null = null;
let lastLocalSave = 0;
const alertKey = ref(0);
// 给读屏软件念的一句（还剩 5 分钟）
const announce = ref('');

function stopTicker() {
	if (ticker != null) window.clearInterval(ticker);
	ticker = null;
	lastTick = null;
}

function startTicker() {
	stopTicker();
	ticker = window.setInterval(tick, 250);
	tick();
}

function tick() {
	const t = Date.now();
	now.value = t;
	const l = left.value;
	// 这一篇用了多久：只算页面开着的时候，一下最多记 2 秒（电脑睡着回来不算进去）
	if (lastTick != null && window.document.visibilityState === 'visible' && times[part.value] != null) {
		times[part.value] += Math.min(2, Math.max(0, (t - lastTick) / 1000));
	}
	lastTick = t;
	const step = clockEvents(prevLeft, l, fired);
	fired = step.fired;
	prevLeft = l;
	for (const e of step.events) {
		if (e === 'ten') {
			toast(fullLabels.toastTen, 3600);
			play('warn', 0.4);
		} else if (e === 'five') {
			alertKey.value++;
			announce.value = fullLabels.toastFive;
			play('warn', 0.6);
		} else if (e === 'one') {
			toast(fullLabels.toastOne, 4000);
			play('warn', 0.7);
		} else {
			play('tick', 0.5);
		}
	}
	if (t - lastLocalSave > 5000) keepLocal();
	if (l <= 0) void timeUp();
}

/* ---------- 存 ---------- */

let saveTimer: number | null = null;
let dirty = false;
let saveWarned = false;
// 没存上时过多久自己再试（网看着通、服务器没回话的时候收不到 online）
const SAVE_RETRY_MS = 10_000;

function keepLocal() {
	if (attemptId == null) return;
	lastLocalSave = Date.now();
	saveLocal(attemptId, { flags: flags.value, times, marks: marks.value });
}

function saveNow() {
	if (saveTimer != null) window.clearTimeout(saveTimer);
	saveTimer = null;
	if (!dirty || attemptId == null || stage.value !== 'exam') return;
	dirty = false;
	ladderSave(attemptId, { answers: answersPayload(groups.value, answers.value) }).then(() => {
		saveWarned = false;
	}, () => {
		dirty = true;
		if (!saveWarned) {
			saveWarned = true;
			toast(fullLabels.saveFailed, 3600);
		}
		// 不等人再动题：过一会儿自己再存（中间动了题会改成 1.2 秒后存）
		if (saveTimer == null) saveTimer = window.setTimeout(saveNow, SAVE_RETRY_MS);
	});
}

// 网回来了：马上补存断网时答的题
function onOnline() {
	if (dirty) saveNow();
}

watch(answers, () => {
	if (stage.value !== 'exam') return;
	dirty = true;
	if (saveTimer != null) window.clearTimeout(saveTimer);
	saveTimer = window.setTimeout(saveNow, 1200);
}, { deep: true });

/* ---------- 开考、接着考 ---------- */

function errorText(err: unknown): string {
	const code = gateErrorCode(err);
	if (code === 'LADDER_NOT_NOW') {
		const why = (err as { info?: { why?: string } } | null)?.info?.why;
		return why === 'exams' ? fullLabels.noExams : fullLabels.allDone;
	}
	if (code === 'LADDER_NOT_READY') return fullLabels.allDone;
	return fullLabels.failed;
}

async function start() {
	if (stage.value !== 'intro') return;
	cancelHold();
	error.value = null;
	stage.value = 'starting';
	try {
		const { resumed, attempt: a } = await ladderStart('reading');
		const f = a.full;
		if (f == null) {
			emit('legacy');
			return;
		}
		attemptId = a.attemptId;
		setId.value = f.set;
		minutes.value = f.time;
		answers.value = answersFromPayload(f.paper.parts.flatMap(p => p.groups), a.progress.answers);
		const local = loadLocal(a.attemptId, f.paper.parts.length);
		flags.value = local.flags;
		marks.value = local.marks;
		times = local.times;
		paper.value = f.paper;
		deadline = deadlineFrom(f.deadline, f.now, Date.now());
		now.value = Date.now();
		prevLeft = Math.max(0, Math.ceil((deadline - now.value) / 1000));
		fired = firedAt(prevLeft);
		part.value = 0;
		cur.value = null;
		view.value = 'q';
		scrolls.p = [];
		scrolls.q = [];
		dirty = false;
		stage.value = 'exam';
		if (resumed) toast(fullLabels.resuming, 3600);
		else play('pass', 0.4);
		// 发卷的时候人已经去了别的页面：回来（onActivated）再开始走表
		if (!shown.value) return;
		startTicker();
		void nextTick(() => appEl.value?.focus({ preventScroll: true }));
	} catch (err) {
		error.value = errorText(err);
		stage.value = 'intro';
	}
}

// 按住 1 秒开考（防手滑）；键盘上按回车或空格直接开
const holding = ref(false);
const holdHint = ref(false);
let holdTimer: number | null = null;

// 读屏软件、语音控制、开关控制「点一下」时没有按下和松开，只有一下 click（detail 是 0）：这时直接开考。
// 鼠标、手指点的 click 的 detail 是 1，照旧要按住。
function clickStart(ev: MouseEvent) {
	if (ev.detail === 0) void start();
}

function holdDown(ev: PointerEvent) {
	if (stage.value !== 'intro' || ev.button !== 0) return;
	holdHint.value = false;
	holding.value = true;
	holdTimer = window.setTimeout(() => {
		holdTimer = null;
		holding.value = false;
		void start();
	}, 1000);
}

function holdUp() {
	if (holdTimer == null) return;
	cancelHold();
	holdHint.value = true;
}

function cancelHold() {
	if (holdTimer != null) window.clearTimeout(holdTimer);
	holdTimer = null;
	holding.value = false;
}

/* ---------- 作答 ---------- */

function onAnswer(n: number, value: string | string[]) {
	answers.value = { ...answers.value, [n]: value };
	cur.value = n;
	if (!typed.value.has(n)) play('tap', 0.25);
}

function onFlag(numbers: number[]) {
	const on = flagSet.value.has(numbers[0]);
	flags.value = on ? flags.value.filter(n => !numbers.includes(n)) : [...new Set([...flags.value, ...numbers])].sort((a, b) => a - b);
	keepLocal();
}

function onMark(key: string, spans: Span[]) {
	const nextMarks = { ...marks.value };
	if (spans.length > 0) nextMarks[key] = spans;
	else delete nextMarks[key];
	marks.value = nextMarks;
	keepLocal();
}

/* ---------- 切文章、跳题、手机上切文章和题目 ---------- */

const part = ref(0);
const cur = ref<number | null>(null);
const view = ref<'p' | 'q'>('q');
const navOpen = ref(false);
const split = ref(0.5);
const narrow = ref(false);
const scrolls: { p: number[]; q: number[] } = { p: [], q: [] };
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const narrowQuery = window.matchMedia('(max-width: 760px)');

function onNarrow() {
	narrow.value = narrowQuery.matches;
}

// 看得见的那一栏才记它滚到哪（手机上藏起来的那栏读出来是 0）
function rememberScroll() {
	const p = part.value;
	if (pEl.value != null && pEl.value.clientHeight > 0) scrolls.p[p] = pEl.value.scrollTop;
	if (qEl.value != null && qEl.value.clientHeight > 0) scrolls.q[p] = qEl.value.scrollTop;
}

function restoreScroll(which: Array<'p' | 'q'> = ['p', 'q']) {
	const p = part.value;
	void nextTick(() => {
		if (which.includes('p') && pEl.value) pEl.value.scrollTop = scrolls.p[p] ?? 0;
		if (which.includes('q') && qEl.value) qEl.value.scrollTop = scrolls.q[p] ?? 0;
	});
}

function showPart(p: number, sound: boolean) {
	navOpen.value = false;
	if (p === part.value) return;
	rememberScroll();
	part.value = p;
	restoreScroll();
	if (sound) play('page', 0.35);
}

function setView(v: 'p' | 'q') {
	if (v === view.value) return;
	rememberScroll();
	view.value = v;
	restoreScroll([v]);
}

function jump(n: number) {
	const p = partOf(ranges.value, n);
	if (p < 0) return;
	confirmOpen.value = false;
	navOpen.value = false;
	if (p !== part.value) showPart(p, false);
	cur.value = n;
	if (narrow.value) setView('q');
	void nextTick(() => {
		const el = qEl.value?.querySelector<HTMLElement>(`[data-part="${p}"] [data-q~="${n}"]`);
		// 从交卷确认框里点过来的：点的那个题号跟着框一起没了，焦点放到这一题上（不然掉到页面最外面）
		if (!(appEl.value?.contains(window.document.activeElement) ?? true)) {
			if (el != null && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
			(el ?? appEl.value)?.focus({ preventScroll: true });
		}
		if (el == null) return;
		el.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
		// 闪一下（用属性不用样式名：正式站编译后脚本里拿不到样式名）
		el.removeAttribute('data-blink');
		void el.offsetWidth;
		el.setAttribute('data-blink', '1');
	});
}

// 拖中间那条竖线调文章和题目的宽度
function gutterDown(ev: PointerEvent) {
	const bar = ev.currentTarget as HTMLElement;
	bar.setPointerCapture(ev.pointerId);
	const move = (e: PointerEvent) => {
		const r = splitEl.value?.getBoundingClientRect();
		if (r == null || r.width === 0) return;
		split.value = clampSplit((e.clientX - r.left) / r.width);
	};
	const up = () => {
		bar.removeEventListener('pointermove', move);
		bar.removeEventListener('pointerup', up);
		bar.removeEventListener('pointercancel', up);
	};
	bar.addEventListener('pointermove', move);
	bar.addEventListener('pointerup', up);
	bar.addEventListener('pointercancel', up);
}

/* ---------- 声音、提示条 ---------- */

const sound = ref(soundOn());
const toastText = ref('');
const toastOn = ref(false);
let toastTimer: number | null = null;

function toast(text: string, ms = 2600) {
	toastText.value = text;
	toastOn.value = true;
	if (toastTimer != null) window.clearTimeout(toastTimer);
	toastTimer = window.setTimeout(() => { toastOn.value = false; }, ms);
}

function toggleSound() {
	sound.value = !sound.value;
	setSound(sound.value);
	toast(sound.value ? fullLabels.soundToastOn : fullLabels.soundToastOff);
}

/* ---------- 交卷 ---------- */

const confirmOpen = ref(false);
const timeUpOpen = ref(false);
const timeUpFailed = ref(false);
const busy = ref(false);
// 交卷中、时间到的框开着：题目都不能再改
const locked = computed(() => busy.value || timeUpOpen.value);
const outcome = shallowRef<FullOutcome | null>(null);
const partTimes = ref<number[]>([]);
// 是哪个按钮打开的确认框：关了以后焦点回到它
let opener: HTMLElement | null = null;

function openConfirm(ev?: MouseEvent) {
	if (locked.value) return;
	opener = ev?.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
	navOpen.value = false;
	confirmOpen.value = true;
	void nextTick(() => keepEl.value?.focus());
}

function closeConfirm() {
	confirmOpen.value = false;
	const back = opener?.isConnected ? opener : submitEl.value;
	opener = null;
	void nextTick(() => back?.focus());
}

async function timeUp() {
	if (timeUpOpen.value || busy.value || stage.value !== 'exam') return;
	stopTicker();
	confirmOpen.value = false;
	navOpen.value = false;
	timeUpOpen.value = true;
	await submit('timeUp');
}

async function submit(how: 'hand' | 'timeUp') {
	if (busy.value || attemptId == null || stage.value !== 'exam') return;
	busy.value = true;
	timeUpFailed.value = false;
	if (saveTimer != null) window.clearTimeout(saveTimer);
	saveTimer = null;
	const shownAt = Date.now();
	try {
		const r = await ladderSubmit(attemptId, answersPayload(groups.value, answers.value));
		// 「时间到」至少停 2 秒多，不一闪而过
		if (how === 'timeUp') await new Promise(res => window.setTimeout(res, Math.max(0, 2200 - (Date.now() - shownAt))));
		if (r.outcome.kind !== 'full') {
			stopTicker();
			if (attemptId != null) dropLocal(attemptId);
			emit('handed', r);
			return;
		}
		finish(r.outcome);
	} catch {
		busy.value = false;
		if (how === 'timeUp') {
			timeUpFailed.value = true;
			void nextTick(() => retryEl.value?.focus());
		} else {
			toast(fullLabels.submitFailed, 4000);
		}
	}
}

function finish(o: FullOutcome) {
	stopTicker();
	partTimes.value = times.map(t => Math.round(t));
	if (attemptId != null) dropLocal(attemptId);
	outcome.value = o;
	confirmOpen.value = false;
	timeUpOpen.value = false;
	busy.value = false;
	stage.value = 'result';
	void nextTick(() => rootEl.value?.scrollIntoView({ block: 'start' }));
}

/* ---------- 键盘、离开页面 ---------- */

function onKey(ev: KeyboardEvent) {
	// 考场里按的键不交给网站别的快捷键（比如发帖）
	ev.stopPropagation();
	if (ev.key === 'Tab') {
		keepTab(ev);
		return;
	}
	if (ev.key !== 'Escape') return;
	if (confirmOpen.value) closeConfirm();
	else if (navOpen.value) navOpen.value = false;
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Tab 走到头就绕回来：确认框开着时在框里绕，平时在考场里绕，不走到考场后面的网页上去
function keepTab(ev: KeyboardEvent) {
	const scope = confirmOpen.value ? appEl.value?.querySelector<HTMLElement>('[role="dialog"]') : appEl.value;
	if (scope == null) return;
	// 看得见的才算（藏起来的另外两篇、手机上藏起来的那一栏不算）
	const list = [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(e => e.getClientRects().length > 0);
	if (list.length === 0) return;
	const first = list[0], last = list[list.length - 1];
	const at = window.document.activeElement;
	const inside = at instanceof HTMLElement && scope.contains(at) && at !== scope;
	if (ev.shiftKey && (!inside || at === first)) {
		ev.preventDefault();
		last.focus();
	} else if (!ev.shiftKey && (!inside || at === last)) {
		ev.preventDefault();
		first.focus();
	}
}

// 焦点掉到了页面最外面（body）：考场里按的键也不交给网站的快捷键（s 去搜索、n 发帖、d 换深色），焦点拉回考场
function guardKeys(ev: KeyboardEvent) {
	const el = appEl.value;
	if (el == null) return;
	const t = ev.target;
	if (t !== window.document.body && t !== window.document.documentElement && t !== window.document) return;
	ev.stopPropagation();
	if (ev.key === 'Tab') ev.preventDefault();
	el.focus({ preventScroll: true });
}

const examUp = computed(() => shown.value && stage.value === 'exam' && paper.value != null);
watch(examUp, up => {
	if (up) window.addEventListener('keydown', guardKeys, true);
	else window.removeEventListener('keydown', guardKeys, true);
});

let hiddenAt: number | null = null;

function onVisibility() {
	// 人在网站别的页面上（这一页在缓存里）：回来时 onActivated 接着走表
	if (!shown.value || stage.value !== 'exam') return;
	if (window.document.visibilityState === 'hidden') {
		saveNow();
		keepLocal();
		hiddenAt = Date.now();
		return;
	}
	lastTick = null;
	tick();
	if (hiddenAt != null) {
		const away = Math.round((Date.now() - hiddenAt) / 1000);
		hiddenAt = null;
		if (away >= 2 && stage.value === 'exam' && !timeUpOpen.value) toast(fullLabels.away(Math.floor(away / 60), away % 60, mmss(left.value)), 4200);
	}
}

onMounted(() => {
	onNarrow();
	narrowQuery.addEventListener('change', onNarrow);
	window.document.addEventListener('visibilitychange', onVisibility);
	window.addEventListener('online', onOnline);
	if (autoResume.value) void start();
});

onActivated(() => {
	shown.value = true;
	if (stage.value === 'exam' && ticker == null && !busy.value) startTicker();
	if (stage.value === 'exam') void nextTick(() => appEl.value?.focus({ preventScroll: true }));
});

onDeactivated(() => {
	shown.value = false;
	cancelHold();
	if (stage.value === 'exam') {
		saveNow();
		keepLocal();
		stopTicker();
	}
});

onBeforeUnmount(() => {
	saveNow();
	keepLocal();
	stopTicker();
	cancelHold();
	if (saveTimer != null) window.clearTimeout(saveTimer);
	saveTimer = null;
	if (toastTimer != null) window.clearTimeout(toastTimer);
	narrowQuery.removeEventListener('change', onNarrow);
	window.document.removeEventListener('visibilitychange', onVisibility);
	window.removeEventListener('online', onOnline);
	window.removeEventListener('keydown', guardKeys, true);
});

// 考卷页（ladder-exam.vue）回到这一页时看这个：在考就不重新问服务器
defineExpose({ inExam: () => stage.value === 'starting' || stage.value === 'exam' });
</script>

<style lang="scss" module>
// 设计稿 B 的颜色：开考前、考场各自带一份（考场挂在 body 上，拿不到页面上的）
@mixin palette {
	--fx-ui: -apple-system, "PingFang SC", "Hiragino Sans GB", sans-serif;
	--fx-serif: "Songti SC", "STSong", Georgia, serif;
	--fx-navy: #141E52;
	--fx-cream: #F6F1E7;
	--fx-paper: #FFFDF8;
	--fx-coral: #E8603F;
	--fx-gold: #FFD36B;
	--fx-green: #3E9E7A;
	--fx-line: #E0D6C3;
	--fx-mut: #6E7088;
	--fx-ink: #2340A3;
	--fx-ink-text: #1E2540;
}

.host {
	scroll-margin-top: 64px;
}

// 只给读屏软件念，屏幕上不显示
.sr {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}

/* ---------- 开考前 ---------- */

.ibox {
	@include palette;
	max-width: 620px;
	margin: 0 auto;
	padding: 26px 24px;
	border: 2px solid var(--fx-navy);
	border-radius: 22px;
	background: var(--fx-paper);
	box-shadow: 5px 6px 0 var(--fx-navy);
	color: var(--fx-navy);
	font: 15px/1.6 var(--fx-ui);

	p {
		margin: 0;
	}
}

.ikick {
	color: var(--fx-coral);
	font-size: 13px;
	font-weight: 800;
}

.ititle {
	margin: 4px 0 10px;
	font: 900 32px/1.3 var(--fx-serif);
}

.momo {
	display: flex;
	gap: 10px;
	align-items: flex-start;
	padding: 10px 12px;
	border-radius: 16px;
	background: #EFE7D8;
	font-size: 14px;
}

.mav {
	flex: none;
	display: grid;
	place-items: center;
	width: 34px;
	height: 34px;
	border-radius: 50%;
	background: var(--fx-coral);
	color: #fff;
	font-weight: 900;
}

.rankNow {
	margin-top: 14px !important;
	font-weight: 800;
}

.taken {
	display: flex;
	flex-direction: column;
	gap: 2px;
	margin-top: 8px;
	padding: 10px 12px;
	border-radius: 14px;
	background: var(--fx-cream);
	color: var(--fx-mut);
	font-size: 13.5px;

	b {
		color: var(--fx-navy);
	}
}

.ifacts {
	display: flex;
	gap: 10px;
	margin: 18px 0;

	div {
		flex: 1;
		padding: 12px 6px;
		border-radius: 14px;
		background: var(--fx-navy);
		color: #B9BEDA;
		font-size: 13px;
		text-align: center;
	}

	b {
		display: block;
		color: var(--fx-gold);
		font: 900 30px/1.1 var(--fx-serif);
	}
}

.irulesTitle {
	font-weight: 800;
}

.irules {
	margin: 0 0 16px;
	padding: 0;
	list-style: none;
	counter-reset: r;

	li {
		position: relative;
		padding: 10px 0 10px 34px;
		border-bottom: 1.5px dashed var(--fx-line);
		font-size: 15px;
		counter-increment: r;

		&::before {
			content: counter(r);
			position: absolute;
			top: 10px;
			left: 0;
			display: grid;
			place-items: center;
			width: 24px;
			height: 24px;
			border-radius: 50%;
			background: var(--fx-coral);
			color: #fff;
			font-size: 13px;
			font-weight: 800;
		}
	}
}

.itip {
	margin-bottom: 20px !important;
	color: var(--fx-mut);
	font-size: 13.5px;
}

.ierr {
	margin: 10px 0 16px !important;
	padding: 10px 14px;
	border-radius: 14px;
	background: #FFF7DC;
	font-weight: 700;
}

.startBtn {
	position: relative;
	overflow: hidden;
	width: 100%;
	padding: 16px;
	border: 0;
	border-radius: 16px;
	background: var(--fx-navy);
	box-shadow: 0 5px 0 #0a0f2e;
	color: var(--fx-gold);
	font: 800 18px var(--fx-ui);
	cursor: pointer;
	touch-action: none;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;

	&:disabled {
		opacity: 0.6;
		cursor: progress;
	}

	&:focus-visible {
		outline: 3px solid var(--fx-gold);
		outline-offset: 3px;
	}
}

.sfill {
	position: absolute;
	inset: 0;
	background: var(--fx-coral);
	transform: scaleX(0);
	transform-origin: left;
}

.stxt {
	position: relative;
}

.startBtn.hold {
	transform: translateY(3px);
	box-shadow: 0 2px 0 #0a0f2e;

	.sfill {
		transform: scaleX(1);
		transition: transform 1s linear;
	}

	.stxt {
		color: #fff;
	}
}

.icost {
	margin-top: 10px !important;
	color: var(--fx-mut);
	font-size: 13px;
	text-align: center;
}

.ilater {
	display: block;
	margin-top: 14px;
	color: var(--fx-mut);
	font-size: 14px;
	text-align: center;
}

/* ---------- 考场 ---------- */

.app {
	@include palette;
	--blink: rgba(255, 211, 107, 0.9);
	position: fixed;
	inset: 0;
	z-index: 1002;
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	grid-template-rows: auto auto auto auto minmax(0, 1fr);
	grid-template-areas: "top" "alert" "parts" "nav" "main";
	height: 100vh;
	height: 100dvh;
	background: var(--fx-cream);
	color: var(--fx-navy);
	font: 15px/1.6 var(--fx-ui);
	-webkit-font-smoothing: antialiased;
	-webkit-tap-highlight-color: transparent;
	outline: none;

	button {
		font-family: inherit;
	}

	button:focus-visible {
		outline: 3px solid var(--fx-gold);
		outline-offset: 2px;
	}
}

.top {
	grid-area: top;
	display: flex;
	align-items: center;
	gap: 14px;
	min-height: 56px;
	padding: 8px 18px;
	padding-top: max(8px, env(safe-area-inset-top));
	background: var(--fx-navy);
	color: #fff;
}

.brand {
	flex: 1;
	display: flex;
	align-items: center;
	gap: 10px;
	min-width: 0;
}

.logo {
	flex: none;
	display: grid;
	place-items: center;
	width: 30px;
	height: 30px;
	border-radius: 50%;
	background: var(--fx-gold);
	color: var(--fx-navy);
	font: 900 15px var(--fx-serif);
}

.ttl {
	overflow: hidden;
	font-size: 15px;
	font-weight: 800;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.timer {
	flex: none;
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 4px 14px 4px 12px;
	border-radius: 99px;
	background: rgba(255, 255, 255, 0.1);
	font-variant-numeric: tabular-nums;
	transition: background 0.3s;

	b {
		color: var(--fx-gold);
		font-size: 22px;
		font-weight: 900;
		letter-spacing: 0.02em;
	}
}

.tl {
	color: #B9BEDA;
	font-size: 12px;
}

.tbar {
	display: block;
	width: 110px;
	height: 6px;
	overflow: hidden;
	border-radius: 9px;
	background: rgba(255, 255, 255, 0.18);

	i {
		display: block;
		height: 100%;
		background: var(--fx-gold);
		transition: width 0.3s linear;
	}
}

.tWarn .timer b {
	color: #ECB637;
}

.tLow .timer,
.tCrit .timer {
	background: var(--fx-coral);

	b,
	.tl {
		color: #fff;
	}

	.tbar i {
		background: #fff;
	}
}

.tLow .timer {
	animation: fxBeat 2s ease-in-out infinite;
}

.tCrit .timer {
	animation: fxBeat 0.8s ease-in-out infinite;
}

.acts {
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 10px;
}

.prog {
	color: #B9BEDA;
	font-size: 13px;
	font-variant-numeric: tabular-nums;
}

.snd {
	display: grid;
	place-items: center;
	width: 34px;
	height: 34px;
	border-radius: 50%;
	background: rgba(255, 255, 255, 0.08);
	color: var(--fx-gold);
	font-size: 16px;

	&.off {
		opacity: 0.45;
		text-decoration: line-through;
	}
}

.submit {
	padding: 8px 16px;
	border-radius: 99px;
	background: var(--fx-coral);
	box-shadow: 0 3px 0 #b8432a;
	color: #fff;
	font-weight: 700;
	transition: transform 0.1s;

	&:active {
		transform: translateY(2px);
		box-shadow: 0 1px 0 #b8432a;
	}
}

.alert {
	grid-area: alert;
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 8px 18px;
	background: var(--fx-coral);
	color: #fff;
	font-size: 14px;
	animation: fxAlertIn 0.6s cubic-bezier(0.2, 1.4, 0.4, 1);
}

.aw {
	flex: none;
	padding: 1px 10px;
	border-radius: 99px;
	background: #fff;
	color: var(--fx-coral);
	white-space: nowrap;

	&::before {
		content: "⏰ ";
	}
}

.parts {
	grid-area: parts;
	display: flex;
	gap: 8px;
	padding: 12px 18px 0;
	overflow-x: auto;
	background: var(--fx-cream);
}

.ptab {
	position: relative;
	display: flex;
	align-items: center;
	gap: 8px;
	overflow: hidden;
	padding: 8px 14px;
	border: 2px solid var(--fx-navy);
	border-radius: 12px;
	background: var(--fx-paper);
	box-shadow: 2px 3px 0 var(--fx-navy);
	color: var(--fx-navy);
	font-weight: 800;
	white-space: nowrap;
	transition: transform 0.12s;

	&:active {
		transform: translate(2px, 2px);
		box-shadow: 0 1px 0 var(--fx-navy);
	}

	&.on {
		background: var(--fx-navy);
		color: #fff;

		.pr {
			color: #B9BEDA;
		}

		.pc {
			background: var(--fx-gold);
		}
	}
}

.pr {
	color: var(--fx-mut);
	font-size: 12px;
	font-weight: 600;
	font-variant-numeric: tabular-nums;
}

.pc {
	padding: 0 7px;
	border-radius: 99px;
	background: var(--fx-cream);
	color: var(--fx-navy);
	font-size: 12px;
	font-variant-numeric: tabular-nums;
}

.pbar {
	position: absolute;
	right: 0;
	bottom: 0;
	left: 0;
	height: 3px;
	background: #EFE7D8;

	i {
		display: block;
		height: 100%;
		background: var(--fx-green);
		transition: width 0.3s;
	}
}

.plg,
.lg {
	display: flex;
	align-items: center;
	gap: 5px;
	color: var(--fx-mut);
	font-size: 12px;
	white-space: nowrap;
}

.plg {
	align-self: center;
	margin-left: auto;
}

.lgd {
	position: relative;
	display: inline-block;
	width: 12px;
	height: 12px;
	border: 2px solid #CFC6B3;
	border-radius: 50%;
	background: var(--fx-paper);

	&.done {
		border-color: var(--fx-navy);
		background: var(--fx-navy);
	}
}

.flagged::after {
	content: "";
	position: absolute;
	top: -3px;
	right: -3px;
	width: 10px;
	height: 10px;
	border: 2px solid var(--fx-cream);
	border-radius: 50%;
	background: var(--fx-coral);
}

.mtabs {
	display: none;
}

.nav {
	grid-area: nav;
	display: flex;
	align-items: center;
	gap: 14px;
	padding: 10px 18px 4px;
	background: var(--fx-cream);
}

.navhead {
	display: none;
}

.navgrid {
	flex: 1;
	display: flex;
	flex-wrap: nowrap;
	gap: 12px;
	overflow-x: auto;
}

.ng {
	display: flex;
	align-items: center;
	gap: 8px;
}

.ngl {
	color: var(--fx-navy);
	font-size: 12px;
	font-weight: 800;
	white-space: nowrap;
}

.ngc {
	display: none;
}

.nrow {
	display: flex;
	flex-wrap: wrap;
	gap: 3px;
}

.nb {
	position: relative;
	display: grid;
	place-items: center;
	width: 26px;
	height: 26px;
	border: 2px solid #CFC6B3;
	border-radius: 50%;
	background: var(--fx-paper);
	color: var(--fx-navy);
	font-size: 11.5px;
	font-weight: 700;
	font-variant-numeric: tabular-nums;
	transition: transform 0.15s;

	&:hover {
		transform: translateY(-2px);
	}

	&.done {
		border-color: var(--fx-navy);
		background: var(--fx-navy);
		color: #fff;
	}

	&.cur {
		box-shadow: 0 0 0 3px var(--fx-gold);
	}
}

.navShade {
	display: none;
}

.split {
	grid-area: main;
	display: grid;
	grid-template-columns: var(--pw, 1fr) 10px var(--qw, 1fr);
	min-height: 0;
	padding: 8px 14px 0;
	background: var(--fx-cream);
}

.passage,
.qs {
	min-height: 0;
	overflow: auto;
	overscroll-behavior: contain;
	padding: 22px 28px 80px;
	border: 2px solid var(--fx-navy);
	border-bottom: 0;
	border-radius: 16px 16px 0 0;
	background: var(--fx-paper);
	-webkit-overflow-scrolling: touch;
}

.gutter {
	display: grid;
	place-items: center;
	color: var(--fx-navy);
	cursor: col-resize;
	touch-action: none;

	&::after {
		content: "";
		width: 4px;
		height: 36px;
		border-radius: 4px;
		background: currentColor;
		opacity: 0.25;
	}

	&:focus-visible::after {
		opacity: 0.8;
	}
}

.qend {
	padding: 10px 0 30px;
}

.nextpart {
	padding: 10px 18px;
	border-radius: 99px;
	background: var(--fx-navy);
	box-shadow: 0 3px 0 #0a0f2e;
	color: var(--fx-gold);
	font-weight: 700;
}

.qs [data-blink] {
	animation: fxBlink 1.2s;
}

/* 交卷确认 */
.modal {
	position: fixed;
	inset: 0;
	z-index: 70;
	display: grid;
	place-items: center;
	padding: 20px;
	background: rgba(20, 30, 82, 0.45);
}

.mbox {
	width: min(440px, 100%);
	max-height: calc(100dvh - 40px);
	overflow: auto;
	padding: 22px;
	border: 2px solid var(--fx-navy);
	border-radius: 20px;
	background: var(--fx-paper);
	box-shadow: 5px 6px 0 var(--fx-navy);
	animation: fxIn 0.28s cubic-bezier(0.2, 1.3, 0.4, 1);

	h3 {
		margin: 0 0 8px;
		font: 900 22px var(--fx-serif);
	}

	p {
		margin: 0;
	}
}

.cflist {
	margin: 12px 0;
}

.cfr {
	display: flex;
	flex-wrap: wrap;
	gap: 5px;
	align-items: center;
	margin-bottom: 8px;
	font-size: 12.5px;

	> span {
		min-width: 48px;
		color: var(--fx-mut);
		font-weight: 700;
	}
}

.cfn {
	width: 32px;
	min-width: 32px;
	height: 30px;
	border: 2px solid var(--fx-navy);
	border-radius: 50%;
	background: var(--fx-paper);
	color: var(--fx-navy);
	font-size: 13px;
	font-weight: 800;
	font-variant-numeric: tabular-nums;

	&.fl {
		border-color: var(--fx-coral);
		background: var(--fx-coral);
		color: #fff;
	}
}

.mnote {
	margin: 6px 0 16px !important;
	color: var(--fx-mut);
	font-size: 13px;
}

.mbtns {
	display: flex;
	gap: 10px;

	button {
		flex: 1;
		padding: 12px;
		font-size: 15px;
		font-weight: 700;
	}
}

.keep {
	border: 2px solid var(--fx-navy);
	border-radius: 99px;
	background: var(--fx-cream);
	color: var(--fx-navy);
}

.danger {
	padding: 12px 18px;
	border-radius: 99px;
	background: var(--fx-coral);
	box-shadow: 0 3px 0 #b8432a;
	color: #fff;
	font-weight: 700;

	&:disabled {
		opacity: 0.7;
		cursor: progress;
	}
}

/* 时间到 */
.timeup {
	position: fixed;
	inset: 0;
	z-index: 75;
	display: grid;
	place-items: center;
	padding: 20px;
	background: rgba(20, 30, 82, 0.94);
	color: #fff;
	text-align: center;
}

.tubox {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 10px;
	animation: fxIn 0.4s;

	b {
		color: var(--fx-gold);
		font: 900 44px var(--fx-serif);
	}
}

/* 提示条 */
.toast {
	position: fixed;
	top: 70px;
	left: 50%;
	z-index: 80;
	max-width: calc(100vw - 32px);
	padding: 10px 16px;
	border-radius: 99px;
	background: var(--fx-navy);
	box-shadow: 3px 4px 0 var(--fx-gold);
	color: #fff;
	font-size: 14px;
	text-align: center;
	opacity: 0;
	pointer-events: none;
	transform: translate(-50%, -20px);
	transition: 0.25s;

	&.on {
		opacity: 1;
		transform: translate(-50%, 0);
	}
}

/* ---------- 手机 ---------- */

.narrow {
	grid-template-rows: auto auto auto auto minmax(0, 1fr);
	grid-template-areas: "top" "alert" "parts" "mtabs" "main";

	.top {
		gap: 8px;
		min-height: 50px;
		padding: 6px 12px;
		padding-top: max(6px, env(safe-area-inset-top));
	}

	.ttl {
		font-size: 14px;
	}

	.tl,
	.tbar,
	.prog {
		display: none;
	}

	.timer b {
		font-size: 19px;
	}

	.submit {
		padding: 7px 12px;
	}

	.alert {
		gap: 8px;
		padding: 7px 12px;
		font-size: 13px;
	}

	.parts {
		gap: 4px;
		padding: 8px 12px 0;
	}

	.ptab {
		flex: 1;
		justify-content: center;
		gap: 5px;
		padding: 6px 10px;
		border-radius: 10px;
		box-shadow: 2px 2px 0 var(--fx-navy);
	}

	.pr,
	.plg {
		display: none;
	}

	.mtabs {
		grid-area: mtabs;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 12px;
		background: var(--fx-cream);
	}

	.mt {
		flex: 1;
		padding: 8px;
		border: 2px solid var(--fx-navy);
		border-radius: 99px;
		background: var(--fx-paper);
		color: var(--fx-navy);
		font-size: 14px;
		font-weight: 700;

		&.on {
			background: var(--fx-navy);
			color: var(--fx-gold);
		}
	}

	.navBtn {
		padding: 8px 10px;
		border: 2px solid var(--fx-navy);
		border-radius: 99px;
		background: var(--fx-gold);
		color: var(--fx-navy);
		font-size: 13px;
		font-weight: 800;
		white-space: nowrap;
	}

	.split {
		grid-template-columns: minmax(0, 1fr);
		padding: 0;
	}

	.gutter {
		display: none;
	}

	.passage,
	.qs {
		padding: 16px 14px 120px;
		border: 0;
		border-top: 2px solid var(--fx-navy);
		border-radius: 0;
	}

	&.viewQ .passage,
	&.viewP .qs {
		display: none;
	}

	.nav {
		position: fixed;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 50;
		display: block;
		max-height: 72vh;
		overflow: auto;
		padding: 16px 14px max(18px, env(safe-area-inset-bottom));
		border-top: 2px solid var(--fx-navy);
		border-radius: 22px 22px 0 0;
		background: var(--fx-paper);
		transform: translateY(105%);
		transition: transform 0.28s cubic-bezier(0.2, 1, 0.4, 1);
		visibility: hidden;
	}

	&.navOpen .nav {
		transform: none;
		visibility: visible;
	}

	.navhead {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 10px;
		font-size: 13px;
	}

	.navClose {
		padding: 4px 10px;
		border: 2px solid var(--fx-navy);
		border-radius: 99px;
		font-size: 12px;
		font-weight: 700;
	}

	.navgrid {
		flex-direction: column;
		gap: 12px;
	}

	.ng {
		flex-wrap: wrap;
		justify-content: space-between;
	}

	.ngl {
		flex: 1;
		display: flex;
		justify-content: space-between;
		text-align: left;
	}

	.ngc {
		display: inline;
		color: var(--fx-mut);
	}

	.nrow {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 6px;
		width: 100%;
	}

	.nb {
		width: auto;
		height: 40px;
		font-size: 14px;
	}

	.navShade {
		position: fixed;
		inset: 0;
		z-index: 49;
		display: block;
		background: rgba(0, 0, 0, 0.35);
	}

	.toast {
		top: 60px;
	}
}

@keyframes fxBeat {
	0%, 70%, 100% { transform: scale(1); }
	80% { transform: scale(1.07); }
}

@keyframes fxAlertIn {
	0% { transform: translateY(-100%); opacity: 0; }
	100% { transform: none; opacity: 1; }
}

@keyframes fxIn {
	from { transform: translateY(16px) scale(0.96); opacity: 0; }
}

@keyframes fxBlink {
	0%, 60% { box-shadow: 0 0 0 4px var(--blink); }
	100% { box-shadow: 0 0 0 0 transparent; }
}

@media (max-width: 760px) {
	.ibox {
		padding: 22px 16px;
	}

	.ititle {
		font-size: 28px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.tLow .timer,
	.tCrit .timer,
	.alert,
	.mbox,
	.tubox,
	.qs [data-blink] {
		animation: none;
	}

	.toast,
	.nav,
	.ptab,
	.nb {
		transition: none;
	}
}
</style>
