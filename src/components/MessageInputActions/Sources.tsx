import { hasSearchService } from '@/lib/config/clientRegistry';
import { useChat } from '@/lib/hooks/useChat';
import { useVane } from '@/nimi/client-context';
import {
  Popover,
  PopoverButton,
  PopoverPanel,
  Switch,
} from '@headlessui/react';
import {
  GlobeIcon,
  GraduationCapIcon,
  NetworkIcon,
} from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';

const sourcesList = [
  {
    name: 'Web',
    key: 'web',
    icon: <GlobeIcon className="h-[16px] w-auto" />,
  },
  {
    name: 'Academic',
    key: 'academic',
    icon: <GraduationCapIcon className="h-[16px] w-auto" />,
  },
  {
    name: 'Social',
    key: 'discussions',
    icon: <NetworkIcon className="h-[16px] w-auto" />,
  },
];

const Sources = () => {
  const { kind } = useVane();
  const { sources, setSources } = useChat();
  const isGuest = kind === 'guest';
  const canSearch = !isGuest && hasSearchService();

  return (
    <Popover className="relative">
      {({ open }) => (
        <>
          <PopoverButton
            aria-label="Search sources"
            title="Search sources"
            className="flex items-center justify-center active:border-none hover:bg-light-200 hover:dark:bg-dark-200 p-2 rounded-lg focus:outline-none text-black/50 dark:text-white/50 active:scale-95 transition duration-200 hover:text-black dark:hover:text-white"
          >
            <GlobeIcon className="h-[18px] w-auto" />
          </PopoverButton>
          <AnimatePresence>
            {open && (
              <PopoverPanel
                static
                className="absolute z-10 w-64 md:w-[225px] right-0"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.1, ease: 'easeOut' }}
                  className="origin-top-right flex flex-col bg-light-primary dark:bg-dark-primary border rounded-lg border-light-200 dark:border-dark-200 w-full p-1 max-h-[200px] md:max-h-none overflow-y-auto shadow-lg"
                >
                  {!canSearch && (
                    <p className="px-2 py-1 text-xs">
                      {isGuest
                        ? 'Connect your PC Vane workspace to run private web or document searches.'
                        : 'For external sources, connect SearxNG in PC Vane settings. You can research uploaded documents here.'}
                    </p>
                  )}
                  {sourcesList.map((source) => {
                    const selected = sources.includes(source.key);
                    return (
                      <Switch
                        key={source.key}
                        aria-label={source.name}
                        checked={selected}
                        disabled={!canSearch && !selected}
                        onChange={(enabled) =>
                          setSources(enabled ? [...sources, source.key] : sources.filter((s) => s !== source.key))
                        }
                        className="group flex w-full items-center justify-between rounded-md px-2 py-3 enabled:cursor-pointer enabled:hover:bg-light-100 dark:enabled:hover:bg-dark-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span className="flex items-center gap-1.5 text-xs text-black/80 dark:text-white/80">
                          {source.icon}
                          {source.name}
                        </span>
                        <span aria-hidden="true" className="flex h-4 w-7 rounded-full bg-light-200 p-0.5 transition-colors dark:bg-white/10 group-data-[checked]:bg-sky-500">
                          <span className="size-3 translate-x-[1px] rounded-full bg-white shadow-lg transition-transform group-data-[checked]:translate-x-3" />
                        </span>
                      </Switch>
                    );
                  })}
                </motion.div>
              </PopoverPanel>
            )}
          </AnimatePresence>
        </>
      )}
    </Popover>
  );
};

export default Sources;
