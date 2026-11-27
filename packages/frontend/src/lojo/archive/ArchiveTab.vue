<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- Vibes 学习档案 B (founder 2026-11-21 00:54 PT「可以的，去做吧」): the 「档案」 tab in the chat with Momo, next to 任务.
What Momo has noted about the learner, each line with where it came from; swipe one away (or, with a mouse, the bin)
and Momo forgets it, with 5 seconds to undo. Design B with its three details: 汇报/tutor/作品/学习档案设计稿/ (Vibes
workspace). Momo writes the words (prototypes/mia-mastra/contracts/archive.md); the scores are the task page's. -->
<template>
<div ref="rootEl" :class="[$style.root, { [$style.wide]: wide }]" data-archive-tab>
	<div :class="$style.inner">
		<MkLoading v-if="loading && data == null"/>

		<div v-else-if="data == null" :class="$style.failed" data-archive-failed>
			<div>{{ W.failed }}</div>
			<button :class="$style.chipb" @click="load()">{{ W.retry }}</button>
		</div>

		<template v-else>
			<button :class="$style.srcs" data-archive-sources @click="openSources">
				<span :class="$style.stack"><span v-for="k in SOURCE_KINDS" :key="k" :class="[$style.sic, $style['c_' + SRC_LOOK[k].c]]"><i :class="SRC_LOOK[k].icon"></i></span></span>
				{{ W.srcRow(name) }}
				<span :class="$style.chev"><i class="ti ti-chevron-right"></i></span>
			</button>

			<div :class="$style.seg" role="tablist">
				<i :class="$style.th" :style="{ left: `calc(3px + (100% - 6px) / 4 * ${PANES.indexOf(pane)})` }"></i>
				<button v-for="p in PANES" :key="p" role="tab" :aria-selected="pane === p" :class="{ [$style.on]: pane === p }" :data-seg="p" @click="show(p)">{{ W.seg[p] }}</button>
			</div>

			<!-- 总览 -->
			<div v-show="pane === 'ov'" data-pane="ov">
				<div :class="[$style.work, { [$style.on]: work !== 'off' }]">
					<div>
						<div :class="$style.workin">
							<span :class="[$style.av, { [$style.still]: work === 'done' }]"><XMomoHead :size="26"/></span>
							<span v-if="work === 'running'" :class="$style.shim">{{ W.working(name) }}</span>
							<span v-else-if="work === 'done'" :class="$style.done"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>{{ W.workDone(data.tidy.added, data.tidy.changed) }}</span>
						</div>
					</div>
				</div>

				<div v-if="empty.ov" :class="$style.emp" data-archive-empty>
					<span :class="$style.eav"><XMomoHead :size="66"/></span>
					<b>{{ W.e0T }}</b>
					<p>{{ W.e0P }}</p>
					<button :class="[$style.chipb, $style.main]" @click="emit('talk', '')"><i class="ti ti-message-circle"></i>{{ W.e0B(name) }}</button>
				</div>

				<template v-else>
					<div v-if="days[0] || (wide && week)" :class="$style.ovtop">
						<div v-if="days[0]"><XDay :d="days[0]"/></div>
						<div v-if="wide && week"><XWeek :w="week"/></div>
					</div>

					<template v-if="!empty.sk">
						<div :class="$style.shd"><b>{{ W.subj }}</b><span :class="$style.cnt">{{ cards.length }}</span><button :class="$style.all" @click="show('sk', true)">{{ W.all }}<i class="ti ti-chevron-right"></i></button></div>
						<div :class="$style.grid">
							<button v-for="c in (wide ? cards : cards.slice(0, 4))" :key="c.skill" :class="$style.skc" :data-subject="c.skill" @click="openSubject(c)">
								<div :class="$style.nm"><span>{{ c.name }}</span><span v-if="c.focus" :class="[$style.tg, $style.weak]" style="margin: 0">{{ W.focus }}</span></div>
								<div v-if="c.now != null" :class="$style.sc">{{ c.now }}<small>{{ c.est ? W.est : '' }}{{ c.target != null ? W.target(c.target) : '' }}</small></div>
								<div v-else :class="[$style.sc, $style.none]">{{ c.score }}</div>
								<div :class="$style.bar" :style="{ '--c': c.color }">
									<i :style="{ width: (c.now != null ? pos49(c.now) : 0) + '%' }"></i>
									<u v-if="c.target != null" :style="{ left: pos49(c.target) + '%' }"></u>
								</div>
								<div :class="$style.stx">{{ c.status ?? c.next ?? '' }}</div>
							</button>
						</div>
					</template>

					<template v-if="total > 0">
						<div :class="$style.shd"><b>{{ W.me }}</b><span :class="$style.cnt">{{ W.cnt(total) }}</span><button :class="$style.all" @click="show('me', true)">{{ W.all }}<i class="ti ti-chevron-right"></i></button></div>
						<div :class="$style.rows">
							<div v-for="r in news" :key="r.item.id" :class="[$style.row, { [$style.dissolve]: dissolving === r.item.id, [$style.restored]: flashId === r.item.id }]" :data-row="r.item.id">
								<div :class="[$style.fg, { [$style.wash]: washOn }]" style="cursor: default">
									<div :class="$style.cs"><span v-if="r.item.isNew" :class="$style.nwdot"></span>{{ r.cs }}</div>
									<div :class="$style.t">{{ r.item.text }}<XTag :item="r.item"/></div>
									<XSrc :item="r.item" link/>
								</div>
							</div>
						</div>
					</template>

					<template v-if="!wide && week">
						<div :class="$style.shd"><b>{{ W.week }}</b><span :class="$style.cnt">{{ week.range }}</span></div>
						<XWeek :w="week"/>
					</template>
				</template>

				<XForgotLink/>
				<div :class="$style.lock"><i class="ti ti-lock"></i>{{ W.lock(name) }}</div>
			</div>

			<!-- 关于你 -->
			<div v-show="pane === 'me'" data-pane="me">
				<div v-if="empty.me" :class="[$style.emp, $style.sm]">
					<p>{{ W.e1(name) }}</p>
					<button :class="$style.chipb" @click="emit('talk', '')">{{ W.e0B(name) }}</button>
				</div>
				<template v-else>
					<div :class="$style.hint"><i class="ti ti-hand-finger"></i>{{ canHover ? W.hintDesk(name) : W.hint(name) }}</div>
					<div :class="$style.megrid">
						<div v-for="g in groups" :key="g.id" :data-group="g.id">
							<div :class="$style.grp"><span>{{ g.name }}</span></div>
							<div :class="$style.rows">
								<div
									v-for="(it, i) in g.items" :key="it.id"
									:class="[$style.row, {
										[$style.open]: openId === it.id, [$style.sw]: swipedId === it.id, [$style.drag]: dragId === it.id,
										[$style.dissolve]: dissolving === it.id, [$style.restored]: flashId === it.id,
										[$style.nudge]: nudge && g === groups[0] && i === 0,
									}]"
									:data-row="it.id"
								>
									<button :class="$style.act" tabindex="-1" @click="forget(it)"><i class="ti ti-trash"></i>{{ W.forget }}</button>
									<div
										:class="$style.fg" :style="{ transform: rowX(it.id) ? `translateX(${rowX(it.id)}px)` : '' }"
										@pointerdown="onDown($event, it.id)" @pointermove="onMove($event, it.id)" @pointerup="onUp" @pointercancel="onUp" @click="onTap($event, it.id)"
									>
										<button v-if="canHover" :class="$style.hov" :title="W.forget" :aria-label="W.forget" data-forget @click.stop="forget(it)"><i class="ti ti-trash"></i></button>
										<div :class="$style.t"><span v-if="it.isNew" :class="$style.nwdot"></span>{{ it.text }}<XTag :item="it"/></div>
										<XSrc :item="it"/>
										<div :class="$style.det">
											<div>
												<div v-if="srcOf(it)" :class="$style.quote">
													<template v-if="srcOf(it)!.quote != null"><b>{{ W.youSaidC }}</b>{{ quoted(srcOf(it)!.quote!) }}<br><span :class="$style.weakTx">{{ whenOf(it) }}{{ whenOf(it) ? ' · ' : '' }}{{ W.srcChat }}</span></template>
													<template v-else><b>{{ W.from }}</b>{{ srcOf(it)!.label }}<template v-if="srcOf(it)!.date"><br><span :class="$style.weakTx">{{ srcOf(it)!.date }}</span></template></template>
												</div>
												<div :class="$style.btns">
													<button v-if="srcOf(it)?.msgId" :class="$style.chipb" data-cite @click.stop="cite(it)"><i class="ti ti-message-circle"></i>{{ W.seeMsg }}</button>
													<button :class="$style.chipb" data-fix @click.stop="fix(it)">{{ W.fix }}</button>
													<button :class="[$style.chipb, $style.red]" data-forget @click.stop="forget(it)">{{ W.forget }}</button>
												</div>
											</div>
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>
				</template>

				<template v-if="logs.length > 0">
					<div :class="$style.grp"><span>{{ W.log }}</span><span>{{ W.last20 }}</span></div>
					<div :class="[$style.rows, $style.loglist]">
						<div v-for="(l, i) in logs" :key="logKey + '-' + i" :class="[$style.lrow, { [$style.fresh]: i === 0 && freshLog }]"><time>{{ l.date }}</time><div>{{ l.pre }}<b v-if="l.b">{{ l.b }}</b>{{ l.post }}</div></div>
					</div>
				</template>

				<XForgotLink/>
				<div :class="$style.lock"><i class="ti ti-lock"></i>{{ W.lock(name) }}</div>
			</div>

			<!-- 各科 -->
			<div v-show="pane === 'sk'" data-pane="sk">
				<div v-if="empty.sk" :class="[$style.emp, $style.sm]">
					<p>{{ W.e2 }}</p>
					<button :class="$style.chipb" @click="emit('tasks')">{{ W.goTasks }}</button>
				</div>
				<template v-else>
					<div :class="$style.skgrid">
						<button v-for="c in cards" :key="c.skill" :class="[$style.skl, { [$style.dim]: c.dim }]" :data-subject="c.skill" @click="openSubject(c)">
							<div :class="$style.h">
								<b>{{ c.name }}</b><span v-if="c.focus" :class="[$style.tg, $style.weak]">{{ W.focus }}</span>
								<span :class="$style.scr2"><template v-if="c.now != null"><strong>{{ c.now }}</strong>{{ c.est ? W.est : '' }}{{ c.target != null ? W.target(c.target) : '' }}</template><template v-else>{{ c.score }}</template></span>
							</div>
							<div v-if="c.status" :class="$style.ln"><span>{{ W.now }}</span>{{ c.status }}</div>
							<div v-if="c.next" :class="$style.ln"><span>{{ W.next }}</span>{{ c.next }}</div>
						</button>
					</div>
					<template v-if="data.topics.length > 0">
						<div :class="$style.grp"><span>{{ W.topics }}</span><span>{{ W.topicsR }}</span></div>
						<div :class="$style.skgrid">
							<div v-for="t in data.topics" :key="t.id" :class="[$style.card, $style.tpc]">
								<div :class="$style.h"><b>{{ t.title }}</b><small>{{ W.topicKind[t.kind] }}</small></div>
								<div v-if="t.view" :class="$style.ln"><span>{{ W.yourTake }}</span><div>{{ t.view }}</div></div>
								<div v-if="t.words.length > 0" :class="$style.ln"><span>{{ W.words }}</span><div><template v-for="(w, i) in t.words" :key="i">{{ i > 0 ? ' · ' : '' }}<i>{{ w }}</i></template></div></div>
								<div v-if="t.stuck" :class="$style.ln"><span>{{ W.stuckOn }}</span><div>{{ t.stuck }}</div></div>
							</div>
						</div>
					</template>
				</template>
				<div :class="$style.lock"><i class="ti ti-lock"></i>{{ W.lock(name) }}</div>
			</div>

			<!-- 每天 -->
			<div v-show="pane === 'dy'" data-pane="dy">
				<div v-if="empty.dy" :class="[$style.emp, $style.sm]"><p>{{ W.e3 }}</p></div>
				<template v-else>
					<template v-if="week">
						<div :class="$style.shd" style="margin-top: 2px"><b>{{ W.week }}</b><span :class="$style.cnt">{{ week.range }}</span></div>
						<XWeek :w="week"/>
					</template>
					<template v-if="days.length > 0">
						<div :class="$style.shd"><b>{{ W.daily }}</b><span :class="$style.cnt">{{ W.last14 }}</span></div>
						<div :class="$style.dygrid"><XDay v-for="d in days" :key="d.day" :d="d" :class="$style.dcard"/></div>
					</template>
				</template>
				<div :class="$style.lock"><i class="ti ti-lock"></i>{{ W.lock(name) }}</div>
			</div>
		</template>
	</div>

	<Transition :enterFromClass="$style.toastOff" :leaveToClass="$style.toastOff">
		<div v-if="toast" :key="toast.key" :class="$style.toast" role="status" data-archive-toast>
			<span :class="$style.ck"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
			<span :class="$style.tx">{{ toast.text }}<small>{{ W.toastSub }}</small></span>
			<button :class="$style.undo" data-archive-undo @click="toast.undo()">{{ W.undo }}</button>
			<i :class="$style.prog"></i>
		</div>
	</Transition>
</div>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { scrollToTop } from '@@/js/scroll.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isZhUi, vt } from '@/lojo/locales/index.js';
import { myTutorName } from '@/lojo/tutor/persona.js';
import XMomoHead from '@/lojo/tutor/MomoHead.vue';
import { appHref } from '@/lojo/plan/planView.js';
import { refreshMiniApps } from '@/lojo/miniapps/roster.js';
import { aboutGroups, afterForget, dayCards, forgottenRows, itemCount, localDay, logParts, newRows, paneEmpty, pos49, SRC_LOOK, srcView, subjectCards, weekView } from '@/lojo/archive/archiveView.js';
import type { ACard, AItem, AShow } from '@/lojo/archive/archiveView.js';
import { useCssModule } from 'vue';

const emit = defineEmits<{
	// 看原话: the message the line was noted from
	(ev: 'cite', c: { msgId: string; text: string }): void;
	// to the messages with a sentence in the box ('' for none)
	(ev: 'talk', text: string): void;
	(ev: 'tasks'): void;
}>();

const W = vt.archive;
// The class names for the small parts drawn in code below (XTag, XSrc, XDay, XWeek…). Not named $style: the build
// (lib/rollup-plugin-unwind-css-module-class-name.ts) writes the template's $style.x out as plain names and then drops
// the table, unless the template still looks one up by a computed name. The sources row's $style['c_' + …] does that,
// so this table is there in the built site too (same as GuideBook.vue). Keep a lookup like that in the template.
// (11-21: named $style here, the whole page came out unstyled on the test site.)
const css = useCssModule();
const name = computed(() => myTutorName.value);
const SOURCE_KINDS = ['say', 'plan', 'gate', 'app', 'word'] as const;
const PANES = ['ov', 'me', 'sk', 'dy'] as const;
type Pane = typeof PANES[number];
const OPEN = -88;
const TIDY_SEEN = 'vibesArchiveTidySeen';
// a mouse: the bin on hover; fingers: swipe, and a little nudge the first time 关于你 opens
const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

const rootEl = ref<HTMLElement | null>(null);
const data = ref<AShow | null>(null);
const loading = ref(true);
const now = ref(new Date());
const today = computed(() => localDay(now.value));
const pane = ref<Pane>('ov');

const groups = computed(() => (data.value ? aboutGroups(data.value, W, now.value) : []));
const total = computed(() => itemCount(groups.value));
const news = computed(() => newRows(groups.value, W));
const cards = computed(() => (data.value ? subjectCards(data.value, W) : []));
const week = computed(() => (data.value ? weekView(data.value.week, today.value, W, name.value) : null));
const days = computed(() => (data.value ? dayCards(data.value.days, today.value, W) : []));
const logs = computed(() => (data.value ? data.value.log.map(e => logParts(e, W, name.value)) : []));
const forgot = computed(() => (data.value ? forgottenRows(data.value.forgotten, W, now.value) : []));
const empty = computed(() => (data.value ? paneEmpty(data.value) : { ov: true, me: true, sk: true, dy: true }));

/* ---------- loading ---------- */

type ShowRes = { available: boolean; ok?: boolean } & Partial<AShow>;

// quiet: a poll while Momo tidies up; a failed poll keeps the page as it is
async function load(quiet = false) {
	if (!quiet) loading.value = true;
	try {
		const r = await misskeyApi('lojo/tutor/archive/show', {}) as unknown as ShowRes;
		if (r.available && r.ok) {
			data.value = r as AShow;
			now.value = new Date();
			afterLoad();
		} else if (!quiet) data.value = null;
	} catch {
		if (!quiet) data.value = null;
	} finally {
		loading.value = false;
	}
}

// 「Momo 在整理今天的记录…」 while the nightly tidy-up runs (checked again every 20 s, at most 10 times); once, after a
// tidy-up this device hasn't shown, 「整理好了：新记 3 条」 and the new lines glow.
const work = ref<'off' | 'running' | 'done'>('off');
const washOn = ref(false);
let polls = 0;
let timers: number[] = [];
const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };

function afterLoad() {
	const t = data.value!.tidy;
	if (t.state === 'running') {
		work.value = 'running';
		if (polls++ < 10) later(() => { void load(true); }, 20_000);
		return;
	}
	if (t.state === 'done' && t.at != null && t.at !== localStorage.getItem(TIDY_SEEN) && t.added + t.changed > 0) {
		work.value = 'done';
		later(() => { washOn.value = true; }, 200);
		later(() => { washOn.value = false; }, 2200);
		later(() => { work.value = 'off'; }, 3200);
	} else {
		work.value = 'off';
	}
	if (t.at != null) localStorage.setItem(TIDY_SEEN, t.at);
}

/* ---------- panes ---------- */

const nudge = ref(false);
let nudged = false;

function show(p: Pane, toTop = false) {
	pane.value = p;
	openId.value = null;
	swipedId.value = null;
	if (toTop && rootEl.value) scrollToTop(rootEl.value, { behavior: 'smooth' });
	if (p === 'me' && !nudged && !canHover && total.value > 0) {
		nudged = true;
		later(() => { nudge.value = true; }, 200);
		later(() => { nudge.value = false; }, 1800);
	}
}

// the computer's wider column: today and the week side by side, three subjects a row, 关于你 in two columns
const wide = ref(false);
let ro: ResizeObserver | null = null;

/* ---------- a line ---------- */

const srcOf = (it: AItem) => srcView(it.src, W);
const quoted = (t: string) => (isZhUi ? `「${t}」` : `“${t}”`);
const whenOf = (it: AItem) => {
	const s = srcOf(it);
	return s == null ? '' : [s.date, s.time].filter(x => x != null).join(' ');
};

function cite(it: AItem) {
	const s = srcOf(it);
	if (s?.msgId) emit('cite', { msgId: s.msgId, text: it.text });
}

function fix(it: AItem) {
	emit('talk', W.editTxt(it.text));
}

// swiping: past half of the 88 px the row stays open on 「忘掉」
const openId = ref<string | null>(null);
const swipedId = ref<string | null>(null);
const dragId = ref<string | null>(null);
const dragX = ref(0);
let down: { id: string; x: number; y: number; from: number } | null = null;
let dragging = false;
let justDragged = false;

const rowX = (id: string) => (dragId.value === id ? dragX.value : swipedId.value === id ? OPEN : 0);

function onDown(e: PointerEvent, id: string) {
	if ((e.target as HTMLElement).closest('button, a')) return;
	down = { id, x: e.clientX, y: e.clientY, from: swipedId.value === id ? OPEN : 0 };
	dragging = false;
}

function onMove(e: PointerEvent, id: string) {
	if (down == null || down.id !== id) return;
	const mx = e.clientX - down.x, my = e.clientY - down.y;
	if (!dragging && Math.abs(mx) > 6 && Math.abs(mx) > Math.abs(my)) {
		dragging = true;
		dragId.value = id;
		dragX.value = down.from;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		if (swipedId.value !== id) swipedId.value = null;
	}
	if (dragging) dragX.value = Math.max(-120, Math.min(0, down.from + mx));
}

function onUp() {
	if (down == null) return;
	down = null;
	if (!dragging) return;
	dragging = false;
	swipedId.value = dragX.value < OPEN / 2 ? dragId.value : null;
	dragId.value = null;
	justDragged = true;
	window.setTimeout(() => { justDragged = false; }, 50);
}

function onTap(e: MouseEvent, id: string) {
	if (justDragged || (e.target as HTMLElement).closest('button, a')) return;
	if (swipedId.value != null) { swipedId.value = null; return; }
	openId.value = openId.value === id ? null : id;
}

/* ---------- 忘掉 and 撤销 ---------- */

const dissolving = ref<string | null>(null);
const flashId = ref<string | null>(null);
const freshLog = ref(false);
const logKey = ref(0);
const popN = ref(0);
let busy = false;

type DelRes = { ok: boolean; undo?: string; reason?: string };
const toast = ref<{ key: number; text: string; undo: () => void } | null>(null);
let toastTimer: number | null = null;

function hideToast() {
	if (toastTimer != null) window.clearTimeout(toastTimer);
	toastTimer = null;
	toast.value = null;
}

const sleep = (ms: number) => new Promise<void>(res => window.setTimeout(res, ms));

// The row folds away like the design: height to nothing, then it leaves the page.
async function collapse(id: string, ms: number) {
	const els = [...(rootEl.value?.querySelectorAll<HTMLElement>(`[data-row="${CSS.escape(id)}"]`) ?? [])];
	for (const el of els) {
		const hgt = el.getBoundingClientRect().height;
		Object.assign(el.style, { height: `${hgt}px`, overflow: 'hidden' });
		void el.offsetHeight;
		el.style.transition = `height ${ms}ms cubic-bezier(.2,.8,.2,1), opacity ${ms * 0.7}ms, border-color ${ms}ms`;
		Object.assign(el.style, { height: '0px', opacity: '0', borderTopColor: 'transparent' });
	}
	await sleep(ms);
}

function flash(id: string) {
	flashId.value = id;
	later(() => { if (flashId.value === id) flashId.value = null; }, 1700);
}

async function forget(it: AItem) {
	if (data.value == null || busy) return;
	const before = data.value;
	const at = new Date();
	const res = afterForget(before, it.id, at);
	if (res == null) return;
	busy = true;
	hideToast();
	// sent right away; the animation runs meanwhile
	const call: Promise<DelRes> = misskeyApi('lojo/tutor/archive/delete', { itemId: it.id }).then(r => r as DelRes, () => ({ ok: false }));
	dissolving.value = it.id;
	await sleep(280);
	await collapse(it.id, 300);
	openId.value = null;
	swipedId.value = null;
	data.value = res.next;
	now.value = at;
	dissolving.value = null;
	logKey.value++;
	freshLog.value = true;
	popN.value++;
	busy = false;

	const key = at.getTime();
	toast.value = {
		key,
		text: W.toastF(name.value, it.text),
		undo: () => { void undo(it, before, call); },
	};
	toastTimer = window.setTimeout(hideToast, 5000);

	const r = await call;
	if (!r.ok) {
		if (toast.value?.key === key) hideToast();
		os.toast(W.forgetFailed);
		await load(true);
	}
}

async function undo(it: AItem, before: AShow, call: Promise<DelRes>) {
	hideToast();
	const r = await call;
	if (!r.ok || r.undo == null) return; // the forgetting itself failed; said there
	const back = await misskeyApi('lojo/tutor/archive/restore', { undo: r.undo }).then(x => x as { ok: boolean; reason?: string }, () => ({ ok: false, reason: undefined }));
	if (back.ok) {
		data.value = before;
		now.value = new Date();
		logKey.value++;
		freshLog.value = false;
		await nextTick();
		flash(it.id);
	} else {
		os.toast(back.reason === 'taken' ? W.undoTaken : W.undoFailed);
	}
}

/* ---------- sheets ---------- */

const XSheet = defineAsyncComponent(() => import('@/lojo/archive/ArchiveSheet.vue'));

type SheetProps = { kind: 'sources' | 'forgotten' | 'subject'; forgotten?: { label: string; sub: string }[]; card?: ACard };

function openSheet(props: SheetProps) {
	const { dispose } = os.popup(XSheet, { ...props, name: name.value }, {
		closed: () => dispose(),
		practice: () => emit('tasks'),
	});
}

const openSources = () => openSheet({ kind: 'sources' });
const openForgotten = () => openSheet({ kind: 'forgotten', forgotten: forgot.value });
const openSubject = (c: ACard) => openSheet({ kind: 'subject', card: c });

/* ---------- small parts ---------- */

// 「估」 or 「Momo 看出来的」 after a line
const XTag = defineComponent({
	props: { item: { type: Object as () => AItem, required: true } },
	setup: p => () => (p.item.tag === 'est'
		? h('span', { class: css.tg }, W.tagEst)
		: p.item.tag === 'noticed' ? h('span', { class: [css.tg, css.saw] }, W.tagNoticed(name.value)) : null),
});

// where a line came from: 「你说「…」 · 11-20」 or 「闯关 · 词汇线 5.2 · 11-18」; link: 「看原话 ›」 on the overview
const XSrc = defineComponent({
	props: { item: { type: Object as () => AItem, required: true }, link: { type: Boolean, default: false } },
	setup: p => () => {
		const s = srcView(p.item.src, W);
		if (s == null || (s.quote == null && s.label == null)) return null;
		return h('div', { class: css.srcm }, [
			h('i', { class: s.icon }),
			h('span', { class: css.t1 }, s.quote != null ? [W.said, quoted(s.quote)] : [s.label]),
			s.date != null ? h('span', { style: 'flex: none' }, `· ${s.date}`) : null,
			p.link && s.msgId != null ? h('a', { onClick: (e: Event) => { e.stopPropagation(); cite(p.item); } }, W.seeQ) : null,
		]);
	},
});

// 「让 Momo 忘掉的 2 条 ›」, when there is any
const XForgotLink = defineComponent({
	setup: () => () => (forgot.value.length === 0 ? null : h('button', { class: css.forgotlink, onClick: openForgotten, 'data-archive-forgotten': '' }, [
		`${W.forgotLink(name.value)} `,
		h('span', { class: css.n, key: popN.value }, String(forgot.value.length)),
		W.forgotUnit,
		h('i', { class: 'ti ti-chevron-right' }),
	])),
});

type DayCard = ReturnType<typeof dayCards>[number];

// one day's card: what was done, and the next thing with its button
const XDay = defineComponent({
	props: { d: { type: Object as () => DayCard, required: true } },
	setup: p => () => {
		const d = p.d;
		const go = d.next?.go;
		return h('div', { class: [css.card, css.daily], 'data-day': d.day }, [
			h('div', { class: css.meta }, [h('i', { class: 'ti ti-calendar' }), d.meta, d.min != null ? h('span', { class: css.mins }, d.min) : null]),
			d.text != null ? h('div', { class: css.sum }, d.text) : null,
			d.rest != null && d.text == null ? h('div', { class: [css.sum, css.restTx] }, d.rest) : null,
			d.did.length > 0 ? [h('div', { class: css.lbl }, W.did), h('ul', { class: css.dl }, d.did.map(x => h('li', x)))] : null,
			d.next != null ? [
				h('div', { class: css.lbl }, d.nextLbl),
				h('div', { class: css.nxrow }, [
					h('ul', { class: [css.dl, css.nx] }, [h('li', d.next.title)]),
					go?.app != null
						? h('a', { class: [css.chipb, css.main], href: appHref(go.app, null) }, go.label)
						: h('button', { class: [css.chipb, css.main], onClick: () => emit('tasks') }, go?.label),
				]),
			] : null,
		]);
	},
});

type WeekCard = NonNullable<ReturnType<typeof weekView>>;

// the week: hours and tasks, the subjects, a bar a day, and Momo's three lines
const XWeek = defineComponent({
	props: { w: { type: Object as () => WeekCard, required: true } },
	setup: p => () => {
		const w = p.w;
		return h('div', { class: [css.card, css.week], 'data-week': '' }, [
			h('div', { class: css.wtop }, [h('b', w.head), h('span', w.mix.map((m, i) => [i > 0 ? (wide.value ? ' · ' : h('br')) : null, m]))]),
			h('div', { class: css.wbars }, w.bars.map((b, i) => h('div', { class: { [css.td]: b.today, [css.z]: b.zero } }, [
				h('i', { style: { height: `${b.h}px`, animationDelay: `${120 + i * 50}ms` } }),
				h('small', b.label),
			]))),
			w.stats.length > 0 ? h('dl', { class: css.wstat }, w.stats.flatMap(s => [
				h('dt', s.k),
				h('dd', [s.pre, s.b ? h('b', s.b) : null, s.tag ? h('span', { class: [css.tg, css.saw] }, s.tag) : null]),
			])) : null,
		]);
	},
});

onMounted(async () => {
	nextTick(() => { if (rootEl.value) scrollToTop(rootEl.value, { behavior: 'instant' }); });
	if (rootEl.value) {
		ro = new ResizeObserver(es => { wide.value = (es[0]?.contentRect.width ?? 0) >= 560; });
		ro.observe(rootEl.value);
	}
	// the day cards' buttons open where the 小程序 roster says
	void refreshMiniApps();
	await load();
});

onBeforeUnmount(() => {
	ro?.disconnect();
	for (const t of timers) window.clearTimeout(t);
	timers = [];
	hideToast();
});
</script>

<style lang="scss" module>
.root {
	// the task tab's colours (PlanTab.vue), following the live theme, plus the design's light tints
	--bg: var(--MI_THEME-bg, #F6F1E7);
	--panel: var(--MI_THEME-panel, #FFFDF8);
	--fg: var(--MI_THEME-fg, #4A4E63);
	--ink: var(--MI_THEME-brandInk, var(--MI_THEME-fgHighlighted, #14204F));
	--line: var(--MI_THEME-divider, #E9E1D2);
	--weak: color-mix(in srgb, var(--fg) 64%, transparent);
	--cta: var(--MI_THEME-cta, #E8603F);
	--btn: var(--MI_THEME-buttonBg, #EFE8DA);
	--btnH: var(--MI_THEME-buttonHoverBg, #E6DDCB);
	--ok: #2F7D5B;
	--okBg: color-mix(in srgb, #2F7D5B 14%, var(--panel));
	--goldBg: color-mix(in srgb, #F2C14E 24%, var(--panel));
	--gold: color-mix(in srgb, #B8871B 76%, var(--fg));
	--l2: #2340A3;
	--blueBg: color-mix(in srgb, var(--l2) 9%, var(--panel));
	--ctaBg: color-mix(in srgb, var(--cta) 11%, var(--panel));
	--dotc: color-mix(in srgb, var(--fg) 13%, transparent);
	--serif: "Songti SC", "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", STSong, serif;
	--sans: -apple-system, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
	--shadow: 0 1px 2px rgba(20, 32, 79, .06), 0 10px 28px -10px rgba(20, 32, 79, .25);
	--spring: cubic-bezier(.16, 1, .3, 1);

	min-height: 100%;
	background-color: var(--bg);
	background-image: radial-gradient(circle, var(--dotc) 1.6px, transparent 1.9px);
	background-size: 40px 40px;
	font-family: var(--sans);
	color: var(--fg);
	-webkit-tap-highlight-color: transparent;

	:where(button) { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }
	:where(button:disabled) { cursor: default; }
}

// at night the blue takes the theme's lighter blue (as the task tab), so it can be seen on the dark paper
:global(html[data-color-scheme=dark]) .root { --l2: #6F8BF2; }

.inner {
	max-width: 700px;
	margin: 0 auto;
	padding: 16px 16px calc(32px + env(safe-area-inset-bottom));
	box-sizing: border-box;
}
.wide .inner { padding: 20px 24px 48px; }

.failed { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 72px 0; font-size: 15px; color: var(--ink); }

.card { background: var(--panel); border-radius: 16px; box-shadow: var(--shadow); }

/* the sources row and the four panes' switch */
.srcs {
	display: flex !important; align-items: center; gap: 10px; width: 100%; margin: 0 0 14px; padding: 7px 12px 7px 14px !important; border-radius: 14px;
	background: var(--panel) !important; box-shadow: 0 1px 2px rgba(20, 32, 79, .06), inset 0 0 0 1px var(--line); font-size: 13px; color: var(--fg); text-align: left;
}
.stack { display: flex; }
.sic { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; flex: none; font-size: 14px; }
.srcs .sic { margin-left: -7px; box-shadow: 0 0 0 2px var(--panel); transition: transform .18s var(--spring); }
.srcs .sic:first-child { margin-left: 0; }
@media (hover: hover) {
	.srcs:hover .sic { transform: translateY(-2px); }
	.srcs:hover .sic:nth-child(2) { transition-delay: .03s; }
	.srcs:hover .sic:nth-child(3) { transition-delay: .06s; }
	.srcs:hover .sic:nth-child(4) { transition-delay: .09s; }
	.srcs:hover .sic:nth-child(5) { transition-delay: .12s; }
}
.chev { margin-left: auto; color: var(--weak); display: flex; }
.c_l2 { background: var(--blueBg); color: var(--l2); }
.c_cta { background: var(--ctaBg); color: var(--cta); }
.c_gold { background: var(--goldBg); color: var(--gold); }
.c_ok { background: var(--okBg); color: var(--ok); }
.c_ink { background: color-mix(in srgb, var(--ink) 9%, var(--panel)); color: var(--ink); }

.seg { position: relative; display: flex; background: var(--btn); border-radius: 12px; padding: 3px; margin-bottom: 14px; }
.seg button { position: relative; z-index: 1; flex: 1; height: 32px; border-radius: 10px; font-size: 13px; color: var(--fg); transition: color .2s; }
.seg button.on { color: var(--cta); font-weight: 700; }
.th {
	position: absolute; top: 3px; bottom: 3px; width: calc((100% - 6px) / 4); border-radius: 10px; background: var(--panel);
	box-shadow: inset 0 0 0 1.5px var(--cta), 0 1px 2px rgba(20, 32, 79, .08); transition: left .3s var(--spring);
}

/* headings */
.shd { display: flex; align-items: center; gap: 8px; margin: 24px 2px 10px; }
.shd b { font-family: var(--serif); font-size: 18px; color: var(--ink); }
.cnt { font-size: 12.5px; color: var(--weak); }
.all { margin-left: auto; display: flex; align-items: center; gap: 2px; font-size: 13px; color: var(--weak); &:hover { color: var(--ink); } }
.hint { display: flex; align-items: center; gap: 6px; margin: -4px 2px 12px; font-size: 12.5px; color: var(--weak); }
.grp { margin: 18px 4px 7px; font-size: 13px; color: var(--weak); display: flex; justify-content: space-between; }
.lock { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 22px; font-size: 12px; color: var(--weak); }
.forgotlink { display: flex !important; align-items: center; justify-content: center; gap: 4px; margin: 14px auto 0; font-size: 13px; color: var(--weak); &:hover { color: var(--ink); } }
.n {
	display: inline-block; min-width: 18px; height: 18px; line-height: 18px; border-radius: 9px; background: var(--btn); color: var(--ink);
	font-size: 11.5px; font-weight: 700; text-align: center; padding: 0 5px; box-sizing: border-box; animation: pop .5s var(--spring);
}
@keyframes pop { 0% { transform: scale(1); } 35% { transform: scale(1.45); background: var(--cta); color: #fff; } 100% { transform: scale(1); } }

/* tags, source lines, buttons */
.tg { display: inline-block; font-size: 11px; font-weight: 600; line-height: 17px; padding: 0 6px; border-radius: 6px; background: var(--goldBg); color: var(--gold); margin-left: 6px; vertical-align: 1px; white-space: nowrap; }
.tg.saw { background: var(--blueBg); color: var(--l2); }
.tg.weak { background: var(--ctaBg); color: var(--cta); }
.srcm {
	display: flex; align-items: center; gap: 5px; margin-top: 4px; font-size: 12.5px; color: var(--weak); line-height: 1.45; min-width: 0;
	> i { font-size: 13px; flex: none; }
	a { color: var(--l2); font-weight: 600; cursor: pointer; margin-left: auto; padding-left: 6px; flex: none; }
}
.t1 { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nwdot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--cta); margin-right: 7px; vertical-align: 2px; }
.chipb {
	display: inline-flex !important; align-items: center; gap: 4px; height: 30px; padding: 0 12px !important; border-radius: 15px; box-sizing: border-box;
	background: var(--btn) !important; color: var(--ink) !important; font-size: 13px; white-space: nowrap; text-decoration: none !important;
	transition: background .15s, transform .12s;
	&:hover { background: var(--btnH) !important; }
	&:active { transform: scale(.96); }
}
.chipb.main { background: var(--cta) !important; color: #fff !important; }
.chipb.red { background: var(--ctaBg) !important; color: var(--cta) !important; }

/* 总览 */
.work { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .4s var(--spring), margin .4s var(--spring); margin-bottom: 0; }
.work.on { grid-template-rows: 1fr; margin-bottom: 12px; }
.work > div { overflow: hidden; }
.workin { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; background: var(--panel); box-shadow: inset 0 0 0 1px var(--line); font-size: 13.5px; }
.av { width: 30px; height: 30px; border-radius: 50%; background: #F3E6CF; display: grid; place-items: center; flex: none; animation: float 3s ease-in-out infinite; }
.av.still { animation: none; }
@keyframes float { 50% { transform: translateY(-3px); } }
.shim { background: linear-gradient(90deg, #8E909C 0%, var(--ink) 45%, #8E909C 90%); background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: shim 1.8s linear infinite; }
@keyframes shim { from { background-position: 120% 0; } to { background-position: -120% 0; } }
.done {
	display: flex; align-items: center; gap: 6px; color: var(--ok); font-weight: 600;
	svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
	path { stroke-dasharray: 24; stroke-dashoffset: 24; animation: draw .45s ease-out forwards; }
}
@keyframes draw { to { stroke-dashoffset: 0; } }
.wash { animation: wash 1.8s ease-out; }
@keyframes wash { 0%, 25% { background-color: var(--goldBg); } 100% { background-color: var(--panel); } }

.ovtop { display: flex; flex-direction: column; gap: 12px; }
.wide .ovtop { display: grid; grid-template-columns: 1fr 1fr; }
.wide .ovtop > div { display: flex; flex-direction: column; }
.wide .ovtop > div > * { flex: 1; }
.wide .ovtop .wtop { flex-direction: column; align-items: flex-start; gap: 3px; }
.wide .ovtop .wtop span { text-align: left; }

.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.wide .grid { grid-template-columns: repeat(3, 1fr); }
.skc {
	position: relative; display: block; padding: 12px 12px 13px !important; border-radius: 16px; background: var(--panel) !important; box-shadow: var(--shadow); text-align: left;
	transition: transform .18s var(--spring), box-shadow .18s;
	&:active { transform: scale(.98); }
}
@media (hover: hover) { .skc:hover { transform: translateY(-1px); } }
.nm { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: var(--fg); }
.sc { margin-top: 4px; font-family: var(--serif); font-size: 27px; font-weight: 700; color: var(--ink); line-height: 1.1; }
.sc small { font-family: var(--sans); font-size: 12px; font-weight: 400; color: var(--weak); margin-left: 4px; }
.sc.none { font-family: var(--sans); font-size: 15px; font-weight: 400; color: var(--weak); line-height: 30px; }
.bar {
	position: relative; height: 5px; border-radius: 3px; background: var(--btn); margin: 10px 0 8px;
	i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; background: var(--c); animation: growW .8s var(--spring) .12s both; }
	u { position: absolute; top: -3px; width: 2px; height: 11px; margin-left: -1px; border-radius: 1px; background: var(--ink); opacity: .45; }
}
@keyframes growW { from { width: 0; } }
.stx { font-size: 12.5px; line-height: 1.5; color: var(--fg); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 1.5em; }

/* rows: 关于你 */
.megrid > div { break-inside: avoid; padding-top: 1px; }
.wide .megrid { column-count: 2; column-gap: 14px; }
.rows { background: var(--panel); border-radius: 16px; box-shadow: var(--shadow); overflow: hidden; }
.row { position: relative; overflow: hidden; background: var(--panel); }
.row + .row { border-top: 1px solid var(--line); }
.act {
	position: absolute !important; inset: 0; padding-left: calc(100% - 88px) !important; background: var(--cta) !important; display: flex !important; flex-direction: column;
	align-items: center; justify-content: center; gap: 3px; color: #fff !important; font-size: 13px; font-weight: 700;
	> i { font-size: 19px; }
}
.row:not(.drag):not(.sw) .act { visibility: hidden; transition: visibility 0s .32s; }
.fg {
	position: relative; z-index: 1; background: var(--panel); padding: 12px 14px; touch-action: pan-y;
	transition: transform .32s var(--spring), background-color .15s; cursor: pointer; user-select: none; -webkit-user-select: none;
}
.row.drag .fg { transition: none; }
.t { font-size: 15px; color: var(--ink); line-height: 1.45; overflow-wrap: anywhere; }
.cs { font-size: 12px; color: var(--weak); margin-bottom: 2px; }
.det { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .32s var(--spring); }
.row.open .det { grid-template-rows: 1fr; }
.det > div { overflow: hidden; }
.quote { margin-top: 10px; padding: 8px 11px; border-radius: 10px; background: var(--bg); font-size: 13px; line-height: 1.55; color: var(--fg); overflow-wrap: anywhere; }
.quote b { color: var(--ink); font-weight: 600; }
.weakTx { color: var(--weak); }
.btns { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; padding-bottom: 2px; }
.row.nudge .fg { animation: nudge 1.1s var(--spring) .1s; }
@keyframes nudge { 0% { transform: none; } 30% { transform: translateX(-62px); } 62% { transform: translateX(-62px); } 100% { transform: none; } }
.row.nudge .act { visibility: visible; }
.row.dissolve .fg > * { animation: dissolve .3s ease-in forwards; }
@keyframes dissolve { to { opacity: 0; filter: blur(4px); transform: translateX(-18px) scale(.97); } }
.restored .fg { animation: restored 1.6s ease-out; }
@keyframes restored { 0%, 30% { background-color: var(--okBg); } 100% { background-color: var(--panel); } }
.hov { display: none !important; }
@media (hover: hover) and (pointer: fine) {
	.hov {
		display: grid !important; place-items: center; position: absolute !important; right: 8px; top: 8px; width: 30px; height: 30px; border-radius: 9px;
		color: var(--weak) !important; opacity: 0; transition: opacity .15s, background .15s, color .15s; font-size: 16px;
	}
	.fg:hover .hov, .hov:focus-visible { opacity: 1; }
	.hov:hover { background: var(--ctaBg) !important; color: var(--cta) !important; }
	.fg:hover { background: color-mix(in srgb, var(--panel) 70%, var(--bg)); }
	.megrid .t { padding-right: 30px; }
}

/* 改动记录 */
.loglist { padding: 4px 14px; }
.lrow {
	display: flex; gap: 10px; padding: 8px 0; border-top: 1px solid var(--line); font-size: 13px; line-height: 1.5; color: var(--fg);
	&:first-child { border-top: 0; }
	time { flex: none; width: 3.4em; color: var(--weak); font-variant-numeric: tabular-nums; font-size: 12px; line-height: 19.5px; }
	b { color: var(--ink); font-weight: 600; }
}
.lrow.fresh { animation: slidein .5s var(--spring); }
@keyframes slidein { from { opacity: 0; transform: translateY(-8px); } }

/* 各科 */
.skgrid { display: flex; flex-direction: column; }
.wide .skgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
.skl {
	display: block !important; width: 100%; padding: 14px 16px !important; text-align: left; border-radius: 16px; background: var(--panel) !important;
	box-shadow: var(--shadow); margin-bottom: 10px; transition: transform .18s var(--spring);
	&:active { transform: scale(.985); }
}
@media (hover: hover) { .skl:hover { transform: translateY(-1px); } }
.wide .skgrid .skl, .wide .skgrid .tpc { margin: 0; }
.h { display: flex; align-items: center; gap: 8px; }
.skl .h b { font-family: var(--serif); font-size: 18px; color: var(--ink); }
.scr2 { margin-left: auto; font-size: 13px; color: var(--weak); }
.scr2 strong { font-family: var(--serif); font-size: 19px; color: var(--ink); margin-right: 3px; }
.ln { display: flex; gap: 10px; margin-top: 7px; font-size: 13.5px; line-height: 1.5; color: var(--fg); }
.ln > span { flex: none; width: 3em; color: var(--weak); }
.skl.dim { opacity: .72; }
.tpc { padding: 14px 16px; margin-bottom: 10px; }
.tpc .h { align-items: baseline; justify-content: space-between; }
.tpc .h b { font-size: 15px; color: var(--ink); }
.tpc .h small { font-size: 12px; color: var(--weak); flex: none; }
.tpc .ln > span { width: 4.2em; }
:global(html:not([lang^=zh])) .tpc .ln > span { width: 4.8em; }
.tpc i { font-style: normal; font-family: Georgia, serif; color: var(--ink); }

/* 这周 and 每天 */
.week { padding: 16px; }
.wtop { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.wtop b { font-family: var(--serif); font-size: 17px; color: var(--ink); }
.wtop span { font-size: 12px; color: var(--weak); text-align: right; }
.wbars { display: flex; align-items: flex-end; gap: 8px; height: 74px; margin: 14px 0 4px; }
.wbars > div { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px; height: 100%; justify-content: flex-end; }
.wbars i { display: block; width: 100%; max-width: 26px; border-radius: 6px 6px 3px 3px; background: color-mix(in srgb, var(--ok) 34%, var(--panel)); animation: growH .7s var(--spring) both; }
@keyframes growH { from { height: 0; } }
.wbars .td i { background: var(--ok); }
.wbars .z i { height: 4px !important; background: var(--line); }
.wbars small { font-size: 11px; color: var(--weak); }
.wbars .td small { color: var(--ink); font-weight: 700; }
.wstat { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 12px 0 0; font-size: 13.5px; line-height: 1.5; }
.wstat dt { color: var(--weak); }
.wstat dd { margin: 0; color: var(--ink); }
.wstat dd b { color: var(--ok); }

.daily { padding: 16px; }
.meta { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--weak); }
.mins { margin-left: auto; font-weight: 600; color: var(--ok); }
.sum { margin-top: 8px; font-size: 15px; font-weight: 600; color: var(--ink); line-height: 1.55; }
.restTx { font-weight: 400; color: var(--fg); }
.lbl { margin: 13px 0 5px; font-size: 12px; color: var(--weak); letter-spacing: .1em; }
.dl {
	list-style: none; margin: 0; padding: 0;
	li { position: relative; padding-left: 14px; font-size: 14px; line-height: 1.6; color: var(--fg); }
	li::before { content: ""; position: absolute; left: 2px; top: .66em; width: 5px; height: 5px; border-radius: 50%; background: #CBBFA9; }
}
.dl.nx li { color: var(--ink); font-weight: 600; }
.dl.nx li::before { background: var(--cta); }
.nxrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dcard { margin-bottom: 10px; }
.wide .dygrid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.wide .dygrid .dcard { margin: 0; }

/* empty */
.emp { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 52px 18px 6px; }
.wide .emp { padding-top: 80px; }
.eav { width: 78px; height: 78px; border-radius: 50%; background: #F3E6CF; display: grid; place-items: center; animation: float 3s ease-in-out infinite; box-shadow: 0 12px 26px -14px rgba(20, 32, 79, .45); }
.emp b { margin-top: 18px; font-family: var(--serif); font-size: 22px; color: var(--ink); }
.emp p { margin: 8px 0 20px; font-size: 14px; line-height: 1.65; color: var(--fg); max-width: 250px; text-wrap: balance; }
.wide .emp p { max-width: 320px; }
.emp .chipb.main { height: 40px; padding: 0 18px !important; border-radius: 20px; font-size: 14px; gap: 6px; box-shadow: 0 8px 18px -10px rgba(232, 96, 63, .8); }
.emp.sm { padding: 16px; margin-top: 2px; border-radius: 16px; background: var(--panel); box-shadow: var(--shadow); align-items: flex-start; text-align: left; }
.emp.sm p { margin: 0; max-width: none; font-size: 14px; text-wrap: pretty; }
.emp.sm .chipb { margin-top: 12px; }

/* 忘掉 then 撤销 */
.toast {
	position: fixed; left: 50%; bottom: calc(var(--MI-minBottomSpacing, 0px) + 16px + env(safe-area-inset-bottom, 0px)); z-index: 30;
	width: min(420px, calc(100vw - 28px)); box-sizing: border-box; transform: translateX(-50%);
	display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 14px; border-radius: 14px; background: #1D2650; color: #fff; font-size: 14px;
	box-shadow: 0 12px 30px -10px rgba(20, 32, 79, .55); overflow: hidden;
	transition: transform .35s var(--spring), opacity .25s;
}
.toastOff { transform: translateX(-50%) translateY(24px) scale(.97); opacity: 0; }
.tx { flex: 1; min-width: 0; line-height: 1.45; overflow-wrap: anywhere; }
.tx small { display: block; font-size: 12px; color: rgba(255, 255, 255, .62); }
.ck {
	width: 22px; height: 22px; border-radius: 50%; background: rgba(255, 255, 255, .12); display: grid; place-items: center; flex: none;
	svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
	path { stroke-dasharray: 24; stroke-dashoffset: 24; animation: draw .4s .12s ease-out forwards; }
}
.undo { flex: none; height: 30px; padding: 0 12px !important; border-radius: 15px; background: rgba(255, 255, 255, .14) !important; color: #FFC4B0 !important; font-weight: 700; font-size: 13px; &:hover { background: rgba(255, 255, 255, .22) !important; } }
.prog { position: absolute; left: 0; right: 0; bottom: 0; height: 2.5px; background: #FFC4B0; transform-origin: left; animation: shrink 5s linear forwards; }
@keyframes shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }

@media (prefers-reduced-motion: reduce) {
	.root *, .root *::before, .root *::after, .toast, .toast * { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
}
</style>
