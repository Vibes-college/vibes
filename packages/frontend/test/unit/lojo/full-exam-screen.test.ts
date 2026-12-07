/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 阅读整套卷考场（路线图 2026-11-27）装到页面上以后：开考、焦点、网站快捷键、时间到交卷失败、离开这一页再回来。
// 卷子是为测试编的（真卷的文章和答案不进公开代码）；服务器那几个接口换成假的。
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Mock } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/vue';
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue';
import { directives } from '@/directives/index.js';
import { components } from '@/components/index.js';
import * as api from '@/lojo/gates/ladder.js';
import type { LadderAttempt, LadderLineView } from '@/lojo/gates/ladder.js';
import { fullLabels } from '@/lojo/gates/full.js';
import type { FullGroup, FullOutcome, FullPaper } from '@/lojo/gates/full.js';
import type { GateItem, GatePassage } from '@/lojo/gates/player.js';
import XFull from '@/pages/lojo/ladder-full.vue';
import XGroup from '@/pages/lojo/ladder-full.group.vue';
import LadderExam from '@/pages/lojo/ladder-exam.vue';

vi.mock('@/lojo/gates/ladder.js', async importOriginal => ({
	...(await importOriginal<typeof import('@/lojo/gates/ladder.js')>()),
	ladderShow: vi.fn(),
	ladderStart: vi.fn(),
	ladderSave: vi.fn(() => Promise.resolve({})),
	ladderSubmit: vi.fn(),
}));

const item = (n: number[], more: Partial<GateItem> = {}) => ({ n, q: null, options: [], choose: n.length, limit: null, ...more }) as GateItem;
const group = (type: FullGroup['type'], items: GateItem[], more: Partial<FullGroup> = {}) => ({
	type, skill: 'reading', instructions: { en: '', zh: '' }, title: null, lines: [], limit: null, image: null, letters: [], options: [], items, example: null, ...more,
}) as unknown as FullGroup;

const passage = { title: 'A test passage', subtitle: null, paragraphs: [{ label: null, heading: null, text: 'Made up for the test.', image: null, caption: null }], glossary: [] } as unknown as GatePassage;
const judge = group('judge', [item([1], { q: 'Bees can see red.' }), item([2], { q: 'Tea is a leaf.' })], { letters: ['TRUE', 'FALSE', 'NOT GIVEN'] });
const choice = group('choice', [item([3], { q: 'Why did the ship turn back?', options: ['to write', 'to draw', 'to sell', 'to keep'] })]);
const paper: FullPaper = { id: 'T01', time: 60, total: 3, parts: [{ passage, groups: [judge, choice] }] };

const view = (): LadderLineView => ({
	line: 'reading', phase: 'k-now', band: null, target: '4.0', ready: true, open: null,
	full: { rank: null, records: [], next: { set: 'T01', time: 60, total: 3, parts: 1 }, sets: 1 },
} as unknown as LadderLineView);

function attempt(leftSec = 3600): { resumed: boolean; attempt: LadderAttempt } {
	const now = new Date();
	return {
		resumed: false,
		attempt: {
			attemptId: 'att1', line: 'reading', band: '', round: 1, retry: false, day: '2026-11-27', startedAt: now.toISOString(),
			progress: { answers: [] }, gate: null,
			full: { set: 'T01', time: 60, deadline: new Date(now.getTime() + leftSec * 1000).toISOString(), now: now.toISOString(), paper },
		} as unknown as LadderAttempt,
	};
}

const outcome: FullOutcome = {
	kind: 'full', set: 'T01', score: 2, total: 3, band: 6, label: '6.0',
	rank: { band: 6, label: '6.0', provisional: true, sets: ['T01'] },
	kinds: [], weak: [], parts: [{ right: 2, total: 3 }], usedSec: 600, late: false,
};

const flush = async () => {
	for (let i = 0; i < 4; i++) {
		await new Promise(r => setTimeout(r, 0));
		await nextTick();
	}
};

const global = { directives, components };
const startButton = () => screen.getByRole('button', { name: fullLabels.hold });
const app = () => screen.getByRole('timer').closest<HTMLElement>('[tabindex="-1"]')!;

async function openExam() {
	render(XFull, { props: { view: view(), exams: { left: 5, max: 5 } }, global });
	await fireEvent.click(startButton(), { detail: 0 });
	await flush();
}

beforeEach(() => {
	vi.mocked(api.ladderStart).mockReset().mockResolvedValue(attempt());
	vi.mocked(api.ladderSubmit).mockReset().mockResolvedValue({ outcome } as unknown as api.LadderSubmitted);
	vi.mocked(api.ladderShow).mockReset().mockResolvedValue({ on: true, today: '2026-11-27', exams: { left: 5, max: 5 }, lines: [view()] });
	window.localStorage.setItem('vibesQuestSound', '0');
});

afterEach(() => {
	cleanup();
	window.localStorage.clear();
});

describe('开考', () => {
	test('读屏软件、语音控制点一下就能开考；鼠标单击还是要按住 1 秒', async () => {
		render(XFull, { props: { view: view(), exams: { left: 5, max: 5 } }, global });
		await fireEvent.click(startButton(), { detail: 1 });
		expect(api.ladderStart).not.toHaveBeenCalled();
		await fireEvent.click(startButton(), { detail: 0 });
		expect(api.ladderStart).toHaveBeenCalledTimes(1);
	});
});

describe('焦点和网站快捷键', () => {
	let hot: Mock<(ev: KeyboardEvent) => void>;
	beforeEach(() => {
		hot = vi.fn<(ev: KeyboardEvent) => void>();
		window.document.addEventListener('keydown', hot);
	});
	afterEach(() => window.document.removeEventListener('keydown', hot));

	test('交卷前清单里点题号：焦点留在考场里，按 s 不会跳去搜索', async () => {
		await openExam();
		await fireEvent.click(within(app()).getAllByRole('button', { name: fullLabels.handIn })[0]);
		const dialog = screen.getByRole('dialog');
		await fireEvent.click(within(dialog).getByRole('button', { name: fullLabels.q('1') }));
		await flush();
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(app().contains(window.document.activeElement)).toBe(true);
		// 焦点就算掉到了页面最外面，考场里按的键也不交给网站的快捷键
		window.document.body.focus();
		await fireEvent.keyDown(window.document.body, { key: 's' });
		expect(hot).not.toHaveBeenCalled();
	});

	test('考场关了以后，网站快捷键照常', async () => {
		await openExam();
		cleanup();
		await fireEvent.keyDown(window.document.body, { key: 's' });
		expect(hot).toHaveBeenCalledTimes(1);
	});

	test('交卷确认框里按 Tab 走到头，回到框里第一个按钮', async () => {
		await openExam();
		await fireEvent.click(within(app()).getAllByRole('button', { name: fullLabels.handIn })[0]);
		const dialog = screen.getByRole('dialog');
		const buttons = within(dialog).getAllByRole('button');
		const last = buttons[buttons.length - 1];
		last.focus();
		await fireEvent.keyDown(last, { key: 'Tab' });
		expect(window.document.activeElement).toBe(buttons[0]);
	});

	test('从最后一篇底下的「做完了，交卷」打开确认框，关掉以后焦点回到这个按钮', async () => {
		await openExam();
		const finish = screen.getByRole('button', { name: fullLabels.finish });
		await fireEvent.click(finish);
		await flush();
		await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
		await flush();
		expect(window.document.activeElement).toBe(finish);
	});
});

describe('时间到', () => {
	test('时间到交卷没交上：题目锁住不能再改，焦点到「再试一次」', async () => {
		vi.mocked(api.ladderStart).mockResolvedValue(attempt(0));
		vi.mocked(api.ladderSubmit).mockRejectedValue(new Error('offline'));
		await openExam();
		const retry = screen.getByRole('button', { name: fullLabels.retry });
		expect(window.document.activeElement).toBe(retry);
		const opt = within(app()).getAllByRole('button', { name: 'TRUE' })[0] as HTMLButtonElement;
		expect(opt.disabled).toBe(true);
	});
});

describe('断网时答的题', () => {
	// 断网时存不上：网一回来马上补存；网看着通、服务器没回话的，过一会儿自己再试，不等人再动题
	async function answerWhileOffline() {
		await openExam();
		vi.mocked(api.ladderSave).mockClear().mockRejectedValueOnce(new Error('offline'));
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		await fireEvent.click(within(app()).getAllByRole('button', { name: 'TRUE' })[0]);
		vi.advanceTimersByTime(1300);
		for (let i = 0; i < 4; i++) await Promise.resolve();
		expect(api.ladderSave).toHaveBeenCalledTimes(1);
	}

	afterEach(() => vi.useRealTimers());

	test('网回来了：不用再动题，马上补存', async () => {
		await answerWhileOffline();
		window.dispatchEvent(new Event('online'));
		expect(api.ladderSave).toHaveBeenCalledTimes(2);
		expect(JSON.stringify(vi.mocked(api.ladderSave).mock.calls[1][1])).toContain('TRUE');
	});

	test('没收到「网回来了」：过一会儿自己再存一次', async () => {
		await answerWhileOffline();
		vi.advanceTimersByTime(15000);
		expect(api.ladderSave).toHaveBeenCalledTimes(2);
	});
});

describe('题目的读法', () => {
	test('判断、单选：选项是「按下 / 没按下」的按钮，不冒充单选框；每题用题号加题干命名', () => {
		const { container } = render(XGroup, { props: { group: judge, answers: { 1: 'TRUE' }, flags: [], cur: null }, global });
		render(XGroup, { props: { group: choice, answers: {}, flags: [], cur: null }, global });
		expect(window.document.querySelectorAll('[role="radio"], [role="radiogroup"]').length).toBe(0);
		const t = within(container as HTMLElement).getAllByRole('button', { name: 'TRUE' });
		expect(t[0].getAttribute('aria-pressed')).toBe('true');
		expect(t[1].getAttribute('aria-pressed')).toBe('false');
		for (const [n, stem] of [[1, 'Bees can see red.'], [3, 'Why did the ship turn back?']] as const) {
			const q = window.document.querySelector(`[data-q="${n}"]`)!;
			const name = (q.getAttribute('aria-labelledby') ?? '').split(' ').map(id => window.document.getElementById(id)?.textContent ?? '').join(' ');
			expect(name).toContain(stem);
		}
	});

	test('摘要填空：一整段带空、不是 • 开头，每个空照样有输入框；没有空的行才是小标题', () => {
		const summary = group('form', [item([19]), item([20])], {
			lines: ['Market days', 'A town can be compared to a giant (19) ______, and its roofs reflect little (20) ______ at noon.'],
		});
		const { container } = render(XGroup, { props: { group: summary, answers: {}, flags: [], cur: null }, global });
		const box = within(container as HTMLElement);
		expect(box.getByRole('textbox', { name: fullLabels.q('19') })).toBeTruthy();
		expect(box.getByRole('textbox', { name: fullLabels.q('20') })).toBeTruthy();
		expect(container.querySelector('[data-q="19"]')).not.toBeNull();
		expect(box.getByText('Market days')).toBeTruthy();
		expect(box.getAllByRole('textbox').length).toBe(2);
	});
});

describe('考卷页在网站的页面缓存里', () => {
	// 网站会把看过的页面留着（KeepAlive）；回到考卷页时，没在考就重新问一次服务器
	function host() {
		const on = ref(true);
		const Host = defineComponent({
			setup: () => () => h(KeepAlive, null, { default: () => (on.value ? h(LadderExam, { line: 'reading' }) : h('div')) }),
		});
		render(Host, { global });
		return async (v: boolean) => {
			on.value = v;
			await flush();
		};
	}

	test('交完卷看了结果，再回来：重新问服务器，不停在上次的结果上', async () => {
		const toggle = host();
		await flush();
		expect(api.ladderShow).toHaveBeenCalledTimes(1);
		await fireEvent.click(startButton(), { detail: 0 });
		await flush();
		await fireEvent.click(screen.getByRole('button', { name: fullLabels.finish }));
		await fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: fullLabels.handIn })[0]);
		await flush();
		expect(api.ladderSubmit).toHaveBeenCalledTimes(1);
		await toggle(false);
		await toggle(true);
		expect(api.ladderShow).toHaveBeenCalledTimes(2);
	});

	test('考到一半去别的页面再回来：不重新问，接着考', async () => {
		const toggle = host();
		await flush();
		await fireEvent.click(startButton(), { detail: 0 });
		await flush();
		await toggle(false);
		await toggle(true);
		expect(api.ladderShow).toHaveBeenCalledTimes(1);
		expect(screen.getByRole('timer')).toBeTruthy();
	});
});
