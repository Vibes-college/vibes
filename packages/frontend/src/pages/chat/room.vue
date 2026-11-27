<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :tab="tab" :reversed="tab === 'chat'" :tabs="headerTabs" :actions="headerActions" :back="headerBack" autoHideNavigation collapsedNavigation @update:tab="switchTab">
	<div v-if="tab === 'chat'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<div class="_gaps">
			<div v-if="initializing">
				<MkLoading/>
			</div>

			<MkResult v-else-if="fetchError != null" :type="fetchError"/>

			<div v-else-if="messages.length === 0">
				<div class="_gaps" style="text-align: center;">
					<div>{{ i18n.ts._chat.noMessagesYet }}</div>
					<template v-if="user">
						<div v-if="user.chatScope === 'followers'">{{ i18n.ts._chat.thisUserAllowsChatOnlyFromFollowers }}</div>
						<div v-else-if="user.chatScope === 'following'">{{ i18n.ts._chat.thisUserAllowsChatOnlyFromFollowing }}</div>
						<div v-else-if="user.chatScope === 'mutual'">{{ i18n.ts._chat.thisUserAllowsChatOnlyFromMutualFollowing }}</div>
						<div v-else-if="user.chatScope === 'none'">{{ i18n.ts._chat.thisUserNotAllowedChatAnyone }}</div>
					</template>
					<template v-else-if="room">
						<div>{{ i18n.ts._chat.inviteUserToChat }}</div>
					</template>
				</div>
			</div>

			<div v-else ref="timelineEl" class="_gaps">
				<div v-if="canFetchMore">
					<MkButton :class="$style.more" :wait="moreFetching" primary rounded @click="fetchMore">{{ i18n.ts.loadMore }}</MkButton>
				</div>

				<TransitionGroup
					:enterActiveClass="prefer.s.animation ? $style.transition_x_enterActive : ''"
					:leaveActiveClass="prefer.s.animation ? $style.transition_x_leaveActive : ''"
					:enterFromClass="prefer.s.animation ? $style.transition_x_enterFrom : ''"
					:leaveToClass="prefer.s.animation ? $style.transition_x_leaveTo : ''"
					:moveClass="prefer.s.animation ? $style.transition_x_move : ''"
					tag="div" class="_gaps"
				>
					<template v-for="item in timeline.toReversed()" :key="item.id">
						<XMessage v-if="item.type === 'item'" :message="item.data" :data-msg-id="item.data.id" :class="{ [$style.cited]: citeFlash === item.data.id }"/>
						<!-- Vibes 学习档案: under the message a line in the 档案 was noted from, after 「看原话」 -->
						<div v-if="item.type === 'item' && cited != null && cited.msgId === item.data.id" :class="$style.citeTag"><i class="ti ti-notebook"></i>{{ vt.archive.citeTag(cited.text) }}</div>
						<div v-else-if="item.type === 'date'" :class="$style.dateDivider">
							<span><i class="ti ti-chevron-up"></i> {{ item.nextText }}</span>
							<span style="height: 1em; width: 1px; background: var(--MI_THEME-divider);"></span>
							<span>{{ item.prevText }} <i class="ti ti-chevron-down"></i></span>
						</div>
					</template>
				</TransitionGroup>
			</div>

			<div v-if="user && (!user.canChat || user.host !== null)">
				<MkInfo warn>{{ i18n.ts._chat.chatNotAvailableInOtherAccount }}</MkInfo>
			</div>

			<MkInfo v-if="$i.policies.chatAvailability !== 'available'" warn>{{ $i.policies.chatAvailability === 'readonly' ? i18n.ts._chat.chatIsReadOnlyForThisAccountOrServer : i18n.ts._chat.chatNotAvailableForThisAccountOrServer }}</MkInfo>
		</div>
	</div>

	<!-- Vibes: the private-message 「任务」 tab, only in the chat with Vibi (lojo/plan/PlanTab.vue). -->
	<XPlanTab v-else-if="tab === 'tasks' && isTutorChat && user" :tutor="user" @talk="talkToVibi"/>
	<!-- Vibes 学习档案: the 「档案」 tab, only in the chat with Momo (lojo/archive/ArchiveTab.vue). -->
	<XArchiveTab v-else-if="tab === 'notes' && isTutorChat && user" @talk="talkFromNotes" @cite="citeFromNotes" @tasks="switchTab('tasks')"/>

	<div v-else-if="tab === 'search'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<XSearch :userId="userId" :roomId="roomId"/>
	</div>

	<div v-else-if="tab === 'members'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<XMembers v-if="room != null" :room="room" @inviteUser="inviteUser"/>
	</div>

	<div v-else-if="tab === 'info'" class="_spacer" style="--MI_SPACER-w: 700px;">
		<XInfo v-if="room != null" :room="room"/>
	</div>

	<template #footer>
		<div v-if="tab === 'chat'" :class="$style.footer">
			<!-- Vibes 学习档案: back to the 档案 after 「看原话」 or 「不对，改一下」 there -->
			<Transition :enterFromClass="$style.backOff" :leaveToClass="$style.backOff">
				<button v-if="fromNotes" :class="$style.backPill" data-back-to-notes @click="switchTab('notes')"><i class="ti ti-arrow-left"></i>{{ vt.archive.back }}</button>
			</Transition>
			<!-- Vibes: the other side is writing a reply (an AI tutor sends this before it answers). -->
			<div v-if="user" :class="$style.typing" role="status">
				<span v-if="otherTyping" class="_acrylic" :class="$style.typingPill"><MkUserName :user="user"/> {{ vt.chat.typing }}<MkEllipsis :static="!prefer.s.animation"/></span>
			</div>
			<div class="_gaps">
				<Transition name="fade">
					<div v-show="showIndicator" :class="$style.new">
						<button class="_buttonPrimary" :class="$style.newButton" @click="onIndicatorClick">
							<i class="fas ti-fw fa-arrow-circle-down" :class="$style.newIcon"></i>{{ i18n.ts._chat.newMessage }}
						</button>
					</div>
				</Transition>
				<!-- Vibes: in a chat with an AI tutor, a notice only when the allowance is used up or the whole site is paused;
				the everyday usage is in the ⋯ menu (lojo/tutor/VibiUsageSheet.vue). -->
				<XVibiUsage v-if="initialized && isTutorChat" :tick="messages.length"/>
				<XForm v-if="initialized" :user="user" :room="room" :placeholder="isTutorChat ? vt.chat.placeholder(myTutorName) : undefined" :prefill="prefill"/>
			</div>
		</div>
	</template>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref, watch, useTemplateRef, computed, defineAsyncComponent, nextTick, onMounted, onBeforeUnmount, onDeactivated, onActivated } from 'vue';
import * as Misskey from 'misskey-js';
import { getScrollContainer } from '@@/js/scroll.js';
import XMessage from './XMessage.vue';
import XForm from './room.form.vue';
import XSearch from './room.search.vue';
import XMembers from './room.members.vue';
import XInfo from './room.info.vue';
import XVibiUsage from '@/lojo/tutor/VibiUsage.vue';
import { planStrings } from '@/lojo/plan/strings.js';
import type { MenuItem } from '@/types/menu.js';
import type { PageHeaderItem } from '@/types/page-header.js';
import * as os from '@/os.js';
import { useStream } from '@/stream.js';
import * as sound from '@/utility/sound.js';
import { i18n } from '@/i18n.js';
import { ensureSignin } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { definePage } from '@/page.js';
import { prefer } from '@/preferences.js';
import MkButton from '@/components/MkButton.vue';
import { mainRouter, useRouter } from '@/router.js';
import { useMutationObserver } from '@/composables/use-mutation-observer.js';
import MkInfo from '@/components/MkInfo.vue';
import { makeDateSeparatedTimelineComputedRef } from '@/utility/timeline-date-separate.js';
import { isZhUi, vt } from '@/lojo/locales/index.js';
import { myTutorName, personaNameFor } from '@/lojo/tutor/persona.js';
import { openMomoEdit } from '@/lojo/tutor/momo-setup.js';
import { vibiShown } from '@/lojo/agent/state.js';
import { loadTutorMode, modeAccent, modesAvailable, openModeMenu } from '@/lojo/tutor/mode.js';

const $i = ensureSignin();
const router = useRouter();

const props = defineProps<{
	userId?: string;
	roomId?: string;
}>();

export type NormalizedChatMessage = Omit<Misskey.entities.ChatMessageLite, 'fromUser' | 'reactions'> & {
	fromUser: Misskey.entities.UserLite;
	reactions: (Misskey.entities.ChatMessageLite['reactions'][number] & {
		user: Misskey.entities.UserLite;
	})[];
};

const initializing = ref(false);
const initialized = ref(false);
const fetchError = ref<'notFound' | 'error' | null>(null);
const moreFetching = ref(false);
const messages = ref<NormalizedChatMessage[]>([]);
const canFetchMore = ref(false);
const user = ref<Misskey.entities.UserDetailed | null>(null);
// Vibes: AI tutor accounts get their title after the name. The title is set in one place on the server
// (tutorPublic.title in packages/backend/src/misc/lojo-tutor.ts); empty means only the name. No 「AI」 badge (founder,
// 2026-11-11: too ugly, and the tutor's profile already says it is an AI).
const tutorIds = ref<string[]>([]);
const tutorTitle = ref('');
misskeyApi('lojo/tutor/public').then(res => { tutorIds.value = res.ids; tutorTitle.value = res.title; }, () => {});
const isTutorChat = computed(() => user.value != null && tutorIds.value.includes(user.value.id));
// Vibes 聊天模式: in her chat, her name opens 「<名字> 怎么回你」 (lojo/tutor/mode.ts).
watch(isTutorChat, on => { if (on) void loadTutorMode(true); }, { immediate: true });
// The AI's title only in the Chinese UI; in other languages just the name (founder, 2026-11-11: English shows only "Vibi").
const showTutorTitle = isZhUi;
const room = ref<Misskey.entities.ChatRoom | null>(null);
const connection = ref<Misskey.IChannelConnection<Misskey.Channels['chatUser']> | Misskey.IChannelConnection<Misskey.Channels['chatRoom']> | null>(null);
const showIndicator = ref(false);
const timelineEl = useTemplateRef('timelineEl');
const timeline = makeDateSeparatedTimelineComputedRef(messages);

// Vibes: shown until the reply arrives, or for 8 seconds after the last "typing" signal.
const TYPING_SHOWN_MS = 8000;
const otherTyping = ref(false);
let typingTimer: number | null = null;

function onTyping(ctx: Parameters<Misskey.Channels['chatUser']['events']['typing']>[0]) {
	if (user.value == null || ctx.userId !== user.value.id) return;
	otherTyping.value = true;
	if (typingTimer != null) window.clearTimeout(typingTimer);
	typingTimer = window.setTimeout(stopTyping, TYPING_SHOWN_MS);
}

function stopTyping() {
	otherTyping.value = false;
	if (typingTimer != null) window.clearTimeout(typingTimer);
	typingTimer = null;
}

const SCROLL_HEAD_THRESHOLD = 200;

// column-reverseなので本来はスクロール位置の最下部への追従は不要なはずだが、おそらくブラウザのバグにより、最下部にスクロールした状態でも追従されない場合がある(スクロール位置が少数になることがあるのが関わっていそう)
// そのため補助としてMutationObserverを使って追従を行う
useMutationObserver(timelineEl, {
	subtree: true,
	childList: true,
	attributes: false,
}, () => {
	const scrollContainer = getScrollContainer(timelineEl.value)!;
	// column-reverseなのでscrollTopは負になる
	if (-scrollContainer.scrollTop < SCROLL_HEAD_THRESHOLD) {
		scrollContainer.scrollTo({
			top: 0,
			behavior: 'instant',
		});
	}
});

function normalizeMessage(message: Misskey.entities.ChatMessageLite | Misskey.entities.ChatMessage): NormalizedChatMessage {
	return {
		...message,
		fromUser: message.fromUser ?? (message.fromUserId === $i.id ? $i : user.value!),
		reactions: message.reactions.map(record => ({
			...record,
			user: record.user ?? (message.fromUserId === $i.id ? user.value! : $i),
		})),
	};
}

function toFetchError(err: unknown): 'notFound' | 'error' {
	const code = (err as { code?: string } | null)?.code;
	return code === 'NO_SUCH_ROOM' || code === 'NO_SUCH_USER' ? 'notFound' : 'error';
}

async function initialize() {
	const LIMIT = 20;

	if (initializing.value) return;

	initializing.value = true;
	initialized.value = false;
	fetchError.value = null;

	if (props.userId) {
		const result = await Promise.all([
			misskeyApi('users/show', { userId: props.userId }),
			misskeyApi('chat/messages/user-timeline', { userId: props.userId, limit: LIMIT }),
		]).catch(err => {
			fetchError.value = toFetchError(err);
			return null;
		});

		if (result == null) {
			initializing.value = false;
			return;
		}

		const [u, m] = result;

		user.value = u;
		messages.value = m.map(x => normalizeMessage(x));

		if (messages.value.length === LIMIT) {
			canFetchMore.value = true;
		}

		connection.value = useStream().useChannel('chatUser', {
			otherId: user.value.id,
		});
		connection.value.on('message', onMessage);
		connection.value.on('deleted', onDeleted);
		connection.value.on('react', onReact);
		connection.value.on('unreact', onUnreact);
		connection.value.on('typing', onTyping);
	} else if (props.roomId) {
		const [rResult, mResult] = await Promise.allSettled([
			misskeyApi('chat/rooms/show', { roomId: props.roomId }),
			misskeyApi('chat/messages/room-timeline', { roomId: props.roomId, limit: LIMIT }),
		]);

		if (rResult.status === 'rejected') {
			fetchError.value = toFetchError(rResult.reason);
			initializing.value = false;
			return;
		}

		const r = rResult.value as Misskey.entities.ChatRoomsShowResponse;

		if (r.invitationExists) {
			const confirm = await os.confirm({
				type: 'question',
				title: r.name,
				text: i18n.ts._chat.youAreNotAMemberOfThisRoomButInvited + '\n' + i18n.ts._chat.doYouAcceptInvitation,
			});
			if (confirm.canceled) {
				initializing.value = false;
				router.push('/chat');
				return;
			} else {
				await os.apiWithDialog('chat/rooms/join', { roomId: r.id });
				initializing.value = false;
				initialize();
				return;
			}
		}

		// ルーム情報は取れても、タイムラインの取得だけ失敗することがある（通信エラーなど）
		if (mResult.status === 'rejected') {
			fetchError.value = toFetchError(mResult.reason);
			initializing.value = false;
			return;
		}

		const m = mResult.value as Misskey.entities.ChatMessagesRoomTimelineResponse;

		room.value = r;
		messages.value = m.map(x => normalizeMessage(x));

		if (messages.value.length === LIMIT) {
			canFetchMore.value = true;
		}

		connection.value = useStream().useChannel('chatRoom', {
			roomId: room.value.id,
		});
		connection.value.on('message', onMessage);
		connection.value.on('deleted', onDeleted);
		connection.value.on('react', onReact);
		connection.value.on('unreact', onUnreact);
	}

	window.document.addEventListener('visibilitychange', onVisibilitychange);

	initialized.value = true;
	initializing.value = false;
}

let isActivated = true;

onActivated(() => {
	isActivated = true;
});

onDeactivated(() => {
	isActivated = false;
});

async function fetchMore() {
	const LIMIT = 30;

	moreFetching.value = true;

	const newMessages = props.userId ? await misskeyApi('chat/messages/user-timeline', {
		userId: user.value!.id,
		limit: LIMIT,
		untilId: messages.value[messages.value.length - 1].id,
	}) : await misskeyApi('chat/messages/room-timeline', {
		roomId: room.value!.id,
		limit: LIMIT,
		untilId: messages.value[messages.value.length - 1].id,
	});

	messages.value.push(...newMessages.map(x => normalizeMessage(x)));

	canFetchMore.value = newMessages.length === LIMIT;
	moreFetching.value = false;
}

function onMessage(message: Misskey.entities.ChatMessageLite) {
	sound.playMisskeySfx('chatMessage');

	if (message.fromUserId === user.value?.id) stopTyping();
	messages.value.unshift(normalizeMessage(message));

	// TODO: DOM的にバックグラウンドになっていないかどうかも考慮する
	if (message.fromUserId !== $i.id && !window.document.hidden && isActivated) {
		connection.value?.send('read', {
			id: message.id,
		});
	}

	if (message.fromUserId !== $i.id) {
		//notifyNewMessage();
	}
}

function onDeleted(id: string) {
	const index = messages.value.findIndex(m => m.id === id);
	if (index !== -1) {
		messages.value.splice(index, 1);
	}
}

function onReact(ctx: Parameters<Misskey.Channels['chatUser']['events']['react']>[0] | Parameters<Misskey.Channels['chatRoom']['events']['react']>[0]) {
	const message = messages.value.find(m => m.id === ctx.messageId);
	if (message) {
		if (room.value == null) { // 1on1の時はuserは省略される
			message.reactions.push({
				reaction: ctx.reaction,
				user: message.fromUserId === $i.id ? user.value! : $i,
			});
		} else {
			message.reactions.push({
				reaction: ctx.reaction,
				user: ctx.user!,
			});
		}
	}
}

function onUnreact(ctx: Parameters<Misskey.Channels['chatUser']['events']['unreact']>[0] | Parameters<Misskey.Channels['chatRoom']['events']['unreact']>[0]) {
	const message = messages.value.find(m => m.id === ctx.messageId);
	if (message) {
		const index = message.reactions.findIndex(r => r.reaction === ctx.reaction && r.user.id === ctx.user!.id);
		if (index !== -1) {
			message.reactions.splice(index, 1);
		}
	}
}

function onIndicatorClick() {
	showIndicator.value = false;
}

function notifyNewMessage() {
	showIndicator.value = true;
}

function onVisibilitychange() {
	if (window.document.hidden) return;
	// TODO
}

onMounted(() => {
	initialize();
});

onActivated(() => {
	if (!initialized.value) {
		initialize();
	}
});

onBeforeUnmount(() => {
	connection.value?.dispose();
	window.document.removeEventListener('visibilitychange', onVisibilitychange);
	stopTyping();
});

async function inviteUser() {
	if (room.value == null) return;

	const invitee = await os.selectUser({ includeSelf: false, localOnly: true });
	os.apiWithDialog('chat/rooms/invitations/create', {
		roomId: room.value.id,
		userId: invitee.id,
	});
}

async function leaveRoom() {
	if (room.value == null) return;

	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.ts.areYouSure,
	});
	if (canceled) return;

	misskeyApi('chat/rooms/leave', {
		roomId: room.value.id,
	});
	router.push('/chat');
}

function showMenu(ev: PointerEvent) {
	const menuItems: MenuItem[] = [];

	if (room.value) {
		if (room.value.ownerId === $i.id) {
			menuItems.push({
				text: i18n.ts._chat.inviteUser,
				icon: 'ti ti-user-plus',
				action: () => {
					inviteUser();
				},
			});
		} else {
			menuItems.push({
				text: i18n.ts._chat.leave,
				icon: 'ti ti-x',
				action: () => {
					leaveRoom();
				},
			});
		}
	}

	// Vibes: the learner's own Momo: change its face or name (founder 11-17: the learner names it; lojo/tutor/MomoSetup.vue).
	// Whether Momo peeks out of the corner of every page: on by default, switched off here (founder 11-17 01:29 PT, moved
	// from 设置 › AI tutor; lojo/agent/state.ts). Then its usage card (founder, 2026-11-11 23:29: in the ⋯ menu).
	if (isTutorChat.value) {
		menuItems.push({
			text: vt.momo.editTitle,
			icon: 'ti ti-mood-edit',
			action: () => {
				void openMomoEdit();
			},
		}, {
			type: 'switch',
			text: vt.vibi.showOnHome(myTutorName.value),
			icon: 'ti ti-layout-sidebar-right',
			ref: vibiShown,
		});
		menuItems.push({
			text: vt.chat.usage,
			icon: 'ti ti-gauge',
			action: () => {
				const { dispose } = os.popup(defineAsyncComponent(() => import('@/lojo/tutor/VibiUsageSheet.vue')), {}, {
					closed: () => dispose(),
				});
			},
		});
	}

	os.popupMenu(menuItems, ev.currentTarget ?? ev.target);
}

// Vibes: the tab is in the address (#tasks, #search …; the messages have none), so the phone's back gesture goes from
// 任务 or 搜索 to the messages, and opening the chat again from the list starts on the messages instead of the tab it
// was left on (founder 11-16). Inside Vibi's panel (lojo/agent/VibiChat.vue) the panel's own router keeps it.
const tabKeys = ['tasks', 'notes', 'search', 'members', 'info'];
const basePath = computed(() => props.userId != null ? `/chat/user/${props.userId}` : `/chat/room/${props.roomId}`);

function tabOf(fullPath: string): string {
	const at = fullPath.indexOf('#');
	const key = at < 0 ? '' : fullPath.slice(at + 1);
	return tabKeys.includes(key) ? key : 'chat';
}

function pathOf(fullPath: string): string {
	return fullPath.split('#')[0].split('?')[0];
}

const tab = ref(tabOf(router.getCurrentFullPath()));
// this page put the #tab step into the history, so going back to the messages is one step back
let tabStepPushed = false;

function switchTab(key: string) {
	if (key === tab.value) return;
	if (key === 'chat') {
		backToChat();
		return;
	}
	const path = `${basePath.value}#${key}`;
	if (tab.value === 'chat' && router === mainRouter) {
		// forcePage: the deck UI would otherwise open the same chat again in a window
		router.pushByPath(path, 'forcePage');
		tabStepPushed = true;
	} else {
		router.replaceByPath(path);
	}
	tab.value = key;
}

function backToChat() {
	tab.value = 'chat';
	if (router === mainRouter && tabStepPushed) {
		tabStepPushed = false;
		window.history.back();
	} else {
		router.replaceByPath(basePath.value);
	}
}

// The arrow on the messages goes back to wherever the chat was opened from (the list, a profile); opened straight from
// a link, to the chat list.
function backToList() {
	const nav = window.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
	const openedHere = nav == null || new URL(nav.name).pathname === window.location.pathname;
	if (openedHere) router.push('/chat');
	else window.history.back();
}

const headerBack = computed(() => {
	if (tab.value !== 'chat') return backToChat;
	return router === mainRouter ? backToList : undefined;
});

router.useListener('change', ({ fullPath }) => {
	if (pathOf(fullPath) !== basePath.value) return;
	const key = tabOf(fullPath);
	if (key === 'chat') tabStepPushed = false;
	if (key !== tab.value) tab.value = key;
});

onActivated(() => {
	if (pathOf(router.getCurrentFullPath()) !== basePath.value) return;
	const key = tabOf(router.getCurrentFullPath());
	if (key === 'chat') tabStepPushed = false;
	tab.value = key;
});

// the task tab's and the 档案 tab's mustard dot: until it is opened once on this device
const planTabSeen = ref(localStorage.getItem('vibesPlanTabSeen') === '1');
const archiveTabSeen = ref(localStorage.getItem('vibesArchiveTabSeen') === '1');

function markTabSeen(v: string) {
	if (v === 'tasks' && !planTabSeen.value) { planTabSeen.value = true; localStorage.setItem('vibesPlanTabSeen', '1'); }
	if (v === 'notes' && !archiveTabSeen.value) { archiveTabSeen.value = true; localStorage.setItem('vibesArchiveTabSeen', '1'); }
}

// a link straight to …#notes (or #tasks) opens the tab too
markTabSeen(tab.value);
watch(tab, v => {
	markTabSeen(v);
	// what the 档案 sent along ends when the messages are left
	if (v !== 'chat') { fromNotes.value = false; cited.value = null; prefill.value = ''; }
});

// Vibes: the 「任务」 tab (2026-11-15). 「和 Vibi 说」 on its empty page goes back to the messages with a sentence in the box.
const XPlanTab = defineAsyncComponent(() => import('@/lojo/plan/PlanTab.vue'));
const prefill = ref('');

function talkToVibi(text: string) {
	prefill.value = text;
	backToChat();
}

// Vibes 学习档案 (2026-11-21): 「不对，改一下」 there comes here with 「档案里「…」不对，应该是」 in the box; 「看原话」 finds
// the message the line was noted from (up to 10 more pages back), puts it in the middle, flashes it twice and writes
// under it where it went. Either way 「回到档案」 above the box goes back.
const XArchiveTab = defineAsyncComponent(() => import('@/lojo/archive/ArchiveTab.vue'));
const fromNotes = ref(false);
const cited = ref<{ msgId: string; text: string } | null>(null);
const citeFlash = ref<string | null>(null);

function talkFromNotes(text: string) {
	talkToVibi(text);
	fromNotes.value = true;
}

async function citeFromNotes(c: { msgId: string; text: string }) {
	backToChat();
	fromNotes.value = true;
	if (!initialized.value) {
		await new Promise<void>(res => {
			const stop = watch(initialized, v => { if (v) { stop(); res(); } });
		});
	}
	const has = () => messages.value.some(m => m.id === c.msgId);
	for (let i = 0; i < 10 && !has() && canFetchMore.value; i++) await fetchMore();
	if (!has()) {
		os.toast(vt.archive.citeMissing);
		return;
	}
	cited.value = c;
	citeFlash.value = null;
	// The messages can take a moment to be back on the page, and the chat's own follow-the-bottom (above) pulls a slow
	// scroll back while it is near the bottom: wait for the message, jump to it in one go, and look again once it settles.
	const sel = `[data-msg-id="${CSS.escape(c.msgId)}"]`;
	const find = () => window.document.querySelector(sel);
	for (let i = 0; i < 50 && find() == null; i++) {
		await nextTick();
		if (find() == null) await new Promise(res => window.setTimeout(res, 100));
		if (cited.value?.msgId !== c.msgId) return;
	}
	// (by id: the ref hands back a proxy, never `c` itself) outside the middle 70% (header and box), into the middle
	const center = () => {
		const el = find();
		if (el == null || cited.value?.msgId !== c.msgId) return;
		const r = el.getBoundingClientRect();
		const h = window.innerHeight;
		if (r.top < h * 0.15 || r.bottom > h * 0.85) el.scrollIntoView({ block: 'center', behavior: 'instant' });
	};
	center();
	for (const t of [400, 1200]) window.setTimeout(center, t);
	window.setTimeout(() => { citeFlash.value = c.msgId; }, 320);
	window.setTimeout(() => { if (citeFlash.value === c.msgId) citeFlash.value = null; }, 3000);
}

const headerTabs = computed(() => room.value ? [{
	key: 'chat',
	title: i18n.ts._chat.messages,
	icon: 'ti ti-messages',
}, {
	key: 'members',
	title: i18n.ts._chat.members,
	icon: 'ti ti-users',
}, {
	key: 'search',
	title: i18n.ts.search,
	icon: 'ti ti-search',
}, {
	key: 'info',
	title: i18n.ts.info,
	icon: 'ti ti-info-circle',
}] : [{
	key: 'chat',
	title: i18n.ts._chat.messages,
	icon: 'ti ti-messages',
}, ...(isTutorChat.value ? [{
	key: 'tasks',
	title: planStrings.tab,
	icon: 'ti ti-checklist',
	dot: !planTabSeen.value,
}] : []), ...(isTutorChat.value && modesAvailable.value ? [{
	key: 'notes',
	title: vt.archive.tab,
	icon: 'ti ti-notebook',
	dot: !archiveTabSeen.value,
}] : []), {
	key: 'search',
	title: i18n.ts.search,
	icon: 'ti ti-search',
}]);

const headerActions = computed<PageHeaderItem[]>(() => [{
	icon: 'ti ti-dots',
	handler: showMenu,
}]);

definePage(computed(() => {
	if (initialized.value) {
		if (user.value) {
			return {
				userName: user.value,
				title: personaNameFor(user.value) ?? user.value.name ?? user.value.username,
				avatar: user.value,
				// Vibes: the AI tutor gets 「· 学搭子」 (Chinese UI only).
				...(tutorIds.value.includes(user.value.id) && showTutorTitle && tutorTitle.value !== '' ? { nameSuffix: tutorTitle.value } : {}),
				...(isTutorChat.value && modesAvailable.value ? { titleMenu: (ev: Event) => openModeMenu(ev, myTutorName.value), titleAccent: modeAccent.value } : {}),
			};
		} else if (room.value) {
			return {
				title: room.value.name,
				icon: 'ti ti-users',
			};
		} else {
			return {
				title: i18n.ts.directMessage,
			};
		}
	} else {
		return {
			title: i18n.ts.directMessage,
		};
	}
}));
</script>

<style lang="scss" module>
.transition_x_move,
.transition_x_enterActive,
.transition_x_leaveActive {
	transition: opacity 0.2s cubic-bezier(0,.5,.5,1), transform 0.2s cubic-bezier(0,.5,.5,1) !important;
}
.transition_x_enterFrom,
.transition_x_leaveTo {
	opacity: 0;
	transform: translateY(80px);
}
.transition_x_leaveActive {
	position: absolute;
}

.root {
}

.more {
	margin: 0 auto;
}

// Vibes 学习档案: the message 「看原话」 came to flashes twice; the line under it says which line in the 档案
.cited {
	border-radius: 18px;
	animation: citeHl 1.2s ease-out 2;
}
@keyframes citeHl {
	0% { box-shadow: 0 0 0 0 rgba(242, 193, 78, .95); background: rgba(242, 193, 78, .22); }
	45% { box-shadow: 0 0 0 10px rgba(242, 193, 78, 0); }
	100% { box-shadow: 0 0 0 0 rgba(242, 193, 78, 0); background: transparent; }
}
.citeTag {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 4px;
	margin: -6px 12px 0;
	font-size: 11.5px;
	color: color-mix(in srgb, #B8871B 76%, var(--MI_THEME-fg));
}
.backPill {
	position: absolute;
	left: 50%;
	bottom: calc(100% + 10px);
	z-index: 5;
	display: flex;
	align-items: center;
	gap: 6px;
	height: 36px;
	padding: 0 16px 0 12px;
	border: 0;
	border-radius: 18px;
	background: #1D2650;
	color: #fff;
	font: inherit;
	font-size: 13px;
	white-space: nowrap;
	cursor: pointer;
	box-shadow: 0 10px 24px -8px rgba(20, 32, 79, .5);
	transform: translateX(-50%);
	transition: transform .34s cubic-bezier(.16, 1, .3, 1), opacity .2s;
}
.backOff {
	transform: translate(-50%, 12px);
	opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
	.cited { animation: none; }
}

.footer {
	position: relative;
	width: 100%;
	// Vibes: with the list's own 12px below the last message, about 14px between it and the message box.
	padding-top: 2px;
	// Vibes: one colour with the page behind it (founder 11-11 23:30: no two-tone band); messages slide under it.
	background: var(--MI_THEME-bg);
	// Vibes: room for the home indicator when the bottom bar is away (PageWithHeader.vue).
	padding-bottom: var(--vibes-chatBottomPad, 0px);
	box-sizing: border-box;
}

.new {
	width: 100%;
	padding-bottom: 8px;
	text-align: center;
}

.newButton {
	display: inline-block;
	margin: 0;
	padding: 0 12px;
	line-height: 32px;
	font-size: 12px;
	border-radius: 16px;
}

.newIcon {
	display: inline-block;
	margin-right: 8px;
}

.footer {

}

// Vibes: lined up with the form, on the other person's side.
.typing {
	margin: 0 auto;
	width: 100%;
	max-width: 700px;
}

.typingPill {
	display: inline-block;
	box-sizing: border-box;
	max-width: calc(100% - 16px);
	margin: 0 0 8px 8px;
	padding: 4px 12px;
	border-radius: 999px;
	font-size: 85%;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	vertical-align: top;
}

.fade-enter-active, .fade-leave-active {
	transition: opacity 0.1s;
}

.fade-enter-from, .fade-leave-to {
	transition: opacity 0.5s;
	opacity: 0;
}

.dateDivider {
	display: flex;
	font-size: 85%;
	align-items: center;
	justify-content: center;
	gap: 0.5em;
	opacity: 0.75;
	border: solid 0.5px var(--MI_THEME-divider);
	border-radius: 999px;
	width: fit-content;
	padding: 0.5em 1em;
	margin: 0 auto;
}
</style>
