import * as SecureStore from 'expo-secure-store';
import { upsertApiKeyMeta } from '@/db/queries';

export type ApiKeyProvider =
  | 'openrouter'
  | 'firecrawl'
  | 'exa'
  | 'tavily'
  | 'coingecko'
  | 'openweather'
  | 'tmdb'
  | 'github'
  | 'supadata'
  | 'spotify_token';

export interface ApiKeySpec {
  provider: ApiKeyProvider;
  label: string;
  required?: boolean;
  recommended?: boolean;
  placeholder: string;
  description: string;
  docsUrl: string;
}

export const API_KEY_SPECS: ApiKeySpec[] = [
  {
    provider: 'openrouter',
    label: 'OpenRouter API Key',
    required: true,
    placeholder: 'sk-or-v1-...',
    description: 'Powers all LLMs (GPT, Claude, Gemini, Grok, DeepSeek, Kimi, Qwen, free models).',
    docsUrl: 'https://openrouter.ai/keys',
  },
  {
    provider: 'firecrawl',
    label: 'Firecrawl API Key',
    required: true,
    recommended: true,
    placeholder: 'fc-...',
    description: 'Primary web search, page crawling, PDF scraping, and Extreme Search.',
    docsUrl: 'https://www.firecrawl.dev/app/api-keys',
  },
  {
    provider: 'exa',
    label: 'Exa AI API Key',
    recommended: true,
    placeholder: 'exa-...',
    description: 'Optional semantic web, academic paper, and code context search.',
    docsUrl: 'https://dashboard.exa.ai/api-keys',
  },
  {
    provider: 'tavily',
    label: 'Tavily API Key',
    placeholder: 'tvly-...',
    description: 'Optional fast web and financial news search fallback.',
    docsUrl: 'https://app.tavily.com/home',
  },
  {
    provider: 'github',
    label: 'GitHub Token',
    placeholder: 'ghp_...',
    description: 'Optional for higher rate limits in GitHub search mode.',
    docsUrl: 'https://github.com/settings/tokens',
  },
  {
    provider: 'openweather',
    label: 'OpenWeather API Key',
    placeholder: 'owm key',
    description: 'Optional (falls back to free Open-Meteo weather when unset).',
    docsUrl: 'https://openweathermap.org/api',
  },
  {
    provider: 'coingecko',
    label: 'CoinGecko API Key',
    placeholder: 'CG-...',
    description: 'Optional Pro key (falls back to CoinGecko public API when unset).',
    docsUrl: 'https://www.coingecko.com/en/api',
  },
  {
    provider: 'tmdb',
    label: 'TMDB API Key',
    placeholder: 'tmdb v3 key',
    description: 'Optional for movie & TV show search and trending cards.',
    docsUrl: 'https://www.themoviedb.org/settings/api',
  },
  {
    provider: 'supadata',
    label: 'Supadata API Key',
    placeholder: 'sd_...',
    description: 'Optional for YouTube video search & transcript extraction.',
    docsUrl: 'https://supadata.ai',
  },
  {
    provider: 'spotify_token',
    label: 'Spotify Access Token',
    placeholder: 'BQA...',
    description: 'Optional for Spotify track/artist/album search.',
    docsUrl: 'https://developer.spotify.com',
  },
];

function keyName(provider: ApiKeyProvider): string {
  return `scira_byok_${provider}`;
}

export async function getApiKey(provider: ApiKeyProvider): Promise<string | null> {
  try {
    const val = await SecureStore.getItemAsync(keyName(provider));
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export async function setApiKey(provider: ApiKeyProvider, value: string): Promise<void> {
  const trimmed = value.trim();
  if (!trimmed) {
    await deleteApiKey(provider);
    return;
  }
  await SecureStore.setItemAsync(keyName(provider), trimmed);
  await upsertApiKeyMeta(provider, true, null);
}

export async function deleteApiKey(provider: ApiKeyProvider): Promise<void> {
  await SecureStore.deleteItemAsync(keyName(provider));
  await upsertApiKeyMeta(provider, false, null);
}

export async function getAllApiKeys(): Promise<Partial<Record<ApiKeyProvider, string>>> {
  const result: Partial<Record<ApiKeyProvider, string>> = {};
  await Promise.all(
    API_KEY_SPECS.map(async ({ provider }) => {
      const val = await getApiKey(provider);
      if (val) result[provider] = val;
    }),
  );
  return result;
}

export async function setMcpServerSecret(serverId: string, secret: string): Promise<void> {
  if (!secret.trim()) {
    await SecureStore.deleteItemAsync(`scira_mcp_${serverId}`);
    return;
  }
  await SecureStore.setItemAsync(`scira_mcp_${serverId}`, secret.trim());
}

export async function getMcpServerSecret(serverId: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(`scira_mcp_${serverId}`);
  } catch {
    return null;
  }
}

export async function deleteMcpServerSecret(serverId: string): Promise<void> {
  await SecureStore.deleteItemAsync(`scira_mcp_${serverId}`).catch(() => {});
}

export async function testApiKey(
  provider: ApiKeyProvider,
  rawKey?: string,
): Promise<{ ok: boolean; message: string }> {
  const key = rawKey?.trim() || (await getApiKey(provider));
  if (!key) {
    return { ok: false, message: 'No key configured.' };
  }

  try {
    if (provider === 'openrouter') {
      const res = await fetch('https://openrouter.ai/api/v1/key', {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (res.ok) {
        await upsertApiKeyMeta(provider, true, true);
        return { ok: true, message: 'OpenRouter key is valid!' };
      }
      await upsertApiKeyMeta(provider, true, false);
      return { ok: false, message: `OpenRouter returned ${res.status}` };
    }

    if (provider === 'firecrawl') {
      const res = await fetch('https://api.firecrawl.dev/v2/search', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: 'hello', limit: 1 }),
      });
      if (res.ok) {
        await upsertApiKeyMeta(provider, true, true);
        return { ok: true, message: 'Firecrawl key is valid!' };
      }
      await upsertApiKeyMeta(provider, true, false);
      return { ok: false, message: `Firecrawl returned ${res.status}` };
    }

    if (provider === 'exa') {
      const res = await fetch('https://api.exa.ai/search', {
        method: 'POST',
        headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'test', numResults: 1 }),
      });
      const ok = res.ok;
      await upsertApiKeyMeta(provider, true, ok);
      return { ok, message: ok ? 'Exa key is valid!' : `Exa returned ${res.status}` };
    }

    if (provider === 'tavily') {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: key, query: 'test', max_results: 1 }),
      });
      const ok = res.ok;
      await upsertApiKeyMeta(provider, true, ok);
      return { ok, message: ok ? 'Tavily key is valid!' : `Tavily returned ${res.status}` };
    }

    await upsertApiKeyMeta(provider, true, true);
    return { ok: true, message: 'Key saved securely.' };
  } catch (err) {
    await upsertApiKeyMeta(provider, true, false);
    return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
  }
}
