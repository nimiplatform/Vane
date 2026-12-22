'use client';

/* eslint-disable @next/next/no-img-element */
import React, { MutableRefObject, useState } from 'react';
import { modelAction } from '@/nimi/model-issue';
import { useNimiShell } from '@/nimi/shell-context';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { cn } from '@/lib/utils';
import {
  BookCopy,
  Disc3,
  Volume2,
  StopCircle,
  Layers3,
  Plus,
  CornerDownRight,
} from 'lucide-react';
import Markdown, { MarkdownToJSX, RuleType } from 'markdown-to-jsx/react';
import Copy from './MessageActions/Copy';
import Rewrite from './MessageActions/Rewrite';
import MessageSources from './MessageSources';
import { useVane } from '@/nimi/client-context';
import { hasSearchService } from '@/lib/config/clientRegistry';
import SearchImages from './SearchImages';
import SearchVideos from './SearchVideos';
import { useSpeech } from 'react-text-to-speech';
import ThinkBox from './ThinkBox';
import { useChat, Section } from '@/lib/hooks/useChat';
import {
  createCitationRenderRule,
  sourcePageNumber,
} from './MessageRenderer/citations';
import AssistantSteps from './AssistantSteps';
import { ResearchBlock, type Chunk } from '@/lib/types';
import Renderer from './Widgets/Renderer';
import CodeBlock from './MessageRenderer/CodeBlock';

const ThinkTagProcessor = ({
  children,
  thinkingEnded,
}: {
  children: React.ReactNode;
  thinkingEnded: boolean;
}) => {
  return (
    <ThinkBox content={children as string} thinkingEnded={thinkingEnded} />
  );
};

const MessageBox = ({
  section,
  sectionIndex,
  dividerRef,
  isLast,
}: {
  section: Section;
  sectionIndex: number;
  dividerRef?: MutableRefObject<HTMLDivElement | null>;
  isLast: boolean;
}) => {
  const {
    loading,
    uploadingFiles,
    sendMessage,
    rewrite,
    messages,
    researchEnded,
    chatHistory,
  } = useChat();

  const { kind, permittedOperations } = useVane();
  const isGuest = kind === 'guest';
  const { shell } = useNimiShell();
  const action = modelAction(section.message.issue);
  const imagesAvailable = !isGuest && hasSearchService() && (permittedOperations?.includes('images') ?? true);
  const videosAvailable = !isGuest && hasSearchService() && (permittedOperations?.includes('videos') ?? true);
  const parsedMessage = section.parsedTextBlocks.join('\n\n');
  const speechMessage = section.speechMessage || '';
  const thinkingEnded = section.thinkingEnded;

  const sourceBlocks = section.message.responseBlocks.filter(
    (block): block is typeof block & { type: 'source' } =>
      block.type === 'source',
  );

  const sources = sourceBlocks.flatMap((block) => block.data);
  const [fileSource, setFileSource] = useState<Chunk | null>(null);
  const openFile = (url: string, index?: number) =>
    setFileSource(
      (index !== undefined && sources[index]?.metadata.url === url
        ? sources[index]
        : undefined) ??
        sources.find((source) => source.metadata.url === url) ??
        null,
    );
  const fileSourcePage = fileSource ? sourcePageNumber(fileSource.metadata) : undefined;

  const hasContent = section.parsedTextBlocks.length > 0;

  const { speechStatus, start, stop } = useSpeech({ text: speechMessage });
  const supportsSpeech=typeof window!=='undefined'&&!!window.speechSynthesis;

  const renderCitation = createCitationRenderRule(sources, openFile);
  const markdownOverrides: MarkdownToJSX.Options = {
    renderRule(next, node, renderChildren, state) {
      if (node.type === RuleType.codeBlock) {
        return (
          <CodeBlock key={state.key} language={node.lang || ''}>
            {node.text}
          </CodeBlock>
        );
      }

      return renderCitation(next, node, renderChildren, state);
    },
    overrides: {
      think: {
        component: ThinkTagProcessor,
        props: {
          thinkingEnded: thinkingEnded,
        },
      },
    },
  };

  return (
    <div className="space-y-6">
      <Dialog
        open={fileSource !== null}
        onClose={() => setFileSource(null)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/40" aria-hidden="true" />
        <div className="fixed inset-0 overflow-y-auto p-4 flex items-center justify-center">
          <DialogPanel className="w-full max-w-2xl rounded-2xl border border-light-200 dark:border-dark-200 bg-light-primary dark:bg-dark-primary p-6 text-black dark:text-white shadow-xl">
            <DialogTitle className="text-lg font-semibold">
              {fileSource?.metadata.fileName || fileSource?.metadata.title}
            </DialogTitle>
            <p className="mt-2 text-sm text-black/60 dark:text-white/60">
              {fileSourcePage
                ? `Page ${fileSourcePage} — Passages retrieved from ${isGuest ? 'this public reference document' : 'your uploaded document'}.`
                : `Passages retrieved from ${isGuest ? 'this public reference document' : 'your uploaded document'}.`}
            </p>
            <div className="my-5 max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">
              {fileSource?.content}
            </div>
            <button
              onClick={() => setFileSource(null)}
              className="rounded-lg border border-light-200 dark:border-dark-200 px-4 py-2 text-sm"
            >
              Close
            </button>
          </DialogPanel>
        </div>
      </Dialog>
      <div className={'w-full pt-8 break-words'}>
        <h2 className="text-black dark:text-white font-medium text-3xl lg:w-9/12">
          {section.message.query}
        </h2>
      </div>

      <div className="flex flex-col space-y-9 lg:space-y-0 lg:flex-row lg:justify-between lg:space-x-9">
        <div
          ref={dividerRef}
          className="flex flex-col space-y-6 w-full lg:w-9/12"
        >
          {sources.length > 0 && (
            <div className="flex flex-col space-y-2">
              <div className="flex flex-row items-center space-x-2">
                <BookCopy className="text-black dark:text-white" size={20} />
                <h3 className="text-black dark:text-white font-medium text-xl">
                  Sources
                </h3>
              </div>
              <MessageSources
                sources={sources}
                onOpenFile={openFile}
                isGuest={isGuest}
              />
            </div>
          )}

          {section.message.responseBlocks
            .filter(
              (block): block is ResearchBlock =>
                block.type === 'research' && block.data.subSteps.length > 0,
            )
            .map((researchBlock) => (
              <div key={researchBlock.id} className="flex flex-col space-y-2">
                <AssistantSteps
                  block={researchBlock}
                  status={section.message.status}
                  isLast={isLast}
                />
              </div>
            ))}

          {isLast &&
            loading &&
            !researchEnded &&
            !section.message.responseBlocks.some(
              (b) => b.type === 'research' && b.data.subSteps.length > 0,
            ) && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-light-secondary dark:bg-dark-secondary border border-light-200 dark:border-dark-200">
                <Disc3 className="w-4 h-4 text-black dark:text-white animate-spin" />
                <span className="text-sm text-black/70 dark:text-white/70">
                  Starting research…
                </span>
              </div>
            )}

          {section.widgets.length > 0 && <Renderer widgets={section.widgets} />}
          {section.message.errorMessage && (
            <p
              role="status"
              className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-600 dark:text-amber-300"
            >
              {section.message.errorMessage}{' '}
              {action && (
                <button type="button" className="underline" onClick={() => shell?.openCenter({ section: 'models', slotId: action.slotId })}>
                  {action.label}
                </button>
              )}
              {isLast && !hasContent && section.message.status === 'error' && (
                <button
                  type="button"
                  className="ml-3 underline disabled:opacity-50"
                  disabled={loading || uploadingFiles}
                  onClick={() => rewrite(section.message.messageId)}
                >
                  Try again
                </button>
              )}
            </p>
          )}

          <div className="flex flex-col space-y-2">
            {sources.length > 0 && (
              <div className="flex flex-row items-center space-x-2">
                <Disc3
                  className={cn(
                    'text-black dark:text-white',
                    isLast && loading ? 'animate-spin' : 'animate-none',
                  )}
                  size={20}
                />
                <h3 className="text-black dark:text-white font-medium text-xl">
                  {['error', 'canceled', 'interrupted'].includes(
                    section.message.status,
                  )
                    ? 'Partial answer'
                    : 'Answer'}
                </h3>
              </div>
            )}

            {hasContent && (
              <>
                {section.message.status === 'completed' && !sources.length && (
                  <p className="text-xs text-black/60 dark:text-white/60">
                    No sources were retrieved for this answer.
                  </p>
                )}
                <div
                  className={cn(
                    'prose prose-h1:mb-3 prose-h2:mb-2 prose-h2:mt-6 prose-h2:font-[800] prose-h3:mt-4 prose-h3:mb-1.5 prose-h3:font-[600] dark:prose-invert prose-p:leading-relaxed prose-pre:p-0 font-[400]',
                    'max-w-none break-words text-black dark:text-white',
                  )}
                >
                <Markdown options={markdownOverrides}>
                  {parsedMessage}
                </Markdown>
                </div>

                {loading && isLast ? null : (
                  <div className="flex flex-row items-center justify-between w-full text-black dark:text-white py-4">
                    <div className="flex flex-row items-center -ml-2">
                      <Rewrite
                        rewrite={rewrite}
                        messageId={section.message.messageId}
                      />
                    </div>
                    <div className="flex flex-row items-center -mr-2">
                      <Copy initialMessage={parsedMessage} section={section} />
                      <button
                        disabled={!supportsSpeech}
                        title={supportsSpeech?undefined:'Read aloud is unavailable on this device'}
                        aria-label={speechStatus === 'started' ? 'Stop reading answer' : 'Read answer aloud'}
                        onClick={() => {
                          if (speechStatus === 'started') {
                            stop();
                          } else {
                            start();
                          }
                        }}
                        className="p-2 text-black/70 dark:text-white/70 rounded-full hover:bg-light-secondary dark:hover:bg-dark-secondary transition duration-200 hover:text-black dark:hover:text-white"
                      >
                        {speechStatus === 'started' ? (
                          <StopCircle size={16} />
                        ) : (
                          <Volume2 size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                )}
                {!supportsSpeech && hasContent && <p className="text-xs text-black/60 dark:text-white/60">Read aloud is unavailable on this device. You can copy or export the answer.</p>}

                {isLast &&
                  section.suggestions &&
                  section.suggestions.length > 0 &&
                  hasContent &&
                  !loading && (
                    <div className="mt-6">
                      <div className="flex flex-row items-center space-x-2 mb-4">
                        <Layers3
                          className="text-black dark:text-white"
                          size={20}
                        />
                        <h3 className="text-black dark:text-white font-medium text-xl">
                          Related
                        </h3>
                      </div>
                      <div className="space-y-0">
                        {section.suggestions.map(
                          (suggestion: string, i: number) => (
                            <div key={i}>
                              <div className="h-px bg-light-200/40 dark:bg-dark-200/40" />
                              <button
                                onClick={() => sendMessage(suggestion)}
                                className="group w-full py-4 text-left transition-colors duration-200"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex flex-row space-x-3 items-center">
                                    <CornerDownRight
                                      size={15}
                                      className="group-hover:text-sky-400 transition-colors duration-200 flex-shrink-0"
                                    />
                                    <p className="text-sm text-black/70 dark:text-white/70 group-hover:text-sky-400 transition-colors duration-200 leading-relaxed">
                                      {suggestion}
                                    </p>
                                  </div>
                                  <Plus
                                    size={16}
                                    className="text-black/40 dark:text-white/40 group-hover:text-sky-400 transition-colors duration-200 flex-shrink-0"
                                  />
                                </div>
                              </button>
                            </div>
                          ),
                        )}
                      </div>
                    </div>
                  )}
              </>
            )}
          </div>
        </div>

        {hasContent && (imagesAvailable || videosAvailable) && (
          <div className="lg:sticky lg:top-20 flex flex-col items-center space-y-3 w-full lg:w-3/12 z-30 h-full pb-4">
            {imagesAvailable && <SearchImages
              query={section.message.query}
              chatHistory={chatHistory}
              messageId={section.message.messageId}
            />}
            {videosAvailable && <SearchVideos
              chatHistory={chatHistory}
              query={section.message.query}
              messageId={section.message.messageId}
            />}
          </div>
        )}
      </div>
    </div>
  );
};

export default MessageBox;
