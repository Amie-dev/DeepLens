import { type StructuredToolInterface, tool } from '@langchain/core/tools';
import { z } from 'zod';
import type { SearchModeId } from '@/db/queries';
import type { RichCardData, SourceItem, ToolEventPart } from '@/ai/graph/types';
import {
  type ApiKeysMap,
  runAcademicSearch,
  runAddMemory,
  runCryptoLookup,
  runCurrencyConvert,
  runGitHubSearch,
  runPredictionSearch,
  runRedditSearch,
  runRetrieveUrl,
  runSearchMemories,
  runSpotifySearch,
  runWeatherLookup,
  runWebSearch,
  runYouTubeSearch,
} from './providers';
import { getSearchMode } from '@/ai/groups';
import {
  type AttachedFileItem,
  runFlightLookup,
  runMovieTvSearch,
  runPlaceSearch,
  runTrendingMedia,
  runYouTubeTranscript,
  searchAttachedFiles,
} from './extra-tools';
import { deleteMemoryDb, searchMemoriesDb, updateMemoryDb } from '@/db/queries';
import { runCodeInterpreter, runNearbyPlaces, runStockChart } from './code-runner';

export interface ToolRuntimeContext {
  mode: SearchModeId;
  keys: ApiKeysMap;
  attachedFiles?: AttachedFileItem[];
  onToolEvent?: (event: ToolEventPart) => void;
  onRichData?: (card: RichCardData) => void;
  onSources?: (sources: SourceItem[]) => void;
  collectedSources: SourceItem[];
}

function addSources(ctx: ToolRuntimeContext, items: SourceItem[]) {
  const seen = new Set(ctx.collectedSources.map((s) => s.url));
  const fresh: SourceItem[] = [];
  for (const item of items) {
    if (item.url && !seen.has(item.url)) {
      seen.add(item.url);
      ctx.collectedSources.push(item);
      fresh.push(item);
    }
  }
  if (fresh.length > 0) {
    ctx.onSources?.([...ctx.collectedSources]);
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function buildToolsForMode(ctx: ToolRuntimeContext): StructuredToolInterface[] {
  const modeCfg = getSearchMode(ctx.mode);
  const enabled = new Set(modeCfg.tools);
  const tools: StructuredToolInterface[] = [];

  if (enabled.has('web_search')) {
    tools.push(
      tool(
        async ({ query, limit }) => {
          const id = makeId('ws');
          ctx.onToolEvent?.({ id, toolName: 'web_search', status: 'running', query });
          try {
            const modePrefix = ctx.mode === 'x' ? 'site:x.com ' : ctx.mode === 'stocks' ? 'stock market ' : '';
            const results = await runWebSearch(`${modePrefix}${query}`, ctx.keys, { limit: limit ?? 6 });
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'web_search',
              status: 'completed',
              query,
              summary: `Found ${results.length} sources`,
              sources: results,
            });
            return JSON.stringify(
              results.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet })),
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Search failed';
            ctx.onToolEvent?.({ id, toolName: 'web_search', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'web_search',
          description: 'Search the live web using Firecrawl (or Exa/Tavily fallback). Returns titles, URLs, and snippets.',
          schema: z.object({
            query: z.string().describe('Search query including year/temporal context when relevant'),
            limit: z.number().min(1).max(10).optional().describe('Max number of results (default 6)'),
          }),
        },
      ),
    );
  }

  if (enabled.has('retrieve_url')) {
    tools.push(
      tool(
        async ({ url }) => {
          const id = makeId('ret');
          ctx.onToolEvent?.({ id, toolName: 'retrieve_url', status: 'running', query: url });
          try {
            const data = await runRetrieveUrl(url, ctx.keys);
            addSources(ctx, [{ title: data.title, url: data.url, snippet: data.content.slice(0, 300), source: 'firecrawl' }]);
            ctx.onToolEvent?.({
              id,
              toolName: 'retrieve_url',
              status: 'completed',
              query: url,
              summary: `Crawled ${data.title}`,
            });
            return `Title: ${data.title}\nURL: ${data.url}\n\n${data.content}`;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to crawl URL';
            ctx.onToolEvent?.({ id, toolName: 'retrieve_url', status: 'error', query: url, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'retrieve_url',
          description: 'Crawl and extract clean markdown content from a specific URL using Firecrawl.',
          schema: z.object({
            url: z.string().describe('Full https:// URL to crawl and read'),
          }),
        },
      ),
    );
  }

  if (enabled.has('academic_search')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('acad');
          ctx.onToolEvent?.({ id, toolName: 'academic_search', status: 'running', query });
          try {
            const results = await runAcademicSearch(query, ctx.keys);
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'academic_search',
              status: 'completed',
              query,
              summary: `Found ${results.length} papers`,
              sources: results,
            });
            return JSON.stringify(results);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Academic search failed';
            ctx.onToolEvent?.({ id, toolName: 'academic_search', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'academic_search',
          description: 'Search scholarly papers and preprints on arXiv.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('reddit_search')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('red');
          ctx.onToolEvent?.({ id, toolName: 'reddit_search', status: 'running', query });
          try {
            const results = await runRedditSearch(query, ctx.keys);
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'reddit_search',
              status: 'completed',
              query,
              summary: `Found ${results.length} threads`,
              sources: results,
            });
            return JSON.stringify(results);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Reddit search failed';
            ctx.onToolEvent?.({ id, toolName: 'reddit_search', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'reddit_search',
          description: 'Search Reddit discussions, opinions, and community posts.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('github_search')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('gh');
          ctx.onToolEvent?.({ id, toolName: 'github_search', status: 'running', query });
          try {
            const results = await runGitHubSearch(query, ctx.keys);
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'github_search',
              status: 'completed',
              query,
              summary: `Found ${results.length} repos`,
              sources: results,
            });
            return JSON.stringify(results);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'GitHub search failed';
            ctx.onToolEvent?.({ id, toolName: 'github_search', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'github_search',
          description: 'Search GitHub repositories sorted by stars.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('code_context')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('code');
          ctx.onToolEvent?.({ id, toolName: 'code_context', status: 'running', query });
          try {
            const results = await runWebSearch(`${query} official documentation API`, ctx.keys, { limit: 6 });
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'code_context',
              status: 'completed',
              query,
              summary: `Loaded ${results.length} doc sources`,
              sources: results,
            });
            return JSON.stringify(results);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Code context lookup failed';
            ctx.onToolEvent?.({ id, toolName: 'code_context', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'code_context',
          description: 'Search official docs, APIs, and code references for a programming topic.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('crypto_data')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('cry');
          ctx.onToolEvent?.({ id, toolName: 'crypto_data', status: 'running', query });
          try {
            const data = await runCryptoLookup(query, ctx.keys);
            addSources(ctx, data.sources);
            if (data.card) ctx.onRichData?.(data.card);
            ctx.onToolEvent?.({
              id,
              toolName: 'crypto_data',
              status: 'completed',
              query,
              summary: `Fetched CoinGecko data`,
              sources: data.sources,
            });
            return data.summary;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Crypto lookup failed';
            ctx.onToolEvent?.({ id, toolName: 'crypto_data', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'crypto_data',
          description: 'Look up live cryptocurrency prices, 24h change, and market cap via CoinGecko.',
          schema: z.object({ query: z.string().describe('Coin name or ticker symbol, e.g. bitcoin, solana') }),
        },
      ),
    );
  }

  if (enabled.has('prediction_search')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('pred');
          ctx.onToolEvent?.({ id, toolName: 'prediction_search', status: 'running', query });
          try {
            const results = await runPredictionSearch(query, ctx.keys);
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'prediction_search',
              status: 'completed',
              query,
              summary: `Found ${results.length} markets`,
              sources: results,
            });
            return JSON.stringify(results);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Prediction market search failed';
            ctx.onToolEvent?.({ id, toolName: 'prediction_search', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'prediction_search',
          description: 'Search Polymarket and Kalshi prediction markets.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('youtube_search')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('yt');
          ctx.onToolEvent?.({ id, toolName: 'youtube_search', status: 'running', query });
          try {
            const results = await runYouTubeSearch(query, ctx.keys);
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'youtube_search',
              status: 'completed',
              query,
              summary: `Found ${results.length} videos`,
              sources: results,
            });
            return JSON.stringify(results);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'YouTube search failed';
            ctx.onToolEvent?.({ id, toolName: 'youtube_search', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'youtube_search',
          description: 'Search YouTube videos.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('spotify_search')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('sp');
          ctx.onToolEvent?.({ id, toolName: 'spotify_search', status: 'running', query });
          try {
            const results = await runSpotifySearch(query, ctx.keys);
            addSources(ctx, results);
            ctx.onToolEvent?.({
              id,
              toolName: 'spotify_search',
              status: 'completed',
              query,
              summary: `Found ${results.length} tracks`,
              sources: results,
            });
            return JSON.stringify(results);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Spotify search failed';
            ctx.onToolEvent?.({ id, toolName: 'spotify_search', status: 'error', query, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'spotify_search',
          description: 'Search Spotify songs, artists, and albums.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('get_weather')) {
    tools.push(
      tool(
        async ({ location }) => {
          const id = makeId('wx');
          ctx.onToolEvent?.({ id, toolName: 'get_weather', status: 'running', query: location });
          try {
            const res = await runWeatherLookup(location, ctx.keys);
            if (res.card) ctx.onRichData?.(res.card);
            ctx.onToolEvent?.({ id, toolName: 'get_weather', status: 'completed', query: location, summary: res.summary });
            return res.summary;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Weather lookup failed';
            ctx.onToolEvent?.({ id, toolName: 'get_weather', status: 'error', query: location, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'get_weather',
          description: 'Get current weather for any city (OpenWeather or free Open-Meteo).',
          schema: z.object({ location: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('currency_converter')) {
    tools.push(
      tool(
        async ({ amount, from, to }) => {
          const id = makeId('fx');
          const q = `${amount} ${from} → ${to}`;
          ctx.onToolEvent?.({ id, toolName: 'currency_converter', status: 'running', query: q });
          try {
            const summary = await runCurrencyConvert(amount, from, to);
            ctx.onToolEvent?.({ id, toolName: 'currency_converter', status: 'completed', query: q, summary });
            return summary;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Currency conversion failed';
            ctx.onToolEvent?.({ id, toolName: 'currency_converter', status: 'error', query: q, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'currency_converter',
          description: 'Convert currency amounts using live exchange rates.',
          schema: z.object({
            amount: z.number(),
            from: z.string().describe('3-letter currency code, e.g. USD'),
            to: z.string().describe('3-letter currency code, e.g. INR, EUR'),
          }),
        },
      ),
    );
  }

  if (enabled.has('datetime')) {
    tools.push(
      tool(
        async ({ timezone }) => {
          const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
          try {
            return new Intl.DateTimeFormat('en-US', {
              timeZone: tz,
              dateStyle: 'full',
              timeStyle: 'long',
            }).format(new Date());
          } catch {
            return new Date().toISOString();
          }
        },
        {
          name: 'datetime',
          description: 'Get the current date and time in a given timezone.',
          schema: z.object({ timezone: z.string().optional() }),
        },
      ),
    );
  }

  if (enabled.has('search_memories')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('mem');
          ctx.onToolEvent?.({ id, toolName: 'search_memories', status: 'running', query });
          const rows = await searchMemoriesDb(query, 10);
          ctx.onToolEvent?.({ id, toolName: 'search_memories', status: 'completed', query, summary: `Found ${rows.length} memory(s)` });
          if (rows.length === 0) return 'No matching memories found in local SQLite store.';
          return rows.map((r) => `- (id: ${r.id}) [${r.category}] ${r.content}`).join('\n');
        },
        {
          name: 'search_memories',
          description: 'Search the user’s personal local SQLite memories (FTS5 ranked).',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('add_memory')) {
    tools.push(
      tool(
        async ({ content, category }) => {
          const id = makeId('addm');
          ctx.onToolEvent?.({ id, toolName: 'add_memory', status: 'running', query: content.slice(0, 60) });
          const res = await runAddMemory(content, category || 'general');
          ctx.onToolEvent?.({ id, toolName: 'add_memory', status: 'completed', summary: 'Saved to local SQLite memory' });
          return res;
        },
        {
          name: 'add_memory',
          description: 'Save a concise fact or preference to the user’s local SQLite memory.',
          schema: z.object({
            content: z.string(),
            category: z.string().optional(),
          }),
        },
      ),
    );
  }

  if (enabled.has('update_memory')) {
    tools.push(
      tool(
        async ({ memoryId, content, category }) => {
          const id = makeId('updm');
          ctx.onToolEvent?.({ id, toolName: 'update_memory', status: 'running', query: memoryId });
          await updateMemoryDb(memoryId, content, category || 'general');
          ctx.onToolEvent?.({ id, toolName: 'update_memory', status: 'completed', summary: 'Updated local memory' });
          return `Updated memory ${memoryId}.`;
        },
        {
          name: 'update_memory',
          description: 'Update an existing local SQLite memory by its id.',
          schema: z.object({
            memoryId: z.string(),
            content: z.string(),
            category: z.string().optional(),
          }),
        },
      ),
    );
  }

  if (enabled.has('delete_memory')) {
    tools.push(
      tool(
        async ({ memoryId }) => {
          const id = makeId('delm');
          ctx.onToolEvent?.({ id, toolName: 'delete_memory', status: 'running', query: memoryId });
          await deleteMemoryDb(memoryId);
          ctx.onToolEvent?.({ id, toolName: 'delete_memory', status: 'completed', summary: 'Deleted local memory' });
          return `Deleted memory ${memoryId}.`;
        },
        {
          name: 'delete_memory',
          description: 'Delete a local SQLite memory by its id.',
          schema: z.object({ memoryId: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('movie_or_tv_search')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('mov');
          ctx.onToolEvent?.({ id, toolName: 'movie_or_tv_search', status: 'running', query });
          const results = await runMovieTvSearch(query, ctx.keys);
          addSources(ctx, results);
          ctx.onToolEvent?.({ id, toolName: 'movie_or_tv_search', status: 'completed', query, summary: `Found ${results.length} titles`, sources: results });
          return JSON.stringify(results);
        },
        {
          name: 'movie_or_tv_search',
          description: 'Search movies and TV shows with ratings and overviews (TMDB or web fallback).',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('trending_movies')) {
    tools.push(
      tool(
        async () => {
          const id = makeId('tmov');
          ctx.onToolEvent?.({ id, toolName: 'trending_movies', status: 'running' });
          const results = await runTrendingMedia('movie', ctx.keys);
          addSources(ctx, results);
          ctx.onToolEvent?.({ id, toolName: 'trending_movies', status: 'completed', summary: `Top ${results.length} movies`, sources: results });
          return JSON.stringify(results);
        },
        {
          name: 'trending_movies',
          description: 'Get today’s trending movies.',
          schema: z.object({}),
        },
      ),
    );
  }

  if (enabled.has('trending_tv')) {
    tools.push(
      tool(
        async () => {
          const id = makeId('ttv');
          ctx.onToolEvent?.({ id, toolName: 'trending_tv', status: 'running' });
          const results = await runTrendingMedia('tv', ctx.keys);
          addSources(ctx, results);
          ctx.onToolEvent?.({ id, toolName: 'trending_tv', status: 'completed', summary: `Top ${results.length} TV shows`, sources: results });
          return JSON.stringify(results);
        },
        {
          name: 'trending_tv',
          description: 'Get today’s trending TV shows.',
          schema: z.object({}),
        },
      ),
    );
  }

  if (enabled.has('find_place_on_map')) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('map');
          ctx.onToolEvent?.({ id, toolName: 'find_place_on_map', status: 'running', query });
          const results = await runPlaceSearch(query);
          addSources(ctx, results);
          ctx.onToolEvent?.({ id, toolName: 'find_place_on_map', status: 'completed', query, summary: `Found ${results.length} places`, sources: results });
          return JSON.stringify(results);
        },
        {
          name: 'find_place_on_map',
          description: 'Find places, addresses, and coordinates on OpenStreetMap.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('track_flight')) {
    tools.push(
      tool(
        async ({ flightCode }) => {
          const id = makeId('flt');
          ctx.onToolEvent?.({ id, toolName: 'track_flight', status: 'running', query: flightCode });
          const results = await runFlightLookup(flightCode, ctx.keys);
          addSources(ctx, results);
          ctx.onToolEvent?.({ id, toolName: 'track_flight', status: 'completed', query: flightCode, summary: `Checked ${flightCode}`, sources: results });
          return JSON.stringify(results);
        },
        {
          name: 'track_flight',
          description: 'Track live flight status by airline code and flight number (e.g. AI2480, UA100).',
          schema: z.object({ flightCode: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('youtube_transcript')) {
    tools.push(
      tool(
        async ({ videoUrl }) => {
          const id = makeId('yttr');
          ctx.onToolEvent?.({ id, toolName: 'youtube_transcript', status: 'running', query: videoUrl });
          try {
            const text = await runYouTubeTranscript(videoUrl, ctx.keys);
            ctx.onToolEvent?.({ id, toolName: 'youtube_transcript', status: 'completed', summary: 'Extracted transcript' });
            return text;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Transcript failed';
            ctx.onToolEvent?.({ id, toolName: 'youtube_transcript', status: 'error', summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'youtube_transcript',
          description: 'Extract text transcript from a YouTube video URL (requires Supadata key).',
          schema: z.object({ videoUrl: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('file_query_search') && ctx.attachedFiles && ctx.attachedFiles.length > 0) {
    tools.push(
      tool(
        async ({ query }) => {
          const id = makeId('file');
          ctx.onToolEvent?.({ id, toolName: 'file_query_search', status: 'running', query });
          const res = searchAttachedFiles(query, ctx.attachedFiles || []);
          ctx.onToolEvent?.({ id, toolName: 'file_query_search', status: 'completed', query, summary: `Searched ${ctx.attachedFiles?.length} file(s)` });
          return res;
        },
        {
          name: 'file_query_search',
          description: 'Search text chunks inside the user’s attached local files.',
          schema: z.object({ query: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('stock_chart')) {
    tools.push(
      tool(
        async ({ symbol }) => {
          const id = makeId('stk');
          ctx.onToolEvent?.({ id, toolName: 'stock_chart', status: 'running', query: symbol });
          try {
            const res = await runStockChart(symbol);
            addSources(ctx, [res.source]);
            ctx.onRichData?.(res.card);
            ctx.onToolEvent?.({ id, toolName: 'stock_chart', status: 'completed', query: symbol, summary: res.summary, sources: [res.source] });
            return res.summary;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Stock lookup failed';
            ctx.onToolEvent?.({ id, toolName: 'stock_chart', status: 'error', query: symbol, summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'stock_chart',
          description: 'Get live stock price, 1-month chart data, and daily range for a ticker symbol (e.g. AAPL, NVDA, TSLA).',
          schema: z.object({ symbol: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('code_interpreter')) {
    tools.push(
      tool(
        async ({ code, language }) => {
          const id = makeId('py');
          ctx.onToolEvent?.({ id, toolName: 'code_interpreter', status: 'running', query: language || 'python' });
          try {
            const res = await runCodeInterpreter(code, language || 'python');
            ctx.onRichData?.(res.card);
            ctx.onToolEvent?.({ id, toolName: 'code_interpreter', status: 'completed', summary: 'Executed code' });
            return res.summary;
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Code execution failed';
            ctx.onToolEvent?.({ id, toolName: 'code_interpreter', status: 'error', summary: msg });
            return `Error: ${msg}`;
          }
        },
        {
          name: 'code_interpreter',
          description: 'Execute Python or JavaScript code in a sandbox and return stdout/stderr.',
          schema: z.object({
            code: z.string(),
            language: z.enum(['python', 'javascript']).optional(),
          }),
        },
      ),
    );
  }

  if (enabled.has('nearby_places_search')) {
    tools.push(
      tool(
        async ({ placeType, location }) => {
          const id = makeId('near');
          const q = `${placeType} near ${location}`;
          ctx.onToolEvent?.({ id, toolName: 'nearby_places_search', status: 'running', query: q });
          const results = await runNearbyPlaces(placeType, location);
          addSources(ctx, results);
          ctx.onToolEvent?.({ id, toolName: 'nearby_places_search', status: 'completed', query: q, summary: `Found ${results.length} places`, sources: results });
          return JSON.stringify(results);
        },
        {
          name: 'nearby_places_search',
          description: 'Find nearby restaurants, cafes, landmarks, or services near a location.',
          schema: z.object({ placeType: z.string(), location: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('text_translate')) {
    tools.push(
      tool(
        async ({ text, targetLanguage }) => {
          return `Translate the following text accurately into ${targetLanguage} without adding citations:\n\n${text}`;
        },
        {
          name: 'text_translate',
          description: 'Prepare text translation into a requested target language.',
          schema: z.object({ text: z.string(), targetLanguage: z.string() }),
        },
      ),
    );
  }

  if (enabled.has('render_canvas')) {
    tools.push(
      tool(
        async ({ title, sections }) => {
          const id = makeId('cnv');
          ctx.onRichData?.({ kind: 'canvas', title, sections });
          ctx.onToolEvent?.({ id, toolName: 'render_canvas', status: 'completed', summary: title });
          return `Rendered Canvas card "${title}" with ${sections.length} section(s).`;
        },
        {
          name: 'render_canvas',
          description: 'Render structured interactive Canvas cards with headings, metrics, and bullet points.',
          schema: z.object({
            title: z.string(),
            sections: z.array(
              z.object({
                heading: z.string(),
                bullets: z.array(z.string()).optional(),
                metrics: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
              }),
            ),
          }),
        },
      ),
    );
  }

  return tools;
}
