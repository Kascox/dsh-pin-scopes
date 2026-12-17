window.__ModuleLoader__.load({
  id: 'dsh-pin-scopes',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;

    const NS = 'pinScopes';
    const ROUTE = 'api/session-pin-scopes/state';
    const STYLE_ID = 'dsh-pin-scopes-style';
    const HIDE_STYLE_ID = 'dsh-pin-scopes-hidden-rows';
    const HOST_ID = 'dsh-pin-scopes-host';
    const SLOT_SELECTOR = '[data-slot="sidebar.workspaces"]';

    const zh = {
      'section.title': '全局置顶',
      'row.unpin': '取消全局置顶',
      'menu.pinGlobal': '全局置顶',
      'menu.unpinGlobal': '取消全局置顶',
      'menu.pinLocal': '工作区内置顶',
      'menu.unpinLocal': '取消工作区内置顶',
      'toast.pinFailed': '置顶失败，请稍后重试',
      'toast.unpinFailed': '取消置顶失败，请稍后重试',
      'toast.loadFailed': '读取全局置顶列表失败，稍后会自动重试',
    };
    const en = {
      'section.title': 'Pinned globally',
      'row.unpin': 'Unpin globally',
      'menu.pinGlobal': 'Pin globally',
      'menu.unpinGlobal': 'Unpin globally',
      'menu.pinLocal': 'Pin in workspace',
      'menu.unpinLocal': 'Unpin from workspace',
      'toast.pinFailed': 'Pin failed. Try again later.',
      'toast.unpinFailed': 'Unpin failed. Try again later.',
      'toast.loadFailed': 'Could not read global pins. Retrying shortly.',
    };

    // Labels of the shipped workspace pin action in every locale the shipped UI ships.
    // When our own two scoped actions are visible, the shipped single-scope pin row is
    // hidden so the session menu reads as two explicit, mutually exclusive choices.
    const NATIVE_PIN_LABELS = new Set([
      '置顶会话', '取消置顶',
      'Pin session', 'Unpin session',
      'セッションをピン留め', 'セッションのピン留めを解除',
      'Fijar sesión', 'Desfijar sesión',
      'Épingler la session', 'Désépingler la session',
      'Sitzung anheften', 'Sitzung lösen',
      'Закрепить сеанс', 'Открепить сеанс',
      'Fixar sessão', 'Desafixar sessão',
    ]);

    const css = [
      `#${HOST_ID}{flex:none;container-type:inline-size;padding:0 2px 0 0;}`,
      '.dsh-ps-root{display:flex;flex-direction:column;gap:1px;padding:5px 0 7px;border-radius:var(--dsw-radius-md,8px);}',
      '.dsh-ps-head{display:flex;align-items:center;gap:6px;padding:2px 8px 4px;color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:12px;line-height:16px;letter-spacing:.02em;user-select:none;}',
      '.dsh-ps-head-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-tertiary,#8b8b8b);}',
      '.dsh-ps-heading{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;}',
      '.dsh-ps-count{flex:none;opacity:.8;font-variant-numeric:tabular-nums;}',
      '.dsh-ps-list{display:flex;flex-direction:column;gap:1px;}',
      '.dsh-ps-row{box-sizing:border-box;display:flex;align-items:center;gap:6px;height:32px;padding:0 4px 0 8px;border-radius:var(--dsw-radius-md,8px);color:var(--dsw-alias-label-primary,#eaeaea);cursor:pointer;user-select:none;}',
      '.dsh-ps-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14));}',
      '.dsh-ps-row.dsh-ps-selected{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14));}',
      '.dsh-ps-row:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4d6bfe));outline-offset:-2px;}',
      '.dsh-ps-pin{flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-tertiary,#8b8b8b);}',
      '.dsh-ps-row.dsh-ps-selected .dsh-ps-pin{color:var(--dsw-alias-state-business-primary,#4d6bfe);}',
      '.dsh-ps-title{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px;line-height:20px;}',
      '.dsh-ps-workspace{flex:none;max-width:42%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:11px;line-height:16px;}',
      '.dsh-ps-unpin{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:var(--dsw-radius-sm,6px);background:0 0;color:var(--dsw-alias-label-tertiary,#8b8b8b);cursor:pointer;opacity:0;}',
      '.dsh-ps-row:hover .dsh-ps-unpin,.dsh-ps-row:focus-within .dsh-ps-unpin{opacity:1;}',
      '.dsh-ps-unpin:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.2));color:var(--dsw-alias-label-primary,#eaeaea);}',
      '.dsh-ps-unpin:focus-visible{opacity:1;outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4d6bfe));outline-offset:-2px;}',
      '@container (max-width:150px){.dsh-ps-root{display:none;}}',
    ].join('');

    function PinFillIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor',
        'aria-hidden': 'true', focusable: 'false',
      }, h('path', { d: 'M16 9V4h1V2H7v2h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z' }));
    }

    function CloseIcon({ size = 12 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor',
        'aria-hidden': 'true', focusable: 'false',
      }, h('path', { d: 'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z' }));
    }

    const strokeSvg = (children) => h('svg', {
      width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': 'true', focusable: 'false',
    }, ...children);

    function GlobalIcon() {
      return strokeSvg([
        h('circle', { key: 'c', cx: 12, cy: 12, r: 9 }),
        h('ellipse', { key: 'e', cx: 12, cy: 12, rx: 4, ry: 9 }),
        h('path', { key: 'p', d: 'M3 12h18' }),
      ]);
    }

    function GlobalOffIcon() {
      return strokeSvg([
        h('circle', { key: 'c', cx: 12, cy: 12, r: 9 }),
        h('ellipse', { key: 'e', cx: 12, cy: 12, rx: 4, ry: 9 }),
        h('path', { key: 'h', d: 'M3 12h18' }),
        h('path', { key: 's', d: 'M4 4l16 16' }),
      ]);
    }

    const pinOutline = 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z';

    function LocalIcon() {
      return strokeSvg([
        h('path', { key: 'a', d: pinOutline }),
        h('path', { key: 'b', d: 'M12 17v5' }),
      ]);
    }

    function LocalOffIcon() {
      return strokeSvg([
        h('path', { key: 'a', d: pinOutline }),
        h('path', { key: 'b', d: 'M12 17v5' }),
        h('path', { key: 's', d: 'M4 4l16 16' }),
      ]);
    }

    function escapeAttribute(value) {
      if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
      return String(value).replace(/["\\]/g, '\\$&');
    }

    function ensureStyleElement(id, text, ownerToken) {
      if (typeof document === 'undefined') return null;
      let element = document.getElementById(id);
      if (element === null) {
        element = document.createElement('style');
        element.id = id;
        element.setAttribute('data-plugin', 'dsh-pin-scopes');
        document.head.appendChild(element);
      }
      element.setAttribute('data-owner', ownerToken);
      if (element.textContent !== text) element.textContent = text;
      return element;
    }

    /**
     * Host-backed global pin ledger. Reads through the plugin host's same-origin state
     * route, so the list survives reloads and is shared by every DSH window on this host.
     */
    function createGlobalPinStore(ctx, t) {
      let state = { ready: false, ids: [] };
      const listeners = new Set();
      let disposed = false;
      let retryTimer = null;
      let loadFailureNotified = false;
      const controller = typeof AbortController === 'function' ? new AbortController() : null;

      function emit(next) {
        if (state.ready === next.ready && state.ids.length === next.ids.length && state.ids.every((id, index) => id === next.ids[index])) return;
        state = next;
        for (const listener of [...listeners]) {
          try {
            listener();
          } catch (error) {
            console.warn('[dsh-pin-scopes] listener failed:', error);
          }
        }
      }

      async function request(method, payload) {
        const init = { method, credentials: 'same-origin' };
        if (controller !== null) init.signal = controller.signal;
        if (payload !== undefined) {
          init.headers = { 'content-type': 'application/json' };
          init.body = JSON.stringify(payload);
        }
        const response = await fetch(ROUTE, init);
        if (!response.ok) throw new Error(`pin-scopes request failed: HTTP ${String(response.status)}`);
        const body = await response.json();
        if (body === null || typeof body !== 'object' || !Array.isArray(body.globalPinnedSessionIds)) {
          throw new Error('pin-scopes response has no id list');
        }
        return body.globalPinnedSessionIds.filter(id => typeof id === 'string');
      }

      function scheduleRetry() {
        if (disposed || retryTimer !== null) return;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void load();
        }, 3000);
      }

      async function load() {
        try {
          const ids = await request('GET');
          if (disposed) return;
          emit({ ready: true, ids });
        } catch (error) {
          if (disposed) return;
          if (!loadFailureNotified) {
            loadFailureNotified = true;
            console.warn('[dsh-pin-scopes] could not read global pins:', error);
            try {
              ctx.contextMenus.notify(t('toast.loadFailed'), false);
            } catch {}
          }
          scheduleRetry();
        }
      }

      async function pin(sessionId) {
        const ids = await request('POST', { action: 'pin', sessionId });
        if (!disposed) emit({ ready: true, ids });
        return ids;
      }

      async function unpin(sessionId) {
        const ids = await request('POST', { action: 'unpin', sessionId });
        if (!disposed) emit({ ready: true, ids });
        return ids;
      }

      function subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }

      function getSnapshot() {
        return state;
      }

      ctx.effect(() => () => {
        disposed = true;
        if (controller !== null) controller.abort();
        if (retryTimer !== null) clearTimeout(retryTimer);
        listeners.clear();
      }, 'pin-scopes: client store');

      void load();
      return { getSnapshot, subscribe, pin, unpin };
    }

    function basename(path) {
      const parts = String(path ?? '').split(/[\\/]/).filter(Boolean);
      return parts.length > 0 ? parts[parts.length - 1] : '';
    }

    function currentSessionId(snapshot) {
      for (const id of snapshot.ids) {
        const summary = snapshot.byId[id];
        if (summary !== undefined && (summary.retainedBy?.mainView ?? 0) > 0) return id;
      }
      return null;
    }

    function mountHost(ownerToken) {
      if (typeof document === 'undefined') return null;
      const anchor = document.querySelector(SLOT_SELECTOR);
      const parent = anchor === null ? null : anchor.parentElement;
      if (anchor === null || parent === null) return null;
      let host = document.getElementById(HOST_ID);
      if (host === null) {
        host = document.createElement('div');
        host.id = HOST_ID;
      }
      if (host.parentElement !== parent || host.nextSibling !== anchor) parent.insertBefore(host, anchor);
      host.setAttribute('data-owner', ownerToken);
      return host;
    }

    function GlobalPinSection(props) {
      const { store, t, workspaces, sessions, uiWorkspace, panelActive, ownerToken, onUnpinRow } = props;
      const [host, setHost] = React.useState(null);

      React.useEffect(() => {
        setHost(mountHost(ownerToken));
        let frame = 0;
        const observer = new MutationObserver(() => {
          if (frame !== 0) return;
          frame = window.requestAnimationFrame(() => {
            frame = 0;
            const next = mountHost(ownerToken);
            setHost(current => (next !== null && next !== current ? next : current));
          });
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => {
          observer.disconnect();
          if (frame !== 0) window.cancelAnimationFrame(frame);
        };
      }, [ownerToken]);

      const subscribe = React.useCallback((notify) => {
        const offStore = store.subscribe(notify);
        const offWorkspaces = workspaces.list.subscribe(notify);
        const offSessions = sessions.list.subscribe(notify);
        return () => {
          offStore();
          offWorkspaces();
          offSessions();
        };
      }, [store, workspaces, sessions]);

      const signature = React.useCallback(() => {
        const pinState = store.getSnapshot();
        const workspaceState = workspaces.list.getSnapshot();
        const sessionState = sessions.list.getSnapshot();
        return JSON.stringify([
          pinState.ready, pinState.ids,
          workspaceState.phase,
          workspaceState.items.map(item => [item.workspaceId, item.title, item.path, item.sessionIds]),
          workspaceState.archivedSessionIds,
          sessionState.phase,
          sessionState.ids.map(id => {
            const summary = sessionState.byId[id];
            return [id, summary?.displayTitle, summary?.title, summary?.blank, summary?.origin, summary?.retainedBy?.mainView ?? 0];
          }),
          panelActive,
        ]);
      }, [store, workspaces, sessions, panelActive]);

      React.useSyncExternalStore(subscribe, signature);

      const pinState = store.getSnapshot();
      const workspaceState = workspaces.list.getSnapshot();
      const sessionState = sessions.list.getSnapshot();
      const rows = [];
      if (pinState.ready && workspaceState.phase === 'ready') {
        const archived = new Set(workspaceState.archivedSessionIds ?? []);
        for (const id of pinState.ids) {
          const summary = sessionState.byId[id];
          if (summary === undefined || summary.blank || archived.has(id) || summary.origin === 'subagent' || summary.origin === 'side') continue;
          const owner = workspaceState.items.find(item => item.sessionIds.includes(id));
          const workspaceTitle = owner === undefined ? '' : (owner.title?.trim() || basename(owner.path));
          rows.push({ id, title: summary.displayTitle || summary.title || id, workspaceTitle });
        }
      }
      const currentId = panelActive ? null : currentSessionId(sessionState);
      if (host === null || rows.length === 0) return null;

      const root = h('div', { className: 'dsh-ps-root', 'data-dsh-pin-scopes': '' },
        h('div', { className: 'dsh-ps-head' },
          h('span', { className: 'dsh-ps-head-icon' }, h(PinFillIcon, { size: 12 })),
          h('span', { className: 'dsh-ps-heading' }, t('section.title')),
          h('span', { className: 'dsh-ps-count' }, String(rows.length)),
        ),
        h('div', { className: 'dsh-ps-list' }, rows.map(row => h('div', {
          key: row.id,
          role: 'button',
          tabIndex: 0,
          className: currentId === row.id ? 'dsh-ps-row dsh-ps-selected' : 'dsh-ps-row',
          title: row.workspaceTitle ? `${row.title} — ${row.workspaceTitle}` : row.title,
          'aria-label': row.workspaceTitle ? `${row.title} — ${row.workspaceTitle}` : row.title,
          'aria-current': currentId === row.id ? 'page' : undefined,
          onClick: () => uiWorkspace.openSession(row.id),
          onKeyDown: (event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            uiWorkspace.openSession(row.id);
          },
        },
          h('span', { className: 'dsh-ps-pin' }, h(PinFillIcon, { size: 14 })),
          h('span', { className: 'dsh-ps-title' }, row.title),
          row.workspaceTitle !== '' ? h('span', { className: 'dsh-ps-workspace' }, row.workspaceTitle) : null,
          h('button', {
            type: 'button',
            className: 'dsh-ps-unpin',
            title: t('row.unpin'),
            'aria-label': `${t('row.unpin')}: ${row.title}`,
            onClick: (event) => {
              event.stopPropagation();
              onUnpinRow(row.id);
            },
          }, h(CloseIcon, { size: 12 })),
        ))),
      );
      return ReactDOM.createPortal(root, host);
    }

    function GlobalPinSectionWithPanel(props) {
      const panelActive = props.usePanelInfo(info => info.activePanelId !== null);
      return h(GlobalPinSection, { ...props, panelActive });
    }

    function GlobalPinSectionEntry(props) {
      if (typeof props.usePanelInfo === 'function') return h(GlobalPinSectionWithPanel, props);
      return h(GlobalPinSection, { ...props, panelActive: false });
    }

    const inject = ['slots', 'locale', 'workspaces', 'sessions', 'contextMenus', 'uiWorkspace'];

    function apply(ctx) {
      const ownerToken = `pin-scopes-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
      const t = ctx.locale.bind(NS);
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'pin-scopes: dictionaries');

      const store = createGlobalPinStore(ctx, t);
      const busy = new Set();
      const pruning = new Set();
      let reconciling = false;
      let lastHiddenKey = null;

      function reconcile() {
        if (reconciling) return;
        const pinState = store.getSnapshot();
        if (!pinState.ready || pinState.ids.length === 0) return;
        const workspaceState = ctx.workspaces.list.getSnapshot();
        const sessionState = ctx.sessions.list.getSnapshot();
        if (workspaceState.phase !== 'ready') return;
        const archived = new Set(workspaceState.archivedSessionIds ?? []);
        const nativePinned = new Set(workspaceState.pinnedSessionIds ?? []);
        const stale = [];
        for (const id of pinState.ids) {
          if (pruning.has(id)) continue;
          const summary = sessionState.byId[id];
          const missing = sessionState.phase === 'ready' && summary === undefined;
          const hiddenOrigin = summary !== undefined && (summary.origin === 'subagent' || summary.origin === 'side' || summary.blank);
          if (archived.has(id) || missing || hiddenOrigin || nativePinned.has(id)) stale.push(id);
        }
        if (stale.length === 0) return;
        reconciling = true;
        Promise.allSettled(stale.map(async (id) => {
          pruning.add(id);
          try {
            await store.unpin(id);
          } finally {
            pruning.delete(id);
          }
        })).then((results) => {
          for (const result of results) {
            if (result.status === 'rejected') console.warn('[dsh-pin-scopes] could not reconcile global pin:', result.reason);
          }
          reconciling = false;
          reconcile();
        });
      }

      function updateHiddenRows() {
        if (typeof document === 'undefined') return;
        const pinState = store.getSnapshot();
        const ids = pinState.ready ? pinState.ids : [];
        const key = ids.join('\n');
        if (key === lastHiddenKey) return;
        lastHiddenKey = key;
        const style = ensureStyleElement(HIDE_STYLE_ID, '', ownerToken);
        if (style === null) return;
        const selectors = ids.map(id => `${SLOT_SELECTOR} [data-row-key="session:${escapeAttribute(id)}"]`);
        style.textContent = selectors.length === 0 ? '' : `${selectors.join(',')}{display:none!important}`;
      }

      function refresh() {
        updateHiddenRows();
        reconcile();
      }

      async function perform(kind, sessionId) {
        if (typeof sessionId !== 'string' || sessionId.length === 0 || busy.has(sessionId)) return;
        busy.add(sessionId);
        try {
          if (kind === 'pinGlobal') {
            const locallyPinned = ctx.workspaces.list.getSnapshot().pinnedSessionIds.includes(sessionId);
            if (locallyPinned) {
              await ctx.workspaces.unpinSession(sessionId);
              try {
                await store.pin(sessionId);
              } catch (error) {
                try { await ctx.workspaces.pinSession(sessionId); } catch {}
                throw error;
              }
            } else {
              await store.pin(sessionId);
            }
          } else if (kind === 'unpinGlobal') {
            await store.unpin(sessionId);
          } else if (kind === 'pinLocal') {
            const globallyPinned = store.getSnapshot().ids.includes(sessionId);
            if (globallyPinned) {
              await store.unpin(sessionId);
              try {
                await ctx.workspaces.pinSession(sessionId);
              } catch (error) {
                try { await store.pin(sessionId); } catch {}
                throw error;
              }
            } else {
              await ctx.workspaces.pinSession(sessionId);
            }
          } else if (kind === 'unpinLocal') {
            await ctx.workspaces.unpinSession(sessionId);
          }
        } finally {
          busy.delete(sessionId);
        }
      }

      function unpinFromRow(sessionId) {
        perform('unpinGlobal', sessionId).catch((error) => {
          console.warn('[dsh-pin-scopes] unpin failed:', error);
          ctx.contextMenus.notify(t('toast.unpinFailed'), false);
        });
      }

      ctx.effect(() => {
        const offStore = store.subscribe(refresh);
        const offWorkspaces = ctx.workspaces.list.subscribe(refresh);
        const offSessions = ctx.sessions.list.subscribe(refresh);
        refresh();
        return () => {
          offStore();
          offWorkspaces();
          offSessions();
        };
      }, 'pin-scopes: reconciliation');

      if (typeof document !== 'undefined') ensureStyleElement(STYLE_ID, css, ownerToken);

      ctx.slots.inject('contextMenu.icon', function* () {
        yield ctx.slots.register({
          name: 'contextMenu.icon',
          key: 'session-pin-scopes.global',
        }, GlobalIcon);
        yield ctx.slots.register({
          name: 'contextMenu.icon',
          key: 'session-pin-scopes.globalOff',
        }, GlobalOffIcon);
        yield ctx.slots.register({
          name: 'contextMenu.icon',
          key: 'session-pin-scopes.local',
        }, LocalIcon);
        yield ctx.slots.register({
          name: 'contextMenu.icon',
          key: 'session-pin-scopes.localOff',
        }, LocalOffIcon);
      });

      ctx.effect(() => ctx.contextMenus.register({
        id: 'session.pinScopes',
        target: 'session',
        order: 100,
        observe: () => [ctx.locale, ctx.workspaces.list, store],
        resolve: (target) => {
          const sessionId = target.sessionId;
          const workspaceState = ctx.workspaces.list.getSnapshot();
          const pinState = store.getSnapshot();
          if (workspaceState.phase !== 'ready' || !pinState.ready) return [];
          if (workspaceState.archivedSessionIds.includes(sessionId)) return [];
          const summary = ctx.sessions.list.getSnapshot().byId[sessionId];
          if (summary !== undefined && (summary.origin === 'subagent' || summary.origin === 'side')) return [];

          const global = pinState.ids.includes(sessionId);
          const local = workspaceState.pinnedSessionIds.includes(sessionId);
          const item = (id, labelKey, iconKey, kind, failureKey) => ({
            id,
            label: t(labelKey),
            icon: { key: iconKey },
            failureLabel: t(failureKey),
            run: () => perform(kind, sessionId),
          });
          if (global) {
            return [
              item('pin-local', 'menu.pinLocal', 'session-pin-scopes.local', 'pinLocal', 'toast.pinFailed'),
              item('unpin-global', 'menu.unpinGlobal', 'session-pin-scopes.globalOff', 'unpinGlobal', 'toast.unpinFailed'),
            ];
          }
          if (local) {
            return [
              item('pin-global', 'menu.pinGlobal', 'session-pin-scopes.global', 'pinGlobal', 'toast.pinFailed'),
              item('unpin-local', 'menu.unpinLocal', 'session-pin-scopes.localOff', 'unpinLocal', 'toast.unpinFailed'),
            ];
          }
          return [
            item('pin-global', 'menu.pinGlobal', 'session-pin-scopes.global', 'pinGlobal', 'toast.pinFailed'),
            item('pin-local', 'menu.pinLocal', 'session-pin-scopes.local', 'pinLocal', 'toast.pinFailed'),
          ];
        },
      }), 'pin-scopes: session menu actions');

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'session-pin-scopes',
        order: 12,
        label: () => t('section.title'),
        locale: NS,
      }, (slotProps) => h(GlobalPinSectionEntry, {
        ...slotProps,
        store,
        t,
        workspaces: ctx.workspaces,
        sessions: ctx.sessions,
        uiWorkspace: ctx.uiWorkspace,
        ownerToken,
        onUnpinRow: unpinFromRow,
      })));

      // Hide the shipped single-scope pin row while our two explicit scoped actions are shown.
      let menuObserver = null;
      let menuFrame = 0;
      let offMenuStore = null;

      function hideNativePinItems() {
        if (typeof document === 'undefined') return;
        if (document.querySelector('[data-context-menu]') === null) return;
        if (!store.getSnapshot().ready) return;
        const workspaceState = ctx.workspaces.list.getSnapshot();
        if (workspaceState.phase !== 'ready') return;
        for (const button of document.querySelectorAll('[data-context-menu] button[role="menuitem"]')) {
          if (button.dataset.pinScopesHidden === '1') continue;
          const text = (button.textContent ?? '').trim();
          if (!NATIVE_PIN_LABELS.has(text)) continue;
          button.dataset.pinScopesHidden = '1';
          button.style.setProperty('display', 'none', 'important');
          button.setAttribute('aria-hidden', 'true');
          button.tabIndex = -1;
        }
      }

      function scheduleMenuHide() {
        if (typeof document === 'undefined' || typeof requestAnimationFrame !== 'function' || menuFrame !== 0) return;
        if (document.querySelector('[data-context-menu]') === null) return;
        menuFrame = requestAnimationFrame(() => {
          menuFrame = 0;
          try {
            hideNativePinItems();
          } catch (error) {
            console.warn('[dsh-pin-scopes] menu hide failed:', error);
          }
        });
      }

      // A persistent observer catches popups opened before the ledger finished loading; the
      // cheap active-target check keeps streaming DOM updates from scheduling frames needlessly.
      if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
        menuObserver = new MutationObserver(scheduleMenuHide);
        menuObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
        offMenuStore = store.subscribe(scheduleMenuHide);
        scheduleMenuHide();
      }

      ctx.effect(() => () => {
        if (menuObserver !== null) menuObserver.disconnect();
        if (menuFrame !== 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(menuFrame);
        if (offMenuStore !== null) offMenuStore();
        if (typeof document === 'undefined') return;
        for (const id of [STYLE_ID, HIDE_STYLE_ID, HOST_ID]) {
          const element = document.getElementById(id);
          if (element !== null && element.getAttribute('data-owner') === ownerToken) element.remove();
        }
      }, 'pin-scopes: cleanup');
    }

    return { inject, apply };
  },
});
