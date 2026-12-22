import { getSearxngURL } from './config/serverRegistry';
import { vaneContext } from '../nimi/context';

export interface SearxngSearchOptions {
  categories?: string[];
  engines?: string[];
  language?: string;
  pageno?: number;
}

interface SearxngSearchResult {
  title: string;
  url: string;
  img_src?: string;
  thumbnail_src?: string;
  thumbnail?: string;
  content?: string;
  author?: string;
  iframe_src?: string;
}

export const searchSearxng = async (
  query: string,
  opts?: SearxngSearchOptions,
) => {
  const searxngURL = await getSearxngURL();

  const url = new URL(`${searxngURL}/search?format=json`);
  url.searchParams.append('q', query);

  if (opts) {
    Object.keys(opts).forEach((key) => {
      const value = opts[key as keyof SearxngSearchOptions];
      if (Array.isArray(value)) {
        url.searchParams.append(key, value.join(','));
        return;
      }
      url.searchParams.append(key, value as string);
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url, {
      signal: AbortSignal.any([controller.signal, vaneContext().signal]),
    });

    if (!res.ok) {
      throw new Error(
        `SearXNG error (${res.status}${res.statusText ? ` ${res.statusText}` : ''})`,
      );
    }

    let data: any;
    try {
      data = await res.json();
    } catch {
      throw new Error(
        'The search service did not return SearxNG JSON results.',
      );
    }

    if (!data || !Array.isArray(data.results))
      throw new Error(
        'The search service did not return SearxNG JSON results.',
      );
    if (data.results.length === 0 && Array.isArray(data.unresponsive_engines) && data.unresponsive_engines.length > 0)
      throw new Error(
        'The search service returned no results and reported engine failures. Try again later or choose another SearxNG service in Settings → Search.',
      );
    const results: SearxngSearchResult[] = data.results;
    const suggestions: string[] = data.suggestions;

    return { results, suggestions };
  } catch (err: any) {
    vaneContext().signal.throwIfAborted();
    if (err.name === 'AbortError') {
      throw new Error('SearXNG search timed out');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
};
