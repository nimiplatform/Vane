import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createElement as h, act } from 'react';
import {
  DocumentSelectionProvider,
  useDocumentSelection,
} from './document-selection.tsx';

async function harness(t) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://localhost/' });
  const original = {
    window: globalThis.window,
    document: globalThis.document,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT,
  };
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import('react-dom/client');
  const container = dom.window.document.getElementById('root'),
    root = createRoot(container);
  const identity = new AbortController();
  function View({ scope }) {
    const picker = useDocumentSelection();
    return h(
      'section',
      null,
      h(
        'button',
        {
          onClick: () =>
            picker.choose({
              route: '/',
              scope,
              workspace: 'same-pc',
              attached: [],
              sources: [],
              mode: 'speed',
            }),
        },
        'Select',
      ),
      h('output', null, picker.selected.map((file) => file.name).join(',')),
    );
  }
  async function render(scope, key = 'identity-a') {
    await act(async () =>
      root.render(
        h(
          DocumentSelectionProvider,
          { key, signal: identity.signal },
          scope ? h(View, { key: scope, scope }) : null,
        ),
      ),
    );
  }
  async function choose() {
    await act(async () => container.querySelector('button').click());
  }
  async function select(input, name) {
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new dom.window.File(['sample'], name, { type: 'text/plain' })],
    });
    await act(async () =>
      input.dispatchEvent(new dom.window.Event('change', { bubbles: true })),
    );
  }
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, original);
  });
  return { container, identity, render, choose, select };
}

test('a real file input remains mounted while only the Runtime view retires', async (t) => {
  const h = await harness(t);
  await h.render('scope-a');
  const input = h.container.querySelector('input');
  input.click = () => {};
  await h.choose();
  await h.render(null);
  assert.equal(input.isConnected, true);
  assert.equal(h.container.querySelector('input'), input);
  await h.select(input, 'android-note.txt');
  await h.render('scope-b');
  assert.equal(
    h.container.querySelector('output').textContent,
    'android-note.txt',
  );
  assert.equal(h.container.querySelector('input'), input);
});

test('identity invalidation clears a selected file and rejects a late picker callback', async (t) => {
  const h = await harness(t);
  await h.render('scope-a');
  const input = h.container.querySelector('input');
  input.click = () => {};
  await h.choose();
  await h.select(input, 'private-draft.txt');
  assert.equal(
    h.container.querySelector('output').textContent,
    'private-draft.txt',
  );
  await act(async () => h.identity.abort());
  assert.equal(h.container.querySelector('output').textContent, '');
  await h.select(input, 'late-draft.txt');
  assert.equal(h.container.querySelector('output').textContent, '');
  await h.render('scope-new', 'identity-new');
  assert.notEqual(h.container.querySelector('input'), input);
  assert.equal(h.container.querySelector('output').textContent, '');
});

test('follow-up Enter and submit both keep an offline draft and preserve files and sources on reconnect', async (t) => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://localhost/' });
  const globals = { window: dom.window, document: dom.window.document,
    HTMLElement: dom.window.HTMLElement, Element: dom.window.Element,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), IS_REACT_ACT_ENVIRONMENT: true };
  const before = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, before);
  });

  const { MemoryRouter } = await import('react-router-dom');
  const { VaneRemoteScope, VaneClientProvider } = await import('./client-context.tsx');
  const { ChatProvider, useChat } = await import('../lib/hooks/useChat.tsx');
  const { default: MessageInput } = await import('../components/MessageInput.tsx');
  const sent = [];
  const client = {
    chats: { get: async () => ({ chat: { files: [], sources: ['web'] }, messages: [] }) },
    research: { start: async input => { sent.push(input); throw new Error('Not confirmed'); } },
  };
  let chat;
  function Composer() {
    chat = useChat();
    return h(MessageInput);
  }
  const render = (vane, scope) => act(async () => root.render(
    h(MemoryRouter, { initialEntries: ['/c/test'] },
      h(VaneRemoteScope.Provider, { value: scope },
        h(VaneClientProvider, { client: vane }, h(ChatProvider, null, h(Composer)))))));
  await render(client, {});
  await act(async () => {
    chat.setFiles([{ fileId: 'new', fileName: 'local.txt', fileExtension: 'txt' }]);
    chat.setFileIds(['new']);
    chat.setSources(['academic']);
  });
  await render(client, null);
  const input = document.querySelector('textarea');
  const enter = (init = {}) => act(async () => input.dispatchEvent(
    new window.KeyboardEvent('keydown', { bubbles: true, key: 'Enter', cancelable: true, ...init })));
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(input, 'follow-up');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await enter();
  await act(async () => input.form.requestSubmit());
  assert.equal(input.value, 'follow-up');
  assert.equal(sent.length, 0);
  await render({ ...client }, {});
  assert.equal(input.value, 'follow-up');
  assert.deepEqual(chat.fileIds, ['new']);
  assert.deepEqual(chat.sources, ['academic']);
  await enter({ isComposing: true });
  await enter({ shiftKey: true });
  assert.equal(sent.length, 0);
  await enter();
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].fileIds, ['new']);
  assert.equal(sent[0].query, 'follow-up');
  await render({ ...client }, {});
  assert.equal(sent.length, 1);
  assert.equal(chat.messages.at(-1).query, 'follow-up');
  assert.equal(chat.messages.at(-1).status, 'error');
  await act(async () => chat.rewrite(chat.messages.at(-1).messageId));
  assert.equal(sent[1].rewrite, false);
});
