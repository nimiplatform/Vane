import type { VaneClient } from './client-context';
import {
  defaultSettings,
  type ChatRecord,
  type ResearchMessage,
  type VaneFile,
} from './contracts';
import type { Chunk } from '@/lib/types';

export const GUEST_SAMPLE_PREFIX = 'public-sample-';

export function isGuestSampleChatId(chatId: string | undefined): boolean {
  return typeof chatId === 'string' && chatId.startsWith(GUEST_SAMPLE_PREFIX);
}

export interface GuestReferenceStudy {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly createdAt: string;
  readonly files: readonly VaneFile[];
  readonly sources: readonly ('web' | 'discussions' | 'academic')[];
  readonly message: ResearchMessage;
}

const SAMPLE_TIMESTAMP = '2026-04-01T12:00:00.000Z';

function makeStudy(input: {
  id: string;
  title: string;
  summary: string;
  query: string;
  files: VaneFile[];
  sources: ('web' | 'discussions' | 'academic')[];
  chunks: Chunk[];
  answer: string;
  suggestions: string[];
}): GuestReferenceStudy {
  return {
    id: input.id,
    title: input.title,
    summary: input.summary,
    createdAt: SAMPLE_TIMESTAMP,
    files: input.files,
    sources: input.sources,
    message: {
      chatId: input.id,
      messageId: `${input.id}-m1`,
      backendId: `${input.id}-r1`,
      query: input.query,
      createdAt: SAMPLE_TIMESTAMP,
      status: 'completed',
      responseBlocks: [
        {
          id: `${input.id}-sources`,
          type: 'source',
          data: input.chunks,
        },
        {
          id: `${input.id}-text`,
          type: 'text',
          data: input.answer,
        },
        {
          id: `${input.id}-suggestions`,
          type: 'suggestion',
          data: input.suggestions,
        },
      ],
    },
  };
}

export const GUEST_REFERENCE_STUDIES: readonly GuestReferenceStudy[] = Object.freeze([
  makeStudy({
    id: 'public-sample-juniper-handover',
    title: 'Juniper Reading Room — Opening Signal & Schedule',
    summary: 'Multi-page fictional handover note with exact page citations (pp. 1, 2, 4).',
    query: 'What signal announces when the Juniper reading room opens, and when does it close?',
    files: [
      {
        fileId: 'public-doc-juniper',
        fileName: 'juniper-field-note.pdf',
        fileExtension: 'pdf',
      },
    ],
    sources: [],
    chunks: [
      {
        content:
          'Juniper Station Reading Room opens at 16:15 every Tuesday and Thursday. Visitors check in at the east annex desk before borrowing boxed field ledgers.',
        metadata: {
          fileId: 'public-doc-juniper',
          fileName: 'juniper-field-note.pdf',
          title: 'juniper-field-note.pdf (p. 1)',
          url: 'file_id://public-doc-juniper#page=1',
          pageNumber: 1,
        },
      },
      {
        content:
          'Opening signal: hoist the copper kite above the eastern gate five minutes before 16:15. During heavy rain, hang the amber glass lantern under the eaves instead.',
        metadata: {
          fileId: 'public-doc-juniper',
          fileName: 'juniper-field-note.pdf',
          title: 'juniper-field-note.pdf (p. 2)',
          url: 'file_id://public-doc-juniper#page=2',
          pageNumber: 2,
        },
      },
      {
        content:
          'Closing procedure: collect all reading-room ledgers by 20:15, record any fragile bindings in the handover log, and lock the eastern gate at 20:30.',
        metadata: {
          fileId: 'public-doc-juniper',
          fileName: 'juniper-field-note.pdf',
          title: 'juniper-field-note.pdf (p. 4)',
          url: 'file_id://public-doc-juniper#page=4',
          pageNumber: 4,
        },
      },
    ],
    answer:
      'According to the Juniper Station handover note, the reading room opens at **16:15 on Tuesdays and Thursdays**, with visitor check-in handled at the east annex desk [1].\n\n### Opening Signal\n\nStaff announce opening five minutes beforehand by hoisting a **copper kite** above the eastern gate; in heavy rain, an **amber glass lantern** under the eaves replaces the kite [2].\n\n### Closing Routine\n\nBorrowed ledgers are collected by **20:15**, fragile bindings are logged, and the eastern gate closes at **20:30** [3].',
    suggestions: [
      'What happens to the opening signal during heavy rain?',
      'Which desk handles visitor check-in for field ledgers?',
    ],
  }),
  makeStudy({
    id: 'public-sample-http-caching',
    title: 'HTTP Conditional Requests & ETag Validation (RFC 9110)',
    summary: 'Combines an indexed specification excerpt (p. 3) with canonical RFC 9110 and MDN links.',
    query: 'How do ETag validators and If-None-Match work for HTTP conditional GET requests?',
    files: [
      {
        fileId: 'public-doc-rfc9110',
        fileName: 'rfc9110-conditional-notes.pdf',
        fileExtension: 'pdf',
      },
    ],
    sources: ['web'],
    chunks: [
      {
        content:
          'Section 13.1.2 summary: For GET and HEAD requests, a server compares the client’s If-None-Match entity-tag list using the weak comparison function. When a match is found, the server responds with 304 (Not Modified) instead of re-sending the representation body.',
        metadata: {
          fileId: 'public-doc-rfc9110',
          fileName: 'rfc9110-conditional-notes.pdf',
          title: 'rfc9110-conditional-notes.pdf (p. 3)',
          url: 'file_id://public-doc-rfc9110#page=3',
          pageNumber: 3,
        },
      },
      {
        content:
          'RFC 9110 Section 13 defines HTTP conditional request header fields, validator strength (strong vs. weak ETags), and evaluation precedence where If-None-Match takes priority over If-Modified-Since.',
        metadata: {
          title: 'RFC 9110 — HTTP Semantics (Section 13: Conditional Requests)',
          url: 'https://www.rfc-editor.org/rfc/rfc9110.html#name-conditional-requests',
        },
      },
      {
        content:
          'MDN documentation on conditional requests explains how browsers send If-None-Match and If-Modified-Since headers to revalidate cached assets with 304 Not Modified responses.',
        metadata: {
          title: 'MDN Web Docs — HTTP Conditional Requests',
          url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Conditional_requests',
        },
      },
    ],
    answer:
      'For conditional `GET` and `HEAD` requests, clients send previously cached entity tags in the `If-None-Match` header; the origin server evaluates them with the **weak comparison function** and returns `304 Not Modified` without the body when the representation is unchanged [1].\n\n### Precedence & Validator Strength\n\nUnder RFC 9110 Section 13, `If-None-Match` takes precedence over `If-Modified-Since` whenever both headers appear on the same request, and strong vs. weak `ETag` validators govern whether byte-for-byte equivalence is required [2]. Browser caches use this revalidation loop to keep stored responses fresh while minimizing bandwidth [3].',
    suggestions: [
      'When should a server issue a strong ETag instead of a weak ETag?',
      'How does If-Match differ from If-None-Match on PUT updates?',
    ],
  }),
  makeStudy({
    id: 'public-sample-wcag-focus',
    title: 'Keyboard Focus & Accessible Citation Links (WCAG 2.2)',
    summary: 'Multi-page accessibility checklist (pp. 2, 5) linked with the W3C WCAG 2.2 recommendation.',
    query: 'What does WCAG 2.2 require for keyboard focus visibility and accessible names on numbered links?',
    files: [
      {
        fileId: 'public-doc-wcag',
        fileName: 'wcag22-review-notes.pdf',
        fileExtension: 'pdf',
      },
    ],
    sources: ['web'],
    chunks: [
      {
        content:
          'Focus Visible (2.4.7) and Focus Not Obscured (2.4.11): Every keyboard-operable UI control must expose a visible focus indicator, and sticky toolbars or floating controls must not completely hide the focused element.',
        metadata: {
          fileId: 'public-doc-wcag',
          fileName: 'wcag22-review-notes.pdf',
          title: 'wcag22-review-notes.pdf (p. 2)',
          url: 'file_id://public-doc-wcag#page=2',
          pageNumber: 2,
        },
      },
      {
        content:
          'Numbered footnote and citation anchors (such as [1], [2]) should expose an explicit accessible name via aria-label identifying both the citation number and its target document or page so screen-reader users can distinguish links out of context.',
        metadata: {
          fileId: 'public-doc-wcag',
          fileName: 'wcag22-review-notes.pdf',
          title: 'wcag22-review-notes.pdf (p. 5)',
          url: 'file_id://public-doc-wcag#page=5',
          pageNumber: 5,
        },
      },
      {
        content:
          'W3C Recommendation for Web Content Accessibility Guidelines (WCAG) 2.2 covering Perceivable, Operable, Understandable, and Robust web criteria.',
        metadata: {
          title: 'W3C — Web Content Accessibility Guidelines (WCAG) 2.2',
          url: 'https://www.w3.org/TR/WCAG22/',
        },
      },
    ],
    answer:
      'WCAG 2.2 requires keyboard-operable interfaces to keep the keyboard focus indicator clearly visible and ensure sticky headers or overlays do not completely obscure the currently focused component [1].\n\n### Naming Numbered Citations\n\nCompact numeric citation links like `[1]` or `[2]` should provide a descriptive `aria-label` naming both the source title and page number so assistive technology users can navigate references directly [2]. Full normative success criteria are published in the W3C WCAG 2.2 Recommendation [3].',
    suggestions: [
      'How should dialogs restore keyboard focus when closed?',
      'What is the difference between Focus Not Obscured (Minimum) and (Enhanced)?',
    ],
  }),
]);

function toChatRecord(study: GuestReferenceStudy): ChatRecord {
  const body = study.message.responseBlocks
    .filter((block) => block.type === 'text')
    .map((block) => block.data)
    .join('\n');
  return {
    id: study.id,
    title: study.title,
    createdAt: study.createdAt,
    updatedAt: study.createdAt,
    sources: [...study.sources],
    files: [...study.files],
    messages: [{ messageId: study.message.messageId, body }],
  };
}

const PRIVATE_CONNECTION_ERROR =
  'Connect your Nimi PC workspace to run private research, upload documents, or manage PC settings.';

export function createGuestReferenceVane(): VaneClient {
  return {
    kind: 'guest',
    scopeKey: 'guest',
    workspaceKey: 'guest-public-references',
    permittedOperations: [],
    ready: async () => 'guest',
    aiConfig: {
      get: async (signal?: AbortSignal) => {
        signal?.throwIfAborted();
        throw new Error(PRIVATE_CONNECTION_ERROR);
      },
    },
    settings: {
      get: async (signal?: AbortSignal) => {
        signal?.throwIfAborted();
        return {
          ...defaultSettings,
          showWeatherWidget: false,
          showNewsWidget: false,
        };
      },
      save: async () => {
        throw new Error(PRIVATE_CONNECTION_ERROR);
      },
      testSearch: async () => {
        throw new Error(PRIVATE_CONNECTION_ERROR);
      },
    },
    chats: {
      list: async (signal?: AbortSignal) => {
        signal?.throwIfAborted();
        return GUEST_REFERENCE_STUDIES.map(toChatRecord);
      },
      get: async (chatId: string, signal?: AbortSignal) => {
        signal?.throwIfAborted();
        const study = GUEST_REFERENCE_STUDIES.find((item) => item.id === chatId);
        if (!study) return null;
        return {
          chat: toChatRecord(study),
          messages: [structuredClone(study.message)],
        };
      },
      delete: async () => {
        throw new Error('Public reference studies are read-only.');
      },
    },
    upload: async () => {
      throw new Error(PRIVATE_CONNECTION_ERROR);
    },
    suggestions: async () => {
      throw new Error(PRIVATE_CONNECTION_ERROR);
    },
    images: async () => {
      throw new Error(PRIVATE_CONNECTION_ERROR);
    },
    videos: async () => {
      throw new Error(PRIVATE_CONNECTION_ERROR);
    },
    discover: async () => {
      throw new Error(PRIVATE_CONNECTION_ERROR);
    },
    weather: async () => {
      throw new Error(PRIVATE_CONNECTION_ERROR);
    },
    research: {
      start: async () => {
        throw new Error(PRIVATE_CONNECTION_ERROR);
      },
      subscribe: async () => {
        throw new Error(PRIVATE_CONNECTION_ERROR);
      },
      cancel: async () => ({ accepted: false, state: 'not-running' }),
    },
  };
}
