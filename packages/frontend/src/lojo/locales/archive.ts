/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 学习档案 B (founder 2026-11-21 00:54 PT「可以的，去做吧」): the 「档案」 tab in the learner's chat with Momo
// (lojo/archive/ArchiveTab.vue). Words from the design (汇报/tutor/作品/学习档案设计稿/, Chinese and English versions).
// Momo writes the archive's own lines; only the frame is here. n: the learner's name for Momo (she can be renamed);
// t: a line of the archive; s: a section name; d: a day as 2026-11-20. A change-log line has one bold part, written {b}.
import { pickLang } from './lang.js';

type Section = 'goal' | 'level' | 'routine' | 'interests' | 'style' | 'reminders' | 'milestones' | 'remember';
type Subject = 'listening' | 'reading' | 'writing' | 'speaking' | 'vocab' | 'grammar';
type Topic = 'speaking_p1' | 'speaking_p2' | 'speaking_p3' | 'writing_t1' | 'writing_t2';
type Src = 'say' | 'plan' | 'gate' | 'app' | 'word';

const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const wd = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).getUTCDay();
const mon = (d: string) => MONTH_EN[Number(d.slice(5, 7)) - 1] ?? d.slice(5, 7);
const dd = (d: string) => Number(d.slice(8, 10));
const hm = (m: number) => [Math.floor(m / 60), m % 60] as const;

const zh = {
	tab: '档案',
	back: '回到档案',
	citeTag: (t: string) => `档案里「${t}」是从这句记的`,
	citeMissing: '没找到那条私信，可能已经删了',
	editTxt: (t: string) => `档案里「${t}」不对，应该是`,
	failed: '档案暂时打不开',
	retry: '再试一次',

	srcRow: (n: string) => `${n} 从这 5 处了解你`,
	seg: { ov: '总览', me: '关于你', sk: '各科', dy: '每天' },
	srcT: (n: string) => `${n} 从哪了解你`,
	srcS: '只从这 5 处，别的地方不拿。',
	srcF: (n: string) => `身体、家里、感情这类，你自己说「记住」才记。这一页只有你和 ${n} 能看到。`,
	sources: {
		say: ['私信聊天', '你的原话：目标、习惯、喜欢什么、怎么提醒'],
		plan: ['任务页', '计划、记分、打卡'],
		gate: ['闯关', '过了哪一站'],
		app: ['小程序', '听写、打字、词汇、语法练了什么、错在哪'],
		word: ['生词本', '攒了哪些词'],
	} as Record<Src, [string, string]>,
	srcChat: '私信',

	forgotLink: (n: string) => `让 ${n} 忘掉的`,
	forgotUnit: '条',
	fgS: '只写是哪类事，内容已经删了。夜里整理不会再记回来；你自己再说一次，她才重新记。',
	fgChat: '你在私信里说的',
	fgArchive: '你在档案里删的',
	oneIn: (s: string) => `${s}里的一条`,
	lock: (n: string) => `只有你和 ${n} 能看到`,

	working: (n: string) => `${n} 在整理今天的记录…`,
	workDone: (a: number, c: number) => (c > 0 ? `整理好了：新记 ${a} 条，改了 ${c} 条` : `整理好了：新记 ${a} 条`),

	subj: '各科',
	all: '全部',
	me: '关于你',
	cnt: (n: number) => `${n} 条`,
	newToday: '今天新记',
	newRecent: '新记',
	week: '这周',
	daily: '每天',
	last14: '最近 14 天',
	log: '改动记录',
	last20: '最近 20 条',
	hint: (n: string) => `往左滑一条，就能让 ${n} 忘掉；点一下看她从哪记的`,
	hintDesk: (n: string) => `鼠标移到一条上，点右边的垃圾桶就能让 ${n} 忘掉；点一下看她从哪记的`,

	sections: {
		goal: '考试和目标', level: '现在水平', routine: '学习习惯', interests: '兴趣和动机', style: '怎么跟你说话',
		reminders: '怎么提醒你', milestones: '里程碑', remember: '让你记住的',
	} as Record<Section, string>,
	tagEst: '估',
	tagNoticed: (n: string) => `${n} 看出来的`,
	said: '你说',
	seeQ: '看原话 ›',
	youSaidC: '你说：',
	from: '来自：',
	seeMsg: '看原话',
	fix: '不对，改一下',
	forget: '忘掉',
	undo: '撤销',
	toastF: (n: string, t: string) => `${n} 忘了「${t}」`,
	toastSub: '5 秒内能撤销',
	forgetFailed: '没删成，再试一次',
	undoFailed: '撤销没成功，这条已经忘掉了',
	undoTaken: '撤销没成功：那个位置后来又记了新的',
	justNow: '刚刚',

	logNew: '新记 {b}',
	logChanged: '改了 {b}',
	logNoticed: (n: string) => `${n} 看出来：{b}`,
	logForgotChat: '忘掉 {b}（你让她忘的）',
	logForgotIn: '忘掉 {b}里的一条（你删的）',
	logForgotOne: '忘掉一条（你删的）',

	subjects: { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语', vocab: '词汇', grammar: '语法' } as Record<Subject, string>,
	focus: '最该补',
	est: '估 · ',
	estYou: '你自己估的 · ',
	target: (n: number) => `目标 ${n}`,
	noScore: '还没分数',
	notStarted: '还没练',
	level: (s: string, lv: string) => `${s === 'vocab' ? '词汇线' : '语法线'} ${lv}`,
	now: '现在',
	stuck: '卡在哪',
	next: '下一步',
	practice: '去练',
	subjFine: (n: string) => `分数和「最该补」按任务页的规矩算；${n} 只写「现在怎样、卡在哪、下一步做什么」。`,

	topics: '话题 · 你攒的说法',
	topicsR: '口语、写作常考',
	topicKind: { speaking_p1: '口语 Part 1', speaking_p2: '口语 Part 2', speaking_p3: '口语 Part 3', writing_t1: '写作 Task 1', writing_t2: '写作 Task 2' } as Record<Topic, string>,
	yourTake: '你的说法',
	words: '攒的词',
	stuckOn: '卡在',

	// 11-20 in lists; 11 月 20 日 周五 on a day's card
	short: (d: string) => `${d.slice(5, 7)}-${d.slice(8, 10)}`,
	dayMeta: (d: string, today: boolean) => `${Number(d.slice(5, 7))} 月 ${dd(d)} 日 ${WEEK_ZH[wd(d)] ?? ''}${today ? ' · 今天' : ''}`,
	min: (n: number) => `${n} 分钟`,
	did: '做了',
	nextFirst: '明天先做',
	nextAfter: '第二天先做',
	apps: { dictation: '听写', vocab: '词汇线', typing: '打字', grammar: '语法', wordbook: '生词本' } as Record<string, string>,
	goApp: (app: string) => `去${app}`,
	goTasks: '去任务页',
	weekHead: (m: number, done: number) => {
		const [h, r] = hm(m);
		const t = m < 60 ? `${m} 分钟` : r === 0 ? `${h} 小时` : `${h} 小时 ${r} 分钟`;
		return `学了 ${t} · 做完 ${done} 件`;
	},
	weekRange: (a: string, b: string) => `${a.slice(5, 10)} 至 ${b.slice(5, 10)}`,
	weekLetters: ['一', '二', '三', '四', '五', '六', '日'],
	weekChange: '最大变化',
	weekStuck: '还卡着',
	weekPattern: '规律',

	e0T: '还没记什么',
	e0P: '多聊几句、学一会儿，这里会慢慢多起来。',
	e0B: (n: string) => `去跟 ${n} 聊几句`,
	e1: (n: string) => `你跟 ${n} 说过的目标、习惯、想怎么被提醒，会一条条记在这里。每条都写明从哪来，不对能改，不想要能删。`,
	e2: '做完一次摸底或者模考，这里会有各科的分数、卡在哪、下一步。',
	e3: '学完第一天，那天晚上这里会有第一张小结。',
};

const en: typeof zh = {
	tab: 'Notes',
	back: 'Back to Notes',
	citeTag: t => `“${t}” in Notes came from this`,
	citeMissing: 'That message wasn’t found. It may have been deleted.',
	editTxt: t => `In Notes, “${t}” is wrong. It should be `,
	failed: 'Notes can’t be opened right now',
	retry: 'Try again',

	srcRow: n => `${n} learns from 5 places`,
	seg: { ov: 'Overview', me: 'About you', sk: 'Subjects', dy: 'Daily' },
	srcT: n => `Where ${n} learns about you`,
	srcS: 'Only these 5 places, nowhere else.',
	srcF: n => `Health, family, relationships: ${n} only keeps these if you say “remember this”. Only you and ${n} can see this page.`,
	sources: {
		say: ['Chat', 'Your own words: goals, habits, interests, reminders'],
		plan: ['Tasks', 'Your plan, scores and check-ins'],
		gate: ['Quests', 'Which stops you passed'],
		app: ['Mini apps', 'Dictation, typing, vocab, grammar: what you did, where you slipped'],
		word: ['Wordbook', 'Words you saved'],
	},
	srcChat: 'chat',

	forgotLink: n => `Things ${n} forgot`,
	forgotUnit: '',
	fgS: 'Only the kind of thing is listed; the details are gone. The nightly tidy-up won’t add it back. Tell her again and she’ll note it again.',
	fgChat: 'you said in chat',
	fgArchive: 'you deleted it in Notes',
	oneIn: s => `An item in ${s}`,
	lock: n => `Only you and ${n} can see this`,

	working: n => `${n} is tidying up today’s notes…`,
	workDone: (a, c) => (c > 0 ? `Done: ${a} new, ${c} updated` : `Done: ${a} new`),

	subj: 'Subjects',
	all: 'All',
	me: 'About you',
	cnt: n => `${n}`,
	newToday: 'New today',
	newRecent: 'New',
	week: 'This week',
	daily: 'Daily',
	last14: 'Last 14 days',
	log: 'Change log',
	last20: 'Latest 20',
	hint: n => `Swipe left to make ${n} forget. Tap to see where it came from.`,
	hintDesk: n => `Hover and click the bin to make ${n} forget. Click to see where it came from.`,

	sections: {
		goal: 'Exam & goal', level: 'Where you are', routine: 'Study habits', interests: 'Interests', style: 'How to talk to you',
		reminders: 'Reminders', milestones: 'Milestones', remember: 'Things to remember',
	},
	tagEst: 'est.',
	tagNoticed: n => `${n} noticed`,
	said: 'You said ',
	seeQ: 'See message ›',
	youSaidC: 'You said: ',
	from: 'From: ',
	seeMsg: 'See message',
	fix: 'Not right, fix it',
	forget: 'Forget',
	undo: 'Undo',
	toastF: (n, t) => `${n} forgot “${t}”`,
	toastSub: 'You can undo for 5 seconds',
	forgetFailed: 'Couldn’t delete it. Try again.',
	undoFailed: 'Couldn’t undo. It stays forgotten.',
	undoTaken: 'Couldn’t undo: something new was noted in its place.',
	justNow: 'now',

	logNew: 'Added {b}',
	logChanged: 'Changed {b}',
	logNoticed: n => `${n} noticed: {b}`,
	logForgotChat: 'Forgot {b} (you asked)',
	logForgotIn: 'Forgot an item in {b} (you deleted it)',
	logForgotOne: 'Forgot an item (you deleted it)',

	subjects: { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking', vocab: 'Vocab', grammar: 'Grammar' },
	focus: 'Focus',
	est: 'est. · ',
	estYou: 'Your estimate · ',
	target: n => `Target ${n}`,
	noScore: 'No score yet',
	notStarted: 'Not started',
	level: (s, lv) => `${s === 'vocab' ? 'Vocab line' : 'Grammar line'} ${lv}`,
	now: 'Now',
	stuck: 'Stuck on',
	next: 'Next',
	practice: 'Practise',
	subjFine: n => `Scores and “Focus” follow the Tasks page rules. ${n} only writes where you are, where you’re stuck and what to do next.`,

	topics: 'Topics · lines you’ve built',
	topicsR: 'Common in Speaking & Writing',
	topicKind: { speaking_p1: 'Speaking Part 1', speaking_p2: 'Speaking Part 2', speaking_p3: 'Speaking Part 3', writing_t1: 'Writing Task 1', writing_t2: 'Writing Task 2' },
	yourTake: 'Your take',
	words: 'Words',
	stuckOn: 'Stuck on',

	short: d => `${mon(d)} ${dd(d)}`,
	dayMeta: (d, today) => `${mon(d)} ${dd(d)} · ${today ? 'Today' : WEEK_EN[wd(d)] ?? ''}`,
	min: n => `${n} min`,
	did: 'Done',
	nextFirst: 'First thing tomorrow',
	nextAfter: 'First thing the next day',
	apps: { dictation: 'Dictation', vocab: 'Vocab Line', typing: 'Typing', grammar: 'Grammar', wordbook: 'Wordbook' },
	goApp: app => app,
	goTasks: 'Go to Tasks',
	weekHead: (m, done) => {
		const [h, r] = hm(m);
		const t = m < 60 ? `${m} min` : r === 0 ? `${h} ${h === 1 ? 'hour' : 'hours'}` : `${h} h ${r} min`;
		return `${t} · ${done} ${done === 1 ? 'task' : 'tasks'} done`;
	},
	weekRange: (a, b) => `${mon(a)} ${dd(a)}–${a.slice(5, 7) === b.slice(5, 7) ? '' : `${mon(b)} `}${dd(b)}`,
	weekLetters: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
	weekChange: 'Biggest change',
	weekStuck: 'Still stuck',
	weekPattern: 'Pattern',

	e0T: 'Nothing here yet',
	e0P: 'Chat a bit, study a bit, and this page will fill up.',
	e0B: n => `Say hi to ${n}`,
	e1: () => 'Your goals, habits and how you like reminders will show up here, one line each. Each line says where it came from; fix it or delete it any time.',
	e2: 'After a baseline or mock test, you’ll see each subject’s score, where you’re stuck and what’s next.',
	e3: 'After your first day of study, your first summary shows up here that evening.',
};

export const archiveTable = { zh, en };
export const archiveText = pickLang(archiveTable);
