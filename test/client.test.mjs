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
      useSyncExternalStore(_subscribe, getSnapshot) {
        return typeof getSnapshot === 'function' ? getSnapshot() : '';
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

function fakeDocument() {
  const anchor = { parentElement: null };
  const parent = {
    inserted: [],
    insertBefore(node, before) {
      node.parentElement = parent;
      node.nextSibling = before;
      parent.inserted.push(node);
    },
  };
  anchor.parentElement = parent;
  const created = [];
  const document = {
    head: { appendChild() {} },
    body: {},
    querySelector(selector) {
      return selector === '[data-slot="sidebar.workspaces"]' ? anchor : null;
    },
    getElementById(id) {
      if (id !== 'dsh-pin-scopes-host') return null;
      return created.find(node => node.id === id) ?? null;
    },
    createElement(tagName) {
      const node = {
        tagName: tagName.toUpperCase(),
        id: '',
        parentElement: null,
        nextSibling: null,
        attributes: {},
        setAttribute(name, value) { this.attributes[name] = value; },
        getAttribute(name) { return this.attributes[name] ?? null; },
        remove() {},
      };
      created.push(node);
      return node;
    },
  };
  return { document, created, anchor, parent };
}

function expand(node) {
  if (Array.isArray(node)) return node.map(expand);
  if (node === null || typeof node !== 'object') return node;
  if (typeof node.type === 'function') return expand(node.type(node.props ?? {}));
  if (node.node !== undefined && node.host !== undefined) return { ...node, node: expand(node.node) };
  return { ...node, children: (node.children ?? []).map(expand) };
}

function findNodes(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, predicate, found);
    return found;
  }
  if (node === null || typeof node !== 'object') return found;
  if (predicate(node)) found.push(node);
  for (const child of node.children ?? []) findNodes(child, predicate, found);
  if (node.node !== undefined) findNodes(node.node, predicate, found);
  return found;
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

function setup({
  initialPinned = [],
  initialGlobal = [],
  sessions = ['s1', 's2', 's3'],
  resolveMenu = true,
  archiveActionAvailable = true,
} = {}) {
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
  const contextMenuOpener = createObservable(null);
  const resolutions = [];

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
      opener: contextMenuOpener,
      resolve(target) {
        const occurrence = {
          target,
          ready: Promise.resolve(),
          disposed: false,
          selected: null,
          source: {
            getSnapshot: () => (archiveActionAvailable ? [{ id: 'session.archive/archive', label: '归档会话' }] : []),
          },
          select(id) {
            this.selected = id;
          },
          dispose() {
            this.disposed = true;
          },
        };
        resolutions.push(occurrence);
        return occurrence;
      },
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
  if (!resolveMenu) delete ctx.contextMenus.resolve;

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
    contextMenuOpener,
    resolutions,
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

function renderGlobalRows(env, overrides = {}) {
  const doc = fakeDocument();
  const previousDocument = globalThis.document;
  globalThis.document = doc.document;
  const factoryCalls = [];
  const slotCalls = [];
  const triggerCalls = [];
  const slotProps = {
    useContextMenu() {
      return {
        getTriggerProps(target, handlers = {}, opener) {
          const props = { ...handlers, 'data-menu-target': target, 'data-menu-opener': opener };
          triggerCalls.push({ target, handlers, opener, props });
          return props;
        },
      };
    },
    renderFactorySlot(name, input) {
      factoryCalls.push({ name, input });
      return { type: 'factory-slot', name, input };
    },
    renderSlot(name, input) {
      slotCalls.push({ name, input });
      return { type: 'list-slot', name, input };
    },
    ...overrides,
  };
  try {
    const tree = expand(env.overlays[0].component(slotProps));
    return {
      tree,
      doc,
      factoryCalls,
      slotCalls,
      triggerCalls,
      restore() {
        if (previousDocument === undefined) delete globalThis.document;
        else globalThis.document = previousDocument;
      },
    };
  } catch (error) {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    throw error;
  }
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

test('global rows reuse the native overflow menu and provide working quick actions', async () => {
  const env = setup({ initialGlobal: ['s1'] });
  let rendered;
  try {
    await env.ready();
    rendered = renderGlobalRows(env);
    const row = findNodes(rendered.tree, node => node.props?.className?.split(' ').includes('dsh-ps-row') === true)[0];
    assert.ok(row, 'global row rendered');
    assert.equal(row.props.role, 'group');
    assert.equal(row.props.tabIndex, -1);
    assert.equal(row.props.className.includes('dsh-ps-menu-open'), false);
    const openButton = findNodes(row, node => node.props?.className === 'dsh-ps-open')[0];
    assert.ok(openButton, 'dedicated open button rendered');
    assert.equal(openButton.type, 'button');
    assert.equal(openButton.props['aria-label'], '会话 s1 — 工作区 A');

    const actions = findNodes(row, node => node.props?.className === 'dsh-ps-actions')[0];
    assert.ok(actions, 'global row action strip rendered');
    assert.equal(actions.children[0].type, 'factory-slot');
    assert.equal(actions.children[0].name, 'contextMenu.button');

    assert.equal(rendered.factoryCalls.length, 1);
    assert.equal(rendered.factoryCalls[0].name, 'contextMenu.button');
    assert.deepEqual(rendered.factoryCalls[0].input.target, {
      kind: 'session',
      value: { sessionId: 's1', displayTitle: '会话 s1' },
    });
    assert.equal(rendered.factoryCalls[0].input.size, 'row');
    assert.equal(rendered.factoryCalls[0].input.label, '会话操作: 会话 s1');
    assert.equal(rendered.slotCalls.length, 0, 'rows do not rely on workspace-private child slots');
    assert.equal(rendered.triggerCalls.length, 1);
    assert.deepEqual(rendered.triggerCalls[0].target, rendered.factoryCalls[0].input.target);
    assert.equal(rendered.triggerCalls[0].opener, rendered.factoryCalls[0].input.opener);
    assert.equal(row.props['data-menu-opener'], rendered.factoryCalls[0].input.opener);

    let stopped = 0;
    actions.props.onClick({ stopPropagation() { stopped += 1; } });
    assert.equal(stopped, 1);
    openButton.props.onClick();
    assert.deepEqual(env.opens, ['s1']);

    const buttons = findNodes(actions, node => node.type === 'button');
    assert.equal(buttons.length, 3);
    const archive = buttons.find(node => node.props['aria-label'] === '归档会话: 会话 s1');
    const pinLocal = buttons.find(node => node.props['aria-label'] === '工作区内置顶: 会话 s1');
    const unpin = findNodes(actions, node => node.type === 'button' && node.props?.className === 'dsh-ps-unpin')[0];
    assert.ok(archive, 'archive quick action rendered');
    assert.ok(pinLocal, 'pin-in-workspace quick action rendered');
    assert.ok(unpin, 'explicit unpin action remains available');

    archive.props.onClick({ stopPropagation() { stopped += 1; } });
    assert.equal(stopped, 2);
    await waitFor(() => env.resolutions.length === 1 && env.resolutions[0].selected !== null);
    assert.deepEqual(env.resolutions[0].target, rendered.factoryCalls[0].input.target);
    assert.equal(env.resolutions[0].selected, 'session.archive/archive');
    assert.equal(env.resolutions[0].disposed, true);

    pinLocal.props.onClick({ stopPropagation() { stopped += 1; } });
    assert.equal(stopped, 3);
    await waitFor(() => env.workspaceList.getSnapshot().pinnedSessionIds.includes('s1'));
    assert.deepEqual(env.ledger, []);

    unpin.props.onClick({ stopPropagation() { stopped += 1; } });
    assert.equal(stopped, 4);
  } finally {
    rendered?.restore();
    env.restore();
  }
});

test('global rows hide quick actions that the current session access forbids', async () => {
  const env = setup({ initialGlobal: ['s1'] });
  let rendered;
  try {
    await env.ready();
    rendered = renderGlobalRows(env, {
      useSessionAccess: (_sessionId, action) => action !== 'workspace/archiveSession',
    });
    const actions = findNodes(rendered.tree, node => node.props?.className === 'dsh-ps-actions')[0];
    assert.ok(actions, 'global row action strip rendered');
    assert.equal(findNodes(actions, node => node.props?.['aria-label'] === '归档会话: 会话 s1').length, 0);
    assert.equal(findNodes(actions, node => node.props?.['aria-label'] === '工作区内置顶: 会话 s1').length, 1);
    assert.equal(findNodes(actions, node => node.props?.className === 'dsh-ps-unpin').length, 1);
  } finally {
    rendered?.restore();
    env.restore();
  }
});

test('archive quick action stays hidden when the native action resolver is unavailable', async () => {
  const env = setup({ initialGlobal: ['s1'], resolveMenu: false });
  let rendered;
  try {
    await env.ready();
    rendered = renderGlobalRows(env);
    const actions = findNodes(rendered.tree, node => node.props?.className === 'dsh-ps-actions')[0];
    assert.ok(actions, 'global row action strip rendered');
    assert.equal(findNodes(actions, node => node.props?.['aria-label'] === '归档会话: 会话 s1').length, 0);
    assert.equal(findNodes(actions, node => node.props?.['aria-label'] === '工作区内置顶: 会话 s1').length, 1);
    assert.equal(findNodes(actions, node => node.props?.className === 'dsh-ps-unpin').length, 1);
  } finally {
    rendered?.restore();
    env.restore();
  }
});

test('archive quick action reports failure when the native action is unavailable', async () => {
  const env = setup({ initialGlobal: ['s1'], archiveActionAvailable: false });
  let rendered;
  try {
    await env.ready();
    rendered = renderGlobalRows(env);
    const archive = findNodes(rendered.tree, node => node.props?.['aria-label'] === '归档会话: 会话 s1')[0];
    assert.ok(archive, 'archive quick action rendered');
    archive.props.onClick({ stopPropagation() {} });
    await waitFor(() => env.notifications.some(item => item.text === '无法归档此会话，请稍后重试' && item.success === false));
  } finally {
    rendered?.restore();
    env.restore();
  }
});

test('the shared menu opener keeps the matching global row action strip open', async () => {
  const env = setup({ initialGlobal: ['s1', 's2'] });
  let first;
  let second;
  try {
    await env.ready();
    first = renderGlobalRows(env);
    const firstTrigger = first.triggerCalls.find(call => call.target.value.sessionId === 's1');
    assert.ok(firstTrigger, 's1 has a menu trigger');
    env.contextMenuOpener.set(firstTrigger.opener);
    second = renderGlobalRows(env);
    const rows = findNodes(second.tree, node => node.props?.className?.split(' ').includes('dsh-ps-row') === true);
    const s1 = rows.find(node => node.props['data-pin-scopes-session-id'] === 's1');
    const s2 = rows.find(node => node.props['data-pin-scopes-session-id'] === 's2');
    assert.equal(s1.props.className.includes('dsh-ps-menu-open'), true);
    assert.equal(s2.props.className.includes('dsh-ps-menu-open'), false);
  } finally {
    first?.restore();
    second?.restore();
    env.restore();
  }
});

test('global rows retain core quick actions when no native slot renderer is supplied', async () => {
  const env = setup({ initialGlobal: ['s1'] });
  const doc = fakeDocument();
  const previousDocument = globalThis.document;
  globalThis.document = doc.document;
  try {
    await env.ready();
    const tree = expand(env.overlays[0].component({}));
    const actions = findNodes(tree, node => node.props?.className === 'dsh-ps-actions')[0];
    assert.ok(actions, 'action strip rendered without optional slot props');
    assert.equal(findNodes(actions, node => node.props?.className === 'dsh-ps-unpin').length, 1);
    assert.equal(findNodes(actions, node => node.props?.className === 'dsh-ps-iconButton').length, 2);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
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
