# Vibes

**app.vibes.college 的代码：一个学东西的社区。**

[vibes.college](https://vibes.college) · [English](#english)

多巴胺是刷到新东西的快乐，内啡肽是闯过一关的满足。Vibes 把两种快乐都用在学东西上。

第一个场景是英语：雅思、托福、成人英语。现在是内测，只能用邀请码注册。

## 有什么

- **线路图**：一门课一张地铁图，一站一个考点。有的站带视频、检票题和 AI 问答，不同的课之间可以换乘。
- **攻略**：一篇一篇的学习指南。
- **英语助手**：
  - 英文帖子一键翻译讲解，挑出值得学的说法；
  - 朗读，有 9 种音色；
  - 用中文写的帖子可以变成英文，有三种风格；
  - 回复别人时给回复思路；
  - 生词本。
- **私信里的 AI tutor**：记得住你的目标，回复里有语音条，每天最多主动找你一次。
- **内地访问提速**：空闲时预加载常用页面；回应和关注先在界面上生效；首页存在手机上，打开不用等。
- 小程序（打字、听写、词汇、语法、生词本等）是独立的程序，代码不在这个仓库，社区里只有入口。

每一处改动见提交历史。和 Misskey 2026.10.0 原版的全部差别：[对比](https://github.com/Vibes-college/vibes/compare/misskey-2026.10.0...main)。

**2026-12-07 上午的同步**（正式站 12-07 09:15 PT 这一版）：
- 练习地图上同一格再过一次，也记下这次过关的时间（`lastPassAt`）。以前只记第一次，园里要「第二次再过一次」的块就勾不上。代码在 `packages/backend/src/core/LojoQuestService.ts`，测试在 `packages/backend/test/unit/LojoQuestPlay.ts`。
- 闯关开始页的「限时」看这一套自己的时间：一站里有几套时间不一样的卷（比如 8 分钟和 15 分钟），从园里点进某一套就写那一套的时间；从地图进来写「限时 8 到 15 分钟，看抽到哪一套」；听力站照旧不写限时。后端给每站多回一个 `papers`（每套的分钟数），代码在 `packages/backend/src/misc/lojo-gates.ts`、`packages/frontend/src/lojo/gates/player.ts`、`packages/frontend/src/pages/lojo/gate.vue`，文字在 `packages/frontend/src/lojo/gates/labels.ts`，测试在 `packages/backend/test/unit/LojoGates.ts`、`packages/frontend/test/unit/lojo/gates.test.ts`。

**2026-12-07 早上的同步**（正式站 12-07 07:32 PT 这一版）：
- 园里点 ✓ 先查过没过：在社区做完一关回到园里不会自动勾上，学员自己点 ✓，园去问社区「这个人过没过这一关」。新接口 `lojo/grow/passed` 只回答问到的那几样（套题有没有过、整套卷最好成绩、练习地图上的格子什么时候过的），不回别的。代码在 `packages/backend/src/misc/lojo-garden.ts` 和 `packages/backend/src/server/api/endpoints/lojo/grow/passed.ts`，测试在 `packages/backend/test/unit/LojoGarden.ts`。
- 从园里进的关（链接带 `?from=grow`），交卷后的按钮是「回成长」，点了回 `/grow`；平常进来照旧「回闯关」。代码在 `packages/frontend/src/pages/lojo/gate.vue`、`gate.result.vue`，按钮文字在 `packages/frontend/src/lojo/gates/labels.ts`。

**2026-12-07 清晨的同步**（正式站 12-07 04:08 PT 这一版）：
- 点进「成长」不跳：园还没准备好的那一下（刚打开社区就点小芽、别的设备改过园要重新打开），社区先垫一张园「上次的样子」（园自己画好存在手机上，只给同一个账号、同样大的屏用），园好了再淡进来，中间不出「正在打开」的卡片，也不白一下。代码在 `packages/frontend/src/lojo/grow-frame.ts`。
- 手机上成长里的底栏：进来时底栏收起，最下面留一道小横条；点一下或往上划，底栏升起来（小芽亮着），点「首页」「攻略」直接过去，再点小芽回来园还是原样；碰一下园底栏就收回去；拉开这周的任务时底栏和小横条都让开；第一次进来小横条跳一下并提示一句。电脑上不变。代码在 `packages/frontend/src/pages/lojo/grow.vue`、`packages/frontend/src/ui/universal.vue`，提示文字在 `packages/frontend/src/lojo/locales/nav.ts`。

**2026-12-07 的同步**（正式站 12-07 00:45 PT 这一版）：
- 「成长」秒开：登录以后，社区空下来时在后台先把园装好（藏着、不画画面、不挡首页），点小芽直接亮出来，不再每次重新加载；去做某一关再返回，园还在原来那一周。代码在 `packages/frontend/src/lojo/grow-frame.ts`（全站只有一个园的框）、`packages/frontend/src/lojo/prefetch.ts`（空下来时预先装）和 `packages/frontend/src/pages/lojo/grow.vue`（只负责亮出、藏起）。

**2026-12-06 的同步**（正式站 12-06 22:52 PT 这一版）：
- 「成长 / Grow」替换「闯关」入口：手机底栏正中、电脑侧栏第一格换成小芽「成长」，打开 `/grow`。把目标拆成每周小块的「园」铺满整个屏幕，侧栏、底栏让开；左上角「‹」回到原来那一页；园里指回社区的链接（比如去做某一关）在原地打开，不新开一页。旧的 `/quest` 链接照旧能开。园是独立的静态页（`/apps/yuan/`），代码不在这个仓库，社区里只有这一页外壳 `packages/frontend/src/pages/lojo/grow.vue`。
- 闯关阅读线改考整套卷（11-27 上线）：3 篇 40 题 60 分钟，按官方学术类换算表给分，段位取最近两套平均，每套只考一次，交卷后不给答案；断网时答的题，网一回来就补存。卷子在网站数据库里，代码里只有出卷和判分的程序。

**2026-11-27 的同步**（正式站 11-21 08:16 PT 这一版，含 11-21 03:43 上线的学习档案；和正式站只差一行注释）：
- 学习档案：和 Momo 的私信多一个「档案」标签（`packages/frontend/src/lojo/archive/`），放 Momo 记下的目标、水平、作息、兴趣、学习习惯、里程碑和要记住的事，学员能删、能找回；每天晚上 8 点复盘、周日晚上 7 点周回顾（按学员自己的时区）；学员在聊天里说的提醒规矩（几点以后别找我、哪类提醒别发、一天最多几次）社区照办，每条写明是谁定的、凭什么；Momo 能查「这天学了什么」。档案里的话由 Momo 的回话服务写，那是独立程序，不在这个仓库。
- 闯关新样子：底部「闯关」变成一条往上走的路，听力、阅读、词汇三条考场线考段位，一档要隔天考两场（第二场换卷子）都过才升；没过要等几天再考，每天考的次数有上限。新表 `lojo_ladder`、`lojo_ladder_attempt`。原来的关卡地图改叫「练习地图」，从小程序入口打开，不扣心。服务器开关 `LOJO_LADDER=off` 退回旧地图。词汇考场的词表（来自 wordfreq，CC BY-SA）和听力、阅读卷子都在网站数据库里，代码里只有出卷和判分的程序。

**2026-11-21 的同步**（正式站 11-21 00:06 PT 这一版）：
- 学习计划第一版：每科目标分和学校单科要求；新表 `lojo_plan_score` 记模考、真考的分数（可撤销），按分数判弱项，每周的弱项专项练习跟着弱项走；每 14 天排一次阶段模考；任务卡上「怎么做」链到对应的攻略；一次性的事当天放不下，挪到最近有空的一天，不再丢掉，也不排进整套模考那天。
- 聊天模式：点私信顶上 Momo 的名字，选她怎么回你（正常、毒舌、抓中式英语、英式潜台词），也可以在聊天里直接说「开毒舌」「正常点」。选择存在学员自己的设置里（`lojo/tutor/mode/show`、`update`）。开着模式时，Momo 的回话下面可以带一张对照卡（字面意思 → 其实的意思），能听、能加进生词本（`packages/frontend/src/lojo/tutor/`）。每种模式怎么说话写在 Momo 的回话服务里，那是独立程序，不在这个仓库。

**2026-11-18 的同步**（当天几次上线合在一起写）：
- 个人资料页加第二个标签「学习」：学习格子、置顶的毕业作品、「我是怎么学的」；交作品、管作品在 `/my/learn`。新表 `lojo_learn_profile`、`lojo_learn_work`。默认公开，本人能关，管理员能下架。
- Momo 在聊天里可以帮学员打开小程序；往生词本加词之前先弹一张「确认」卡，学员点了才加。
- 系统界面文字改走翻译表（`packages/frontend/src/lojo/locales/`）：设置里选中文显示中文，选别的语言显示英文。
- 闯关「全对」修好了：过关、而且这一局一题没错，就算全对，拿得到三颗星和 5 XP。导入关卡时，题数比「答对几题过关」还少的关不收。
- 从社区里（比如和 Momo 的聊天）打开的小程序，点左上角「<」关掉浮层、回到打开前那一页，不再跳到首页；从首页打开的还回首页（`packages/frontend/src/lojo/app-overlay.ts`）。

**2026-11-17 深夜的同步**：
- 删掉线路图页（`/maps` 和 `/map/<课程>`）：首页早就是闯关，旧地址都跳到闯关；答题页和打字练习里的「回线路图」改成「回闯关」。
- 左侧栏「小程序」入口不再写死在代码里，改读服务器上的小程序名册（`lojo/miniapps/roster.ts`，名册存在网站数据库，接口还是 `lojo/content/pack`，种类 `apps`）。名册里加一条、藏一条，几秒生效，不用重新上线。
- 侧边栏改版：「攻略」下面加 6 个常用小程序图标（手机放在 ☰ 菜单最上面）；左栏菜单只留通知、消息、搜索；点站点标志只剩「关于 Vibes」「联系我们」；拿掉「我的主页」一行。

**2026-11-17 晚上的同步**：
- 删掉旧「落脚」地图（租房、美食、活动、旅行）和 AP 经济学线路图，连同只给它们用的接口、样式、图标、封面；旧落脚的 3 张数据库表用迁移 `DropLojoMaps` 删掉（down 能原样建回）。旧地址 `/lojo/map`、`/map/<课程>` 跳到闯关。
- 手机上留着的旧版社区，要的代码文件已经被服务器删掉时，不再停在出错页：发现服务器是新版，就丢掉旧副本、自动刷新一次（`public/loader/boot.js`）。
- 帖子折叠门槛放大 3 倍：超过 30 行、1500 字或 12 个链接才折叠。
- 书屋的书多一个 `guide` 字段，「读全文」可以指到别的攻略。
- 学搭子小人的两张图（AI 生成，换了配色）。

**2026-11-17 的同步**（11-13 之后的改动合成一个提交）：
- 升级到 Misskey 2026.11.0。
- 课程内容不再写在代码里，存在网站的数据库里：书屋的书和小验证、雅思线路、词表、语法讲解、打字题、听写题。新加内容表 `lojo_content` 和读取接口 `lojo/content/pack`，代码里只留格式检查。Momo 的说话规则也不在代码里了。
- 小程序和 Momo 的回话服务是独立的程序，通过网址和接口跟社区说话，以后不放在这个仓库。11-13 那版里的 `miniapps/` 和 `services/vibi/` 从最新版里拿掉了。社区里打开小程序改成全屏浮层，返回不用整页重开。
- AI tutor 改叫 Momo：每个学员一只，可以自己起名，头像用代码画；私信里加「任务」标签（备考计划和每天的练习）；主动发消息每人每天最多 5 条。
- 闯关回到原来的地图，加了一批单元测试。
- 注册要勾「我已年满 18 岁」。
- 帖子末尾的链接变成卡片后，正文里不再重复；YouTube 预览改用官方 oEmbed。

**2026-11-13 的同步**：社区里的小程序全部搬出去，各自是一个独立小程序，代码在 `miniapps/`（机考打字、生词本、听写、词汇线、语法课、同义词连连看，拍照单词的入口改到 `/apps/photo/`），地址统一是 `/apps/<名字>/`，旧地址 301 跳过去；小程序目录和每练完一组的一行学习摘要；闯关第二到四章和第四章的沙漏计时器，题目和答案搬进数据库、代码里不再带；Vibi（原来的 Mia）改名「学搭子」，回话服务放进 `services/vibi/`（等模型最多 60 秒，超时会说一声并放开队列），按人额度和全站保险丝，用量按 DeepSeek 回报的真实 token 记；私信在手机上贴着键盘、深色模式发送键压暗；时间线顶部换成「关注」「全站」「频道」三个标签。听写的录音是我们用 Kokoro-82M（Apache-2.0）在本机合成的。

**2026-11-11 的同步**：闯关先打一关不用注册，注册后地图直接出来；注册弹窗换成《公会守则》，密码至少 8 位；Mia 暂时不在时有兜底话，按玩家所在章节读知识稿；闯关数据换到 ch1-2026-11-11a，玩家看得到的字按品牌审校改过；第二章门口卡（第一章免费，心不卖）；定级测试的代码已经在（正式站入口先关着，录音换成真人录音再开）；同义词连连看 v0.4.2 接进 `/synonym/`（音效是 Kenney 的 CC0 素材，许可证在 `sounds/` 里）；每天第一次打开记一行，用来数日活。

**2026-11-10 深夜的同步**：路线图下线，`/map` 和旧的站号链接跳到闯关（对得上某一关就直接打开那一关），手机底栏改成一行 5 格、闯关在正中间；闯关页玩的时候底栏收起、留一道小横条叫回来，开打上面贴「本周名次」，去掉说明小字，Mia 气泡最多两行。

**2026-11-10 晚些时候的同步**：打开 `/quest` 不再等整套社区前端下载完——服务器在页面最前面放一小段脚本，马上摆出闯关地图（登录）或闯关门面（没登录），社区前端起来后接手同一个框，不重新加载；闯关的文件按内容加版本号长期缓存，社区的大块脚本等闯关第一屏画完再下。图标字体也拆小了，iPhone Safari 第一次打开不再先下 831 KB 的完整字体。

**2026-11-10 这次同步新增**：「闯关」第一章（`/quest`）：关卡地图、每天 5 颗心、答错扣心、练小程序或读锦囊补心、书屋、情报站、公会榜和 Boss，心和进度由服务器记账；没过关可以「问 Mia」，她带着错题在私信里先开口；听写、机考打字、词汇线、生词本练完一组能补心；第一次打开更快（启动文件合并、帖子提前要），加了匿名的启动测速记录。音效来自 Kenney（CC0），动画用 GSAP。

**2026-11-08 这次同步新增**：新人先走的机考打字线（0 号线）、词汇线（5 号线）、语法线（6 号线）；听写练习；生词本按记忆曲线安排复习；时间线里能「召唤 Agent」，调用你电脑上的 Claude Code / Codex 帮你写帖子和攻略；线路图每一站能看到最近闯关的同路人；断线提示、新用户设置弹窗等体验细节修了一批。

## 基于 Misskey

Vibes 的底座是开源社交软件 [Misskey](https://github.com/misskey-dev/misskey)。我们从 2026-10 起在 Misskey 2026.10.0 上开发，2026-11 升级到 2026.11.0。感谢 syuilo 和 Misskey 的所有贡献者。

- 仓库的第一个提交就是 Misskey 2026.10.0 原版，没有改动，标签是 `misskey-2026.10.0`。后面的提交都是我们的。
- Misskey 原来的说明改名留着：[README.misskey.md](README.misskey.md)、[CONTRIBUTING.misskey.md](CONTRIBUTING.misskey.md)。
- Misskey 本身的问题，请报给上游 [misskey-dev/misskey](https://github.com/misskey-dev/misskey)。

## 跑起来

构建脚本在网站的源码下载包里（`lojo-integration/` 目录）。课程内容存在网站的数据库里，不在这个仓库。

- 代码里的 `lojo` 是旧代号。
- 视频和第三方照片不在仓库里。本地跑起来，线路图的视频和 LOJO 旧页面的部分图片会是空的。
- 右下角学搭子的两张图（`packages/frontend/src/lojo/tutor/vibi-shape.webp`、`vibi-face.webp`）暂时没放进来。自己编译前，在这个位置放两张 webp 就行。

## 许可证

AGPL-3.0，和 Misskey 一样，见 [LICENSE](LICENSE) 和 [COPYING](COPYING)。Vibes 的名字和 logo 不在许可里。

## 参与和反馈

- 社区的问题和想法，在这里的 [Issues](https://github.com/Vibes-college/vibes/issues) 提；代码的 PR 也提到这里。课程内容和视频的问题，也可以在这里提。
- 参与前先看 [CONTRIBUTING.md](CONTRIBUTING.md) 和[行为准则](CODE_OF_CONDUCT.md)。
- 安全问题不要公开，按 [SECURITY.md](SECURITY.md) 私下告诉我们。

## English

**The code behind app.vibes.college, a community for learning anything.** Dopamine is the joy of finding something new; endorphins are the satisfaction of clearing a level. Vibes puts both to work on learning. The first scene is English (IELTS, TOEFL, everyday English). The community is in invite-only beta.

What's here:

- subway-style route maps: one station per exam topic, some with videos, check questions and AI Q&A, and transfers between courses;
- guides;
- an English helper: explanations, read-aloud in 9 voices, turning Chinese drafts into English, reply ideas, and a wordbook;
- an AI tutor in direct messages that remembers your goals;
- faster loading over slow cross-border links.

Mini apps are separate programs and are not in this repository; the community only links to them. Course content lives in the site's database, not in the code.

Built on [Misskey](https://github.com/misskey-dev/misskey), now on 2026.11.0. The first commit is Misskey 2026.10.0, unchanged (tag `misskey-2026.10.0`); every commit after it is ours. [See all our changes](https://github.com/Vibes-college/vibes/compare/misskey-2026.10.0...main). Thanks to syuilo and all Misskey contributors.

Issues and pull requests are welcome here; see [CONTRIBUTING.md](CONTRIBUTING.md). License: AGPL-3.0, same as Misskey. The Vibes name and logo are not licensed. Build scripts are in the source download on the site (`lojo-integration/`).
