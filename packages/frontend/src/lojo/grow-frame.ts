/*
 * SPDX-FileCopyrightText: Vibes
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 「成长 / Grow」：园（/apps/yuan/，源文件在工作区 prototypes/yuan/）整个社区只装一份，点小芽只是把它亮出来。
//
// 12-07 第一版「秒开」：社区空下来以后在后台先装好、藏着，点小芽亮出来。
// 12-07 第二版（创始人：「从时间线切到攻略，中间没有一跳一跳的闪跳页面……它不能直接镶嵌在社区代码里面吗？」
// 「底部栏像以前闯关板块那样，有一个小横杠在底部」，挑了样子图「甲」）：
//   - 换路由的那一下就亮出来（不等 grow.vue 装上），中间不出转圈、空白、「正在打开你的园…」；
//   - 园还没准备好（刚打开社区就点、别的手机改过要重新打开）：先放「上次的样子」（园自己存的一张图，
//     没有就画天和土），园好了再淡进来；
//   - 框放进社区的布局里（ui/universal.vue 上写着 data-vibes-root），在底栏下面一层：
//     手机上一进来底栏收着，最底下正中一道小横杠，点它或往上滑底栏升上来（小芽亮着），碰一下植物收回去；
//     点任务框拉开这周的块、开园子地图、种子卡这些时候，底栏和小横杠都让开；
//     第一次进来小横杠跳两下，弹一句提示，以后不弹。电脑上没有底栏，和以前一样铺满。
//
// 和园说好的几件事（园 v0.4.0 起认，见 prototypes/yuan/web/boot.js、live.js）：
//   - 框上 data-hidden="1"：藏着，园一帧都不画；亮出来时调 __yuanLive.shown()；
//   - 框上 data-cb：底下留给小横杠多少像素（任务框抬到它上面）；data-lift：底栏升起来时任务框再往上让多少；
//   - 园发来 vibes-grow:live（准备好了，可以淡进来）、vibes-grow:busy（拉开了这周的块或盖了一层，小横杠让开）、
//     vibes-grow:poster（要重新打开：刚存了一张「现在的样子」，社区先换上这张，再回 vibes-grow:go）。
//   - 园在 localStorage 的 vibesGrowPoster 里存「上次的样子」（哪个账号、多大的屏、图）。

import { nextTick, watch } from 'vue';
import type { Ref } from 'vue';
import { mainRouter } from '@/router.js';
import { vt } from '@/lojo/locales/index.js';
import { $i } from '@/i.js';

const SRC = '/apps/yuan/';
const ROUTE = 'lojo-grow';
const POSTER_KEY = 'vibesGrowPoster';
const TIP_KEY = 'vibesGrowBarTip';
/** 小横杠那一行（点得到的范围）有多高：园把任务框抬到它上面 */
const HANDLE_ROW = 26;
/** 园的底色（和园的天空接近）：框还没画出来的那一刻、刘海和底部横条那几条边 */
const BG = '#F4EEDD';
// 第一次打开、还没有「上次的样子」时先画的天和土（照园第 1 周在手机上的样子量的：地面在 38% 高）
const SKY = 'linear-gradient(180deg,#F1E6CD 0%,#E6DFCB 22%,#DDDACB 37.5%,#4F3D2F 37.6%,#5B4636 47%,#A67E5A 47.2%,#A07A58 64%,#C7AC8C 64.2%,#C4A888 77%,#9B968D 77.2%,#8F8A82 100%)';

type Chrome = { enabled: Ref<boolean>; blocked: Ref<boolean>; hidden: Ref<boolean> };
type YuanLive = { ready?: boolean; shown?: () => void; hid?: () => void };
type YuanWindow = Window & { __yuanLive?: YuanLive };
type Poster = { u?: string; w?: number; h?: number; img?: string };

let chrome: Chrome | null = null;
let host: HTMLDivElement | null = null;
let posterEl: HTMLDivElement | null = null;
let posterImg: HTMLImageElement | null = null;
let frame: HTMLIFrameElement | null = null;
let handle: HTMLButtonElement | null = null;
let tip: HTMLDivElement | null = null;
let shown = false;
/** 框里这一页园说过「准备好了」：框不透明；没说过就透明，底下是上次的样子 */
let live = false;
/** 园拉开了这周的块，或者盖了一层（园子地图、种子卡、选目标）：小横杠让开 */
let busy = false;
let pollTimer: number | null = null;
let tipTimer: number | null = null;
let tipWait: number | null = null;
let tipAt = 0;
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

function yuan(): YuanWindow | null {
	try {
		return (frame?.contentWindow as YuanWindow | null) ?? null;
	} catch {
		return null;
	}
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 上次的样子 ----------

/** 读园存的「上次的样子」：同一个账号、同样大的屏才用，不然画天和土 */
function primePoster(): Promise<void> {
	if (posterImg == null || frame == null) return Promise.resolve();
	let p: Poster | null = null;
	try {
		p = JSON.parse(window.localStorage.getItem(POSTER_KEY) ?? 'null') as Poster | null;
	} catch {
		p = null;
	}
	const w = frame.clientWidth;
	const h = frame.clientHeight;
	const fits = p != null && typeof p.img === 'string' && p.img.startsWith('data:image/') && p.u === $i?.id &&
		// 还没排版（框刚放上去）时量出来是 0：先用着，排好再看
		(w === 0 || (Math.abs((p.w ?? 0) - w) <= 2 && Math.abs((p.h ?? 0) - h) <= 2));
	if (!fits) {
		posterImg.removeAttribute('src');
		posterImg.style.display = 'none';
		return Promise.resolve();
	}
	if (posterImg.getAttribute('src') !== p!.img) posterImg.src = p!.img!;
	posterImg.style.display = 'block';
	// 先解好码：点小芽那一下直接就能画出来
	return posterImg.decode().catch(() => { /* 坏图：底下是天和土 */ });
}

// ---------- 园准备好了没有 ----------

function setLive(v: boolean) {
	if (frame == null) return;
	const was = live;
	live = v;
	// 淡进来 0.14 秒；变回透明（要重新打开）是一下子
	frame.style.transition = v && !was && shown && !reduceMotion() ? 'opacity 140ms ease' : 'none';
	frame.style.opacity = v ? '1' : '0';
	frame.style.pointerEvents = v ? 'auto' : 'none';
	render();
}

// ---------- 小横杠、底栏、提示 ----------

/** 底栏升起来时盖住园底下多少（底栏自己的高度，减去框底下留给手机横条的那一截） */
function footerCover(): number {
	const f = window.document.querySelector('[data-timeline-navigation]') as HTMLElement | null;
	if (f == null || host == null) return 0;
	const pad = parseFloat(window.getComputedStyle(host).paddingBottom) || 0;
	return Math.max(0, f.offsetHeight - pad);
}

function render() {
	if (host == null || frame == null || handle == null || tip == null) return;
	const on = chrome != null && chrome.enabled.value;
	const down = on && chrome!.hidden.value;
	const cb = on ? HANDLE_ROW : 0;
	const lift = on && !down ? Math.max(0, Math.round(footerCover()) - HANDLE_ROW) : 0;
	if (frame.dataset.cb !== String(cb)) frame.dataset.cb = String(cb);
	if (frame.dataset.lift !== String(lift)) frame.dataset.lift = String(lift);
	const showHandle = shown && down && !busy;
	handle.style.display = showHandle ? 'flex' : 'none';
	// 被园里弹出来的东西盖掉（busy）才可能不算看过；点了小横杠、离开成长都算看过
	if (!showHandle) hideTip(shown && down && busy);
	else maybeTip();
}

// 只在成长亮着时动底栏：园在后台装着时也会弹种子卡、发 busy，那时社区在别的页，底栏不归园管
function raise() {
	if (!shown || chrome == null || !chrome.enabled.value || chrome.blocked.value) return;
	chrome.hidden.value = false;
}

function tuck() {
	if (!shown || chrome == null || !chrome.enabled.value || chrome.hidden.value) return;
	chrome.hidden.value = true;
}

function hideTip(covered = false) {
	if (tipWait != null) window.clearTimeout(tipWait);
	tipWait = null;
	if (tipTimer != null) window.clearTimeout(tipTimer);
	tipTimer = null;
	if (tip == null || tip.style.display === 'none') return;
	tip.style.display = 'none';
	// 没看清就被园里弹出来的东西盖掉了（比如这周的种子卡）：不算看过，下次再弹
	if (covered && Date.now() - tipAt < 2000) {
		try {
			window.localStorage.removeItem(TIP_KEY);
		} catch { /* 存不了就算了 */ }
	}
}

/**
 * 第一次见到小横杠：弹一次提示，小横杠跳两下。园刚准备好的那一会儿常常马上弹这周的种子卡（园那边 0.5 秒后），
 * 所以小横杠稳稳露着 1.5 秒以后才弹；中间被盖掉就不弹，等下次露出来再说。
 */
function maybeTip() {
	if (!live || tip == null || handle == null || tipWait != null || tip.style.display === 'block') return;
	try {
		if (window.localStorage.getItem(TIP_KEY) != null) return;
	} catch {
		return;
	}
	tipWait = window.setTimeout(showTip, 1500);
}

function showTip() {
	tipWait = null;
	if (!shown || !live || busy || tip == null || handle == null || handle.style.display === 'none') return;
	try {
		if (window.localStorage.getItem(TIP_KEY) != null) return;
		window.localStorage.setItem(TIP_KEY, '1');
	} catch {
		return;
	}
	tip.textContent = vt.nav.growBarTip;
	tip.style.display = 'block';
	tipAt = Date.now();
	tipTimer = window.setTimeout(() => {
		tipTimer = null;
		if (tip != null) tip.style.display = 'none';
	}, 4200);
	if (!reduceMotion()) {
		const up = { transform: 'translate(-50%,-6px)' };
		const rest = { transform: 'translate(-50%,0)' };
		handle.animate([rest, up, rest, up, rest], { duration: 900, delay: 250, easing: 'ease-out' });
	}
}

// ---------- 园那边发来的话 ----------

function onMessage(ev: MessageEvent) {
	if (ev.origin !== window.location.origin || ev.source == null || ev.source !== frame?.contentWindow) return;
	const data = ev.data as { type?: unknown; busy?: unknown } | null;
	switch (data?.type) {
		case 'vibes-app:close':
			if (shown) goBack();
			break;
		case 'vibes-grow:live':
			setLive(true);
			break;
		case 'vibes-grow:busy':
			busy = data.busy === true;
			if (busy) tuck();
			render();
			break;
		case 'vibes-grow:poster': {
			// 园要重新打开（别的手机改过、藏了很久）：先换上它刚存的样子，画出来以后再让它开
			const w = ev.source as Window;
			const go = () => { try { w.postMessage({ type: 'vibes-grow:go' }, window.location.origin); } catch { /* 已经开了 */ } };
			const wait = new Promise<void>(r => window.setTimeout(r, 400));
			void Promise.race([primePoster(), wait]).then(() => {
				setLive(false);
				window.requestAnimationFrame(() => window.requestAnimationFrame(go));
			});
			break;
		}
	}
}

/** 园的页面读到能看见了（DOMContentLoaded 和 load 都会走到这里）：接上拦截 */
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
		setLive(true);
		return;
	}
	if (href === 'about:blank') return;
	// 园里用代码跳回了社区（拦截没接上的时候）：社区换到那一页，框重新打开园（藏着）
	const back = communityPath(href);
	if (back != null) {
		setLive(false);
		frame.src = SRC;
		if (shown) mainRouter.pushByPath(back);
		return;
	}
	if (wired.has(doc)) return;
	wired.add(doc);
	// 这一页要关了（重新打开、跳走）：一下子换成上次的样子，不露出白的
	w.addEventListener('pagehide', () => setLive(false));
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
	// 碰一下植物：底栏收回去
	doc.addEventListener('pointerdown', ev => {
		if ((ev.target as Element | null)?.id === 'stage') tuck();
	}, true);
}

function stopPolling() {
	if (pollTimer != null) window.clearInterval(pollTimer);
	pollTimer = null;
}

// 不等 load（要等园的脚本全部下完）：HTML 一读完就接上拦截。
// 旧版的园（v0.4.0 以前）不发 vibes-grow:live：看它的 __yuanLive.ready，最多盯 60 秒
function watchReady() {
	stopPolling();
	const startedAt = Date.now();
	let hooked = false;
	pollTimer = window.setInterval(() => {
		if (Date.now() - startedAt > 60000) {
			stopPolling();
			return;
		}
		try {
			const w = frame?.contentWindow as YuanWindow | null | undefined;
			if (w == null || w.location.href === 'about:blank' || w.document.readyState === 'loading') return;
			if (!hooked) {
				hooked = true;
				onPageReady();
			}
			if (live) {
				stopPolling();
			} else if (w.__yuanLive?.ready === true) {
				stopPolling();
				setLive(true);
			}
		} catch {
			stopPolling();
		}
	}, 100);
}

// ---------- 框 ----------

/** 社区的布局（ui/universal.vue 的最外层）：框放在里面，底栏才能叠在它上面 */
function layoutRoot(): HTMLElement | null {
	return window.document.querySelector<HTMLElement>('[data-vibes-root]');
}

function build() {
	const root = layoutRoot();
	if (host != null) {
		// 布局重新装过（换了界面）：框跟过去（园会重新打开）
		if (!host.isConnected || (root != null && host.parentElement !== root)) {
			live = false;
			host.style.zIndex = root != null ? '4' : '900';
			(root ?? window.document.body).appendChild(host);
		}
		return;
	}
	host = window.document.createElement('div');
	host.dataset.vibesGrow = '';
	// 铺满；刘海、底部横条那几条边是园的底色。放在布局里时在底栏（z-index 5）下面；找不到布局就放在页面最外层
	host.style.cssText = `position:fixed;inset:0;z-index:${root != null ? 4 : 900};box-sizing:border-box;background:${BG};` +
		'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
	const box = window.document.createElement('div');
	box.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;';
	posterEl = window.document.createElement('div');
	posterEl.dataset.growPoster = '';
	posterEl.setAttribute('aria-hidden', 'true');
	posterEl.style.cssText = `position:absolute;inset:0;background:${SKY};`;
	posterImg = window.document.createElement('img');
	posterImg.alt = '';
	posterImg.decoding = 'async';
	posterImg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:none;';
	posterEl.appendChild(posterImg);
	frame = window.document.createElement('iframe');
	frame.title = vt.nav.grow;
	frame.allow = 'autoplay; fullscreen; clipboard-write; screen-wake-lock';
	frame.allowFullscreen = true;
	frame.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%;border:none;opacity:0;pointer-events:none;';
	box.append(posterEl, frame);
	handle = window.document.createElement('button');
	handle.type = 'button';
	handle.dataset.growHandle = '';
	handle.setAttribute('aria-label', vt.nav.showFooter);
	handle.style.cssText = 'position:absolute;left:50%;bottom:env(safe-area-inset-bottom);transform:translate(-50%,0);' +
		`width:120px;height:${HANDLE_ROW}px;display:none;align-items:flex-end;justify-content:center;padding:0 0 10px;margin:0;` +
		'border:none;background:none;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;';
	const line = window.document.createElement('span');
	line.style.cssText = 'display:block;width:44px;height:5px;border-radius:3px;background:rgba(38,32,24,.78);box-shadow:0 0 0 1px rgba(255,250,236,.28);';
	handle.appendChild(line);
	tip = window.document.createElement('div');
	tip.dataset.growTip = '';
	tip.setAttribute('role', 'status');
	tip.style.cssText = 'position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 104px);transform:translateX(-50%);display:none;' +
		'width:max-content;max-width:min(320px,calc(100% - 40px));padding:9px 14px;border-radius:14px;background:rgba(38,32,24,.92);color:#FAF6EE;' +
		'font-size:13.5px;line-height:1.5;text-align:center;box-shadow:0 12px 28px -12px rgba(30,22,12,.7);pointer-events:none;';
	host.append(box, handle, tip);
	// 点、或在上面往上滑：底栏升上来
	let y0: number | null = null;
	handle.addEventListener('click', raise);
	handle.addEventListener('pointerdown', ev => {
		y0 = ev.clientY;
		try {
			handle!.setPointerCapture(ev.pointerId);
		} catch { /* 不支持就算了 */ }
	});
	handle.addEventListener('pointermove', ev => {
		if (y0 != null && y0 - ev.clientY > 12) {
			y0 = null;
			raise();
		}
	});
	for (const t of ['pointerup', 'pointercancel']) handle.addEventListener(t, () => { y0 = null; });
	window.addEventListener('message', onMessage);
	setShown(shown);
	(root ?? window.document.body).appendChild(host);
	void primePoster();
}

/** 开始装园（藏着也装） */
function ensureFrame() {
	build();
	if (frame == null || frame.getAttribute('src') != null) return;
	frame.addEventListener('load', () => {
		// 园重新打开过（别的手机改了存档、藏了很久）：新页面开始盯
		watchReady();
	});
	frame.src = SRC;
	watchReady();
}

function setShown(v: boolean) {
	shown = v;
	if (host == null || frame == null) return;
	host.style.visibility = v ? 'visible' : 'hidden';
	host.style.pointerEvents = v ? 'auto' : 'none';
	host.inert = !v;
	host.setAttribute('aria-hidden', v ? 'false' : 'true');
	frame.dataset.hidden = v ? '0' : '1';
	render();
}

function showGrow() {
	ensureFrame();
	if (shown) return;
	// 园还没准备好：底下这张换成最新的上次的样子
	if (!live) void primePoster();
	setShown(true);
	try {
		yuan()?.__yuanLive?.shown?.();
	} catch { /* 园还没读完，读完自己会画 */ }
}

function hideGrow() {
	if (!shown) return;
	setShown(false);
	try {
		yuan()?.__yuanLive?.hid?.();
	} catch { /* 园还没读完 */ }
}

/** 照现在的路由亮出来或藏回去：换路由的那一下就做（不等 grow.vue 装上），grow.vue 装上、从缓存拿出来时再对一次 */
export function syncGrow(): void {
	if (mainRouter.currentRoute.value.name === ROUTE) showGrow();
	else hideGrow();
}

/**
 * 成长这一页装上、从缓存拿出来时（pages/lojo/grow.vue）：亮出园，底栏收起来。
 * 换路由时社区布局已经收过一次，可离开的那一页（比如首页时间线）在自己被收进缓存时会把底栏放出来，
 * 那一下比这一页拿出来还晚（12-07 在测试站上量到的顺序），所以等这一轮换页做完（还没画到屏幕上）再收一次。
 */
export function enterGrow(): void {
	syncGrow();
	void nextTick(() => {
		if (shown && chrome != null && chrome.enabled.value && !chrome.hidden.value) chrome.hidden.value = true;
	});
}

/** 社区空下来以后在后台先装好（藏着） */
export function preloadGrow(): void {
	ensureFrame();
}

/**
 * 社区布局（ui/universal.vue）把底栏的开关交过来：小横杠、任务框让位跟着它走。
 * 也在这时把「上次的样子」先解好码（框和园还不装），刚打开社区就点小芽也能马上画出来。
 */
export function bindGrowChrome(c: Chrome): void {
	chrome = c;
	watch([c.enabled, c.hidden], render);
	let tries = 0;
	const later = () => {
		if (layoutRoot() == null && tries++ < 60) {
			window.requestAnimationFrame(later);
			return;
		}
		if ($i != null) build();
		syncGrow();
	};
	window.setTimeout(later, 0);
}

mainRouter.on('change', syncGrow);
