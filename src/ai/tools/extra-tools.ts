import type { SourceItem } from '@/ai/graph/types';
import type { ApiKeysMap } from './providers';
import { runWebSearch } from './providers';

export interface AttachedFileItem {
  id: string;
  name: string;
  mimeType: string;
  content: string;
  size?: number;
}

// ── Local On-Device File RAG (BM25-style keyword chunk scoring, zero Node deps) ─

export function searchAttachedFiles(
  query: string,
  files: AttachedFileItem[],
  topK = 5,
): string {
  if (files.length === 0) return 'No files attached.';
  const qTokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);

  const scored: Array<{ fileName: string; chunk: string; score: number }> = [];

  for (const file of files) {
    const text = file.content || '';
    const chunkSize = 800;
    for (let i = 0; i < text.length; i += 650) {
      const chunk = text.slice(i, i + chunkSize).trim();
      if (!chunk) continue;
      const lower = chunk.toLowerCase();
      let score = 0;
      for (const tok of qTokens) {
        if (lower.includes(tok)) {
          score += 1 + (lower.split(tok).length - 2) * 0.25;
        }
      }
      if (score > 0 || qTokens.length === 0) {
        scored.push({ fileName: file.name, chunk, score });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, topK);
  if (top.length === 0) {
    return files
      .map((f) => `[${f.name}]\n${f.content.slice(0, 1200)}`)
      .join('\n\n---\n\n');
  }
  return top
    .map((r, i) => `Match ${i + 1} (${r.fileName}):\n${r.chunk}`)
    .join('\n\n---\n\n');
}

// ── TMDB Movie / TV Search & Trending ─────────────────────────────────────────

export async function runMovieTvSearch(query: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  if (keys.tmdb) {
    const res = await fetch(
      `https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(keys.tmdb)}&query=${encodeURIComponent(query)}&page=1`,
    );
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          id: number;
          media_type?: string;
          title?: string;
          name?: string;
          overview?: string;
          release_date?: string;
          first_air_date?: string;
          vote_average?: number;
        }>;
      };
      return (json.results ?? []).slice(0, 6).map((item) => {
        const type = item.media_type === 'tv' ? 'tv' : 'movie';
        const title = item.title || item.name || 'Untitled';
        const date = item.release_date || item.first_air_date || '';
        return {
          title: `${title}${date ? ` (${date.slice(0, 4)})` : ''}`,
          url: `https://www.themoviedb.org/${type}/${item.id}`,
          snippet: `Rating: ${item.vote_average ? item.vote_average.toFixed(1) : 'N/A'}/10 • ${item.overview?.slice(0, 260) || ''}`,
          source: 'tmdb',
        };
      });
    }
  }
  return runWebSearch(`${query} movie tv show rating cast`, keys, { limit: 6 });
}

export async function runTrendingMedia(type: 'movie' | 'tv', keys: ApiKeysMap): Promise<SourceItem[]> {
  if (keys.tmdb) {
    const res = await fetch(
      `https://api.themoviedb.org/3/trending/${type}/day?api_key=${encodeURIComponent(keys.tmdb)}`,
    );
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          id: number;
          title?: string;
          name?: string;
          overview?: string;
          vote_average?: number;
        }>;
      };
      return (json.results ?? []).slice(0, 8).map((item) => ({
        title: item.title || item.name || 'Untitled',
        url: `https://www.themoviedb.org/${type}/${item.id}`,
        snippet: `★ ${item.vote_average ? item.vote_average.toFixed(1) : 'N/A'}/10 — ${item.overview?.slice(0, 200) || ''}`,
        source: 'tmdb',
      }));
    }
  }
  return runWebSearch(`trending ${type === 'movie' ? 'movies' : 'TV shows'} today`, keys, { limit: 6 });
}

// ── Maps & Place Lookup (OpenStreetMap Nominatim — free, no key needed) ───────

export async function runPlaceSearch(query: string): Promise<SourceItem[]> {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`,
    { headers: { 'User-Agent': 'SciraMobile/1.0' } },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    type?: string;
  }>;
  return data.map((p) => ({
    title: p.display_name.split(',').slice(0, 2).join(', '),
    url: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=15/${p.lat}/${p.lon}`,
    snippet: `${p.display_name} (lat: ${p.lat}, lon: ${p.lon})`,
    source: 'openstreetmap',
  }));
}

// ── Flight Status Lookup (via Firecrawl/web search) ───────────────────────────

export async function runFlightLookup(flightCode: string, keys: ApiKeysMap): Promise<SourceItem[]> {
  const clean = flightCode.trim().toUpperCase();
  return runWebSearch(`flight status ${clean} live departure arrival today`, keys, { limit: 5 });
}

// ── YouTube Transcript (Supadata optional) ────────────────────────────────────

export async function runYouTubeTranscript(videoUrl: string, keys: ApiKeysMap): Promise<string> {
  if (!keys.supadata) {
    return 'Supadata API key not configured. Add it in Settings → API Keys to extract YouTube transcripts.';
  }
  const res = await fetch(
    `https://api.supadata.ai/v1/youtube/transcript?url=${encodeURIComponent(videoUrl)}&text=true`,
    { headers: { 'x-api-key': keys.supadata } },
  );
  if (!res.ok) {
    throw new Error(`Transcript lookup failed (${res.status})`);
  }
  const json = (await res.json()) as { content?: string };
  return (json.content || 'No transcript available.').slice(0, 5000);
}
