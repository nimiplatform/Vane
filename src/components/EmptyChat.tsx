'use client';

import { useEffect, useState } from 'react';
import { BookOpenText, FileText, Globe2Icon } from 'lucide-react';
import EmptyChatMessageInput from './EmptyChatMessageInput';
import { useVane } from '@/nimi/client-context';
import { GUEST_REFERENCE_STUDIES } from '@/nimi/guest-reference';
import { Link } from 'react-router-dom';
import WeatherWidget from './WeatherWidget';
import NewsArticleWidget from './NewsArticleWidget';
import SettingsButtonMobile from '@/components/Settings/SettingsButtonMobile';
import {
  getShowNewsWidget,
  getShowWeatherWidget,
} from '@/lib/config/clientRegistry';

const EmptyChat = () => {
  const { kind, permittedOperations } = useVane();
  const isGuest = kind === 'guest';
  const [showWeather, setShowWeather] = useState(() =>
    typeof window !== 'undefined' ? getShowWeatherWidget() : true,
  );
  const [showNews, setShowNews] = useState(() =>
    typeof window !== 'undefined' ? getShowNewsWidget() : true,
  );

  useEffect(() => {
    const updateWidgetVisibility = () => {
      setShowWeather(getShowWeatherWidget());
      setShowNews(getShowNewsWidget());
    };

    updateWidgetVisibility();

    window.addEventListener('client-config-changed', updateWidgetVisibility);
    window.addEventListener('storage', updateWidgetVisibility);

    return () => {
      window.removeEventListener(
        'client-config-changed',
        updateWidgetVisibility,
      );
      window.removeEventListener('storage', updateWidgetVisibility);
    };
  }, []);

  return (
    <div className="vane-home relative">
      <div className="absolute w-full flex flex-row items-center justify-end mr-5 mt-5">
        <SettingsButtonMobile />
      </div>
      <div className="vane-home-content flex flex-col items-center justify-center min-h-screen max-w-screen-sm mx-auto p-2 space-y-4">
        <div className="flex flex-col items-center justify-center w-full space-y-8">
          <h2 className="vane-home-title text-black/70 dark:text-white/70 text-3xl font-medium -mt-8">
            Research begins here.
          </h2>
          <EmptyChatMessageInput />
        </div>
        {isGuest ? (
          <section
            aria-label="Public reference studies"
            className="w-full pt-2 space-y-3"
          >
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-black/60 dark:text-white/60">
                <BookOpenText size={14} />
                <span>Public reference studies</span>
              </div>
              <Link
                to="/library"
                className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
              >
                Browse all
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {GUEST_REFERENCE_STUDIES.map((study) => {
                const sourceBlock = study.message.responseBlocks.find(
                  (block) => block.type === 'source',
                );
                const citationCount =
                  sourceBlock && sourceBlock.type === 'source'
                    ? sourceBlock.data.length
                    : 0;
                return (
                  <Link
                    key={study.id}
                    to={`/c/${study.id}`}
                    className="group rounded-xl border border-light-200 dark:border-dark-200 bg-light-secondary dark:bg-dark-secondary px-4 py-3 text-left transition duration-150 hover:border-sky-500/50"
                  >
                    <p className="text-sm font-medium text-black dark:text-white group-hover:text-[#24A0ED] transition-colors">
                      {study.title}
                    </p>
                    <p className="mt-1 text-xs text-black/60 dark:text-white/60">
                      {study.summary}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-black/55 dark:text-white/55">
                      {study.files.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-black/15 dark:border-white/15 px-2 py-0.5">
                          <FileText size={12} />
                          {study.files[0].fileName}
                        </span>
                      )}
                      {study.sources.includes('web') && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-black/15 dark:border-white/15 px-2 py-0.5">
                          <Globe2Icon size={12} />
                          Public specs
                        </span>
                      )}
                      <span>{citationCount} citations</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : (
          (showWeather || showNews) && (
            <div className="flex flex-col w-full gap-4 mt-2 sm:flex-row sm:justify-center">
              {showWeather && (permittedOperations?.includes('weather') ?? true) && (
                <div className="flex-1 w-full">
                  <WeatherWidget />
                </div>
              )}
              {showNews && (permittedOperations?.includes('discover') ?? true) && (
                <div className="flex-1 w-full">
                  <NewsArticleWidget />
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default EmptyChat;
