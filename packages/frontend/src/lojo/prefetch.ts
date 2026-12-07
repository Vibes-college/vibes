/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { firstContentShown } from '@/lojo/early-api.js';
import { preloadLaterUi } from '@/lojo/later-ui.js';

// Vibes runs in Hong Kong, and from mainland China each round trip takes about 0.2 s (measured 2026-10-24).
// A page whose code is not downloaded yet needs several round trips on the first tap, so once the app is idle,
// download the pages people open most. These are the same modules the router loads, so later taps reuse them.
const signedInPages = [
	() => import('@/pages/note.vue'),
	() => import('@/pages/user/index.vue'),
	() => import('@/pages/user/home.vue'),
	() => import('@/pages/notifications.vue'),
	() => import('@/pages/explore.vue'),
	() => import('@/pages/search.vue'),
	() => import('@/pages/settings/index.vue'),
	() => import('@/pages/settings/profile.vue'),
	// the IELTS route pack comes from the server since 2026-11-17 (lojo/content-pack.ts): fetch it and keep a copy, so the
	// first gate page draws without waiting (with a copy already kept, this only checks it is still the version in use)
	() => import('@/lojo/content-pack.js').then(m => m.loadCourse('ielts')),
	// the bottom bar's 攻略 tab (the route-map page and its map code were also here until the page was removed, 2026-11-17)
	() => import('@/pages/lojo/guides/index.vue'),
	() => import('@/pages/lojo/guides/detail.vue'),
	// 成长 (/grow, the 园 garden): load it hidden in the background so tapping the seedling only shows it (2026-12-07,
	// the founder: "点进 grow 板块还需要加载……肯定是不需要加载、零延迟的呀"). It draws nothing while hidden; see lojo/grow-frame.ts.
	() => import('@/pages/lojo/grow.vue'),
	() => import('@/lojo/grow-frame.js').then(m => m.preloadGrow()),
];

const visitorPages = [
	() => import('@/pages/note.vue'),
	() => import('@/pages/user/index.vue'),
	() => import('@/pages/user/home.vue'),
	() => import('@/components/MkSignupDialog.vue'),
];

function whenIdle(run: () => void): void {
	if (typeof globalThis.requestIdleCallback === 'function') {
		globalThis.requestIdleCallback(run, { timeout: 4000 });
	} else {
		window.setTimeout(run, 2000); // Safari has no requestIdleCallback
	}
}

// 2026-11-10: on 闯关 (/quest) there is no list, so the 10 s fallback fired while the game was still loading, and on a
// phone ~130 files took the line from the map (41 s to the map in a measured run). There, wait for the game to say its map
// is drawn (quest.vue / LojoQuestInstant.ts send 'vibes:quest-ready') plus 3 s, or 30 s at most.
function firstScreenShown(): { shown: Promise<unknown>; fallbackMs: number } {
	if (!window.location.pathname.startsWith('/quest')) return { shown: firstContentShown, fallbackMs: 10000 };
	const shown = new Promise<void>(resolve => {
		if ((window as unknown as { vibesQuestReady?: boolean }).vibesQuestReady) resolve();
		else window.addEventListener('vibes:quest-ready', () => resolve(), { once: true });
	}).then(() => new Promise(resolve => window.setTimeout(resolve, 3000)));
	return { shown, fallbackMs: 30000 };
}

export function prefetchCommonPages(signedIn: boolean): void {
	const { shown, fallbackMs } = firstScreenShown();
	// The post form, emoji picker, menus and dialogs are small and the first tap needs them, so they go first: as soon as
	// the first list is on screen (or after 10 s).
	Promise.race([shown, new Promise(resolve => window.setTimeout(resolve, fallbackMs))]).then(() => whenIdle(() => preloadLaterUi(signedIn)));

	// 2026-11-09: started right after the app appeared, these ~85 files took the line from the first page's notes and
	// pictures on a slow phone network. Now they wait until the first list has arrived and 2 more seconds have passed for
	// its posts, avatars and pictures to show (or 10 s at most).
	const listShown = shown.then(() => new Promise(resolve => window.setTimeout(resolve, 2000)));
	Promise.race([listShown, new Promise(resolve => window.setTimeout(resolve, fallbackMs))]).then(() => whenIdle(() => {
		for (const load of signedIn ? signedInPages : visitorPages) {
			// A failed prefetch only means the page downloads on its first tap, as before.
			load().catch(() => {});
		}
	}));
}
