<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- 阅读整套卷交卷后（2026-11-27，设计稿 B）：答对几题、这套对应几分、段位（只考了一套写「暂定」）、每类题对了几道、
先补哪两块、三篇各用了多久。不给看答案（卷子要拿来量真实水平）。 -->
<template>
<div :class="[$style.root, { [$style.stamped]: stamped }]">
	<div :class="$style.rwrap">
		<p :class="$style.rkick">{{ fullLabels.resultKicker(setNumber(outcome.set)) }}</p>

		<div :class="$style.rtop">
			<div :class="[$style.rscore, $style.rise]">
				<div :class="$style.rl">{{ fullLabels.right }}</div>
				<div :class="$style.rn"><b aria-hidden="true">{{ shown }}</b><span aria-hidden="true">{{ fullLabels.scoreOf(outcome.total) }}</span><span :class="$style.sr">{{ outcome.score }} {{ fullLabels.scoreOf(outcome.total) }}</span></div>
				<div :class="$style.rsub">{{ fullLabels.used(mmss(outcome.usedSec), mmss(minutes * 60)) }}</div>
			</div>
			<div :class="[$style.rband, $style.rise]">
				<div :class="$style.rl">{{ fullLabels.bandTitle }}</div>
				<div :class="$style.rbn">{{ bandText(outcome.band) }}</div>
				<div :class="$style.rsub">{{ fullLabels.bandNote }}</div>
				<div :class="$style.stamp" aria-hidden="true">{{ outcome.rank.provisional ? fullLabels.stampProvisional : fullLabels.stampRank }}</div>
			</div>
		</div>

		<p v-if="outcome.late" :class="$style.late" role="note">{{ fullLabels.late }}</p>

		<section :class="[$style.rcard, $style.rise]">
			<h3>{{ fullLabels.rankTitle(outcome.rank.label, false) }} <span v-if="outcome.rank.provisional" :class="$style.tag">{{ fullLabels.provisional }}</span></h3>
			<p>{{ outcome.rank.sets.length >= 2 ? fullLabels.rankTwo : fullLabels.rankOne }}</p>
		</section>

		<section :class="[$style.rcard, $style.rise]">
			<h3>{{ fullLabels.kindsTitle }}</h3>
			<div v-for="row in rows" :key="row.kind" :class="[$style.ty, { [$style.weak]: row.weak }]">
				<span>{{ row.name }}<b v-if="row.weak" :class="$style.weakTag"> {{ fullLabels.weakTag }}</b></span>
				<span :class="$style.tyb" aria-hidden="true"><i :style="{ width: `${row.pct}%` }"></i></span>
				<b :class="$style.tys">{{ row.right }}/{{ row.total }}</b>
			</div>
		</section>

		<section :class="[$style.rcard, $style.rise]">
			<h3>{{ outcome.weak.length >= 2 ? fullLabels.weakTitle : outcome.weak.length === 1 ? fullLabels.weakOne : fullLabels.kindsTitle }}</h3>
			<p v-if="outcome.weak.length === 0">{{ fullLabels.weakNone }}</p>
			<div v-for="w in outcome.weak" :key="w.kind" :class="$style.go">
				<div :class="$style.gon">{{ fullLabels.weakRow(kindName(w.kind), w.right, w.total) }}</div>
				<MkA to="/quest?map=practice" :class="$style.gol">{{ fullLabels.weakGo }} →</MkA>
			</div>
		</section>

		<section :class="[$style.rcard, $style.rise]">
			<h3>{{ fullLabels.partsTitle }}</h3>
			<div :class="$style.pt3">
				<div v-for="(p, i) in outcome.parts" :key="i">
					{{ fullLabels.partRow(i) }}
					<b>{{ partTimes[i] != null && partTimes[i] > 0 ? mmss(partTimes[i]) : fullLabels.partTimeNone }}</b>
					<small>{{ fullLabels.partRight(p.right, p.total) }}</small>
				</div>
			</div>
		</section>

		<div :class="$style.rnote"><b>🔒 {{ fullLabels.lockTitle }}</b><br>{{ fullLabels.lockText }}</div>
		<p :class="$style.rlegal">{{ fullLabels.legal }}</p>

		<div :class="$style.rbtns">
			<MkA to="/quest" :class="$style.btn2">{{ fullLabels.backQuest }}</MkA>
			<MkA to="/quest?map=practice" :class="$style.btn1">{{ fullLabels.practice }}</MkA>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { bandText, fullLabels, kindName, kindRows, mmss, play, setNumber } from '@/lojo/gates/full.js';
import type { FullOutcome } from '@/lojo/gates/full.js';

const props = defineProps<{
	outcome: FullOutcome;
	// 这套卷几分钟
	minutes: number;
	// 三篇各用了几秒（这台电脑上记的；换了电脑就没有）
	partTimes: number[];
}>();

const rows = computed(() => kindRows(props.outcome.kinds, props.outcome.weak));

// 答对的题数从 0 数上去，数完盖章
const shown = ref(0);
const stamped = ref(false);
let counter: number | null = null;

onMounted(() => {
	const target = props.outcome.score;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || target <= 0) {
		shown.value = target;
		stamped.value = true;
		return;
	}
	counter = window.setInterval(() => {
		shown.value += 1;
		if (shown.value >= target) {
			if (counter != null) window.clearInterval(counter);
			counter = null;
			stamped.value = true;
			play('stamp', 0.5);
		}
	}, 28);
});

onBeforeUnmount(() => {
	if (counter != null) window.clearInterval(counter);
});
</script>

<style lang="scss" module>
.root {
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
	min-height: 100%;
	padding: 30px 18px 120px;
	background: var(--fx-cream);
	color: var(--fx-navy);
	font: 15px/1.6 var(--fx-ui);
}

.rwrap {
	max-width: 720px;
	margin: 0 auto;
}

.rkick {
	margin: 0 0 12px;
	color: var(--fx-mut);
	font-size: 13px;
	font-weight: 700;
}

.rtop {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 12px;
	margin-bottom: 12px;
}

.rscore,
.rband {
	position: relative;
	overflow: hidden;
	padding: 18px;
	border-radius: 20px;
}

.rscore {
	background: var(--fx-navy);
	color: #fff;
	box-shadow: 4px 5px 0 var(--fx-coral);

	.rl,
	.rsub,
	.rn span {
		color: #B9BEDA;
	}
}

.rband {
	border: 2px solid var(--fx-navy);
	background: var(--fx-paper);
	box-shadow: 4px 5px 0 var(--fx-navy);
}

.rl {
	color: var(--fx-mut);
	font-size: 13px;
}

.rn {
	b {
		color: var(--fx-gold);
		font: 900 64px/1 var(--fx-serif);
		font-variant-numeric: tabular-nums;
	}

	span {
		margin-left: 4px;
		font-size: 20px;
	}
}

.sr {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}

.rbn {
	color: var(--fx-navy);
	font: 900 64px/1 var(--fx-serif);
}

.rsub {
	margin-top: 6px;
	color: var(--fx-mut);
	font-size: 12px;
}

.stamp {
	position: absolute;
	top: 16px;
	right: 12px;
	padding: 4px 10px;
	border: 3px solid var(--fx-coral);
	border-radius: 10px;
	background: rgba(255, 253, 248, 0.85);
	color: var(--fx-coral);
	font-size: 13px;
	font-weight: 800;
	opacity: 0;
	transform: rotate(-8deg);
}

.stamped .stamp {
	animation: fxStamp 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) forwards;
}

.late {
	margin: 0 0 12px;
	padding: 10px 14px;
	border-radius: 14px;
	background: #FFF7DC;
	font-size: 14px;
}

.rcard {
	margin-bottom: 12px;
	padding: 16px 18px;
	border: 2px solid var(--fx-navy);
	border-radius: 18px;
	background: var(--fx-paper);
	box-shadow: 3px 4px 0 var(--fx-navy);

	h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 8px;
		font: 900 18px var(--fx-serif);
	}

	p {
		margin: 0;
		font-size: 14.5px;
	}
}

.tag {
	padding: 2px 8px;
	border-radius: 99px;
	background: var(--fx-gold);
	color: var(--fx-navy);
	font: 700 12px var(--fx-ui);
}

.ty {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 120px 40px;
	gap: 10px;
	align-items: center;
	padding: 6px 0;
	font-size: 14px;
}

.tyb {
	height: 8px;
	overflow: hidden;
	border-radius: 9px;
	background: #EFE7D8;

	i {
		display: block;
		height: 100%;
		border-radius: 9px;
		background: var(--fx-navy);
	}
}

.tys {
	text-align: right;
	font-variant-numeric: tabular-nums;
}

.weak {
	.tyb i {
		background: var(--fx-coral);
	}

	.tys {
		color: var(--fx-coral);
	}
}

.weakTag {
	color: var(--fx-coral);
	font-size: 12px;
	font-weight: 800;
}

.go {
	margin-bottom: 8px;
	padding: 10px 14px;
	border-radius: 14px;
	background: var(--fx-cream);
}

.gon {
	margin-bottom: 4px;
	font-weight: 700;
}

.gol {
	display: block;
	padding: 3px 0;
	color: var(--fx-ink);
	font-size: 14px;
	font-weight: 700;
}

.pt3 {
	display: flex;
	gap: 10px;

	div {
		flex: 1;
		padding: 10px;
		border-radius: 14px;
		background: var(--fx-cream);
		color: var(--fx-mut);
		font-size: 13px;
		text-align: center;
	}

	b {
		display: block;
		color: var(--fx-navy);
		font: 900 20px var(--fx-serif);
		font-variant-numeric: tabular-nums;
	}

	small {
		font-size: 12px;
	}
}

.rnote {
	margin-bottom: 10px;
	padding: 12px 16px;
	border-radius: 16px;
	background: var(--fx-navy);
	color: #fff;
	font-size: 14px;
}

.rlegal {
	margin: 0 0 16px;
	color: var(--fx-mut);
	font-size: 12px;
}

.rbtns {
	display: flex;
	gap: 10px;

	a {
		flex: 1;
		padding: 13px;
		border-radius: 99px;
		font-weight: 700;
		text-align: center;
		text-decoration: none;
	}
}

.btn1 {
	background: var(--fx-coral);
	color: #fff;
	box-shadow: 0 3px 0 #b8432a;
}

.btn2 {
	border: 2px solid var(--fx-navy);
	background: var(--fx-paper);
	color: var(--fx-navy);
}

.rise {
	animation: fxUp 0.5s backwards;
}

.rtop > .rise:nth-child(2) { animation-delay: 0.08s; }
.rcard:nth-of-type(1) { animation-delay: 0.16s; }
.rcard:nth-of-type(2) { animation-delay: 0.24s; }
.rcard:nth-of-type(3) { animation-delay: 0.32s; }
.rcard:nth-of-type(4) { animation-delay: 0.4s; }

@keyframes fxUp {
	from { transform: translateY(14px); opacity: 0; }
}

@keyframes fxStamp {
	0% { transform: scale(2.4) rotate(-8deg); opacity: 0; }
	100% { transform: scale(1) rotate(-8deg); opacity: 1; }
}

@media (max-width: 760px) {
	.root {
		padding: 22px 14px 120px;
	}

	.rn b,
	.rbn {
		font-size: 48px;
	}

	// 窄屏上分数卡只有半屏宽，印章放在右上角会盖住「这套对应」：改成排在卡片里的字下面
	.stamp {
		position: static;
		display: inline-block;
		margin-top: 10px;
		font-size: 12px;
	}

	.ty {
		grid-template-columns: minmax(0, 1fr) 64px 36px;
		font-size: 13.5px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.rise {
		animation: none;
	}

	.stamped .stamp {
		animation: none;
		opacity: 1;
	}
}
</style>
