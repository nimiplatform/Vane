import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import Sources from './MessageInputActions/Sources';
import Optimization from './MessageInputActions/Optimization';
import Attach from './MessageInputActions/Attach';
import { useChat } from '@/lib/hooks/useChat';
import { useRemoteScope, useVane } from '@/nimi/client-context';
import { useNimiShell } from '@/nimi/shell-context';
import { useDocumentComposerDraft } from '@/nimi/document-selection';

const EmptyChatMessageInput = () => {
  const { sendMessage, uploadingFiles, loading } = useChat();

  const disconnected = useRemoteScope() === null;
  const [message, setMessage] = useDocumentComposerDraft('question');

  const vane = useVane();
  const { shell, slotVersion } = useNimiShell();
  const [incompatible, setIncompatible] = useState(false);

  useEffect(() => {
    setIncompatible(false);
    if (disconnected || vane.kind === 'guest') return;
    const controller = new AbortController();
    void vane.aiConfig.get(controller.signal).then(({ effectiveSelections }) => {
      const profile = effectiveSelections.find(row => row.capabilityContract === 'text.generate')?.capabilityProfile?.detail;
      if (!controller.signal.aborted) {
        setIncompatible(profile?.oneofKind === 'text' && profile.text.structuredOutput?.strictJsonSchemaSync === false);
      }
    }).catch(() => {
      // A failed preview leaves the authoritative check to the research request.
    });
    return () => { controller.abort(); };
  }, [vane, slotVersion, disconnected]);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;

      const isInputFocused =
        activeElement?.tagName === 'INPUT' ||
        activeElement?.tagName === 'TEXTAREA' ||
        activeElement?.hasAttribute('contenteditable');

      if (e.key === '/' && !isInputFocused) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (disconnected || loading || uploadingFiles || !message.trim()) return;
        const draft = message;
        void sendMessage(draft).then((started) => {
          if (started) setMessage('');
        });
      }}
      className="w-full"
    >
      <div className="flex flex-col bg-light-secondary dark:bg-dark-secondary px-3 pt-5 pb-3 rounded-2xl w-full border border-light-200 dark:border-dark-200 shadow-sm shadow-light-200/10 dark:shadow-black/20 transition-all duration-200 focus-within:border-light-300 dark:focus-within:border-dark-300">
        <TextareaAutosize
          ref={inputRef}
          onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }}
        value={message}
          onChange={(e) => setMessage(e.target.value)}
          minRows={2}
          className="px-2 bg-transparent placeholder:text-[15px] placeholder:text-black/50 dark:placeholder:text-white/50 text-sm text-black dark:text-white resize-none focus:outline-none w-full max-h-24 lg:max-h-36 xl:max-h-48"
          placeholder="What would you like to research?"
        />
        <div className="flex flex-row items-center justify-between mt-4">
          <Optimization />
          <div className="flex flex-row items-center space-x-2">
            <div className="flex flex-row items-center space-x-1">
              <Sources />
              <Attach />
            </div>
            <button
              aria-label="Start research"
              disabled={disconnected || message.trim().length === 0 || loading || uploadingFiles}
              className="bg-sky-500 text-white disabled:text-black/50 dark:disabled:text-white/50 disabled:bg-[#e0e0dc] dark:disabled:bg-[#ececec21] hover:bg-opacity-85 transition duration-100 rounded-full p-2"
            >
              <ArrowRight className="bg-background" size={17} />
            </button>
          </div>
        </div>
      </div>
      {incompatible && (
        <p role="status" className="mt-2 text-sm text-amber-700 dark:text-amber-300">
          The selected model cannot create a structured research plan.{' '}
          <button type="button" className="underline" onClick={() => shell?.openCenter({ section: 'models', slotId: 'main' })}>
            Choose a model with strict JSON Schema support
          </button>
        </p>
      )}
    </form>
  );
};

export default EmptyChatMessageInput;
