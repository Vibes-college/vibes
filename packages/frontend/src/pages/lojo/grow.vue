<!--
SPDX-FileCopyrightText: Vibes
SPDX-License-Identifier: AGPL-3.0-only
-->

<!--
Vibes「成长 / Grow」（2026-12-06，创始人定）：园（新闯关，雅思 7.5 · 13 周）替换闯关入口，全部学员一起换。
园本身是一套静态网页（/apps/yuan/，源文件在工作区 prototypes/yuan/，社区工程维护），这一页把它铺满整个屏幕：
社区的侧栏、底栏、Momo 按钮都让开（手机、电脑一样）。
  - 园左上角「‹」（园发来 postMessage {type:'vibes-app:close'}）：回到点「成长」之前那一页；直接打开 /grow 的，回首页。
  - 园里指回社区的链接（「去做这一关」→ /gate/…、/quest…）：在社区里原地打开，不新开一页；
    做完按返回（手机返回手势、浏览器返回键、那一页左上角的返回）回到成长，园从账号里读回做到的那一周。
旧的闯关（/quest）不删，旧链接照旧能开。
-->

<template>
<div :class="$style.root">
	<iframe
		ref="frameEl"
		:class="$style.frame"
		src="/apps/yuan/"
		:title="vt.nav.grow"
		allow="autoplay; fullscreen; clipboard-write; screen-wake-lock"
		allowfullscreen
		@load="onLoad"
	></iframe>
	<div v-if="loading" :class="$style.loading"><MkLoading/></div>
</div>
</template>

<script lang="ts" setup>
import { onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, useTemplateRef } from 'vue';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { vt } from '@/lojo/locales/index.js';

const router = useRouter();
const frameEl = useTemplateRef('frameEl');
const loading = ref(true);

/** 是社区自己的一页（不是 /apps/ 下的小程序，也不是 /files、/api 这类服务器地址） */
function communityPath(href: string): string | null {
	let u: URL;
	try {
		u = new URL(href, window.location.origin);
	} catch {
		return null;
	}
	if (u.origin !== window.location.origin || u.pathname.startsWith('/apps/')) return null;
	const to = `${u.pathname}${u.search}${u.hash}`;
	const r = router.resolve(to);
	return r != null && r.route.path !== '/:(*)' ? to : null;
}

/** 回到点「成长」之前那一页；这一页是直接打开的（没有上一页），回首页 */
function goBack() {
	const nav = window.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
	const openedHere = nav == null || new URL(nav.name).pathname === '/grow';
	if (openedHere) router.push('/');
	else window.history.back();
}

function onMessage(ev: MessageEvent) {
	if (ev.origin !== window.location.origin || ev.source == null || ev.source !== frameEl.value?.contentWindow) return;
	const type = (ev.data as { type?: unknown } | null)?.type;
	if (type === 'vibes-app:close') goBack();
}

/** 已经接上拦截的园页面（DOMContentLoaded 和 load 都会走到这里，只接一次） */
const wired = new WeakSet<Document>();

function onPageReady() {
	const w = frameEl.value?.contentWindow;
	if (w == null) return;
	let doc: Document;
	let href: string;
	try {
		doc = w.document;
		href = w.location.href;
	} catch {
		// 读不到（不该发生：园和社区同一个网站）
		loading.value = false;
		return;
	}
	if (href === 'about:blank') return;
	// 园里用代码跳回了社区（拦截没接上的时候）：社区原地换到那一页（回来时框重新打开园）
	const back = communityPath(href);
	if (back != null) {
		router.pushByPath(back);
		return;
	}
	loading.value = false;
	if (wired.has(doc)) return;
	wired.add(doc);
	// 园里指回社区的链接（「去做这一关」）：不在框里开，社区原地换页，返回就回到成长
	doc.addEventListener('click', ev => {
		if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
		const a = (ev.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
		// SVG 里的 <a> 的 href 不是字符串，不管它
		if (a == null || typeof a.href !== 'string' || a.hasAttribute('download')) return;
		if (a.target && !['_self', '_top', '_parent'].includes(a.target)) return;
		const to = communityPath(a.href);
		if (to == null) return;
		ev.preventDefault();
		ev.stopPropagation();
		router.pushByPath(to);
	}, true);
}

function onLoad() {
	stopPolling();
	onPageReady();
}

// 不等 load（要等园的图片、脚本全部下完）：HTML 一读完就收起转圈、接上拦截。最多盯 15 秒
let pollTimer: number | null = null;

function stopPolling() {
	if (pollTimer != null) window.clearInterval(pollTimer);
	pollTimer = null;
}

function watchReady() {
	stopPolling();
	const startedAt = Date.now();
	pollTimer = window.setInterval(() => {
		if (Date.now() - startedAt > 15000) {
			stopPolling();
			return;
		}
		try {
			const w = frameEl.value?.contentWindow;
			if (w == null || w.location.href === 'about:blank' || w.document.readyState === 'loading') return;
		} catch {
			stopPolling();
			return;
		}
		stopPolling();
		onPageReady();
	}, 50);
}

onMounted(() => {
	window.addEventListener('message', onMessage);
	watchReady();
});
// 从「去做这一关」那一页返回时，这一页从缓存里拿出来，框会重新加载园（园从账号里读回进度）
onActivated(() => {
	window.addEventListener('message', onMessage);
	watchReady();
});
onDeactivated(() => {
	window.removeEventListener('message', onMessage);
	stopPolling();
});
onBeforeUnmount(() => {
	window.removeEventListener('message', onMessage);
	stopPolling();
});

definePage(() => ({
	title: vt.nav.grow,
	icon: 'ti ti-seedling',
	hideSidebar: true,
	hideMobileFooter: true,
	needWideArea: true,
}));
</script>

<style lang="scss" module>
// 铺满整个屏幕，盖住社区顶上的标题栏和公告条；社区的弹窗、通知还在它上面
.root {
	position: fixed;
	inset: 0;
	z-index: 1;
	box-sizing: border-box;
	// 刘海、底部横条那几条边：和园的底色一样，园自己的按钮不会被挡住
	padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
	background: #F4EEDD;
}

.frame {
	display: block;
	width: 100%;
	height: 100%;
	border: none;
	background: #F4EEDD;
}

.loading {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	background: #F4EEDD;
}
</style>
