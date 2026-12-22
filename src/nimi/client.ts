import { uploadedFiles } from './model-issue';
import type { NimiAIConfigSnapshot } from '@nimiplatform/sdk/ai';
import { invokeBridge, listenShell } from '@nimiplatform/app-shell/runtime';
import type {
  ChatRecord,
  ResearchMessage,
  ResearchStart,
  ResearchUpdate,
  UploadResult,
  VaneSettings,
} from './contracts';

function withAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    void promise.catch(() => undefined);
    return Promise.reject(signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () =>
      reject(signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    void promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

// Never rebind this promise in the same document. Host invalidation reloads
// the document, so a late file-read or callback retains its old view context.
const context = invokeBridge('vane.initialize', {}).then((value) => {
  const id = (value as { contextId?: unknown }).contextId;
  if (typeof id !== 'string' || !id)
    throw new Error('Vane Host did not supply a view context.');
  return id;
});
async function call<T>(command: string, input: unknown, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  const contextId = await withAbort(context, signal);
  signal?.throwIfAborted();
  return withAbort(
    invokeBridge(`vane.${command}`, {
      contextId,
      input,
    }) as Promise<T>,
    signal,
  );
}
async function observe(
  runId: string,
  watchId: string,
  listener: (update: ResearchUpdate) => void,
) {
  const unlisten = await listenShell(
    `vane.research.${runId}.${watchId}`,
    ({ payload }) => listener(payload as ResearchUpdate),
  );
  return () => {
    unlisten();
    void call('research.unsubscribe', { runId, watchId }).catch(
      () => undefined,
    );
  };
}
export const vane = {
  ready: () => context,
  aiConfig: {
    get: (signal?: AbortSignal) => call<NimiAIConfigSnapshot>('settings.aiConfig.get', {}, signal),
  },
  settings: {
    get: (signal?: AbortSignal) => call<VaneSettings>('settings.get', {}, signal),
    save: (value: VaneSettings) => call<VaneSettings>('settings.save', value),
    testSearch: (url: string) =>
      call<{ resultCount: number }>('settings.testSearch', { url }),
  },
  chats: {
    list: (signal?: AbortSignal) => call<ChatRecord[]>('chats.list', {}, signal),
    get: (chatId: string, signal?: AbortSignal) =>
      call<{ chat: ChatRecord; messages: ResearchMessage[] } | null>(
        'chats.get',
        { chatId },
        signal,
      ),
    delete: (chatId: string) =>
      call<{ deleted: true }>('chats.delete', { chatId }),
  },
  async upload(files: readonly File[]) {
    await context;
    const inputs = await Promise.all(
      files.map(async (file) => ({
        fileName: file.name,
        mimeType: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      })),
    );
    return uploadedFiles(await call<UploadResult>('files.upload', { files: inputs }));
  },
  suggestions: (chatHistory: [string, string][], signal?: AbortSignal) =>
    call<string[]>('suggestions', { chatHistory }, signal),
  images: (query: string, chatHistory: [string, string][], signal?: AbortSignal) =>
    call<any[]>('images', { query, chatHistory }, signal),
  videos: (query: string, chatHistory: [string, string][], signal?: AbortSignal) =>
    call<any[]>('videos', { query, chatHistory }, signal),
  discover: (topic = 'tech', preview = false, signal?: AbortSignal) =>
    call<any[]>('discover', { topic, preview }, signal),
  weather: (
    input: {
      lat: number;
      lng: number;
      measureUnit: 'Metric' | 'Imperial';
    },
    signal?: AbortSignal,
  ) => call<any>('weather', input, signal),
  research: {
    async start(
      input: ResearchStart,
      listener: (update: ResearchUpdate) => void,
    ) {
      const watchId = crypto.randomUUID();
      const stop = await observe(input.runId, watchId, listener);
      try {
        await call('research.start', { ...input, watchId });
        return stop;
      } catch (error) {
        stop();
        throw error;
      }
    },
    async subscribe(runId: string, listener: (update: ResearchUpdate) => void) {
      const watchId = crypto.randomUUID();
      const stop = await observe(runId, watchId, listener);
      try {
        await call('research.subscribe', { runId, watchId });
        return stop;
      } catch (error) {
        stop();
        throw error;
      }
    },
    cancel: (runId: string) =>
      call<{ accepted: boolean; state: string }>('research.cancel', { runId }),
  },
};
