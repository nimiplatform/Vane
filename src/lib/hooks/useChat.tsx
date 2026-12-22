import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { applyPatch } from 'rfc6902';
import { requireNimiRuntime } from '@nimiplatform/app-shell';
import { hasSearchService } from '@/lib/config/clientRegistry';
import { useRemoteScope, useVane } from '@/nimi/client-context';
import { isGuestSampleChatId } from '@/nimi/guest-reference';
import type {
  ResearchMessage as Message,
  ResearchUpdate,
  VaneFile as File,
} from '@/nimi/contracts';
import type { Widget } from '@/components/ChatWindow';
import type { SearchSources } from '@/lib/agents/search/types';

export type { VaneFile as File } from '@/nimi/contracts';
export type Section = {
  message: Message;
  widgets: Widget[];
  parsedTextBlocks: string[];
  speechMessage: string;
  thinkingEnded: boolean;
  suggestions?: string[];
};
type ChatContext = {
  messages: Message[];
  sections: Section[];
  chatHistory: [string, string][];
  files: File[];
  fileIds: string[];
  sources: string[];
  chatId: string;
  optimizationMode: string;
  isMessagesLoaded: boolean;
  loading: boolean;
  uploadingFiles: boolean;
  notFound: boolean;
  messageAppeared: boolean;
  isReady: boolean;
  hasError: boolean;
  researchEnded: boolean;
  errorMessage: string;
  setResearchEnded: (value: boolean) => void;
  setOptimizationMode: (value: string) => void;
  setSources: (value: string[]) => void;
  setFiles: (value: File[]) => void;
  setFileIds: (value: string[]) => void;
  setUploadingFiles: (value: boolean) => void;
  sendMessage: (
    message: string,
    messageId?: string,
    rewrite?: boolean,
  ) => Promise<boolean>;
  rewrite: (id: string) => void;
  cancel: () => Promise<void>;
};
const chatContext = createContext<ChatContext | null>(null);
const toHistory = (messages: Message[]): [string, string][] =>
  messages.flatMap((message): [string, string][] => {
    const text = message.responseBlocks
      .filter((block) => block.type === 'text')
      .map((block) => block.data)
      .join('\n');
    return [
      ['human', message.query],
      ...(text ? [['assistant', text] as [string, string]] : []),
    ];
  });

export function ChatProvider({ children }: { children: ReactNode }) {
  const vane = useVane();
  const disconnected = useRemoteScope() === null;
  const location = useLocation();
  const navigate = useNavigate();
  const [chatId, setChatId] = useState<string>(() => crypto.randomUUID());
  const chatIdRef = useRef(chatId);
  const [messages, setMessages] = useState<Message[]>([]);
  const messagesRef = useRef(messages);
  const [files, setFiles] = useState<File[]>([]);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [sources, setSources] = useState<string[]>(() => hasSearchService() ? ['web'] : []);
  const [optimizationMode, setOptimizationMode] = useState('speed');
  const [loading, setLoading] = useState(false);
  const [isMessagesLoaded, setIsMessagesLoaded] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [researchEnded, setResearchEnded] = useState(false);
  const [messageAppeared, setMessageAppeared] = useState(false);
  const loadedClient = useRef(vane);
  const observer = useRef<(() => void) | null>(null);
  const viewController = useRef<AbortController | null>(null);
  const view = useRef(0);
  const starting = useRef(false);
  const unconfirmed = useRef<string | null>(null);
  const submittedQuery = useRef('');
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const sections = useMemo<Section[]>(() => {
    return messages.map((msg) => {
      const textBlocks: string[] = [];
      let speechMessage = '';
      let thinkingEnded = false;
      let suggestions: string[] = [];

      const widgetBlocks = msg.responseBlocks
        .filter((b) => b.type === 'widget')
        .map((b) => b.data) as Widget[];

      msg.responseBlocks.forEach((block) => {
        if (block.type === 'text') {
          let processedText = block.data;
          const regex = /\[(\d+)\]/g;

          if (processedText.includes('<think>')) {
            const openThinkTag = processedText.match(/<think>/g)?.length || 0;
            const closeThinkTag =
              processedText.match(/<\/think>/g)?.length || 0;

            if (openThinkTag && !closeThinkTag) {
              processedText += '</think> <a> </a>';
            }
          }

          if (block.data.includes('</think>')) {
            thinkingEnded = true;
          }

          speechMessage += block.data.replace(regex, '');

          textBlocks.push(processedText);
        } else if (block.type === 'suggestion') {
          suggestions = block.data;
        }
      });

      return {
        message: msg,
        parsedTextBlocks: textBlocks,
        speechMessage,
        thinkingEnded,
        suggestions,
        widgets: widgetBlocks,
      };
    });
  }, [messages]);

  const update =
    (messageId: string, generation: number, requestSuggestions = false) => (data: ResearchUpdate) => {
      if (generation !== view.current) return;
      if (data.type === 'researchComplete') {
        setResearchEnded(true);
        if (data.reason === 'budget')
          toast.info(
            'Research reached the selected mode’s limit. The answer uses the sources gathered so far.',
          );
        return;
      }
      if (data.type === 'block' || data.type === 'updateBlock') {
        setMessageAppeared(true);
        setMessages((previous) =>
          previous.map((message) => {
            if (message.messageId !== messageId) return message;
            const blocks = structuredClone(message.responseBlocks);
            if (data.type === 'block') {
              const index = blocks.findIndex(
                (block) => block.id === data.block.id,
              );
              if (index === -1) blocks.push(data.block);
              else blocks[index] = data.block;
            } else {
              const block = blocks.find((entry) => entry.id === data.blockId);
              if (
                !block ||
                applyPatch(block, data.patch as any[]).some(Boolean)
              ) {
                throw new Error(
                  'Research progress could not be applied. Reopen the chat to reconnect.',
                );
              }
            }
            return { ...message, responseBlocks: blocks };
          }),
        );
        return;
      }
      setLoading(false);
      starting.current = false;
      setMessages((previous) =>
        previous.map((message) =>
          message.messageId === messageId
            ? {
                ...message,
                status: data.type === 'messageEnd' ? 'completed' : data.status,
                ...(data.type === 'error' ? { errorMessage: data.data, issue: data.issue } : {}),
              }
            : message,
        ),
      );
      if (data.type === 'messageEnd') {
        const signal = viewController.current?.signal;
        void vane.chats
          .get(chatIdRef.current, signal)
          .then((saved) => {
            if (generation !== view.current || signal?.aborted || !saved) return;
            setMessages(saved.messages);
            if (!requestSuggestions) return;
            void vane
              .suggestions(toHistory(saved.messages), signal)
              .then((suggestions) => {
                if (generation !== view.current || signal?.aborted) return;
                setMessages((previous) =>
                  previous.map((message) =>
                    message.messageId === messageId
                      ? {
                          ...message,
                          responseBlocks: [
                            ...message.responseBlocks,
                            {
                              id: crypto.randomUUID(),
                              type: 'suggestion',
                              data: suggestions,
                            },
                          ],
                        }
                      : message,
                  ),
                );
              })
              .catch((error) => {
                if (generation === view.current && !signal?.aborted)
                  toast.error(
                    `Related questions unavailable: ${error.message}`,
                  );
              });
          })
          .catch((error) => {
            if (generation === view.current && !signal?.aborted) toast.error(error.message);
          });
      }
    };

  useEffect(() => {
    const routeId = /^\/c\/([A-Za-z0-9-]+)$/.exec(location.pathname)?.[1];
    const previousClient = loadedClient.current;
    const clientChanged = vane !== previousClient;
    const sameWorkspace = vane.workspaceKey === previousClient.workspaceKey;
    loadedClient.current = vane;
    if (clientChanged && sameWorkspace && !routeId) return;
    const sameChat = sameWorkspace && routeId === chatIdRef.current && isMessagesLoaded;
    if (sameChat && !clientChanged) return;
    const generation = ++view.current;
    viewController.current?.abort();
    const controller = new AbortController();
    viewController.current = controller;
    observer.current?.();
    observer.current = null;
    if (!sameChat) {
      unconfirmed.current = null;
      setMessages([]);
      setFiles([]);
      setFileIds([]);
    }
    setLoading(sameChat);
    starting.current = false;
    setNotFound(false);
    setErrorMessage('');
    setResearchEnded(false);
    setMessageAppeared(false);
    if (!routeId) {
      const nextId = crypto.randomUUID();
      chatIdRef.current = nextId;
      setChatId(nextId);
      setIsMessagesLoaded(true);
      return;
    }
    if (
      (vane.kind === 'guest' && !isGuestSampleChatId(routeId)) ||
      (vane.kind !== 'guest' && isGuestSampleChatId(routeId))
    ) {
      const nextId = crypto.randomUUID();
      chatIdRef.current = nextId;
      setChatId(nextId);
      setIsMessagesLoaded(true);
      navigate('/', { replace: true });
      return;
    }
    chatIdRef.current = routeId;
    setChatId(routeId);
    if (!sameChat) setIsMessagesLoaded(false);
    void vane.chats
      .get(routeId, controller.signal)
      .then(async (saved) => {
        if (generation !== view.current || controller.signal.aborted) return;
        const draft = sameChat && unconfirmed.current
          ? messagesRef.current.find((message) => message.backendId === unconfirmed.current)
          : undefined;
        if (!saved && !draft) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        const history = saved?.messages ?? [];
        if (draft && !history.some((message) => message.backendId === draft.backendId)) {
          const failed: Message = {
            ...draft,
            status: 'error',
            errorMessage: draft.errorMessage || 'Submission was not confirmed. Your question is still here.',
          };
          setMessages([...history.filter((message) => message.messageId !== draft.messageId), failed]);
        } else {
          unconfirmed.current = null;
          setMessages(history);
        }
        if (saved && !sameChat) {
          setFiles(saved.chat.files);
          setFileIds(saved.chat.files.map((file) => file.fileId));
          setSources(saved.chat.sources);
        }
        const pending = history.find(
          (message) => message.status === 'answering',
        );
        setLoading(Boolean(pending));
        if (pending) {
          const stop = await vane.research.subscribe(
            pending.backendId,
            update(pending.messageId, generation),
          );
          if (generation !== view.current || controller.signal.aborted) stop();
          else observer.current = stop;
        }
      })
      .catch((error) => {
        if (generation === view.current && !controller.signal.aborted) {
          if (sameChat) toast.error(error.message);
          else setErrorMessage(error.message);
          setLoading(false);
        }
      })
      .finally(() => {
        if (generation === view.current && !controller.signal.aborted) setIsMessagesLoaded(true);
      });
  }, [location.pathname, vane]);
  useEffect(
    () => () => {
      view.current++;
      viewController.current?.abort();
      observer.current?.();
    },
    [],
  );

  const sendMessage = async (
    query: string,
    messageId: string = crypto.randomUUID(),
    rewrite = false,
  ): Promise<boolean> => {
    if (disconnected || starting.current || loading || uploadingFiles || !query.trim()) {
      return false;
    }
    if (vane.kind === 'guest') {
      await requireNimiRuntime({
        feature: 'Private research',
        action: 'ai',
        slotId: 'main',
      });
      return false;
    }
    starting.current = true;
    const generation = view.current;
    const runId = crypto.randomUUID();
    const retryingUnsent = rewrite && messagesRef.current.some(
      (item) => item.messageId === messageId && item.backendId === unconfirmed.current,
    );
    unconfirmed.current = !rewrite || retryingUnsent ? runId : null;
    const id = chatIdRef.current;
    const message: Message = {
      chatId: id,
      messageId,
      backendId: runId,
      query,
      createdAt: new Date().toISOString(),
      status: 'answering',
      responseBlocks: [],
    };
    setMessages((previous) => {
      const index = rewrite
        ? previous.findIndex((item) => item.messageId === messageId)
        : -1;
      return [...(index < 0 ? previous : previous.slice(0, index)), message];
    });
    setLoading(true);
    setResearchEnded(false);
    setMessageAppeared(false);
    if (location.pathname !== `/c/${id}`)
      navigate(`/c/${id}`, { replace: true });
    observer.current?.();
    observer.current = null;
    try {
      const stop = await vane.research.start(
        {
          runId,
          chatId: id,
          messageId,
          query,
          rewrite: rewrite && !retryingUnsent,
          fileIds,
          sources: sources as SearchSources[],
          mode: optimizationMode as 'speed' | 'balanced' | 'quality',
        },
        update(messageId, generation, true),
      );
      if (generation !== view.current) stop();
      else {
        unconfirmed.current = null;
        observer.current = stop;
      }
      return true;
    } catch (error) {
      if (generation !== view.current) return false;
      const reason = error instanceof Error ? error.message : String(error);
      toast.error(reason);
      setLoading(false);
      setMessages((previous) =>
        previous.map((item) =>
          item.messageId === messageId
            ? { ...item, status: 'error', errorMessage: reason }
            : item,
        ),
      );
      return true;
    } finally {
      if (generation === view.current) starting.current = false;
    }
  };
  const rewrite = (id: string) => {
    if (vane.kind === 'guest') {
      void requireNimiRuntime({
        feature: 'Private research',
        action: 'ai',
        slotId: 'main',
      });
      return;
    }
    const message = messagesRef.current.find((item) => item.messageId === id);
    if (message) void sendMessage(message.query, id, true);
  };
  const cancel = async () => {
    const current = messagesRef.current.find(
      (message) => message.status === 'answering',
    );
    if (!current) return;
    const result = await vane.research.cancel(current.backendId);
    if (!result.accepted && result.state === 'finishing')
      toast.info('The result is being saved.');
  };
  useEffect(() => {
    const query = new URLSearchParams(location.search).get('q');
    if (
      !isMessagesLoaded ||
      !query ||
      submittedQuery.current === location.search
    )
      return;
    submittedQuery.current = location.search;
    void sendMessage(query);
  }, [location.search, isMessagesLoaded]);

  return (
    <chatContext.Provider
      value={{
        messages,
        sections,
        chatHistory: toHistory(messages),
        files,
        fileIds,
        sources,
        chatId,
        optimizationMode,
        loading,
        uploadingFiles,
        isMessagesLoaded,
        notFound,
        messageAppeared,
        researchEnded,
        hasError: Boolean(errorMessage),
        errorMessage,
        isReady: isMessagesLoaded,
        setFiles,
        setFileIds,
        setUploadingFiles,
        setSources,
        setOptimizationMode,
        setResearchEnded,
        sendMessage,
        rewrite,
        cancel,
      }}
    >
      {children}
    </chatContext.Provider>
  );
}
export function useChat() {
  const value = useContext(chatContext);
  if (!value) throw new Error('ChatProvider is required.');
  return value;
}
