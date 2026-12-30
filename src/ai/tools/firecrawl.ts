import type { SourceItem } from '@/ai/graph/types';

export interface FirecrawlSearchResult extends SourceItem {
  markdown?: string;
}

function getFaviconUrl(url: string): string | undefined {
  try {
    const hostname = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`;
  } catch {
    return undefined;
  }
}

export async function firecrawlSearch({
  apiKey,
  query,
  limit = 6,
  scrapeMarkdown = false,
  tbs,
}: {
  apiKey: string;
  query: string;
  limit?: number;
  scrapeMarkdown?: boolean;
  tbs?: string;
}): Promise<FirecrawlSearchResult[]> {
  const body: Record<string, unknown> = {
    query,
    limit,
  };
  if (scrapeMarkdown) {
    body.scrapeOptions = {
      formats: ['markdown'],
      onlyMainContent: true,
    };
  }
  if (tbs) {
    body.tbs = tbs;
  }

  const res = await fetch('https://api.firecrawl.dev/v2/search', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Firecrawl search failed (${res.status}): ${text.slice(0, 180)}`);
  }

  type FirecrawlSearchEntry = {
    url?: string;
    title?: string;
    description?: string;
    markdown?: string;
  };

  const json = (await res.json()) as {
    success?: boolean;
    data?: FirecrawlSearchEntry[] | { web?: FirecrawlSearchEntry[] };
  };

  const items: FirecrawlSearchEntry[] = Array.isArray(json.data)
    ? json.data
    : Array.isArray(json.data?.web)
      ? json.data.web
      : [];
  return items
    .filter((item): item is { url: string; title?: string; description?: string; markdown?: string } =>
      Boolean(item.url),
    )
    .map((item) => ({
      url: item.url,
      title: (item.title || item.url).trim(),
      snippet: (item.description || item.markdown || '').slice(0, 420).trim(),
      markdown: item.markdown?.slice(0, 4000),
      favicon: getFaviconUrl(item.url),
      source: 'firecrawl',
    }));
}

export async function firecrawlScrape({
  apiKey,
  url,
  maxChars = 6000,
}: {
  apiKey: string;
  url: string;
  maxChars?: number;
}): Promise<{ title: string; url: string; markdown: string; favicon?: string }> {
  const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      url,
      formats: ['markdown'],
      onlyMainContent: true,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Firecrawl scrape failed (${res.status}): ${text.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    success?: boolean;
    data?: {
      markdown?: string;
      metadata?: { title?: string; description?: string };
    };
  };

  const markdown = (json.data?.markdown || json.data?.metadata?.description || '').slice(0, maxChars);
  const title = json.data?.metadata?.title || url;

  return {
    title,
    url,
    markdown,
    favicon: getFaviconUrl(url),
  };
}
