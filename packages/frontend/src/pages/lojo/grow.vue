<!--
SPDX-FileCopyrightText: Vibes
SPDX-License-Identifier: AGPL-3.0-only
-->

<!--
Vibes「成长 / Grow」（2026-12-06，创始人定）：园（新闯关，雅思 7.5 · 13 周）替换闯关入口，全部学员一起换。
园本身是一套静态网页（/apps/yuan/，源文件在工作区 prototypes/yuan/，社区工程维护），铺满整个屏幕。
园整个社区只装一份（lojo/grow-frame.ts）：换到 /grow 的那一下就亮出来，换走就藏回去，这一页自己什么都不画。
  - 12-07 第二版（创始人挑「甲」）：手机上底栏不再整个拿掉，一进来收着，最底下一道小横杠，点它或往上滑底栏升上来；
    碰一下植物收回去。电脑上侧栏让开，和以前一样。
  - 园左上角「‹」：回到点「成长」之前那一页；直接打开 /grow 的，回首页。
  - 园里指回社区的链接（「去做这一关」→ /gate/…、/quest…）：在社区里原地打开，不新开一页；
    做完按返回回到成长，还是同一份园、同一周。
旧的闯关（/quest）不删，旧链接照旧能开。
-->

<template>
<div :class="$style.root"></div>
</template>

<script lang="ts" setup>
import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue';
import { definePage } from '@/page.js';
import { vt } from '@/lojo/locales/index.js';
import { enterGrow, syncGrow } from '@/lojo/grow-frame.js';

// 换路由时 grow-frame.ts 自己已经亮出来、藏回去了；这一页装上、从缓存拿出来、离开时再对一次。
// 装上、拿出来时顺手把底栏收起来（离开的那一页会把它放出来，见 enterGrow）
onMounted(enterGrow);
onActivated(enterGrow);
onDeactivated(syncGrow);
onBeforeUnmount(syncGrow);

definePage(() => ({
	title: vt.nav.grow,
	icon: 'ti ti-seedling',
	hideSidebar: true,
	needWideArea: true,
}));
</script>

<style lang="scss" module>
// 园的框（grow-frame.ts，放在社区布局最外层、底栏下面一层）盖在这一页上面；这里只是同色底
.root {
	height: 100%;
	background: #F4EEDD;
}
</style>
