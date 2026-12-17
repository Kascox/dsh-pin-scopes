import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let definition;
globalThis.window = {
  __ModuleLoader__: {
    load(value) {
      definition = value;
    },
  },
};
try {
  await import(pathToFileURL(path.join(root, 'client.js')).href);
} finally {
  delete globalThis.window;
}

function createObservable(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(next) {
      snapshot = next;
      for (const listener of [...listeners]) listener();
    },
  };
}

const plugin = definition.factory((name) => {
  if (name === 'react') {
    return {
      createElement(type, props, ...children) {
        return { type, props, children };
      },
      useState(initial) {
        return [typeof initial === 'function' ? initial() : initial, () => {}];
      },
      useEffect() {},
      useCallback(fn) {
        return fn;
      },
      useSyncExternalStore() {
        return '';
      },
      useRef(value) {
        return { current: value };
      },
    };
  }
  if (name === 'react-dom') {
    return { createPortal(node, host) { return { node, host }; } };
  }
  throw new Error(`unexpected module: ${name}`);
});

function tick() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

async function waitFor(check, timeout = 500) {
  const started = Date.now();
  for (;;) {
    const value = check();
    if (value) return value;
    if (Date.now() - started > timeout) throw new Error('timed out waiting for condition');
    await tick();
  }
}

function fakeFetch(ledger) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    calls.push({ url: String(url), method, body });
    assert.ok(String(url).endsWith('api/session-pin-scopes/state'), `unexpected URL ${url}`);
    if (method === 'POST') {
      assert.equal(body.action === 'pin' || body.action === 'unpin', true);
      const at = ledger.indexOf(body.sessionId);
      if (body.action === 'pin') {
        if (at >= 0) ledger.splice(at, 1);
        ledger.unshift(body.sessionId);
      } else if (at >= 0) {
        ledger.splice(at, 1);
      }
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ globalPinnedSessionIds: [...ledger] }),
    };
  };
  return { fetchImpl, calls };
}

function setup({ initialPinned = [], initialGlobal = [], sessions = ['s1', 's2', 's3'] } = {}) {
  const ledger = [...initialGlobal];
  const { fetchImpl, calls } = fakeFetch(ledger);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;

  let dictionaries;
  const contributions = [];
  const icons = [];
  const overlays = [];
  const notifications = [];
  const cleanups = [];
  const opens = [];
  const actionLog = [];

  const workspaceList = createObservable({
    phase: 'ready',
    items: [{ workspaceId: 'ws-1', title: '工作区 A', path: '/tmp/workspace-a', sessionIds: [...sessions] }],
    pinnedSessionIds: [...initialPinned],
    archivedSessionIds: [],
    state: 'idle',
    error: null,
  });
  const sessionsList = createObservable({
    phase: 'ready',
    ids: [...sessions],
    byId: Object.fromEntries(sessions.map((id, index) => [id, {
      id,
      title: `会话 ${id}`,
      displayTitle: `会话 ${id}`,
      blank: false,
      running: false,
      updatedAt: 100 + index,
      retainedBy: { mainView: index === 0 ? 1 : 0 },
    }])),
    projectionsBySession: {},
  });
  const workspaces = {
    list: workspaceList,
    async pinSession(sessionId) {
      actionLog.push(['pinSession', sessionId]);
      const current = workspaceList.getSnapshot();
      workspaceList.set({ ...current, pinnedSessionIds: [sessionId, ...current.pinnedSessionIds.filter(id => id !== sessionId)] });
    },
    async unpinSession(sessionId) {
      actionLog.push(['unpinSession', sessionId]);
      const current = workspaceList.getSnapshot();
      workspaceList.set({ ...current, pinnedSessionIds: current.pinnedSessionIds.filter(id => id !== sessionId) });
    },
  };

  const ctx = {
    locale: {
      register(name, values) {
        assert.equal(name, 'pinScopes');
        dictionaries = values;
        return () => {};
      },
      bind() {
        return key => dictionaries.zh[key] ?? key;
      },
    },
    slots: {
      inject(name, callback) {
        if (name === 'contextMenu.icon') {
          for (const _ of callback()) void _;
          return;
        }
        assert.equal(name, 'shell.overlay');
        callback();
      },
      register(entry, component) {
        if (entry.name === 'contextMenu.icon') icons.push({ entry, component });
        else overlays.push({ entry, component });
        return () => {};
      },
    },
    contextMenus: {
      active: createObservable(null),
      register(contribution) {
        contributions.push(contribution);
        return () => {};
      },
      notify(text, success) {
        notifications.push({ text, success });
      },
    },
    workspaces,
    sessions: { list: sessionsList },
    uiWorkspace: {
      openSession(sessionId) {
        opens.push(sessionId);
      },
    },
    effect(callback, label) {
      const cleanup = callback();
      if (typeof cleanup === 'function') cleanups.push({ label, cleanup });
    },
  };

  plugin.apply(ctx);

  const contribution = contributions.find(item => item.id === 'session.pinScopes');
  assert.ok(contribution, 'session menu contribution registered');
  const resolve = (sessionId) => contribution.resolve({ sessionId, displayTitle: `会话 ${sessionId}` }, new AbortController().signal);
  const labels = (sessionId) => resolve(sessionId).map(action => action.label);
  const action = (sessionId, id) => {
    const found = resolve(sessionId).find(item => item.id === id);
    assert.ok(found, `missing action ${id} for ${sessionId}`);
    return found;
  };

  return {
    ledger,
    calls,
    workspaceList,
    sessionsList,
    contributions,
    icons,
    overlays,
    notifications,
    cleanups,
    opens,
    actionLog,
    resolve,
    labels,
    action,
    async ready() {
      await waitFor(() => resolve('s1').length > 0);
    },
    restore() {
      if (previousFetch === undefined) delete globalThis.fetch;
      else globalThis.fetch = previousFetch;
    },
  };
}

test('registers icons, overlay and session contribution', async () => {
  assert.equal(definition.id, 'dsh-pin-scopes');
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'workspaces', 'sessions', 'contextMenus', 'uiWorkspace']);
  const env = setup();
  try {
    await env.ready();
    assert.deepEqual(env.icons.map(icon => icon.entry.key).sort(), [
      'session-pin-scopes.global',
      'session-pin-scopes.globalOff',
      'session-pin-scopes.local',
      'session-pin-scopes.localOff',
    ]);
    assert.equal(env.overlays.length, 1);
    assert.equal(env.overlays[0].entry.name, 'shell.overlay');
    assert.equal(env.overlays[0].entry.id, 'session-pin-scopes');
    assert.equal(env.contributions[0].target, 'session');
  } finally {
    env.restore();
  }
});

test('menu offers both mutually exclusive scopes for an unpinned session', async () => {
  const env = setup();
  try {
    await env.ready();
    assert.deepEqual(env.labels('s1'), ['全局置顶', '工作区内置顶']);
    assert.deepEqual(env.resolve('s1').map(item => item.id), ['pin-global', 'pin-local']);
  } finally {
    env.restore();
  }
});

test('pin globally from unpinned stores only in the global ledger', async () => {
  const env = setup();
  try {
    await env.ready();
    await env.action('s1', 'pin-global').run();
    assert.deepEqual(env.ledger, ['s1']);
    assert.deepEqual(env.workspaceList.getSnapshot().pinnedSessionIds, []);
    assert.deepEqual(env.labels('s1'), ['工作区内置顶', '取消全局置顶']);
    assert.deepEqual(env.calls.map(call => [call.method, call.body?.action]), [['GET', undefined], ['POST', 'pin']]);
  } finally {
    env.restore();
  }
});

test('promoting a workspace pin to a global pin removes the native pin first', async () => {
  const env = setup({ initialPinned: ['s1'] });
  try {
    await env.ready();
    assert.deepEqual(env.labels('s1'), ['全局置顶', '取消工作区内置顶']);
    await env.action('s1', 'pin-global').run();
    assert.deepEqual(env.workspaceList.getSnapshot().pinnedSessionIds, []);
    assert.deepEqual(env.ledger, ['s1']);
    assert.deepEqual(env.actionLog, [['unpinSession', 's1']]);
    assert.deepEqual(env.labels('s1'), ['工作区内置顶', '取消全局置顶']);
  } finally {
    env.restore();
  }
});

test('pin in workspace from unpinned uses the native pin only', async () => {
  const env = setup();
  try {
    await env.ready();
    await env.action('s2', 'pin-local').run();
    assert.deepEqual(env.workspaceList.getSnapshot().pinnedSessionIds, ['s2']);
    assert.deepEqual(env.ledger, []);
    assert.deepEqual(env.labels('s2'), ['全局置顶', '取消工作区内置顶']);
  } finally {
    env.restore();
  }
});

test('changing a global pin to a workspace pin removes the global pin first', async () => {
  const env = setup({ initialGlobal: ['s1'] });
  try {
    await env.ready();
    assert.deepEqual(env.labels('s1'), ['工作区内置顶', '取消全局置顶']);
    await env.action('s1', 'pin-local').run();
    assert.deepEqual(env.ledger, []);
    assert.deepEqual(env.workspaceList.getSnapshot().pinnedSessionIds, ['s1']);
    assert.deepEqual(env.labels('s1'), ['全局置顶', '取消工作区内置顶']);
  } finally {
    env.restore();
  }
});

test('unpin actions clear the matching scope only', async () => {
  const env = setup({ initialPinned: ['s2'], initialGlobal: ['s1'] });
  try {
    await env.ready();
    await env.action('s1', 'unpin-global').run();
    assert.deepEqual(env.ledger, []);
    assert.deepEqual(env.labels('s1'), ['全局置顶', '工作区内置顶']);
    await env.action('s2', 'unpin-local').run();
    assert.deepEqual(env.workspaceList.getSnapshot().pinnedSessionIds, []);
    assert.deepEqual(env.labels('s2'), ['全局置顶', '工作区内置顶']);
  } finally {
    env.restore();
  }
});

test('native pin appearing for a global pin wins and clears the global entry', async () => {
  const env = setup({ initialGlobal: ['s1'] });
  try {
    await env.ready();
    const current = env.workspaceList.getSnapshot();
    env.workspaceList.set({ ...current, pinnedSessionIds: ['s1'] });
    await waitFor(() => env.ledger.length === 0 && env.labels('s1')[0] === '全局置顶');
    assert.deepEqual(env.workspaceList.getSnapshot().pinnedSessionIds, ['s1']);
    assert.deepEqual(env.labels('s1'), ['全局置顶', '取消工作区内置顶']);
  } finally {
    env.restore();
  }
});

test('archiving a globally pinned session clears its global entry', async () => {
  const env = setup({ initialGlobal: ['s1'] });
  try {
    await env.ready();
    const current = env.workspaceList.getSnapshot();
    env.workspaceList.set({ ...current, archivedSessionIds: ['s1'] });
    await waitFor(() => env.ledger.length === 0);
    assert.deepEqual(env.resolve('s1'), []);
  } finally {
    env.restore();
  }
});
