<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 闯关新样子（2026-11-21）：听力、阅读的一场考试（/quest/exam/listening）。先是开考前的一张卡（这一场是第几场、
规矩、用掉 1 次考试机会），点「开考」才用掉机会、放录音。边做边存：关了页面、刷新、断网回来接着做同一场，录音从断的
地方接着放。「退出」= 交卷。交完卷回到闯关页，由闯关页放结果、半枚徽章或晋级动画。答案不在这里给（卷子还会再用）。 -->
<template>
<div :class="$style.root">
	<MkPageHeader :canOmitTitle="false"/>
	<div ref="bodyEl" :class="[$style.body, { [$style.wide]: section === 'reading' && (phase === 'test' || phase === 'submitting') }]">
		<MkLoading v-if="phase === 'loading'" role="status"/>

		<div v-else-if="phase === 'missing'" :class="$style.notice" role="alert">
			<p>{{ problem }}</p>
			<MkButton rounded @click="toRoad"><i class="ti ti-route"></i> {{ ladderLabels.back }}</MkButton>
		</div>

		<!-- 阅读整套卷（2026-11-27）：开考前、考场、结果都在 ladder-full.vue 里 -->
		<XFull v-else-if="phase === 'full' && view" ref="fullEl" :view="view" :exams="exams" @legacy="useOld" @handed="onHanded"/>

		<!-- 开考前 -->
		<section v-else-if="(phase === 'intro' || phase === 'starting') && view" :class="$style.intro">
			<p :class="$style.eyebrow"><i :class="pageIcon" aria-hidden="true"></i> {{ ladderLabels.eyebrow(lineName, view.target ?? '') }}</p>
			<h1 :class="$style.title">{{ roundName }}</h1>
			<ul :class="$style.rules">
				<li>{{ ladderLabels.meta(DEFAULT_TOTAL, DEFAULT_PASS) }}</li>
				<template v-if="props.line === 'listening'">
					<li>{{ gateLabels.ruleOnce }}</li>
					<li>{{ gateLabels.ruleQuiet }}</li>
				</template>
				<li v-else>{{ gateLabels.ruleTimeUp }}</li>
				<li>{{ ladderLabels.ruleQuit }}</li>
				<li>{{ ladderLabels.ruleResume }}</li>
			</ul>
			<p v-if="view.phase === 'f-now' && !view.open" :class="$style.note">{{ ladderLabels.round2Note }}</p>
			<MkButton primary rounded large :disabled="phase === 'starting'" :class="$style.start" @click="begin">
				<i :class="phase === 'starting' ? 'ti ti-loader-2' : 'ti ti-player-play-filled'"></i>
				{{ view.open ? ladderLabels.resume : ladderLabels.start }}
			</MkButton>
			<p :class="$style.note">{{ view.open ? ladderLabels.resumeNote : ladderLabels.cost(exams.left, exams.max) }}</p>
			<p v-if="phase === 'starting' && slow && props.line === 'listening'" :class="$style.note" role="status">{{ gateLabels.preparingSlow }}</p>
			<p v-if="startError" :class="$style.warn" role="alert">{{ startError }}</p>
			<MkButton rounded :class="$style.backBtn" @click="toRoad"><i class="ti ti-route"></i> {{ ladderLabels.back }}</MkButton>
		</section>

		<!-- 卷子 -->
		<template v-else-if="(phase === 'test' || phase === 'submitting') && paper">
			<header :class="$style.paperHead">
				<div :class="$style.paperTitles">
					<h1 :class="$style.paperTitle">{{ ladderLabels.eyebrow(lineName, attempt?.band ?? '') }} · {{ roundName }}</h1>
					<span :class="$style.paperMeta">{{ ladderLabels.meta(paper.total, paper.pass) }}</span>
				</div>
				<MkButton rounded small :disabled="phase === 'submitting'" @click="handIn('quit')">
					<i class="ti ti-door-exit"></i> {{ ladderLabels.quit }}
				</MkButton>
			</header>

			<template v-if="section === 'listening'">
				<XAudio
					v-if="paper.audio"
					:state="recording.state.value"
					:position="recording.position.value"
					:total="recording.duration.value"
					:buffering="recording.buffering.value"
					:blocked="recording.blocked.value"
					:pauses="paper.audio.pauses"
					@resume="recording.resume()"
					@retry="recording.retry()"
				/>
				<XGroup v-for="(group, i) in paper.groups" :key="`${paper.attemptId}:l${i}`" v-model="answers" :group="group" :disabled="phase === 'submitting'"/>
				<div :class="$style.submitBar">
					<MkButton primary rounded large :wait="phase === 'submitting'" :disabled="phase === 'submitting'" @click="handIn('submit')">
						<i class="ti ti-send"></i> {{ gateLabels.submit }}
					</MkButton>
				</div>
			</template>

			<template v-else>
				<XTimer v-model:view="readView" :left="left ?? 0" :total="(paper.time ?? 0) * 60" :done="answered.done" :count="answered.count"/>
				<div :class="$style.reading">
					<div v-if="paper.passage" :class="[$style.pane, $style.passagePane, { [$style.offNarrow]: readView !== 'passage' }]">
						<XPassage :passage="paper.passage"/>
						<MkButton rounded :class="$style.onlyNarrow" @click="readView = 'questions'">
							<i class="ti ti-list-check"></i> {{ gateLabels.toQuestions }}
						</MkButton>
					</div>
					<div :class="[$style.pane, { [$style.offNarrow]: readView !== 'questions' }]">
						<XGroup v-for="(group, i) in paper.groups" :key="`${paper.attemptId}:r${i}`" v-model="answers" :group="group" :disabled="phase === 'submitting'"/>
						<div :class="$style.submitBar">
							<MkButton primary rounded large :wait="phase === 'submitting'" :disabled="phase === 'submitting'" @click="handIn('submit')">
								<i class="ti ti-send"></i> {{ gateLabels.submit }}
							</MkButton>
						</div>
					</div>
				</div>
			</template>
		</template>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, ref, shallowRef, useTemplateRef, watch } from 'vue';
import XAudio from './gate.audio.vue';
import XGroup from './gate.group.vue';
import XFull from './ladder-full.vue';
import XPassage from './gate.passage.vue';
import XTimer from './gate.timer.vue';
import { getScrollPosition, scrollInContainer } from '@@/js/scroll.js';
import MkButton from '@/components/MkButton.vue';
import { gateErrorCode } from '@/lojo/gates/api.js';
import { gateLabels } from '@/lojo/gates/labels.js';
import { answersPayload, blankCount, DEFAULT_PASS, DEFAULT_TOTAL, secondsLeft, unansweredCount } from '@/lojo/gates/player.js';
import type { GateAnswers, GateAttempt } from '@/lojo/gates/player.js';
import { answersFromPayload, LADDER_DONE_KEY, ladderLabels, ladderSave, ladderShow, ladderStart, ladderSubmit, readingDeadline } from '@/lojo/gates/ladder.js';
import type { LadderAttempt, LadderLineView, LadderSubmitted } from '@/lojo/gates/ladder.js';
import { useRecording } from '@/lojo/gates/recording.js';
import { stopWordAudio } from '@/lojo/gates/word-audio.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';

const props = defineProps<{ line: string }>();

type Phase = 'loading' | 'missing' | 'intro' | 'starting' | 'test' | 'submitting' | 'full';

const router = useRouter();
const bodyEl = useTemplateRef('bodyEl');
const fullEl = useTemplateRef('fullEl');
const phase = ref<Phase>('loading');
const problem = ref('');
const view = shallowRef<LadderLineView | null>(null);
const exams = ref({ left: 0, max: 5 });
const attempt = shallowRef<LadderAttempt | null>(null);
const paper = computed<GateAttempt | null>(() => attempt.value?.gate ?? null);
const answers = ref<GateAnswers>({});
const startError = ref<string | null>(null);
const slow = ref(false);
const recording = useRecording();

const lineName = computed(() => (props.line === 'reading' || props.line === 'listening' ? ladderLabels.line[props.line] : ''));
const pageIcon = computed(() => (props.line === 'reading' ? 'ti ti-book' : 'ti ti-headphones'));
// 第几场：开考前看服务器说现在在哪一步，开考后看这一场自己记的
const roundName = computed(() => {
	const a = attempt.value;
	if (a != null) return a.round === 2 ? ladderLabels.round2 : a.retry ? ladderLabels.retry : ladderLabels.round1;
	const p = view.value?.phase;
	return p === 'f-now' ? ladderLabels.round2 : p === 'k-retry' ? ladderLabels.retry : ladderLabels.round1;
});

const section = computed<'listening' | 'reading'>(() => (paper.value != null && paper.value.audio == null && paper.value.passage != null ? 'reading' : 'listening'));
const deadline = ref<number | null>(null);
const now = ref(Date.now());
const left = computed(() => (deadline.value != null ? secondsLeft(deadline.value, now.value) : null));
let ticker: number | null = null;
let timeUpHandedIn = false;
const readView = ref<'passage' | 'questions'>('passage');
const scrolledTo: Record<'passage' | 'questions', number> = { passage: 0, questions: 0 };
const answered = computed(() => {
	const payload = answersPayload(paper.value?.groups ?? [], answers.value);
	return { done: payload.length - blankCount(payload), count: payload.length };
});

function toTop() {
	bodyEl.value?.scrollIntoView({ block: 'start' });
}

function toRoad() {
	router.pushByPath('/quest');
}

function stopClock() {
	if (ticker != null) window.clearInterval(ticker);
	ticker = null;
	deadline.value = null;
}

function tick() {
	now.value = Date.now();
	if (left.value === 0 && phase.value === 'test' && !timeUpHandedIn) {
		timeUpHandedIn = true;
		void handIn('timeUp');
	}
}

/* ---------- 边做边存 ---------- */

let saveTimer: number | null = null;
let posTimer: number | null = null;
let lastPos = -1;

function stopSaving() {
	if (saveTimer != null) window.clearTimeout(saveTimer);
	if (posTimer != null) window.clearInterval(posTimer);
	saveTimer = null;
	posTimer = null;
}

function saveNow() {
	const a = attempt.value, p = paper.value;
	if (a == null || p == null || phase.value !== 'test') return;
	const pos = p.audio != null ? Math.floor(recording.position.value) : undefined;
	void ladderSave(a.attemptId, { answers: answersPayload(p.groups, answers.value), ...(pos != null ? { pos } : {}) }).catch(() => { /* 下一次再存 */ });
	if (pos != null) lastPos = pos;
}

watch(answers, () => {
	if (phase.value !== 'test') return;
	if (saveTimer != null) window.clearTimeout(saveTimer);
	saveTimer = window.setTimeout(saveNow, 1200);
}, { deep: true });

// 录音放到哪：每 5 秒存一次（关了页面回来从这里接着放）
function watchPosition() {
	if (posTimer != null) window.clearInterval(posTimer);
	posTimer = window.setInterval(() => {
		const a = attempt.value;
		if (a == null || phase.value !== 'test' || paper.value?.audio == null) return;
		const pos = Math.floor(recording.position.value);
		if (pos === lastPos) return;
		lastPos = pos;
		void ladderSave(a.attemptId, { pos }).catch(() => { /* 下一次再存 */ });
	}, 5000);
}

function onHide() {
	if (window.document.visibilityState === 'hidden') saveNow();
}

/* ---------- 开考、接着考 ---------- */

// 整套卷那边拿回来的是老的一档一档的卷子（整套卷导入前开考、还没交）：照老考法接着做
let forceOld = false;

function useOld() {
	forceOld = true;
	phase.value = 'intro';
}

// 整套卷交上了、服务器却按老考法判的：照老考法回闯关页放结果
function onHanded(marked: LadderSubmitted) {
	rememberDone(marked);
	handedIn = true;
	toRoad();
}

// 交过卷了（这一页留在网站的页面缓存里，回来时要重新问服务器）
let handedIn = false;

async function load() {
	handedIn = false;
	phase.value = 'loading';
	attempt.value = null;
	startError.value = null;
	stopClock();
	stopSaving();
	if (props.line !== 'listening' && props.line !== 'reading') {
		toRoad();
		return;
	}
	try {
		const show = await ladderShow();
		if (!show.on) {
			problem.value = ladderLabels.off;
			phase.value = 'missing';
			return;
		}
		exams.value = show.exams;
		const v = show.lines.find(l => l.line === props.line) ?? null;
		view.value = v;
		if (v == null) {
			problem.value = ladderLabels.notNow;
			phase.value = 'missing';
			return;
		}
		// 阅读有整套卷：整套卷自己管开考前、考场和结果
		if (props.line === 'reading' && v.full != null && !forceOld) {
			phase.value = 'full';
			return;
		}
		if (v.open == null) {
			const can = v.phase === 'k-now' || v.phase === 'k-retry' || v.phase === 'f-now';
			if (!can || !v.ready || show.exams.left <= 0) {
				problem.value = !can ? ladderLabels.notNow : !v.ready ? ladderLabels.notReady : ladderLabels.noExams;
				phase.value = 'missing';
				return;
			}
		}
		phase.value = 'intro';
	} catch {
		problem.value = ladderLabels.failed;
		phase.value = 'missing';
	}
}

function errorText(err: unknown): string {
	const code = gateErrorCode(err);
	if (code === 'LADDER_NOT_NOW') {
		const why = (err as { info?: { why?: string } } | null)?.info?.why;
		return why === 'exams' ? ladderLabels.noExams : ladderLabels.notNow;
	}
	if (code === 'LADDER_NOT_READY') return ladderLabels.notReady;
	if (code === 'LADDER_OFF') return ladderLabels.off;
	return ladderLabels.failed;
}

async function begin() {
	if (phase.value !== 'intro') return;
	// 在点的这一下里、await 之前：iOS 只让这一下里放过声音的元素后面接着放
	if (props.line === 'listening') recording.unlock();
	startError.value = null;
	slow.value = false;
	phase.value = 'starting';
	const slowTimer = window.setTimeout(() => { slow.value = true; }, 4000);
	try {
		const { attempt: a } = await ladderStart(props.line as 'listening' | 'reading');
		if (a.gate == null) {
			problem.value = ladderLabels.paperGone;
			phase.value = 'missing';
			return;
		}
		attempt.value = a;
		answers.value = answersFromPayload(a.gate.groups, a.progress.answers);
		lastPos = a.progress.pos ?? -1;
		stopWordAudio();
		phase.value = 'test';
		toTop();
		if (a.gate.audio != null) {
			stopClock();
			const at = a.progress.pos ?? 0;
			// 录音已经放完了：不再放
			if (!(at > 0 && at >= a.gate.audio.duration - 1)) recording.play(a.gate.audio.url, a.gate.audio.duration, at);
			watchPosition();
		} else {
			recording.stop();
			readView.value = 'passage';
			scrolledTo.passage = 0;
			scrolledTo.questions = 0;
			timeUpHandedIn = false;
			deadline.value = readingDeadline(a.gate.startedAt, a.gate.time);
			now.value = Date.now();
			ticker = window.setInterval(tick, 500);
			tick();
		}
	} catch (err) {
		recording.stop();
		startError.value = errorText(err);
		phase.value = 'intro';
	} finally {
		window.clearTimeout(slowTimer);
	}
}

/* ---------- 交卷（「交卷」「退出」、阅读时间到） ---------- */

async function handIn(how: 'submit' | 'quit' | 'timeUp') {
	const a = attempt.value, p = paper.value;
	if (a == null || p == null || phase.value !== 'test') return;
	if (how !== 'timeUp') {
		const blanks = unansweredCount(p.groups, answers.value);
		const playing = p.audio != null && ['loading', 'playing', 'interrupted'].includes(recording.state.value);
		let text: string | null = null;
		if (how === 'quit') text = blanks > 0 ? ladderLabels.confirmQuitBlanks(blanks) : ladderLabels.confirmQuit;
		else if (playing || blanks > 0) text = playing && blanks > 0 ? gateLabels.confirmBoth(blanks) : playing ? gateLabels.confirmPlaying : gateLabels.confirmBlanks(blanks);
		if (text != null) {
			const { canceled } = await os.confirm({ type: 'warning', text });
			if (canceled || phase.value !== 'test' || attempt.value !== a) return;
		}
	}
	phase.value = 'submitting';
	stopSaving();
	try {
		const marked = await ladderSubmit(a.attemptId, answersPayload(p.groups, answers.value));
		recording.stop();
		stopWordAudio();
		stopClock();
		if (how === 'timeUp') os.toast(gateLabels.timeUp);
		rememberDone(marked);
		handedIn = true;
		toRoad();
	} catch (err) {
		// 答案还在页面上；再交一次是安全的（服务器给第一次判的那一份）
		os.toast(gateErrorCode(err) === 'NO_SUCH_ATTEMPT' ? ladderLabels.paperGone : gateLabels.submitFailed);
		phase.value = 'test';
		if (p.audio != null) watchPosition();
	}
}

// 交完卷回闯关页：闯关页读这一条放结果
function rememberDone(marked: LadderSubmitted) {
	try {
		window.sessionStorage.setItem(LADDER_DONE_KEY, JSON.stringify({
			line: marked.line, band: marked.band, round: marked.round, retry: marked.retry,
			score: marked.score, total: marked.total, need: marked.gate?.pass ?? 8, passed: marked.passed, outcome: marked.outcome, at: Date.now(),
		}));
	} catch { /* 存不了就只回闯关页 */ }
}

watch(readView, (next, previous) => {
	if (bodyEl.value == null) return;
	scrolledTo[previous] = getScrollPosition(bodyEl.value);
	void nextTick(() => { if (bodyEl.value) scrollInContainer(bodyEl.value, { top: scrolledTo[next] }); });
});

watch(() => props.line, () => {
	recording.stop();
	forceOld = false;
	void load();
}, { immediate: true });

window.document.addEventListener('visibilitychange', onHide);

// 这一页留在网站的页面缓存里：回来时没在考（还没开考、交过卷、看完整套卷的结果），重新问一次服务器，
// 不停在上次的样子上；考到一半回来就接着考。第一次打开时 onActivated 也会来一次，那次 watch 已经问过了。
let firstShow = true;
onActivated(() => {
	if (firstShow) {
		firstShow = false;
		return;
	}
	const p = phase.value;
	const idle = p === 'missing' || p === 'intro'
		|| (p === 'full' && !(fullEl.value?.inExam() ?? false))
		|| (p === 'submitting' && handedIn);
	if (idle) void load();
});

// 离开这一页：先存一下，录音停在这里；回来点「继续播放」从同一个地方接着放。阅读的时间照样走。
onDeactivated(() => {
	saveNow();
	recording.suspend();
	stopWordAudio();
});
onBeforeUnmount(() => {
	saveNow();
	window.document.removeEventListener('visibilitychange', onHide);
	stopSaving();
	recording.dispose();
	stopWordAudio();
	stopClock();
});

definePage(() => ({ title: ladderLabels.pageTitle, icon: pageIcon.value }));
</script>

<style lang="scss" module>
.root {
	min-height: 100%;
	background: var(--MI_THEME-bg);
	color: var(--MI_THEME-fg);
}

.body {
	max-width: 720px;
	margin: 0 auto;
	padding: 16px 16px 64px;
	display: flex;
	flex-direction: column;
	gap: 14px;
	scroll-margin-top: 64px;
	container-type: inline-size;

	&.wide {
		max-width: 1240px;
	}
}

.reading {
	display: flex;
	flex-direction: column;
	gap: 14px;
}

.pane {
	display: flex;
	flex-direction: column;
	gap: 14px;
	min-width: 0;
}

.offNarrow {
	display: none;
}

@container (min-width: 760px) {
	.reading {
		display: grid;
		grid-template-columns: minmax(0, 11fr) minmax(0, 10fr);
		align-items: start;
	}

	.offNarrow {
		display: flex;
	}

	.passagePane {
		position: sticky;
		top: calc(var(--MI-stickyTop, 0px) + 64px);
		max-height: calc(100dvh - var(--MI-stickyTop, 0px) - 88px);
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.onlyNarrow {
		display: none;
	}
}

.onlyNarrow {
	align-self: center;
}

.notice {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
	padding: 32px 16px;
	text-align: center;

	p {
		margin: 0;
	}
}

.intro {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 10px;
	padding: 20px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
}

.eyebrow {
	margin: 0;
	font-size: 0.85em;
	font-weight: bold;
	color: var(--MI_THEME-accent);
}

.title {
	margin: 0;
	font-size: 1.6em;
}

.rules {
	margin: 0;
	padding-left: 1.2em;
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.start {
	margin-top: 8px;
}

.backBtn {
	margin-top: 4px;
}

.note {
	margin: 0;
	font-size: 0.85em;
	opacity: 0.8;
}

.warn {
	margin: 0;
	color: var(--MI_THEME-warn);
	font-weight: bold;
}

.paperHead {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
}

.paperTitles {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 4px 12px;
	min-width: 0;
}

.paperTitle {
	margin: 0;
	font-size: 1.3em;
}

.paperMeta {
	font-size: 0.85em;
	opacity: 0.75;
}

.submitBar {
	display: flex;
	justify-content: center;
	padding-top: 8px;
}
</style>
