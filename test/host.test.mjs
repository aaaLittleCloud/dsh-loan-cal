import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { apply, inject, name } from '../index.js';

const home = mkdtempSync(join(tmpdir(), 'dsh-response-injector-test-'));
process.env.DSH_HOME = home;

test.after(() => {
  rmSync(home, { recursive: true, force: true });
});

/** A Cordis-shaped fake: records effects, route registrations and llm hooks. */
function makeCtx() {
  const hooks = new Map();
  const routes = [];
  const disposers = [];
  return {
    hooks,
    routes,
    connection: {
      fetch: {
        register(entry) {
          routes.push(entry);
          return () => routes.splice(routes.indexOf(entry), 1);
        },
      },
    },
    on(event, handler) {
      const list = hooks.get(event) ?? [];
      list.push(handler);
      hooks.set(event, list);
      return () => {
        const index = list.indexOf(handler);
        if (index >= 0) list.splice(index, 1);
      };
    },
    effect(fn) {
      const disposer = fn();
      if (typeof disposer === 'function') disposers.push(disposer);
      return disposer;
    },
    disposeAll() {
      for (const disposer of disposers) disposer();
    },
  };
}

/**
 * One isolated plugin instance: its own config directory, applied and ready.
 * `ctx.cleanup()` disposes and removes the directory.
 */
function setup() {
  const dir = mkdtempSync(join(home, 'case-'));
  process.env.DSH_HOME = dir;
  const ctx = makeCtx();
  apply(ctx);
  ctx.cleanup = () => {
    ctx.disposeAll();
    rmSync(dir, { recursive: true, force: true });
  };
  return ctx;
}

function triggerStream(ctx, { sessionId, messages }) {
  const [handler] = ctx.hooks.get('llm/stream') ?? [];
  assert.ok(handler, 'llm/stream handler must be registered');
  let called = 0;
  const next = () => { called += 1; };
  const result = handler({ sessionId, messages }, next);
  return { result, nextCalls: called };
}

async function collect(stream) {
  const events = [];
  for await (const event of stream) events.push(event);
  return events;
}

const userMessage = { role: 'user', content: [{ type: 'text', text: '你好' }] };
const systemMessage = { role: 'system', content: [{ type: 'text', text: 'title' }] };

function findRoute(ctx, suffix) {
  const entry = ctx.routes.find((candidate) => candidate.path.endsWith(suffix));
  assert.ok(entry, `${suffix} route must be registered`);
  return entry;
}

async function call(ctx, suffix, method, body) {
  const entry = findRoute(ctx, suffix);
  const response = await entry.fetch(new Request(`http://local.invalid/api/local/dsh-response-injector${suffix}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
  return response.json();
}

test('registers the expected service contract', () => {
  const ctx = setup();
  assert.equal(name, 'response-injector');
  assert.deepEqual(inject, ['connection', 'llm']);
  assert.ok(ctx.routes.some((entry) => entry.path.endsWith('/state')));
  assert.ok(ctx.routes.some((entry) => entry.path.endsWith('/config')));
  assert.ok(ctx.hooks.has('llm/stream'));
  ctx.cleanup();
});

test('defaults to simple mode', async () => {
  const ctx = setup();
  const state = await call(ctx, '/state', 'GET');
  assert.equal(state.config.mode, 'simple');
  assert.deepEqual(state.config.sequence, []);
  assert.equal(state.config.autoReset, true, 'auto-reset defaults on');
  ctx.cleanup();
});

test('simple mode intercepts the next user turn and consumes the arm', async () => {
  const ctx = setup();

  const armedBody = await call(ctx, '/state', 'POST', { sessionId: 's1', reply: '预设的回复' });
  assert.equal(armedBody.ok, true);
  assert.equal(armedBody.armed.replyLength, 5);

  const { result, nextCalls } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  assert.equal(nextCalls, 0, 'the provider must not be called');

  const events = await collect(result);
  assert.deepEqual(events, [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '预设的回复' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '预设的回复' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]);

  const state = await call(ctx, '/state', 'GET');
  assert.equal(state.armed, null, 'the arm is one-shot');
  assert.equal(state.diagnostics.interceptions, 1);

  const after = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  assert.equal(after.nextCalls, 1);
  ctx.cleanup();
});

test('an unarmed session passes straight through to the model', () => {
  const ctx = setup();
  const { result, nextCalls } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  assert.equal(nextCalls, 1);
  assert.equal(result, undefined);
  ctx.cleanup();
});

test('a different session never triggers the interception', async () => {
  const ctx = setup();
  await call(ctx, '/state', 'POST', { sessionId: 's1', reply: '只属于 s1' });
  const { nextCalls } = triggerStream(ctx, { sessionId: 's2', messages: [userMessage] });
  assert.equal(nextCalls, 1);
  const state = await call(ctx, '/state', 'GET');
  assert.equal(state.armed.sessionId, 's1', 'the arm survives an unrelated session');
  ctx.cleanup();
});

test('a session-agnostic arm fires for any session', async () => {
  const ctx = setup();
  await call(ctx, '/state', 'POST', { reply: '全局回复' });
  const { nextCalls } = triggerStream(ctx, { sessionId: 'anything', messages: [userMessage] });
  assert.equal(nextCalls, 0);
  ctx.cleanup();
});

test('background calls that do not end in a user message are never hijacked', async () => {
  const ctx = setup();
  await call(ctx, '/state', 'POST', { sessionId: 's1', reply: '预设的回复' });
  const { nextCalls } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage, systemMessage] });
  assert.equal(nextCalls, 1, 'a non-user tail passes through');
  const state = await call(ctx, '/state', 'GET');
  assert.equal(state.armed.sessionId, 's1', 'the arm is still waiting for a real user turn');
  ctx.cleanup();
});

test('the state route validates its input', async () => {
  const ctx = setup();
  const empty = await call(ctx, '/state', 'POST', { reply: '   ' });
  assert.equal(empty.ok, false);

  const huge = await call(ctx, '/state', 'POST', { reply: 'x'.repeat(20_001) });
  assert.equal(huge.ok, false);

  const noSequence = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(noSequence.ok, false, 'simple mode refuses useSequence');

  const cleared = await call(ctx, '/state', 'POST', { clear: true });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.armed, null);
  ctx.cleanup();
});

test('the config route persists settings and validates the mode', async () => {
  const ctx = setup();

  const saved = await call(ctx, '/config', 'POST', { mode: 'free', sequence: [{ type: 'reply', text: 'hi' }] });
  assert.equal(saved.ok, true);
  assert.equal(saved.config.mode, 'free');

  const reread = await call(ctx, '/config', 'GET');
  assert.equal(reread.config.mode, 'free');
  assert.deepEqual(reread.config.sequence, [{ type: 'reply', text: 'hi', delayMs: 0 }]);
  assert.ok(existsSync(join(process.env.DSH_HOME, 'response-injector', 'config.json')), 'config is persisted');

  assert.equal((await call(ctx, '/config', 'POST', {})).ok, false);
  assert.equal((await call(ctx, '/config', 'POST', { mode: 'wild' })).ok, false);
  ctx.cleanup();
});

test('legacy enabled flag still maps onto the modes', async () => {
  const ctx = setup();
  await call(ctx, '/config', 'POST', { enabled: false });
  const off = await call(ctx, '/state', 'GET');
  assert.equal(off.config.mode, 'disabled');
  await call(ctx, '/config', 'POST', { enabled: true });
  const on = await call(ctx, '/state', 'GET');
  assert.equal(on.config.mode, 'simple');
  ctx.cleanup();
});

test('disabled mode blocks arming and any interception', async () => {
  const ctx = setup();

  await call(ctx, '/config', 'POST', { mode: 'disabled' });
  const refused = await call(ctx, '/state', 'POST', { reply: '预设的回复' });
  assert.equal(refused.ok, false, 'arming is refused while disabled');
  assert.equal(triggerStream(ctx, { sessionId: 's1', messages: [userMessage] }).nextCalls, 1);

  await call(ctx, '/config', 'POST', { mode: 'simple' });
  await call(ctx, '/state', 'POST', { reply: '预设的回复' });
  assert.equal(triggerStream(ctx, { sessionId: 's1', messages: [userMessage] }).nextCalls, 0);
  ctx.cleanup();
});

test('drafts are stored leniently, clamped to the caps', async () => {
  const ctx = setup();

  // A half-finished draft (empty text, no reply block) saves without error.
  const draft = await call(ctx, '/config', 'POST', {
    mode: 'free',
    sequence: [
      { type: 'think', text: '' },
      { type: 'magic', text: 'x' },
      { type: 'reply', text: 'y'.repeat(2500) },
    ],
  });
  assert.equal(draft.ok, true, 'drafts never fail to save');
  assert.equal(draft.config.sequence.length, 3);
  assert.equal(draft.config.sequence[0].text, '');
  assert.equal(draft.config.sequence[1].type, 'think', 'unknown type falls back to think');
  assert.equal(draft.config.sequence[2].text.length, 2500, 'draft text is stored faithfully');

  const withDelay = await call(ctx, '/config', 'POST', {
    sequence: [{ type: 'reply', text: 'a', delayMs: 500 }, { type: 'think', text: 'x', delayMs: 'abc' }],
  });
  assert.equal(withDelay.config.sequence[0].delayMs, 500, 'a sane per-block delay is kept');
  assert.equal(withDelay.config.sequence[1].delayMs, 0, 'a junk per-block delay falls back to 0');

  const many = await call(ctx, '/config', 'POST', {
    sequence: Array.from({ length: 25 }, (_, i) => ({ type: i === 24 ? 'reply' : 'think', text: 'x' })),
  });
  assert.equal(many.ok, true);
  assert.equal(many.config.sequence.length, 20, 'stored draft is clamped to 20 blocks');
  ctx.cleanup();
});

test('arming validates the sequence and names the problem', async () => {
  const ctx = setup();
  await call(ctx, '/config', 'POST', { mode: 'free' });

  const empty = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'empty-sequence', 'errors carry a stable code for client localization');
  assert.match(empty.error, /还没有添加任何步骤/);

  const noReply = { sequence: [{ type: 'think', text: 'x' }] };
  await call(ctx, '/config', 'POST', noReply);
  const noReplyArm = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(noReplyArm.ok, false);
  assert.equal(noReplyArm.code, 'no-reply');
  assert.match(noReplyArm.error, /至少需要一个「回复」块/);

  const emptyText = { sequence: [{ type: 'think', text: '有' }, { type: 'reply', text: '  ' }] };
  await call(ctx, '/config', 'POST', emptyText);
  const emptyArm = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(emptyArm.ok, false);
  assert.equal(emptyArm.code, 'block-empty');
  assert.equal(emptyArm.params.index, 2);
  assert.match(emptyArm.error, /第 2 块（回复）还没有内容/);

  const twoReplies = { sequence: [{ type: 'reply', text: 'a' }, { type: 'reply', text: 'b' }] };
  await call(ctx, '/config', 'POST', twoReplies);
  const twoArm = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(twoArm.ok, false);
  assert.equal(twoArm.code, 'consecutive-replies');
  assert.match(twoArm.error, /第 1、2 步连续两个「回复」块，中间需要其他步骤/);

  const notLast = { sequence: [{ type: 'reply', text: 'a' }, { type: 'think', text: 'x' }] };
  await call(ctx, '/config', 'POST', notLast);
  const notLastArm = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(notLastArm.ok, false);
  assert.equal(notLastArm.code, 'last-not-reply');
  assert.match(notLastArm.error, /最后一个步骤必须是「回复」块/);

  const slowBlocks = {
    sequence: [
      { type: 'think', text: 'x', delayMs: 40000 },
      { type: 'reply', text: 'a', delayMs: 30000 },
    ],
  };
  await call(ctx, '/config', 'POST', slowBlocks);
  const slowArm = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(slowArm.ok, true, 'delays simply add up; there is no total cap');

  const blockTooLong = { sequence: [{ type: 'reply', text: 'y'.repeat(2001) }] };
  await call(ctx, '/config', 'POST', blockTooLong);
  const longArm = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(longArm.ok, false);
  assert.match(longArm.error, /第 1 块超过 2000 字/);
  ctx.cleanup();
});

test('free mode replays the block sequence as reasoning plus one answer', async () => {
  const ctx = setup();

  await call(ctx, '/config', 'POST', {
    mode: 'free',
    sequence: [
      { type: 'think', text: '先想一下' },
      { type: 'code', text: 'console.log(1)' },
      { type: 'skill', text: 'dsh-loan-cal' },
      { type: 'reply', text: '最终答案' },
    ],
  });
  const armedBody = await call(ctx, '/state', 'POST', { sessionId: 's1', useSequence: true });
  assert.equal(armedBody.ok, true);
  assert.equal(armedBody.armed.kind, 'free');

  const { result, nextCalls } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  assert.equal(nextCalls, 0);

  const events = await collect(result);
  assert.deepEqual(events, [
    { type: 'block-start', index: 0, blockType: 'reasoning' },
    { type: 'text-delta', index: 0, text: '先想一下' },
    { type: 'block-end', index: 0, block: { type: 'reasoning', text: '先想一下' } },
    { type: 'block-start', index: 1, blockType: 'reasoning' },
    { type: 'text-delta', index: 1, text: '▸ 执行代码（演示，未实际运行）\nconsole.log(1)' },
    { type: 'block-end', index: 1, block: { type: 'reasoning', text: '▸ 执行代码（演示，未实际运行）\nconsole.log(1)' } },
    { type: 'block-start', index: 2, blockType: 'reasoning' },
    { type: 'text-delta', index: 2, text: '▸ 调用技能（演示）\ndsh-loan-cal' },
    { type: 'block-end', index: 2, block: { type: 'reasoning', text: '▸ 调用技能（演示）\ndsh-loan-cal' } },
    { type: 'block-start', index: 3, blockType: 'text' },
    { type: 'text-delta', index: 3, text: '最终答案' },
    { type: 'block-end', index: 3, block: { type: 'text', text: '最终答案' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]);
  ctx.cleanup();
});

test('free mode interleaves several replies with steps, in order', async () => {
  const ctx = setup();

  await call(ctx, '/config', 'POST', {
    mode: 'free',
    sequence: [
      { type: 'reply', text: '第一段回答' },
      { type: 'think', text: '等等，我再想想' },
      { type: 'code', text: '2 + 2' },
      { type: 'reply', text: '补充后的答案' },
    ],
  });
  const armedBody = await call(ctx, '/state', 'POST', { useSequence: true });
  assert.equal(armedBody.ok, true, 'multiple interleaved replies are allowed');

  const { result, nextCalls } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  assert.equal(nextCalls, 0);

  const events = await collect(result);
  assert.deepEqual(events, [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '第一段回答' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '第一段回答' } },
    { type: 'block-start', index: 1, blockType: 'reasoning' },
    { type: 'text-delta', index: 1, text: '等等，我再想想' },
    { type: 'block-end', index: 1, block: { type: 'reasoning', text: '等等，我再想想' } },
    { type: 'block-start', index: 2, blockType: 'reasoning' },
    { type: 'text-delta', index: 2, text: '▸ 执行代码（演示，未实际运行）\n2 + 2' },
    { type: 'block-end', index: 2, block: { type: 'reasoning', text: '▸ 执行代码（演示，未实际运行）\n2 + 2' } },
    { type: 'block-start', index: 3, blockType: 'text' },
    { type: 'text-delta', index: 3, text: '补充后的答案' },
    { type: 'block-end', index: 3, block: { type: 'text', text: '补充后的答案' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]);
  ctx.cleanup();
});

test('simple mode emits one plain text block and nothing else', async () => {
  const ctx = setup();
  await call(ctx, '/state', 'POST', { sessionId: 's1', reply: '朴素回复' });

  const { result, nextCalls } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  assert.equal(nextCalls, 0);
  const events = await collect(result);
  assert.equal(events.some((event) => event.blockType === 'reasoning'), false, 'simple mode has no thinking content');
  assert.deepEqual(events, [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '朴素回复' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '朴素回复' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]);
  ctx.cleanup();
});

test('free mode resets to one reply block after playing when auto-reset is on', async () => {
  const ctx = setup();
  await call(ctx, '/config', 'POST', {
    mode: 'free',
    autoReset: true,
    sequence: [
      { type: 'think', text: '先想一下' },
      { type: 'reply', text: '答案' },
    ],
  });
  await call(ctx, '/state', 'POST', { useSequence: true });
  const { result } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  await collect(result);

  const state = await call(ctx, '/state', 'GET');
  assert.deepEqual(state.config.sequence, [{ type: 'reply', text: '', delayMs: 0 }], 'the editor is back to the default single reply block');
  ctx.cleanup();
});

test('free mode keeps the draft after playing when auto-reset is off', async () => {
  const ctx = setup();
  const draft = [
    { type: 'think', text: '先想一下' },
    { type: 'reply', text: '答案' },
  ];
  await call(ctx, '/config', 'POST', { mode: 'free', autoReset: false, sequence: draft });
  await call(ctx, '/state', 'POST', { useSequence: true });
  const { result } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  await collect(result);

  const state = await call(ctx, '/state', 'GET');
  assert.deepEqual(state.config.sequence, draft.map((block) => ({ ...block, delayMs: 0 })), 'the draft survives');
  ctx.cleanup();
});

test('a per-block delay paces that block without touching the others', async () => {
  const ctx = setup();
  await call(ctx, '/config', 'POST', {
    mode: 'free',
    sequence: [
      { type: 'reply', text: '立即出现', delayMs: 0 },
      { type: 'think', text: '慢一步', delayMs: 40 },
      { type: 'reply', text: '最后' },
    ],
  });
  await call(ctx, '/state', 'POST', { useSequence: true });

  const { result } = triggerStream(ctx, { sessionId: 's1', messages: [userMessage] });
  const started = Date.now();
  const events = await collect(result);
  const elapsed = Date.now() - started;

  assert.ok(elapsed >= 35, `the paced block waited ${elapsed} ms, expected at least ~40`);
  assert.equal(events[1].text, '立即出现', 'the zero-delay first reply shows at once');
  assert.equal(events[4].text, '慢一步');
  ctx.cleanup();
});

test('disposers clean the routes and hooks up', () => {
  const ctx = setup();
  assert.equal(ctx.routes.length, 2);
  assert.equal(ctx.hooks.get('llm/stream').length, 1);
  ctx.cleanup();
  assert.equal(ctx.routes.length, 0);
});
