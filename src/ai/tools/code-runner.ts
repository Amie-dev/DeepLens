import type { RichCardData, SourceItem } from '@/ai/graph/types';

// ── Stock Chart Lookup (Yahoo Finance public v8 chart API, no key needed) ─────

export async function runStockChart(symbol: string): Promise<{
  summary: string;
  card: RichCardData;
  source: SourceItem;
}> {
  const ticker = symbol.trim().toUpperCase();
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1mo&interval=1d`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'SciraMobile/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Stock lookup failed for ${ticker} (${res.status})`);
  }
  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          symbol?: string;
          shortName?: string;
          longName?: string;
          currency?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
        };
        indicators?: {
          quote?: Array<{ close?: Array<number | null> }>;
        };
      }>;
    };
  };

  const result = json.chart?.result?.[0];
  if (!result?.meta?.regularMarketPrice) {
    throw new Error(`No market data found for ticker "${ticker}".`);
  }

  const meta = result.meta;
  const price = meta.regularMarketPrice!;
  const prevClose = meta.chartPreviousClose ?? price;
  const changePercent = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
  const closes = (result.indicators?.quote?.[0]?.close ?? [])
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const points = closes.slice(-20);
  const name = meta.shortName || meta.longName || ticker;
  const currency = meta.currency || 'USD';

  const card: RichCardData = {
    kind: 'stock',
    symbol: meta.symbol || ticker,
    name,
    price,
    currency,
    changePercent,
    points: points.length > 1 ? points : [prevClose, price],
    high: meta.regularMarketDayHigh,
    low: meta.regularMarketDayLow,
  };

  const summary = `${name} (${card.symbol}): ${price.toFixed(2)} ${currency} (${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}% over 1M). High: ${meta.regularMarketDayHigh?.toFixed(2) ?? 'N/A'}, Low: ${meta.regularMarketDayLow?.toFixed(2) ?? 'N/A'}.`;

  return {
    summary,
    card,
    source: {
      title: `${name} (${card.symbol}) Stock Quote`,
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(card.symbol)}`,
      snippet: summary,
      source: 'yahoo-finance',
    },
  };
}

// ── Code Interpreter (Piston public sandbox API for Python / JS) ──────────────

export async function runCodeInterpreter(
  code: string,
  language: 'python' | 'javascript' = 'python',
): Promise<{
  summary: string;
  card: RichCardData;
}> {
  const version = language === 'python' ? '3.10.0' : '18.15.0';
  const res = await fetch('https://emkc.org/api/v2/piston/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      language,
      version,
      files: [{ content: code }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Code sandbox returned ${res.status}`);
  }

  const json = (await res.json()) as {
    run?: { stdout?: string; stderr?: string; code?: number; output?: string };
  };

  const stdout = (json.run?.stdout || json.run?.output || '').trim();
  const stderr = (json.run?.stderr || '').trim();
  const exitCode = json.run?.code ?? 0;

  return {
    summary: `Exit ${exitCode}\nStdout:\n${stdout || '(empty)'}${stderr ? `\nStderr:\n${stderr}` : ''}`,
    card: {
      kind: 'code',
      language,
      code,
      stdout,
      stderr: stderr || undefined,
      exitCode,
    },
  };
}

// ── Nearby Places Search (OpenStreetMap Nominatim) ────────────────────────────

export async function runNearbyPlaces(
  placeType: string,
  location: string,
): Promise<SourceItem[]> {
  const q = `${placeType} near ${location}`;
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=6`,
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
    url: `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=16/${p.lat}/${p.lon}`,
    snippet: p.display_name,
    source: 'openstreetmap',
  }));
}
