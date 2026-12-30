import type { RichCardData, SourceItem } from '@/ai/graph/types';
import type { ApiKeyProvider } from '@/security/keys';
import { firecrawlScrape, firecrawlSearch } from './firecrawl';
import { addMemoryDb, searchMemoriesDb } from '@/db/queries';

export type ApiKeysMap = Partial<Record<ApiKeyProvider, string>>;

function faviconFor(url: string): string | undefined {
  try {
    return `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=64`;
  } catch {
    return undefined;
  }
}

// ── Unified Web Search (Firecrawl primary, Exa & Tavily fallback/optional) ───

export async function runWebSearch(
  query: string,
  keys: ApiKeysMap,
  options?: { limit?: number; scrapeMarkdown?: boolean },
): Promise<SourceItem[]> {
  const limit = options?.limit ?? 6;

  if (keys.firecrawl) {
    return firecrawlSearch({
      apiKey: keys.firecrawl,
      query,
      limit,
      scrapeMarkdown: options?.scrapeMarkdown,
    });
  }

  if (keys.exa) {
    return runExaSearch(query, keys.exa, limit);
  }

  if (keys.tavily) {
    return runTavilySearch(query, keys.tavily, limit);
  }

  throw new Error(
    'No search API key configured. Please add your Firecrawl API key (recommended), Exa key, or Tavily key in Settings → API Keys.',
  );
}

export async function runExaSearch(query: string, apiKey: string, numResults = 6): Promise<SourceItem[]> {
  const res = await fetch('https://api.exa.ai/search', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      numResults,
      contents: { text: { maxCharacters: 1200 } },
    }),
  });
  if (!res.ok) throw new Error(`Exa search failed (${res.status})`);
  const json = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; text?: string; publishedDate?: string }>;
  };
  return (json.results ?? [])
    .filter((r): r is { url: string; title?: string; text?: string; publishedDate?: string } => Boolean(r.url))
    .map((r) => ({
      title: r.title || r.url,
      url: r.url,
      snippet: r.text?.slice(0, 500) || '',
      publishedDate: r.publishedDate,
      favicon: faviconFor(r.url),
      source: 'exa',
    }));
}

export async function runTavilySearch(query: string, apiKey: string, maxResults = 6): Promise<SourceItem[]> {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      max_results: maxResults,
      search_depth: 'basic',
    }),
  });
  if (!res.ok) throw new Error(`Tavily search failed (${res.status})`);
  const json = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string; published_date?: string }>;
  };
  return (json.results ?? [])
    .filter((r): r is { url: string; title?: string; content?: string; published_date?: string } => Boolean(r.url))
    .map((r) => ({
      title: r.title || r.url,
      url: r.url,
      snippet: r.content?.slice(0, 500) || '',
      publishedDate: r.published_date,
      favicon: faviconFor(r.url),
      source: 'tavily',
    }));
}

// ── Retrieve / Crawl URL ──────────────────────────────────────────────────────

export async function runRetrieveUrl(
  url: string,
  keys: ApiKeysMap,
): Promise<{ title: string; url: string; content: string }> {
  if (keys.firecrawl) {
    const res = await firecrawlScrape({ apiKey: keys.firecrawl, url });
    return { title: res.title, url: res.url, content: res.markdown };
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch URL (${res.status})`);
  const html = await res.text();
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4500);
  return { title: titleMatch?.[1]?.trim() || url, url, content: stripped };
}

// ── Academic Search (arXiv public API + Exa/Firecrawl) ────────────────────────

export async function runAcademicSearch(query: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  try {
    const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=6&sortBy=relevance`;
    const res = await fetch(url);
    if (res.ok) {
      const xml = await res.text();
      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
      const parsed: SourceItem[] = entries.map((entry) => {
        const title = (entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/\s+/g, ' ').trim();
        const id = (entry.match(/<id>([\s\S]*?)<\/id>/)?.[1] || '').trim();
        const summary = (entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] || '').replace(/\s+/g, ' ').trim();
        const published = (entry.match(/<published>([\s\S]*?)<\/published>/)?.[1] || '').slice(0, 10);
        return {
          title: title || id,
          url: id,
          snippet: summary.slice(0, 420),
          publishedDate: published,
          favicon: faviconFor('https://arxiv.org'),
          source: 'arxiv',
        };
      });
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback below
  }

  return runWebSearch(`${query} research paper arxiv`, keys, { limit: 6 });
}

// ── Reddit Search (public JSON + web fallback) ────────────────────────────────

export async function runRedditSearch(query: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  try {
    const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&sort=relevance&limit=8`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SciraMobile/1.0' },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: {
          children?: Array<{
            data?: {
              title?: string;
              permalink?: string;
              selftext?: string;
              subreddit_name_prefixed?: string;
              score?: number;
              num_comments?: number;
            };
          }>;
        };
      };
      const items = (json.data?.children ?? [])
        .map((c) => c.data)
        .filter((d): d is NonNullable<typeof d> => Boolean(d?.permalink && d?.title))
        .map((d) => ({
          title: d.title!,
          url: `https://www.reddit.com${d.permalink}`,
          snippet: `${d.subreddit_name_prefixed || 'Reddit'} • ${d.score ?? 0} pts • ${d.num_comments ?? 0} comments${d.selftext ? ` — ${d.selftext.slice(0, 260)}` : ''}`,
          favicon: faviconFor('https://www.reddit.com'),
          source: 'reddit',
        }));
      if (items.length > 0) return items;
    }
  } catch {
    // Fallback below
  }
  return runWebSearch(`site:reddit.com ${query}`, keys, { limit: 6 });
}

// ── GitHub Search (GitHub REST API) ───────────────────────────────────────────

export async function runGitHubSearch(query: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (keys.github) {
    headers.Authorization = `Bearer ${keys.github}`;
  }
  const res = await fetch(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&per_page=6`,
    { headers },
  );
  if (!res.ok) {
    return runWebSearch(`site:github.com ${query}`, keys, { limit: 6 });
  }
  const json = (await res.json()) as {
    items?: Array<{
      full_name: string;
      html_url: string;
      description?: string;
      stargazers_count?: number;
      language?: string;
    }>;
  };
  return (json.items ?? []).map((repo) => ({
    title: repo.full_name,
    url: repo.html_url,
    snippet: `★ ${repo.stargazers_count ?? 0}${repo.language ? ` • ${repo.language}` : ''} — ${repo.description || 'No description'}`,
    favicon: faviconFor('https://github.com'),
    source: 'github',
  }));
}

// ── Crypto (CoinGecko public / Pro API) ───────────────────────────────────────

export async function runCryptoLookup(query: string, keys: ApiKeysMap): Promise<{
  summary: string;
  sources: SourceItem[];
  card?: RichCardData;
}> {
  const baseUrl = keys.coingecko ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  const headers: Record<string, string> = keys.coingecko ? { 'x-cg-pro-api-key': keys.coingecko } : {};
  const searchRes = await fetch(`${baseUrl}/search?query=${encodeURIComponent(query)}`, { headers });
  if (!searchRes.ok) throw new Error(`CoinGecko search failed (${searchRes.status})`);
  const searchJson = (await searchRes.json()) as {
    coins?: Array<{ id: string; name: string; symbol: string; market_cap_rank?: number }>;
  };
  const topCoins = (searchJson.coins ?? []).slice(0, 3);
  if (topCoins.length === 0) {
    return { summary: `No cryptocurrencies found for "${query}".`, sources: [] };
  }
  const ids = topCoins.map((c) => c.id).join(',');
  const [priceRes, marketRes] = await Promise.all([
    fetch(
      `${baseUrl}/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_market_cap=true&include_24hr_change=true`,
      { headers },
    ),
    fetch(
      `${baseUrl}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(topCoins[0].id)}&sparkline=true`,
      { headers },
    ).catch(() => null),
  ]);
  const priceJson = priceRes.ok
    ? ((await priceRes.json()) as Record<
        string,
        { usd?: number; usd_market_cap?: number; usd_24h_change?: number }
      >)
    : {};

  let sparklinePoints: number[] = [];
  if (marketRes && marketRes.ok) {
    const mJson = (await marketRes.json()) as Array<{ sparkline_in_7d?: { price?: number[] } }>;
    const rawPts = mJson[0]?.sparkline_in_7d?.price ?? [];
    if (rawPts.length > 10) {
      const step = Math.max(1, Math.floor(rawPts.length / 20));
      sparklinePoints = rawPts.filter((_, i) => i % step === 0).slice(-20);
    }
  }

  const lines = topCoins.map((c) => {
    const p = priceJson[c.id];
    return `${c.name} (${c.symbol.toUpperCase()}) — Price: $${p?.usd?.toLocaleString() ?? 'N/A'}, 24h: ${p?.usd_24h_change ? `${p.usd_24h_change.toFixed(2)}%` : 'N/A'}, Market Cap: $${p?.usd_market_cap ? Math.round(p.usd_market_cap).toLocaleString() : 'N/A'}`;
  });
  const sources: SourceItem[] = topCoins.map((c) => ({
    title: `${c.name} (${c.symbol.toUpperCase()}) on CoinGecko`,
    url: `https://www.coingecko.com/en/coins/${c.id}`,
    snippet: lines.find((l) => l.startsWith(c.name)),
    favicon: faviconFor('https://www.coingecko.com'),
    source: 'coingecko',
  }));

  const primary = topCoins[0];
  const primaryPrice = priceJson[primary.id];
  const card: RichCardData | undefined = primaryPrice?.usd
    ? {
        kind: 'crypto',
        name: primary.name,
        symbol: primary.symbol,
        priceUsd: primaryPrice.usd,
        change24h: primaryPrice.usd_24h_change ?? 0,
        marketCapUsd: primaryPrice.usd_market_cap,
        points: sparklinePoints,
      }
    : undefined;

  return { summary: lines.join('\n'), sources, card };
}

// ── Weather (OpenWeather optional → free Open-Meteo fallback) ─────────────────

export async function runWeatherLookup(
  location: string,
  keys: ApiKeysMap,
): Promise<{ summary: string; card?: RichCardData }> {
  if (keys.openweather) {
    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(location)}&units=metric&appid=${encodeURIComponent(keys.openweather)}`,
    );
    if (res.ok) {
      const d = (await res.json()) as {
        name?: string;
        main?: { temp?: number; feels_like?: number; humidity?: number };
        weather?: Array<{ description?: string }>;
        wind?: { speed?: number };
      };
      const loc = d.name || location;
      const cond = d.weather?.[0]?.description || 'Clear';
      const tempC = d.main?.temp ?? 0;
      return {
        summary: `Weather in ${loc}: ${tempC}°C (feels like ${d.main?.feels_like}°C), ${cond}, humidity ${d.main?.humidity}%, wind ${d.wind?.speed} m/s.`,
        card: {
          kind: 'weather',
          location: loc,
          tempC,
          feelsLikeC: d.main?.feels_like,
          humidity: d.main?.humidity,
          windKmh: d.wind?.speed ? Math.round(d.wind.speed * 3.6) : undefined,
          condition: cond,
        },
      };
    }
  }

  // Free Open-Meteo fallback (geocoding + current weather)
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`,
  );
  if (!geoRes.ok) throw new Error(`Could not geocode "${location}"`);
  const geo = (await geoRes.json()) as {
    results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
  };
  const place = geo.results?.[0];
  if (!place) return { summary: `Location "${location}" not found.` };
  const wRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`,
  );
  if (!wRes.ok) throw new Error('Open-Meteo weather lookup failed');
  const w = (await wRes.json()) as {
    current?: { temperature_2m?: number; relative_humidity_2m?: number; wind_speed_10m?: number };
  };
  const locName = `${place.name}${place.country ? `, ${place.country}` : ''}`;
  const tempC = w.current?.temperature_2m ?? 0;
  return {
    summary: `Weather in ${locName}: ${tempC}°C, humidity ${w.current?.relative_humidity_2m}%, wind ${w.current?.wind_speed_10m} km/h (via Open-Meteo).`,
    card: {
      kind: 'weather',
      location: locName,
      tempC,
      humidity: w.current?.relative_humidity_2m,
      windKmh: w.current?.wind_speed_10m,
      condition: 'Current conditions (Open-Meteo)',
    },
  };
}

// ── Currency Converter (open.er-api.com free endpoint) ────────────────────────

export async function runCurrencyConvert(amount: number, from: string, to: string): Promise<string> {
  const fromCode = from.toUpperCase();
  const toCode = to.toUpperCase();
  const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(fromCode)}`);
  if (!res.ok) throw new Error(`Currency API failed (${res.status})`);
  const json = (await res.json()) as { rates?: Record<string, number>; time_last_update_utc?: string };
  const rate = json.rates?.[toCode];
  if (!rate) return `Exchange rate not found for ${fromCode} → ${toCode}.`;
  return `${amount} ${fromCode} = ${(amount * rate).toFixed(4)} ${toCode} (rate: ${rate.toFixed(6)}, updated: ${json.time_last_update_utc || 'today'})`;
}

// ── Prediction Markets (web search over Polymarket & Kalshi) ──────────────────

export async function runPredictionSearch(query: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  const [poly, kalshi] = await Promise.all([
    runWebSearch(`site:polymarket.com ${query}`, keys, { limit: 4 }).catch(() => []),
    runWebSearch(`site:kalshi.com ${query}`, keys, { limit: 3 }).catch(() => []),
  ]);
  return [...poly, ...kalshi];
}

// ── YouTube Search (Supadata optional → web fallback) ─────────────────────────

export async function runYouTubeSearch(query: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  if (keys.supadata) {
    const res = await fetch(
      `https://api.supadata.ai/v1/youtube/search?query=${encodeURIComponent(query)}&type=video`,
      { headers: { 'x-api-key': keys.supadata } },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{ id?: string; title?: string; description?: string; channel?: { name?: string } }>;
      };
      const items = (json.results ?? [])
        .filter((v) => v.id)
        .slice(0, 6)
        .map((v) => ({
          title: v.title || v.id!,
          url: `https://www.youtube.com/watch?v=${v.id}`,
          snippet: `${v.channel?.name || 'YouTube'} — ${v.description?.slice(0, 260) || ''}`,
          favicon: faviconFor('https://www.youtube.com'),
          source: 'youtube',
        }));
      if (items.length > 0) return items;
    }
  }
  return runWebSearch(`site:youtube.com ${query}`, keys, { limit: 6 });
}

// ── Spotify Search (token optional → web fallback) ────────────────────────────

export async function runSpotifySearch(query: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  if (keys.spotify_token) {
    const res = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track,artist&limit=5`,
      { headers: { Authorization: `Bearer ${keys.spotify_token}` } },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        tracks?: { items?: Array<{ name: string; external_urls: { spotify: string }; artists: Array<{ name: string }> }> };
      };
      const items = (json.tracks?.items ?? []).map((t) => ({
        title: `${t.name} — ${t.artists.map((a) => a.name).join(', ')}`,
        url: t.external_urls.spotify,
        snippet: 'Spotify Track',
        favicon: faviconFor('https://open.spotify.com'),
        source: 'spotify',
      }));
      if (items.length > 0) return items;
    }
  }
  return runWebSearch(`site:open.spotify.com ${query}`, keys, { limit: 6 });
}

// ── SQLite Memory helpers ─────────────────────────────────────────────────────

export async function runSearchMemories(query: string): Promise<string> {
  const rows = await searchMemoriesDb(query, 10);
  if (rows.length === 0) return 'No matching memories found in local SQLite store.';
  return rows.map((r) => `- [${r.category}] ${r.content}`).join('\n');
}

export async function runAddMemory(content: string, category = 'general'): Promise<string> {
  const saved = await addMemoryDb(content, category);
  return `Saved memory (${saved.category}): "${saved.content}"`;
}
