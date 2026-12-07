/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent } from 'vue';
import type { AsyncComponentLoader } from 'vue';
import type { RouteDef } from '@/lib/nirax.js';
import { $i, iAmModerator } from '@/i.js';
import MkLoading from '@/pages/_loading_.vue';
import MkError from '@/pages/_error_.vue';
import PageTimeline from '@/pages/timeline.vue';
import { questUrlForStation } from '@/lojo/quest-links.js';

export const page = (loader: AsyncComponentLoader) => defineAsyncComponent({
	loader: loader,
	loadingComponent: MkLoading,
	errorComponent: MkError,
});

function chatPage(...args: Parameters<typeof page>) {
	return $i?.policies.chatAvailability !== 'unavailable' ? page(...args) : page(() => import('@/pages/not-found.vue'));
}

export const ROUTE_DEF = [{
	name: 'lojo-guides',
	path: '/guides/new',
	component: page(() => import('@/pages/lojo/guides/edit.vue')),
	loginRequired: true,
	query: {
		category: 'category',
	},
}, {
	name: 'lojo-guides',
	path: '/guides/:guideId/edit',
	component: page(() => import('@/pages/lojo/guides/edit.vue')),
	loginRequired: true,
}, {
	name: 'lojo-guides',
	path: '/guides/:guideId',
	component: page(() => import('@/pages/lojo/guides/detail.vue')),
}, {
	name: 'lojo-guides',
	path: '/guides',
	component: page(() => import('@/pages/lojo/guides/index.vue')),
}, {
	// 添加到主屏幕: step by step, for the device and browser this is. The card at boot links here.
	name: 'lojo-install',
	path: '/install',
	component: page(() => import('@/pages/lojo/install.vue')),
}, {
	// 「全部线路图」页 11-17 删了（创始人：首页已经不显示线路图了），旧地址到闯关。
	path: '/maps',
	redirect: () => '/quest',
}, {
	// 闯关新样子 (2026-11-21): one listening or reading exam of the road (/quest/exam/listening). Vocabulary is on /quest.
	name: 'lojo-ladder-exam',
	path: '/quest/exam/:line',
	component: page(() => import('@/pages/lojo/ladder-exam.vue')),
	loginRequired: true,
}, {
	// 成长 (园, the new 闯关, 2026-12-06): the static app /apps/yuan/ filling the whole screen, the entry in the bottom bar
	// and the sidebar. /quest below stays for the old 闯关 links (gates, 练习地图, 阅读整套卷).
	name: 'lojo-grow',
	path: '/grow',
	component: page(() => import('@/pages/lojo/grow.vue')),
	loginRequired: true,
}, {
	// 闯关: the road (闯关新样子, 2026-11-21) or, with ?map=practice (练习地图 in 小程序), the old chapter map with no hearts.
	// ?book=<slug> opens a book, ?level=<id> a level (both on the practice map).
	name: 'lojo-quest',
	path: '/quest',
	component: page(() => import('@/pages/lojo/quest.vue')),
	// Not loginRequired: a visitor gets the 闯关 door with 登录 / 注册 (quest.vue), not 「未找到」 (prod check 2026-11-10 Z1).
	query: {
		book: 'book',
		level: 'level',
		map: 'map',
	},
}, {
	// 生词本 moved out to its own mini app at /apps/wordbook/ (小程序搬出社区, 2026-11-12); the old address goes there.
	name: 'lojo-wordbook',
	path: '/wordbook',
	component: page(() => import('@/pages/lojo/to-app.vue')),
}, {
	// 创作台: the drafts 创作讲解 wrote (生产者视角, settings/create).
	name: 'lojo-create-home',
	path: '/create',
	component: page(() => import('@/pages/lojo/create.home.vue')),
	loginRequired: true,
}, {
	name: 'lojo-create-draft',
	path: '/create/drafts/:draftId',
	component: page(() => import('@/pages/lojo/create.draft.vue')),
	loginRequired: true,
}, {
	// 创作讲解 for one post: the button under posts while 生产者视角 is on.
	name: 'lojo-create',
	path: '/create/:noteId',
	component: page(() => import('@/pages/lojo/create.vue')),
	loginRequired: true,
}, {
	// 听写 moved out to its own mini app at /apps/dictation/ (小程序搬出社区, 2026-11-12), together with the free try
	// /dictation-try/; the old address goes there with its query (?gate=<attempt>&tag=… from a gate's result).
	name: 'lojo-dictation',
	path: '/dictation',
	component: page(() => import('@/pages/lojo/to-app.vue')),
}, {
	// 0 号线 · 机考打字 moved out to its own mini app at /apps/typing/ (小程序搬出社区, 2026-11-12); the old address
	// (bookmarks, old links, the app shell kept by the service worker) goes there with its query.
	name: 'lojo-typing',
	path: '/typing',
	component: page(() => import('@/pages/lojo/to-app.vue')),
}, {
	// A mini app's own address opened inside this app: only when a service worker from before 2026-11-12 still served
	// the app shell for it. Goes to the mini app's index.html, which no service worker takes over.
	name: 'lojo-to-app',
	path: '/apps/:path(*)',
	component: page(() => import('@/pages/lojo/to-app.vue')),
}, {
	// 5 号线 · 词汇 moved out to its own mini app at /apps/vocab/<stop> (小程序搬出社区, 2026-11-12); the old address
	// (/vocab/5.2?tab=practice&scope=all from 闯关) goes there with its query.
	name: 'lojo-vocab',
	path: '/vocab/:stop',
	component: page(() => import('@/pages/lojo/to-app.vue')),
}, {
	// 6 号线 · 语法 moved out to its own static mini app at /apps/grammar/<stop> (小程序搬出社区, 2026-11-12); the old
	// address (/grammar/6.2?section=s3 opens it at that part) goes there with its query. Its gate is /gate/ielts/6.2.
	name: 'lojo-grammar',
	path: '/grammar/:stop',
	component: page(() => import('@/pages/lojo/to-app.vue')),
}, {
	// 路线图下线（11-10）：/map 跳到闯关。旧的站号链接（/map#2.1）对得上某一关就打开那一关，对不上就到地图。
	// 线路图页（/map/<course>、/maps）11-17 删了，都到闯关；答题页 /gate/… 还在用（闯关、语法、词汇进关卡）。
	path: '/map',
	hash: 'station',
	redirect: props => questUrlForStation(props.get('station')),
}, {
	// 雅思线路图的另一个地址，同上
	path: '/map/ielts',
	hash: 'station',
	redirect: props => questUrlForStation(props.get('station')),
}, {
	// 其余课程的线路图（/map/toefl…）从没做好，页面 11-17 删了；旧链接到闯关，丢掉 #站号。
	path: '/map/:course',
	redirect: () => '/quest',
}, {
	// One gate (闯关) on a route map with gates: /gate/ielts/1.3. The paper, its recording and the mark.
	name: 'lojo-gate',
	path: '/gate/:course/:station',
	component: page(() => import('@/pages/lojo/gate.vue')),
	loginRequired: true,
}, {
	// The old 落脚地图 (rent, food, events, travel) was removed on 2026-11-17; old links go to 闯关.
	// A function redirect drops the old #building/... hash, which 闯关 does not use.
	path: '/lojo/map',
	redirect: () => '/quest',
}, {
	// Pre-Vibes addresses. Static redirects keep the query and #hash.
	path: '/lojo/guides/new',
	redirect: '/guides/new',
}, {
	path: '/lojo/guides/:guideId/edit',
	redirect: props => `/guides/${props.get('guideId')}/edit`,
}, {
	path: '/lojo/guides/:guideId',
	redirect: props => `/guides/${props.get('guideId')}`,
}, {
	path: '/lojo/guides',
	redirect: '/guides',
}, {
	path: '/lojo',
	redirect: '/map',
}, {
	name: 'index',
	path: '/',
	component: $i ? PageTimeline : page(() => import('@/pages/welcome.vue')),
}, {
	path: '/timeline',
	component: PageTimeline,
}, {
	path: '/@:username/pages/:pageName(*)',
	component: page(() => import('@/pages/page.vue')),
}, {
	path: '/@:acct/following',
	component: page(() => import('@/pages/user/following.vue')),
}, {
	path: '/@:acct/followers',
	component: page(() => import('@/pages/user/followers.vue')),
}, {
	name: 'user',
	path: '/@:acct/:page?',
	component: page(() => import('@/pages/user/index.vue')),
}, {
	name: 'note',
	path: '/notes/:noteId/:initialTab?',
	component: page(() => import('@/pages/note.vue')),
}, {
	name: 'list',
	path: '/list/:listId',
	component: page(() => import('@/pages/list.vue')),
}, {
	path: '/clips/:clipId',
	component: page(() => import('@/pages/clip.vue')),
}, {
	path: '/chat',
	component: chatPage(() => import('@/pages/chat/home.vue')),
	loginRequired: true,
}, {
	path: '/chat/user/:userId',
	component: chatPage(() => import('@/pages/chat/room.vue')),
	loginRequired: true,
}, {
	path: '/chat/room/:roomId',
	component: chatPage(() => import('@/pages/chat/room.vue')),
	loginRequired: true,
}, {
	path: '/chat/messages/:messageId',
	component: chatPage(() => import('@/pages/chat/message.vue')),
	loginRequired: true,
}, {
	path: '/instance-info/:host',
	component: page(() => import('@/pages/instance-info.vue')),
}, {
	name: 'settings',
	path: '/settings',
	component: page(() => import('@/pages/settings/index.vue')),
	loginRequired: true,
	children: [{
		path: '/profile',
		name: 'profile',
		component: page(() => import('@/pages/settings/profile.vue')),
	}, {
		path: '/avatar-decoration',
		name: 'avatarDecoration',
		component: page(() => import('@/pages/settings/avatar-decoration.vue')),
	}, {
		path: '/privacy',
		name: 'privacy',
		component: page(() => import('@/pages/settings/privacy.vue')),
	}, {
		path: '/emoji-palette',
		name: 'emoji-palette',
		component: page(() => import('@/pages/settings/emoji-palette.vue')),
	}, {
		path: '/drive',
		name: 'drive',
		component: page(() => import('@/pages/settings/drive.vue')),
	}, {
		path: '/drive/cleaner',
		name: 'drive',
		component: page(() => import('@/pages/settings/drive-cleaner.vue')),
	}, {
		path: '/notifications',
		name: 'notifications',
		component: page(() => import('@/pages/settings/notifications.vue')),
	}, {
		path: '/email',
		name: 'email',
		component: page(() => import('@/pages/settings/email.vue')),
	}, {
		path: '/security',
		name: 'security',
		component: page(() => import('@/pages/settings/security.vue')),
	}, {
		path: '/preferences',
		name: 'preferences',
		component: page(() => import('@/pages/settings/preferences.vue')),
	}, {
		path: '/theme/install',
		name: 'theme',
		component: page(() => import('@/pages/settings/theme.install.vue')),
	}, {
		path: '/theme/manage',
		name: 'theme',
		component: page(() => import('@/pages/settings/theme.manage.vue')),
	}, {
		path: '/theme',
		name: 'theme',
		component: page(() => import('@/pages/settings/theme.vue')),
	}, {
		path: '/navbar',
		name: 'navbar',
		component: page(() => import('@/pages/settings/navbar.vue')),
	}, {
		path: '/statusbar',
		name: 'statusbar',
		component: page(() => import('@/pages/settings/statusbar.vue')),
	}, {
		path: '/sounds',
		name: 'sounds',
		component: page(() => import('@/pages/settings/sounds.vue')),
	}, {
		path: '/plugin/install',
		name: 'plugin',
		component: page(() => import('@/pages/settings/plugin.install.vue')),
	}, {
		path: '/plugin',
		name: 'plugin',
		component: page(() => import('@/pages/settings/plugin.vue')),
	}, {
		path: '/account-data',
		name: 'account-data',
		component: page(() => import('@/pages/settings/account-data.vue')),
	}, {
		path: '/mute-block',
		name: 'mute-block',
		component: page(() => import('@/pages/settings/mute-block.vue')),
	}, {
		path: '/connect',
		name: 'connect',
		component: page(() => import('@/pages/settings/connect.vue')),
	}, {
		path: '/apps',
		name: 'connect',
		component: page(() => import('@/pages/settings/apps.vue')),
	}, {
		path: '/webhook/edit/:webhookId',
		name: 'connect',
		component: page(() => import('@/pages/settings/webhook.edit.vue')),
	}, {
		path: '/webhook/new',
		name: 'connect',
		component: page(() => import('@/pages/settings/webhook.new.vue')),
	}, {
		path: '/deck',
		name: 'deck',
		component: page(() => import('@/pages/settings/deck.vue')),
	}, {
		path: '/custom-css',
		name: 'preferences',
		component: page(() => import('@/pages/settings/custom-css.vue')),
	}, {
		path: '/profiles',
		name: 'profiles',
		component: page(() => import('@/pages/settings/profiles.vue')),
	}, {
		path: '/accounts',
		name: 'profile',
		component: page(() => import('@/pages/settings/accounts.vue')),
	}, {
		path: '/other',
		name: 'other',
		component: page(() => import('@/pages/settings/other.vue')),
	}, {
		path: '/agent',
		name: 'agent',
		component: page(() => import('@/pages/settings/agent.vue')),
	}, {
		path: '/create',
		name: 'create',
		component: page(() => import('@/pages/settings/create.vue')),
	}, {
		path: '/',
		component: page(() => import('@/pages/_empty_.vue')),
	}],
}, {
	path: '/reset-password/:token?',
	component: page(() => import('@/pages/reset-password.vue')),
}, {
	path: '/signup-complete/:code',
	component: page(() => import('@/pages/signup-complete.vue')),
}, {
	path: '/verify-email/:code',
	component: page(() => import('@/pages/verify-email.vue')),
}, {
	path: '/announcements',
	component: page(() => import('@/pages/announcements.vue')),
}, {
	path: '/announcements/:announcementId',
	component: page(() => import('@/pages/announcement.vue')),
}, {
	// 《公会守则》（新手前三分钟，2026-11-11）：注册弹窗和存档表单链到这里，没登录也能看
	path: '/guild-rules',
	component: page(() => import('@/pages/lojo/guild-rules.vue')),
}, {
	path: '/about',
	component: page(() => import('@/pages/about.vue')),
	hash: 'initialTab',
}, {
	path: '/contact',
	component: page(() => import('@/pages/contact.vue')),
}, {
	path: '/about-misskey',
	component: page(() => import('@/pages/about-misskey.vue')),
}, {
	path: '/invite',
	name: 'invite',
	component: page(() => import('@/pages/invite.vue')),
}, {
	path: '/ads',
	component: page(() => import('@/pages/ads.vue')),
}, {
	path: '/theme-editor',
	component: page(() => import('@/pages/theme-editor.vue')),
	loginRequired: true,
}, {
	path: '/roles/:roleId',
	component: page(() => import('@/pages/role.vue')),
}, {
	path: '/user-tags/:tag',
	component: page(() => import('@/pages/user-tag.vue')),
}, {
	path: '/explore',
	component: page(() => import('@/pages/explore.vue')),
	hash: 'initialTab',
}, {
	path: '/search',
	component: page(() => import('@/pages/search.vue')),
	query: {
		q: 'query',
		userId: 'userId',
		username: 'username',
		host: 'host',
		channel: 'channel',
		type: 'type',
		origin: 'origin',
	},
}, {
	// Legacy Compatibility
	path: '/authorize-follow',
	redirect: '/lookup',
	loginRequired: true,
}, {
	// Mastodon Compatibility
	path: '/authorize_interaction',
	redirect: '/lookup',
	loginRequired: true,
}, {
	path: '/lookup',
	component: page(() => import('@/pages/lookup.vue')),
	loginRequired: true,
}, {
	path: '/share',
	component: page(() => import('@/pages/share.vue')),
	loginRequired: true,
}, {
	path: '/api-console',
	component: page(() => import('@/pages/api-console.vue')),
	loginRequired: true,
}, {
	path: '/scratchpad',
	component: page(() => import('@/pages/scratchpad.vue')),
}, {
	path: '/preview',
	component: page(() => import('@/pages/preview.vue')),
}, {
	path: '/auth/:token',
	component: page(() => import('@/pages/auth.vue')),
}, {
	path: '/miauth/:session',
	component: page(() => import('@/pages/miauth.vue')),
	query: {
		callback: 'callback',
		name: 'name',
		icon: 'icon',
		permission: 'permission',
	},
}, {
	path: '/oauth/authorize',
	component: page(() => import('@/pages/oauth.vue')),
}, {
	path: '/tags/:tag',
	component: page(() => import('@/pages/tag.vue')),
}, {
	path: '/pages/new',
	component: page(() => import('@/pages/page-editor/page-editor.vue')),
	loginRequired: true,
}, {
	path: '/pages/edit/:initPageId',
	component: page(() => import('@/pages/page-editor/page-editor.vue')),
	loginRequired: true,
}, {
	path: '/pages',
	component: page(() => import('@/pages/pages.vue')),
}, {
	path: '/play/:id/edit',
	component: page(() => import('@/pages/flash/flash-edit.vue')),
	loginRequired: true,
}, {
	path: '/play/new',
	component: page(() => import('@/pages/flash/flash-edit.vue')),
	loginRequired: true,
}, {
	path: '/play/:id',
	component: page(() => import('@/pages/flash/flash.vue')),
}, {
	path: '/play',
	component: page(() => import('@/pages/flash/flash-index.vue')),
}, {
	path: '/gallery/:postId/edit',
	component: page(() => import('@/pages/gallery/edit.vue')),
	loginRequired: true,
}, {
	path: '/gallery/new',
	component: page(() => import('@/pages/gallery/edit.vue')),
	loginRequired: true,
}, {
	path: '/gallery/:postId',
	component: page(() => import('@/pages/gallery/post.vue')),
}, {
	path: '/gallery',
	component: page(() => import('@/pages/gallery/index.vue')),
}, {
	path: '/channels/:channelId/edit',
	component: page(() => import('@/pages/channel-editor.vue')),
	loginRequired: true,
}, {
	path: '/channels/new',
	component: page(() => import('@/pages/channel-editor.vue')),
	loginRequired: true,
}, {
	path: '/channels/:channelId',
	component: page(() => import('@/pages/channel.vue')),
}, {
	path: '/channels',
	component: page(() => import('@/pages/channels.vue')),
}, {
	path: '/custom-emojis-manager',
	component: page(() => import('@/pages/custom-emojis-manager.vue')),
}, {
	path: '/avatar-decorations',
	name: 'avatarDecorations',
	component: page(() => import('@/pages/avatar-decorations.vue')),
}, {
	path: '/registry/keys/:domain/:path(*)?',
	component: page(() => import('@/pages/registry.keys.vue')),
}, {
	path: '/registry/value/:domain/:path(*)?',
	component: page(() => import('@/pages/registry.value.vue')),
}, {
	path: '/registry',
	component: page(() => import('@/pages/registry.vue')),
}, {
	path: '/install-extentions',
	redirect: '/install-extensions',
	loginRequired: true,
}, {
	path: '/install-extensions',
	component: page(() => import('@/pages/install-extensions.vue')),
	loginRequired: true,
}, {
	path: '/admin/user/:userId',
	component: iAmModerator ? page(() => import('@/pages/admin-user.vue')) : page(() => import('@/pages/not-found.vue')),
}, {
	path: '/admin/file/:fileId',
	component: iAmModerator ? page(() => import('@/pages/admin-file.vue')) : page(() => import('@/pages/not-found.vue')),
}, {
	path: '/admin',
	component: iAmModerator ? page(() => import('@/pages/admin/index.vue')) : page(() => import('@/pages/not-found.vue')),
	children: [{
		path: '/overview',
		name: 'overview',
		component: page(() => import('@/pages/admin/overview.vue')),
	}, {
		// Vibes: the daily stability report from the anonymous start-up records.
		path: '/stability',
		name: 'vibesStability',
		component: page(() => import('@/pages/lojo/stability.vue')),
	}, {
		// Vibes: Vibi's allowance and gem ledger for any learner (admins only, like its API).
		path: '/gems',
		name: 'vibesGems',
		component: page(() => import('@/pages/lojo/gems-admin.vue')),
	}, {
		path: '/users',
		name: 'users',
		component: page(() => import('@/pages/admin/users.vue')),
	}, {
		path: '/emojis',
		name: 'emojis',
		component: page(() => import('@/pages/custom-emojis-manager.vue')),
	}, {
		path: '/emojis2',
		name: 'emojis2',
		component: page(() => import('@/pages/admin/custom-emojis-manager2.vue')),
	}, {
		path: '/avatar-decorations',
		name: 'avatarDecorations',
		component: page(() => import('@/pages/avatar-decorations.vue')),
	}, {
		path: '/federation-job-queue',
		name: 'federationJobQueue',
		component: page(() => import('@/pages/admin/federation-job-queue.vue')),
	}, {
		path: '/job-queue',
		name: 'jobQueue',
		component: page(() => import('@/pages/admin/job-queue.vue')),
	}, {
		path: '/files',
		name: 'files',
		component: page(() => import('@/pages/admin/files.vue')),
	}, {
		path: '/federation',
		name: 'federation',
		component: page(() => import('@/pages/admin/federation.vue')),
	}, {
		path: '/announcements',
		name: 'announcements',
		component: page(() => import('@/pages/admin/announcements.vue')),
	}, {
		path: '/ads',
		name: 'ads',
		component: page(() => import('@/pages/admin/ads.vue')),
	}, {
		path: '/roles/:id/edit',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.edit.vue')),
	}, {
		path: '/roles/new',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.edit.vue')),
	}, {
		path: '/roles/:id',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.role.vue')),
	}, {
		path: '/roles',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.vue')),
	}, {
		path: '/database',
		name: 'database',
		component: page(() => import('@/pages/admin/database.vue')),
	}, {
		path: '/abuses',
		name: 'abuses',
		component: page(() => import('@/pages/admin/abuses.vue')),
	}, {
		path: '/modlog',
		name: 'modlog',
		component: page(() => import('@/pages/admin/modlog.vue')),
	}, {
		path: '/settings',
		name: 'settings',
		component: page(() => import('@/pages/admin/settings.vue')),
	}, {
		path: '/branding',
		name: 'branding',
		component: page(() => import('@/pages/admin/branding.vue')),
	}, {
		path: '/moderation',
		name: 'moderation',
		component: page(() => import('@/pages/admin/moderation.vue')),
	}, {
		path: '/email-settings',
		name: 'email-settings',
		component: page(() => import('@/pages/admin/email-settings.vue')),
	}, {
		path: '/object-storage',
		name: 'object-storage',
		component: page(() => import('@/pages/admin/object-storage.vue')),
	}, {
		path: '/security',
		name: 'security',
		component: page(() => import('@/pages/admin/security.vue')),
	}, {
		path: '/relays',
		name: 'relays',
		component: page(() => import('@/pages/admin/relays.vue')),
	}, {
		path: '/external-services',
		name: 'external-services',
		component: page(() => import('@/pages/admin/external-services.vue')),
	}, {
		path: '/performance',
		name: 'performance',
		component: page(() => import('@/pages/admin/performance.vue')),
	}, {
		path: '/invites',
		name: 'invites',
		component: page(() => import('@/pages/admin/invites.vue')),
	}, {
		path: '/abuse-report-notification-recipient',
		name: 'abuse-report-notification-recipient',
		component: page(() => import('@/pages/admin/abuse-report/notification-recipient.vue')),
	}, {
		path: '/system-webhook',
		name: 'system-webhook',
		component: page(() => import('@/pages/admin/system-webhook.vue')),
	}, {
		path: '/',
		component: page(() => import('@/pages/_empty_.vue')),
	}],
}, {
	// 交 / 管理毕业作品：资料页「学习」标签的本人管理页（2026-11-17 从个人主页小程序 /apps/works/ 搬进社区）
	path: '/my/learn',
	component: page(() => import('@/pages/lojo/learn-manage.vue')),
	loginRequired: true,
}, {
	path: '/my/notifications',
	component: page(() => import('@/pages/notifications.vue')),
	loginRequired: true,
}, {
	path: '/my/favorites',
	component: page(() => import('@/pages/favorites.vue')),
	loginRequired: true,
}, {
	path: '/my/achievements',
	component: page(() => import('@/pages/achievements.vue')),
	loginRequired: true,
}, {
	path: '/my/drive/folder/:folder',
	component: page(() => import('@/pages/drive.vue')),
	loginRequired: true,
}, {
	path: '/my/drive',
	component: page(() => import('@/pages/drive.vue')),
	loginRequired: true,
}, {
	path: '/my/drive/file/:fileId',
	component: page(() => import('@/pages/drive.file.vue')),
	loginRequired: true,
}, {
	path: '/my/follow-requests',
	component: page(() => import('@/pages/follow-requests.vue')),
	loginRequired: true,
}, {
	path: '/my/lists/:listId',
	component: page(() => import('@/pages/my-lists/list.vue')),
	loginRequired: true,
}, {
	path: '/my/lists',
	component: page(() => import('@/pages/my-lists/index.vue')),
	loginRequired: true,
}, {
	path: '/my/clips',
	component: page(() => import('@/pages/my-clips/index.vue')),
	loginRequired: true,
}, {
	path: '/my/antennas/create',
	component: page(() => import('@/pages/my-antennas/create.vue')),
	loginRequired: true,
}, {
	path: '/my/antennas/:antennaId',
	component: page(() => import('@/pages/my-antennas/edit.vue')),
	loginRequired: true,
}, {
	path: '/my/antennas',
	component: page(() => import('@/pages/my-antennas/index.vue')),
	loginRequired: true,
}, {
	path: '/timeline/list/:listId',
	component: page(() => import('@/pages/user-list-timeline.vue')),
	loginRequired: true,
}, {
	path: '/timeline/antenna/:antennaId',
	component: page(() => import('@/pages/antenna-timeline.vue')),
	loginRequired: true,
}, {
	path: '/clicker',
	component: page(() => import('@/pages/clicker.vue')),
	loginRequired: true,
}, {
	path: '/games',
	component: page(() => import('@/pages/games.vue')),
	loginRequired: false,
}, {
	path: '/bubble-game',
	component: page(() => import('@/pages/drop-and-fusion.vue')),
	loginRequired: true,
}, {
	path: '/reversi',
	component: page(() => import('@/pages/reversi/index.vue')),
	loginRequired: false,
}, {
	path: '/reversi/g/:gameId',
	component: page(() => import('@/pages/reversi/game.vue')),
	loginRequired: false,
}, {
	path: '/qr',
	component: page(() => import('@/pages/qr.vue')),
	loginRequired: true,
}, {
	path: '/debug',
	component: page(() => import('@/pages/debug.vue')),
	loginRequired: false,
}, {
	// テスト用リダイレクト設定。ログイン中ユーザのプロフィールにリダイレクトする
	path: '/redirect-test',
	redirect: $i ? `@${$i.username}` : '/',
	loginRequired: true,
}, {
	path: '/:(*)',
	component: page(() => import('@/pages/not-found.vue')),
}] as const satisfies RouteDef[];
