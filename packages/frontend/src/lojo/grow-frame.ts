/*
 * SPDX-FileCopyrightText: Vibes
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 「成长 / Grow」秒开（2026-12-07；创始人 12-06：「点进 grow 板块还需要加载……肯定是不需要加载、零延迟的呀，
// 就跟你点进去攻略板块或者是时间线板块那样」）。
//
// 园（/apps/yuan/，源文件在工作区 prototypes/yuan/）整个社区只装一份：
//   - 登录以后社区空下来（第一屏出来再过 2 秒，prefetch.ts），在后台先装好、藏着：看不见、点不到、不出声，园里一帧都不画；
//   - 点小芽（grow.vue 显示）只是把它亮出来；离开成长再藏回去，做到哪一周、拉开的列表都还在；
//   - 「去做这一关」再返回，也是同一份，不用重新装。
// 框挂在 <body> 最底下，不放进 grow.vue：页面缓存把 grow.vue 换出去时会把框从页面上拿掉，框一拿掉园就得从头装。
// 藏起来用 visibility:hidden（不用 display:none）：大小不变，亮出来不用重新排版、重画。
// 藏着时框上写 data-hidden="1"，园里的 window.__hidden 就是真（园 v0.3.0 起认这个，见 prototypes/yuan/web/boot.js）。
// 叠在社区的页面上面（z-index 900），在社区的弹窗、通知、抽屉菜单（1001 以上）下面。

import { ref } from 'vue';
import { mainRouter } from '@/router.js';
import { vt } from '@/lojo/locales/index.js';

const SRC = '/apps/yuan/';

type YuanWindow = Window & { __yuanLive?: { shown?: () => void; hid?: () => void } };

/** 园的页面已经读到能看见的样子（它自己的「正在打开你的园…」也算）：grow.vue 收起自己的转圈 */
export const growReady = ref(false);

let host: HTMLDivElement | null = null;
let frame: HTMLIFrameElement | null = null;
let shown = false;
let pollTimer: number | null = null;
/** 已经接上拦截的园页面（园重新打开一次就是一个新页面，要重新接） */
const wired = new WeakSet<Document>();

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
	const r = mainRouter.resolve(to);
	return r != null && r.route.path !== '/:(*)' ? to : null;
}

/** 回到点「成长」之前那一页；这一页是直接打开的（没有上一页），回首页 */
function goBack() {
	const nav = window.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
	const openedHere = nav == null || new URL(nav.name).pathname === '/grow';
	if (openedHere) mainRouter.push('/');
	else window.history.back();
}

function onMessage(ev: MessageEvent) {
	if (!shown || ev.origin !== window.location.origin || ev.source == null || ev.source !== frame?.contentWindow) return;
	const type = (ev.data as { type?: unknown } | null)?.type;
	if (type === 'vibes-app:close') goBack();
}

function yuan(): YuanWindow | null {
	try {
		return (frame?.contentWindow as YuanWindow | null) ?? null;
	} catch {
		return null;
	}
}

/** 园的页面读到能看见了（DOMContentLoaded 和 load 都会走到这里）：收起转圈、接上拦截 */
function onPageReady() {
	const w = frame?.contentWindow;
	if (w == null || frame == null) return;
	let doc: Document;
	let href: string;
	try {
		doc = w.document;
		href = w.location.href;
	} catch {
		// 读不到（不该发生：园和社区同一个网站）
		growReady.value = true;
		return;
	}
	if (href === 'about:blank') return;
	// 园里用代码跳回了社区（拦截没接上的时候）：社区换到那一页，框重新打开园（藏着）
	const back = communityPath(href);
	if (back != null) {
		growReady.value = false;
		frame.src = SRC;
		if (shown) mainRouter.pushByPath(back);
		return;
	}
	growReady.value = true;
	if (wired.has(doc)) return;
	wired.add(doc);
	// 园里指回社区的链接（「去做这一关」）：不在框里开，社区原地换页，返回就回到成长（还是这一份园）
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
		mainRouter.pushByPath(to);
	}, true);
}

function stopPolling() {
	if (pollTimer != null) window.clearInterval(pollTimer);
	pollTimer = null;
}

// 不等 load（要等园的脚本全部下完）：HTML 一读完就收起转圈、接上拦截。最多盯 15 秒
function watchReady() {
	stopPolling();
	const startedAt = Date.now();
	pollTimer = window.setInterval(() => {
		if (Date.now() - startedAt > 15000) {
			stopPolling();
			return;
		}
		try {
			const w = frame?.contentWindow;
			if (w == null || w.location.href === 'about:blank' || w.document.readyState === 'loading') return;
		} catch {
			stopPolling();
			return;
		}
		stopPolling();
		onPageReady();
	}, 50);
}

function setShown(v: boolean) {
	shown = v;
	if (host == null || frame == null) return;
	host.style.visibility = v ? 'visible' : 'hidden';
	host.style.pointerEvents = v ? 'auto' : 'none';
	host.inert = !v;
	host.setAttribute('aria-hidden', v ? 'false' : 'true');
	frame.dataset.hidden = v ? '0' : '1';
}

function ensure() {
	if (frame != null) return;
	host = window.document.createElement('div');
	host.dataset.vibesGrow = '';
	// 铺满整个屏幕；刘海、底部横条那几条边留给 grow.vue 底下的同色底（园自己的按钮不会被挡住）
	host.style.cssText = 'position:fixed;inset:0;z-index:900;box-sizing:border-box;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
	frame = window.document.createElement('iframe');
	frame.title = vt.nav.grow;
	frame.allow = 'autoplay; fullscreen; clipboard-write; screen-wake-lock';
	frame.allowFullscreen = true;
	frame.style.cssText = 'display:block;width:100%;height:100%;border:none;';
	setShown(shown);
	frame.addEventListener('load', () => {
		stopPolling();
		onPageReady();
		// 园重新打开过（别的手机改了存档、藏了很久）：新页面开始盯
		watchReady();
	});
	host.appendChild(frame);
	window.addEventListener('message', onMessage);
	frame.src = SRC;
	window.document.body.appendChild(host);
	watchReady();
}

/** 社区空下来以后在后台先装好（藏着） */
export function preloadGrow(): void {
	ensure();
}

/** 点进成长：亮出来（还没装就现在装） */
export function showGrow(): void {
	ensure();
	setShown(true);
	try {
		yuan()?.__yuanLive?.shown?.();
	} catch { /* 园还没读完，读完自己会画 */ }
}

/** 离开成长：藏回后台，存一下进度 */
export function hideGrow(): void {
	if (frame == null) return;
	setShown(false);
	try {
		yuan()?.__yuanLive?.hid?.();
	} catch { /* 园还没读完 */ }
}
