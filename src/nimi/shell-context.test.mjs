import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { JSDOM } from 'jsdom';
import { createElement as h, act } from 'react';
import {
  NimiShellProvider,
  initialScopeState,
  isRevokedSnapshot,
  reduceScopeChange,
  reduceStateChange,
  resolveShellViewKey,
  resolveStableViewKey,
  useNimiShell,
} from './shell-context.tsx';
import { createGuestReferenceVane, GUEST_REFERENCE_STUDIES } from './guest-reference.ts';
import {
  getSystemInstructions,
  setClientSettings,
} from '../lib/config/clientRegistry.ts';
import { defaultSettings } from './contracts.ts';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      return { format: 'module', source: 'export default {};', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

test('resolveStableViewKey prioritizes detail.viewKey > view.viewKey > scope.viewKey and stays consistent across scope-change + same-tick state-change', () => {
  const scope1 = { client: {}, features: {}, signal: new AbortController().signal, viewKey: 'connection-1' };
  const scope2 = { client: {}, features: {}, signal: new AbortController().signal, viewKey: 'connection-2' };
  const webConnected1 = {
    webView: null,
    pendingRevocation: false,
    identity: { status: 'signed-in', user: null, viewKey: 'identity-1', signal: new AbortController().signal },
    runtime: { status: 'connected', scope: scope1 },
    busy: 'none',
    issue: null,
    revoked: false,
    view: { viewKey: 'web-a-1', scope: scope1 },
  };
  assert.equal(resolveStableViewKey('web-a-1', webConnected1, scope1), 'web-a-1');
  assert.equal(resolveShellViewKey(webConnected1), 'web-a-1');

  let state = initialScopeState(webConnected1, 'web');
  assert.equal(state.viewKey, 'web-a-1');
  assert.equal(state.revoked, false);

  // Transient disconnect keeps retained: true and stable view.viewKey
  const webTransient = {
    ...webConnected1,
    runtime: { status: 'recovering' },
    view: { viewKey: 'web-a-1', scope: null },
  };
  state = reduceScopeChange(
    state,
    { scope: null, viewKey: 'web-a-1', retained: true, reason: 'transient-disconnect' },
    webTransient,
    'web',
  );
  assert.equal(state.retained, true);
  assert.equal(state.reason, 'transient-disconnect');
  assert.equal(state.viewKey, 'web-a-1');
  assert.equal(state.scope, null);

  // Same-tick state-change remains identical
  state = reduceStateChange(state, webTransient, 'web');
  assert.equal(state.retained, true);
  assert.equal(state.viewKey, 'web-a-1');
  assert.equal(state.scope, null);

  const timedOut = {
    ...webTransient,
    runtime: { status: 'disconnected' },
    issue: { area: 'runtime', reasonCode: 'DIRECT_CONNECTION_UNAVAILABLE', message: 'PC offline' },
  };
  state = reduceStateChange(state, timedOut, 'web');
  assert.equal(state.retained, true);
  assert.equal(state.viewKey, 'web-a-1');
  assert.equal(state.scope, null);
  assert.equal(initialScopeState(timedOut, 'web').retained, true);
  assert.equal(initialScopeState(timedOut, 'mobile').retained, false);
  const issue = { area: 'identity', reasonCode: 'NETWORK_ERROR', message: 'Try again' };
  assert.equal(initialScopeState({ ...timedOut, issue }, 'web').retained, true);
  assert.equal(initialScopeState({ ...webConnected1, issue }, 'web').scope, scope1);
  assert.equal(initialScopeState({ ...timedOut, view: null, issue }, 'web').retained, false);

  // Reconnect with new connection-2 still keeps web-a-1 precedence
  const webConnected2 = {
    ...webConnected1,
    runtime: { status: 'connected', scope: scope2 },
    view: { viewKey: 'web-a-1', scope: scope2 },
  };
  assert.equal(resolveShellViewKey(webConnected2), 'web-a-1');
  state = reduceScopeChange(
    state,
    { scope: scope2, viewKey: 'web-a-1', retained: true, reason: 'connected' },
    webConnected2,
    'web',
  );
  assert.equal(state.scope, scope2);
  assert.equal(state.viewKey, 'web-a-1');
  assert.equal(state.revoked, false);
  const afterStateTick = reduceStateChange(state, webConnected2, 'web');
  assert.deepEqual(afterStateTick, state);

  // Desktop (scope-backed view): scope-change + same-tick state-change agree on connection-1, never identity-1
  const desktopConnected = {
    webView: null,
    pendingRevocation: false,
    identity: { status: 'signed-in', user: null, viewKey: 'identity-desktop', signal: new AbortController().signal },
    runtime: { status: 'connected', scope: scope1 },
    busy: 'none',
    issue: null,
    revoked: false,
    view: { viewKey: scope1.viewKey, scope: scope1 },
  };
  const desktopFromScope = reduceScopeChange(
    initialScopeState({
      webView: null,
      pendingRevocation: false,
      identity: { status: 'checking' },
      runtime: { status: 'disconnected' },
      busy: 'none',
      issue: null,
      revoked: false,
      view: null,
    }, 'desktop'),
    { scope: scope1, viewKey: 'connection-1', retained: false, reason: 'connected' },
    desktopConnected,
    'desktop',
  );
  const desktopFromState = reduceStateChange(desktopFromScope, desktopConnected, 'desktop');
  assert.equal(desktopFromScope.viewKey, 'connection-1');
  assert.equal(desktopFromState.viewKey, 'connection-1');
  assert.deepEqual(desktopFromState, desktopFromScope);
});

test('Shell revocation take precedence FIRST, and state-change-only explicit signed-out clears revocation lock', () => {
  const expectedCodes = [
    'RUNTIME_CLIENT_SOURCE_PAUSED',
    'RUNTIME_CLIENT_NOT_ADMITTED',
    'SOURCE_NOT_ALLOWED',
    'RUNTIME_CLIENT_CONTEXT_INVALID',
    'PRIMARY_RUNTIME_BINDING_CHANGED',
    'RUNTIME_CLIENT_SOURCE_CHANGED',
  ];

  const scope = { client: {}, features: {}, signal: new AbortController().signal, viewKey: 'connection-1' };
  const connectedState = reduceScopeChange(
    initialScopeState({
      webView: null,
      pendingRevocation: false,
      identity: { status: 'checking' },
      runtime: { status: 'disconnected' },
      busy: 'none',
      issue: null,
      revoked: false,
      view: null,
    }),
    { scope, viewKey: 'web-view-1', retained: false, reason: 'connected' },
  );

  // Every single one of the Shell revocation must latch revoked=true even if runtime.reason === 'signed-out'
  for (const reasonCode of expectedCodes) {
    const snap = {
      webView: null,
      pendingRevocation: false,
      identity: { status: 'signed-out' },
      runtime: { status: 'disconnected', reason: 'signed-out' },
      busy: 'none',
      issue: { area: 'identity', message: 'revoked', reasonCode },
      revoked: true,
      view: null,
    };
    assert.equal(isRevokedSnapshot(snap), true);
    const next = reduceStateChange(connectedState, snap, 'web');
    assert.equal(next.revoked, true);
    assert.equal(next.reason, 'revoked');
    assert.equal(next.scope, null);
    assert.equal(next.retained, false);
    assert.equal(initialScopeState(snap, 'web').revoked, true);
  }

  // revoked: true ALSO takes precedence over runtime.reason === 'signed-out'
  const failedSignOutSnap = {
    webView: null,
    pendingRevocation: false,
    identity: { status: 'signed-out' },
    runtime: { status: 'disconnected', reason: 'signed-out' },
    busy: 'none',
    issue: null,
    revoked: true,
    view: null,
  };
  let state = reduceStateChange(connectedState, failedSignOutSnap, 'web');
  assert.equal(state.revoked, true);
  assert.equal(state.retained, false);

  // Subsequent non-explicit disconnected state-change keeps revocation locked
  state = reduceStateChange(
    state,
    {
      webView: null,
      pendingRevocation: false,
      identity: { status: 'signed-out' },
      runtime: { status: 'disconnected' },
      busy: 'none',
      issue: null,
      revoked: false,
      view: null,
    },
    'web',
  );
  assert.equal(state.revoked, true);

  // nimi:state-change-only explicit signed-out clears revocation lock when revoked=false and no revocation issue
  state = reduceStateChange(
    state,
    {
      webView: null,
      pendingRevocation: false,
      identity: { status: 'signed-out' },
      runtime: { status: 'disconnected', reason: 'signed-out' },
      busy: 'none',
      issue: null,
      revoked: false,
      view: null,
    },
    'web',
  );
  assert.equal(state.revoked, false);
  assert.equal(state.reason, 'signed-out');
  assert.equal(state.retained, false);

  // After manual-disconnect, nimi:state-change-only explicit signed-out transitions cleanly to signed-out
  let manualState = reduceScopeChange(
    connectedState,
    { scope: null, viewKey: null, retained: false, reason: 'manual-disconnect' },
    null,
    'web',
  );
  assert.equal(manualState.reason, 'manual-disconnect');
  assert.equal(manualState.retained, false);
  manualState = reduceStateChange(
    manualState,
    {
      webView: null,
      pendingRevocation: false,
      identity: { status: 'signed-out' },
      runtime: { status: 'disconnected', reason: 'signed-out' },
      busy: 'none',
      issue: null,
      revoked: false,
      view: null,
    },
    'web',
  );
  assert.equal(manualState.reason, 'signed-out');
  assert.equal(manualState.revoked, false);
  assert.equal(manualState.scope, null);
});

test('mobile carrier preserves session-changed background suspend and immediately retires on manual-disconnect, signed-out, unavailable, or snapshot.issue', () => {
  const scope1 = { client: {}, features: {}, signal: new AbortController().signal, viewKey: 'connection-m1' };
  const identity = { status: 'signed-in', user: null, viewKey: 'identity-m1', signal: new AbortController().signal };
  const connectedSnap = {
    webView: null,
    pendingRevocation: false,
    identity,
    runtime: { status: 'connected', scope: scope1 },
    busy: 'none',
    issue: null,
    revoked: false,
    view: { viewKey: scope1.viewKey, scope: scope1 },
  };

  let state = initialScopeState(connectedSnap, 'mobile');
  assert.equal(state.scope, scope1);
  assert.equal(state.viewKey, 'connection-m1');
  assert.equal(state.retained, false);

  // Background suspend: signed-in, disconnected without reason, no issue -> preserves retained=true
  const suspendSnap = {
    webView: null,
    pendingRevocation: false,
    identity,
    runtime: { status: 'disconnected' },
    busy: 'none',
    issue: null,
    revoked: false,
    view: null,
  };
  state = reduceScopeChange(
    state,
    { scope: null, viewKey: null, retained: false, reason: 'session-changed' },
    suspendSnap,
    'mobile',
  );
  assert.equal(state.retained, true);
  assert.equal(state.viewKey, 'connection-m1');
  assert.equal(state.scope, null);
  assert.equal(state.reason, 'session-changed');

  // Same-tick state-change keeps mobile suspend retained
  state = reduceStateChange(state, suspendSnap, 'mobile');
  assert.equal(state.retained, true);
  assert.equal(state.viewKey, 'connection-m1');

  // Resuming (connecting) stays retained until fresh scope connects
  const connectingSnap = {
    webView: null,
    pendingRevocation: false,
    identity,
    runtime: { status: 'connecting', stage: 'connecting' },
    busy: 'none',
    issue: null,
    revoked: false,
    view: null,
  };
  state = reduceStateChange(state, connectingSnap, 'mobile');
  assert.equal(state.retained, true);
  assert.equal(state.viewKey, 'connection-m1');

  // Terminal cases MUST immediately retire (retained=false, viewKey=null, scope=null)
  const terminalSnapshots = [
    {
      name: 'manual-disconnect',
      snap: { webView: null, pendingRevocation: false, identity, runtime: { status: 'disconnected', reason: 'manual-disconnect' }, busy: 'none', issue: null, revoked: false, view: null },
    },
    {
      name: 'signed-out',
      snap: { webView: null, pendingRevocation: false, identity: { status: 'signed-out' }, runtime: { status: 'disconnected', reason: 'signed-out' }, busy: 'none', issue: null, revoked: false, view: null },
    },
    {
      name: 'runtime unavailable',
      snap: { webView: null, pendingRevocation: false, identity, runtime: { status: 'unavailable' }, busy: 'none', issue: null, revoked: false, view: null },
    },
    {
      name: 'identity unavailable',
      snap: { webView: null, pendingRevocation: false, identity: { status: 'unavailable' }, runtime: { status: 'disconnected' }, busy: 'none', issue: null, revoked: false, view: null },
    },
    {
      name: 'snapshot.issue present',
      snap: { webView: null, pendingRevocation: false, identity, runtime: { status: 'disconnected' }, busy: 'none', issue: { area: 'runtime', message: 'offline', reasonCode: 'PRIMARY_RUNTIME_OFFLINE' }, revoked: false, view: null },
    },
  ];
  for (const { name, snap } of terminalSnapshots) {
    const retired = reduceStateChange(state, snap, 'mobile');
    assert.equal(retired.retained, false, `${name} must not retain`);
    assert.equal(retired.viewKey, null, `${name} must clear viewKey`);
    assert.equal(retired.scope, null, `${name} must clear scope`);
  }

  // Desktop MUST NOT retain session-changed
  const desktopRetired = reduceScopeChange(
    initialScopeState(connectedSnap, 'desktop'),
    { scope: null, viewKey: null, retained: false, reason: 'session-changed' },
    suspendSnap,
    'desktop',
  );
  assert.equal(desktopRetired.retained, false);
  assert.equal(desktopRetired.viewKey, null);
});

test('web guest public reference workspace enables exact citation navigation without sign-in and gates private search via requireNimiRuntime', async (t) => {
  const dom = new JSDOM('<div id="root"></div><nimi-shell></nimi-shell>', { url: 'https://localhost/' });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    Node: dom.window.Node,
    MutationObserver: dom.window.MutationObserver,
    ResizeObserver: class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const before = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  dom.window.matchMedia = globals.matchMedia;
  dom.window.ResizeObserver = globals.ResizeObserver;
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};

  const requireCalls = [];
  const shellEl = document.querySelector('nimi-shell');
  Object.defineProperties(shellEl, {
    ready: { value: true, configurable: true },
    scope: { value: null, configurable: true },
    session: { value: null, configurable: true },
    bootstrap: { value: { carrier: 'hosted-web', accessMode: 'guest-preview' }, configurable: true },
    snapshot: {
      value: {
        webView: null,
        pendingRevocation: false,
        identity: { status: 'signed-out' },
        runtime: { status: 'disconnected' },
        busy: 'none',
        issue: null,
        revoked: false,
        view: null,
      },
      configurable: true,
    },
    requireRuntime: {
      value: (opts) => {
        requireCalls.push(opts);
        return {
          ok: false,
          reason: 'signed-out',
          reasonCode: 'NIMI_CONNECTION_REQUIRED',
          prompted: !opts?.silent,
        };
      },
      configurable: true,
    },
  });

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, before);
  });

  const { MemoryRouter, Route, Routes } = await import('react-router-dom');
  const { NimiShellProvider } = await import('./shell-context.tsx');
  const { VaneClientProvider } = await import('./client-context.tsx');
  const { ChatProvider } = await import('../lib/hooks/useChat.tsx');
  const { default: ChatWindow } = await import('../components/ChatWindow.tsx');

  const guestClient = createGuestReferenceVane();
  const studyId = GUEST_REFERENCE_STUDIES[0].id;

  // 1. Landing on Home shows public reference studies and does NOT auto-open Nimi Center
  await act(async () => {
    root.render(
      h(
        NimiShellProvider,
        { carrier: 'web' },
        h(
          VaneClientProvider,
          { client: guestClient },
          h(
            MemoryRouter,
            { initialEntries: ['/'] },
            h(
              ChatProvider,
              null,
              h(
                Routes,
                null,
                h(Route, { path: '/', element: h(ChatWindow) }),
                h(Route, { path: '/c/:chatId', element: h(ChatWindow) }),
              ),
            ),
          ),
        ),
      ),
    );
  });
  assert.equal(requireCalls.length, 0);
  assert.ok(document.body.textContent.includes('Public reference studies'));
  assert.ok(document.body.textContent.includes('Juniper Reading Room'));

  // 2. Submitting a private search query calls requireNimiRuntime on demand and preserves the typed draft
  const textarea = document.querySelector('textarea');
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set.call(
      textarea,
      'Search my private quarterly report',
    );
    textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  await act(async () => {
    textarea.form.requestSubmit();
  });
  assert.equal(requireCalls.length, 1);
  assert.equal(requireCalls[0].slotId, 'main');
  assert.equal(textarea.value, 'Search my private quarterly report');

  // 3. Clicking the public reference study link navigates to /c/public-sample-juniper-handover,
  //    renders exact page citations [1] & [2], and opens exact source passage dialogs
  const studyLink = document.querySelector(`a[href="/c/${studyId}"]`);
  assert.ok(studyLink, 'public reference study link must be rendered on Home');
  await act(async () => {
    studyLink.click();
  });
  await act(async () => new Promise((resolve) => setImmediate(resolve)));

  const citationPage2 = document.querySelector('a[href="file_id://public-doc-juniper#page=2"]');
  assert.ok(citationPage2, 'citation pointing to page 2 must be rendered');
  await act(async () => {
    citationPage2.click();
  });
  assert.ok(document.body.textContent.includes('Page 2'));
  assert.ok(document.body.textContent.includes('copper kite'));

  // 4. Switching from Guest sample route to a connected private client redirects cleanly without querying PC for the guest ID
  const queriedIds = [];
  const connectedClient = {
    kind: 'web',
    workspaceKey: 'pc-workspace-1',
    scopeKey: 'view-pc-1',
    chats: {
      list: async () => [],
      get: async (id) => {
        queriedIds.push(id);
        return null;
      },
    },
    aiConfig: { get: async () => ({ effectiveSelections: [] }) },
  };
  await act(async () => {
    root.render(
      h(
        NimiShellProvider,
        { carrier: 'web' },
        h(
          VaneClientProvider,
          { client: connectedClient },
          h(
            MemoryRouter,
            { key: 'connected', initialEntries: [`/c/${studyId}`] },
            h(
              ChatProvider,
              null,
              h(
                Routes,
                null,
                h(Route, { path: '/', element: h(ChatWindow) }),
                h(Route, { path: '/c/:chatId', element: h(ChatWindow) }),
              ),
            ),
          ),
        ),
      ),
    );
  });
  assert.deepEqual(queriedIds, []);
  assert.ok(document.body.textContent.includes('Research begins here.'));
});

test('NimiShellProvider clears revocation latch and private settings on state-change-only explicit signed-out', async (t) => {
  const dom = new JSDOM('<div id="root"></div><nimi-shell></nimi-shell>', { url: 'https://localhost/' });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    Node: dom.window.Node,
    CustomEvent: dom.window.CustomEvent,
    MutationObserver: dom.window.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const before = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);

  const scope = { client: {}, features: {}, signal: new AbortController().signal, viewKey: 'connection-1' };
  let currentSnapshot = {
    webView: null,
    pendingRevocation: false,
    identity: { status: 'signed-in', user: null, viewKey: 'identity-1', signal: new AbortController().signal },
    runtime: { status: 'connected', scope },
    busy: 'none',
    issue: null,
    revoked: false,
    view: { viewKey: 'web-a-1', scope },
  };
  const shellEl = document.querySelector('nimi-shell');
  Object.defineProperties(shellEl, {
    ready: { value: true, configurable: true },
    session: { value: null, configurable: true },
    bootstrap: { value: { carrier: 'hosted-web', accessMode: 'guest-preview' }, configurable: true },
    snapshot: { get: () => currentSnapshot, configurable: true },
  });

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, before);
  });

  let ctx;
  function Probe() {
    ctx = useNimiShell();
    return null;
  }
  await act(async () => {
    root.render(h(NimiShellProvider, { carrier: 'web' }, h(Probe)));
  });
  setClientSettings({ ...defaultSettings, systemInstructions: 'private-prompt' });
  assert.equal(ctx.viewKey, 'web-a-1');
  assert.equal(ctx.revoked, false);

  // Revoke via nimi:revoked + state-change
  currentSnapshot = {
    webView: null,
    pendingRevocation: false,
    identity: { status: 'signed-out' },
    runtime: { status: 'disconnected' },
    busy: 'none',
    issue: { area: 'identity', message: 'paused', reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED' },
    revoked: true,
    view: null,
  };
  await act(async () => {
    shellEl.dispatchEvent(new dom.window.CustomEvent('nimi:revoked', { detail: { reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED' } }));
    shellEl.dispatchEvent(new dom.window.CustomEvent('nimi:state-change', { detail: { snapshot: currentSnapshot } }));
  });
  assert.equal(ctx.revoked, true);
  assert.equal(ctx.viewKey, null);
  assert.equal(getSystemInstructions(), '');

  // Explicit signed-out delivered ONLY via nimi:state-change (no nimi:scope-change) clears revocation lock
  currentSnapshot = {
    webView: null,
    pendingRevocation: false,
    identity: { status: 'signed-out' },
    runtime: { status: 'disconnected', reason: 'signed-out' },
    busy: 'none',
    issue: null,
    revoked: false,
    view: null,
  };
  await act(async () => {
    shellEl.dispatchEvent(new dom.window.CustomEvent('nimi:state-change', { detail: { snapshot: currentSnapshot } }));
  });
  assert.equal(ctx.revoked, false);
  assert.equal(ctx.reason, 'signed-out');
  assert.equal(ctx.retained, false);
});

test('switching library aborts in-flight chats.get and chats.list so old tasks never backfill', async (t) => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://localhost/' });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const before = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, before);
  });

  const { MemoryRouter } = await import('react-router-dom');
  const { VaneClientProvider } = await import('./client-context.tsx');
  const { ChatProvider, useChat } = await import('../lib/hooks/useChat.tsx');
  const { default: LibraryPage } = await import('../app/library/page.tsx');

  const slowChatA = Promise.withResolvers();
  const slowListA = Promise.withResolvers();
  let chatASignal;
  let listASignal;

  const clientA = {
    kind: 'web',
    workspaceKey: 'library-a',
    scopeKey: 'view-a',
    chats: {
      list: (signal) => {
        listASignal = signal;
        return slowListA.promise;
      },
      get: (_id, signal) => {
        chatASignal = signal;
        return slowChatA.promise;
      },
    },
  };
  const clientB = {
    kind: 'web',
    workspaceKey: 'library-b',
    scopeKey: 'view-b',
    chats: {
      list: async () => [
        {
          id: 'chat-b',
          title: 'Library B Study',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          sources: [],
          files: [],
          messages: [],
        },
      ],
      get: async () => ({
        chat: { files: [], sources: [] },
        messages: [
          {
            chatId: 'shared',
            messageId: 'm-b',
            backendId: 'r-b',
            query: 'Question in B',
            createdAt: new Date().toISOString(),
            status: 'completed',
            responseBlocks: [{ id: 't-b', type: 'text', data: 'Answer from B' }],
          },
        ],
      }),
    },
  };

  let chatState;
  function Probe() {
    chatState = useChat();
    return h(LibraryPage);
  }
  const render = (client) =>
    act(async () =>
      root.render(
        h(
          MemoryRouter,
          { initialEntries: ['/c/shared'] },
          h(VaneClientProvider, { client }, h(ChatProvider, null, h(Probe))),
        ),
      ),
    );

  // Start loading Library A (in-flight promises pending)
  await render(clientA);
  assert.equal(chatASignal.aborted, false);
  assert.equal(listASignal.aborted, false);

  // Switch to Library B while Library A is still in-flight
  await render(clientB);
  assert.equal(chatASignal.aborted, true);
  assert.equal(listASignal.aborted, true);

  // Now resolve stale Library A promises — they MUST NOT backfill Library B!
  slowChatA.resolve({
    chat: { files: [{ fileId: 'a-doc', fileName: 'secret-a.pdf', fileExtension: 'pdf' }], sources: ['web'] },
    messages: [
      {
        chatId: 'shared',
        messageId: 'm-a',
        backendId: 'r-a',
        query: 'Stale Question A',
        createdAt: new Date().toISOString(),
        status: 'completed',
        responseBlocks: [{ id: 't-a', type: 'text', data: 'Leaked Answer A' }],
      },
    ],
  });
  slowListA.resolve([
    {
      id: 'chat-a',
      title: 'Leaked Library A Study',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sources: [],
      files: [],
      messages: [],
    },
  ]);
  await act(async () => new Promise((resolve) => setImmediate(resolve)));

  assert.equal(chatState.messages.length, 1);
  assert.equal(chatState.messages[0].query, 'Question in B');
  assert.deepEqual(chatState.files, []);
  assert.ok(document.body.textContent.includes('Library B Study'));
  assert.ok(!document.body.textContent.includes('Leaked Library A Study'));
});
