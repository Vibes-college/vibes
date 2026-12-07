<!--
SPDX-FileCopyrightText: Vibes
SPDX-License-Identifier: AGPL-3.0-only
-->

<!--
Vibes「成长 / Grow」（2026-12-06，创始人定）：园（新闯关，雅思 7.5 · 13 周）替换闯关入口，全部学员一起换。
园本身是一套静态网页（/apps/yuan/，源文件在工作区 prototypes/yuan/，社区工程维护），铺满整个屏幕：
社区的侧栏、底栏、Momo 按钮都让开（手机、电脑一样）。
12-07 起「秒开」：园整个社区只装一份，社区空下来以后在后台先装好、藏着（lojo/grow-frame.ts）；这一页只负责
进来时把它亮出来、离开时藏回去。园还没装好（刚打开社区就点）时，先在底下转圈。
  - 园左上角「‹」：回到点「成长」之前那一页；直接打开 /grow 的，回首页。
  - 园里指回社区的链接（「去做这一关」→ /gate/…、/quest…）：在社区里原地打开，不新开一页；
    做完按返回回到成长，还是同一份园、同一周。
旧的闯关（/quest）不删，旧链接照旧能开。
-->

<template>
<div :class="$style.root">
	<div v-if="!growReady" :class="$style.loading"><MkLoading/></div>
</div>
</template>

<script lang="ts" setup>
import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue';
import { definePage } from '@/page.js';
import { vt } from '@/lojo/locales/index.js';
import { growReady, hideGrow, showGrow } from '@/lojo/grow-frame.js';

onMounted(showGrow);
// 从「去做这一关」那一页返回时，这一页从缓存里拿出来：园还是原来那一份，亮出来就行
onActivated(showGrow);
onDeactivated(hideGrow);
onBeforeUnmount(hideGrow);

definePage(() => ({
	title: vt.nav.grow,
	icon: 'ti ti-seedling',
	hideSidebar: true,
	hideMobileFooter: true,
	needWideArea: true,
}));
</script>

<style lang="scss" module>
// 铺满整个屏幕，园（grow-frame.ts 挂在页面最外层）叠在它上面；园还没画出来时，这里是同色底加转圈
.root {
	position: fixed;
	inset: 0;
	z-index: 1;
	background: #F4EEDD;
}

.loading {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
}
</style>
