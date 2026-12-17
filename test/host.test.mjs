import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createPinScopeHandler,
  defaultStateFile,
  normalizeGlobalIds,
  PinScopeStore,
  pinFirst,
  ROUTE,
  unpinId,
} from '../host.js';
import { apply, inject } from '../index.js';

function tempFile() {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-pin-scopes-'));
  return { dir, file: join(dir, 'state.json') };
}

test('pure id helpers normalize, pin and unpin', () => {
  assert.deepEqual(normalizeGlobalIds(['a', '', 'b', 'a', 3, null, 'c']), ['a', 'b', 'c']);
  assert.deepEqual(normalizeGlobalIds('nope'), []);
  assert.deepEqual(pinFirst(['b', 'a'], 'a'), ['a', 'b']);
  assert.deepEqual(pinFirst(['b', 'a'], 'c'), ['c', 'b', 'a']);
  assert.deepEqual(unpinId(['b', 'a'], 'a'), ['b']);
});

test('ledger persists most-recent-first order across reloads', () => {
  const { dir, file } = tempFile();
  try {
    const store = new PinScopeStore(file);
    assert.deepEqual(store.snapshot(), []);
    store.pin('session-a');
    store.pin('session-b');
    assert.deepEqual(store.snapshot(), ['session-b', 'session-a']);
    store.pin('session-a');
    assert.deepEqual(store.snapshot(), ['session-a', 'session-b']);
    store.unpin('session-b');
    assert.deepEqual(store.snapshot(), ['session-a']);

    const saved = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(saved.version, 1);
    assert.deepEqual(saved.globalPinnedSessionIds, ['session-a']);

    const reopened = new PinScopeStore(file);
    assert.deepEqual(reopened.snapshot(), ['session-a']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('damaged ledger degrades to empty and is repaired by the next write', () => {
  const { dir, file } = tempFile();
  try {
    writeFileSync(file, 'not-json', 'utf8');
    const store = new PinScopeStore(file);
    assert.deepEqual(store.snapshot(), []);
    store.pin('session-repair');
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).globalPinnedSessionIds, ['session-repair']);
    assert.throws(() => store.pin(''), /invalid sessionId/);
    assert.throws(() => store.unpin(42), /invalid sessionId/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('default state file lives under DSH_HOME', () => {
  assert.equal(defaultStateFile({ DSH_HOME: '/tmp/dsh-home' }), '/tmp/dsh-home/session-pin-scopes/state.json');
});

async function withServer(store, run) {
  const server = createServer(createPinScopeHandler(store));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    await run(base);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('route handler serves GET and POST with state validation', async () => {
  const { dir, file } = tempFile();
  const store = new PinScopeStore(file);
  try {
    await withServer(store, async (base) => {
      let response = await fetch(`${base}${ROUTE}`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { globalPinnedSessionIds: [] });

      response = await fetch(`${base}${ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'pin', sessionId: 'session-a' }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { globalPinnedSessionIds: ['session-a'] });

      response = await fetch(`${base}${ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'unpin', sessionId: 'session-a' }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { globalPinnedSessionIds: [] });

      response = await fetch(`${base}${ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'pin', sessionId: '' }),
      });
      assert.equal(response.status, 400);

      response = await fetch(`${base}${ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad json',
      });
      assert.equal(response.status, 400);

      response = await fetch(`${base}${ROUTE}`, { method: 'DELETE' });
      assert.equal(response.status, 405);
      assert.equal(response.headers.get('allow'), 'GET, POST');

      response = await fetch(`${base}${ROUTE}`, { headers: { origin: 'http://evil.test' } });
      assert.equal(response.status, 403);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('host entry registers exact route and disposes it', () => {
  assert.deepEqual(inject, ['webServer']);
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'dsh-pin-scopes-home-'));
  try {
    let registered;
    let disposed = false;
    const ctx = {
      webServer: {
        register(route) {
          registered = route;
          return () => { disposed = true; };
        },
      },
      effect(callback) {
        callback();
      },
    };
    apply(ctx);
    assert.equal(registered.kind, 'exact');
    assert.equal(registered.path, ROUTE);
    assert.equal(typeof registered.handler, 'function');
    assert.equal(disposed, false);
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
  }
});
