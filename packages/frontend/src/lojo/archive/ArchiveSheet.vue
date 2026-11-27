<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<!-- Vibes 学习档案 B: the sheets of the 「档案」 tab (ArchiveTab.vue): where Momo learns about you, what she was made to
forget, and one subject's page. From the bottom on a phone, in the middle on a computer (design: 汇报/tutor/作品/学习档案设计稿/). -->
<template>
<MkModal ref="modal" v-slot="{ type, maxHeight }" :preferType="modalType" :transparentBg="false" @click="modal?.close()" @closed="emit('closed')" @esc="modal?.close()">
	<div :class="[$style.root, { [$style.asDrawer]: type === 'drawer' }]" :style="{ maxHeight: maxHeight ? maxHeight + 'px' : '' }" role="dialog" :aria-label="title" data-archive-sheet :data-kind="kind">
		<div v-if="type === 'drawer'" :class="$style.grabber"></div>
		<button v-else :class="$style.x" :aria-label="i18n.ts.close" @click="modal?.close()"><i class="ti ti-x"></i></button>

		<template v-if="kind === 'sources'">
			<h4 :class="$style.h4">{{ title }}</h4>
			<div :class="$style.ssub">{{ W.srcS }}</div>
			<div :class="$style.list">
				<div v-for="k in SOURCE_KINDS" :key="k" :class="$style.srow">
					<span :class="[$style.sic, $style['c_' + SRC_LOOK[k].c]]"><i :class="SRC_LOOK[k].icon"></i></span>
					<div>{{ W.sources[k][0] }}<small>{{ W.sources[k][1] }}</small></div>
				</div>
			</div>
			<div :class="$style.fine">{{ W.srcF(name) }}</div>
		</template>

		<template v-else-if="kind === 'forgotten'">
			<h4 :class="$style.h4">{{ title }}</h4>
			<div :class="$style.ssub">{{ W.fgS }}</div>
			<div :class="$style.list">
				<div v-for="(f, i) in forgotten ?? []" :key="i" :class="$style.srow">
					<span :class="[$style.sic, $style.c_none]"><i class="ti ti-trash"></i></span>
					<div>{{ f.label }}<small>{{ f.sub }}</small></div>
				</div>
			</div>
		</template>

		<template v-else-if="kind === 'subject' && card">
			<h4 :class="$style.h4">{{ card.name }}<span v-if="card.focus" :class="[$style.tg, $style.tgWeak]">{{ W.focus }}</span></h4>
			<div :class="$style.big">
				<template v-if="card.now != null">
					<strong>{{ card.now }}</strong><span>{{ card.est ? W.estYou : '' }}{{ card.target != null ? W.target(card.target) : '' }}</span>
				</template>
				<span v-else :class="$style.bigNone">{{ card.score }}</span>
			</div>
			<div v-if="card.now != null" :class="$style.bar" :style="{ '--c': card.color }">
				<i :style="{ width: barOn ? pos49(card.now) + '%' : '0' }"></i>
				<u v-if="card.target != null" :style="{ left: pos49(card.target) + '%' }"></u>
			</div>
			<div v-if="card.status" :class="$style.sec"><h5>{{ W.now }}</h5><p>{{ card.status }}</p></div>
			<div v-if="card.stuck.length > 0" :class="$style.sec">
				<h5>{{ W.stuck }}</h5>
				<ul :class="$style.dl"><li v-for="(s, i) in card.stuck" :key="i">{{ s }}</li></ul>
			</div>
			<div :class="$style.sec">
				<h5 v-if="card.next">{{ W.next }}</h5>
				<div :class="$style.nxrow">
					<ul v-if="card.next" :class="[$style.dl, $style.nx]"><li>{{ card.next }}</li></ul>
					<button :class="[$style.chipb, $style.main]" data-practice @click="practice">{{ W.practice }}</button>
				</div>
			</div>
			<div v-if="card.log.length > 0" :class="$style.sec">
				<h5>{{ W.log }}</h5>
				<div :class="$style.chlog">
					<div v-for="(l, i) in card.log" :key="i" :class="$style.lrow"><time>{{ l.at ? W.short(l.at) : '' }}</time><div>{{ l.text }}</div></div>
				</div>
			</div>
			<div :class="$style.fine">{{ W.subjFine(name) }}</div>
		</template>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import { deviceKind } from '@/utility/device-kind.js';
import { i18n } from '@/i18n.js';
import { vt } from '@/lojo/locales/index.js';
import { pos49, SRC_LOOK } from '@/lojo/archive/archiveView.js';
import type { ACard } from '@/lojo/archive/archiveView.js';

const props = defineProps<{
	kind: 'sources' | 'forgotten' | 'subject';
	// the learner's name for Momo
	name: string;
	forgotten?: { label: string; sub: string }[];
	card?: ACard;
}>();
const emit = defineEmits<{
	(ev: 'closed'): void;
	(ev: 'practice'): void;
}>();

const W = vt.archive;
const SOURCE_KINDS = ['say', 'plan', 'gate', 'app', 'word'] as const;
// A phone (or any narrow window) gets the sheet from the bottom; a computer gets it in the middle.
const modalType = deviceKind === 'smartphone' || window.innerWidth < 600 ? 'drawer' : 'dialog';
const modal = useTemplateRef('modal');
const title = computed(() => props.kind === 'sources' ? W.srcT(props.name) : props.kind === 'forgotten' ? W.forgotLink(props.name) : props.card?.name ?? '');

// the score bar grows in once the sheet is up
const barOn = ref(false);
onMounted(() => { window.setTimeout(() => { barOn.value = true; }, 260); });

function practice() {
	emit('practice');
	modal.value?.close();
}
</script>

<style lang="scss" module>
.root {
	--panel: var(--MI_THEME-panel, #FFFDF8);
	--bg: var(--MI_THEME-bg, #F6F1E7);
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
	--serif: "Songti SC", "Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", STSong, serif;
	--sans: -apple-system, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
	--spring: cubic-bezier(.16, 1, .3, 1);

	position: relative;
	width: min(460px, calc(100vw - 32px));
	margin: auto;
	box-sizing: border-box;
	overflow: auto;
	overscroll-behavior: contain;
	padding: 20px 22px 24px;
	border-radius: 20px;
	background: var(--panel);
	color: var(--fg);
	font-family: var(--sans);
	box-shadow: 0 30px 60px -20px rgba(20, 32, 79, .45);
	-webkit-tap-highlight-color: transparent;

	:where(button) { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }

	&.asDrawer {
		width: 100%;
		padding: 10px 18px calc(28px + env(safe-area-inset-bottom, 0px));
		border-radius: 22px 22px 0 0;
		box-shadow: 0 -10px 40px -12px rgba(20, 32, 79, .35);
	}
}

:global(html[data-color-scheme=dark]) .root { --l2: #6F8BF2; }

.grabber { width: 38px; height: 5px; border-radius: 3px; background: var(--line); margin: 0 auto 14px; }
.x { position: absolute; right: 14px; top: 14px; width: 30px; height: 30px; border-radius: 50%; background: var(--btn) !important; display: grid; place-items: center; color: var(--fg); font-size: 14px; }
.h4 { margin: 0; font-family: var(--serif); font-size: 20px; color: var(--ink); padding-right: 40px; display: flex; align-items: center; gap: 8px; }
.ssub { margin-top: 3px; font-size: 13px; color: var(--weak); line-height: 1.55; }
.list { margin-top: 10px; }
.srow {
	display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); font-size: 14.5px; color: var(--ink);
	&:first-child { border-top: 0; }
	small { display: block; font-size: 12.5px; color: var(--weak); margin-top: 2px; line-height: 1.45; }
}
.sic { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; flex: none; font-size: 14px; }
.c_l2 { background: var(--blueBg); color: var(--l2); }
.c_cta { background: var(--ctaBg); color: var(--cta); }
.c_gold { background: var(--goldBg); color: var(--gold); }
.c_ok { background: var(--okBg); color: var(--ok); }
.c_ink { background: color-mix(in srgb, var(--ink) 9%, var(--panel)); color: var(--ink); }
.c_none { background: var(--btn); color: var(--weak); }
.fine { margin-top: 14px; padding: 11px 13px; border-radius: 12px; background: var(--bg); font-size: 12.5px; line-height: 1.6; color: var(--fg); }

.tg { display: inline-block; font-family: var(--sans); font-size: 11px; font-weight: 600; line-height: 17px; padding: 0 6px; border-radius: 6px; white-space: nowrap; }
.tgWeak { background: var(--ctaBg); color: var(--cta); }
.big {
	display: flex; align-items: baseline; gap: 10px; margin-top: 10px;
	strong { font-family: var(--serif); font-size: 40px; color: var(--ink); line-height: 1; }
	span { font-size: 14px; color: var(--weak); }
}
.big .bigNone { font-size: 16px; color: var(--ink); }
.bar {
	position: relative; height: 5px; border-radius: 3px; background: var(--btn); margin: 12px 0 8px;
	i { position: absolute; left: 0; top: 0; bottom: 0; width: 0; border-radius: 3px; background: var(--c); transition: width .8s var(--spring); }
	u { position: absolute; top: -3px; width: 2px; height: 11px; margin-left: -1px; border-radius: 1px; background: var(--ink); opacity: .45; }
}
.sec {
	margin-top: 18px;
	h5 { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--weak); letter-spacing: .08em; }
	p { margin: 0; font-size: 15px; line-height: 1.6; color: var(--ink); }
}
.dl {
	list-style: none; margin: 0; padding: 0;
	li { position: relative; padding-left: 14px; font-size: 14px; line-height: 1.6; color: var(--fg); }
	li::before { content: ""; position: absolute; left: 2px; top: .66em; width: 5px; height: 5px; border-radius: 50%; background: #CBBFA9; }
}
.nx li { color: var(--ink); font-weight: 600; }
.nx li::before { background: var(--cta); }
.nxrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.chipb {
	display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 12px; border-radius: 15px;
	background: var(--btn) !important; color: var(--ink) !important; font-size: 13px; white-space: nowrap; flex: none;
	transition: background .15s, transform .12s;
	&:hover { background: var(--btnH) !important; }
	&:active { transform: scale(.96); }
}
.main { background: var(--cta) !important; color: #fff !important; margin-left: auto; }
.chlog { border-radius: 12px; background: color-mix(in srgb, var(--btn) 50%, var(--panel)); padding: 4px 12px; }
.lrow {
	display: flex; gap: 10px; padding: 8px 0; border-top: 1px solid color-mix(in srgb, var(--fg) 10%, transparent); font-size: 13px; line-height: 1.5; color: var(--fg);
	&:first-child { border-top: 0; }
	time { flex: none; width: 3.4em; color: var(--weak); font-variant-numeric: tabular-nums; font-size: 12px; line-height: 19.5px; }
}

@media (prefers-reduced-motion: reduce) {
	.bar i { transition: none; }
}
</style>
