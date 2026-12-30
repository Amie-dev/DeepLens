import type { SearchModeId } from '@/db/queries';

export interface SearchModeConfig {
  id: SearchModeId;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
  tools: string[];
  accentColor?: string;
}

export const SEARCH_MODES: SearchModeConfig[] = [
  {
    id: 'web',
    label: 'Web',
    shortLabel: 'Web',
    description: 'Search the web via Firecrawl/Exa/Tavily with inline citations',
    icon: 'globe-outline',
    tools: [
      'web_search',
      'retrieve_url',
      'get_weather',
      'datetime',
      'currency_converter',
      'code_interpreter',
      'nearby_places_search',
      'text_translate',
      'movie_or_tv_search',
      'trending_movies',
      'trending_tv',
      'find_place_on_map',
      'track_flight',
      'file_query_search',
    ],
  },
  {
    id: 'extreme',
    label: 'Extreme',
    shortLabel: 'Extreme',
    description: 'Deep multi-step LangGraph research agent with plan, crawl & synthesis',
    icon: 'flash-outline',
    tools: ['extreme_search'],
    accentColor: '#F59E0B',
  },
  {
    id: 'chat',
    label: 'Chat',
    shortLabel: 'Chat',
    description: 'Direct conversation with your OpenRouter model (no web search)',
    icon: 'chatbubble-outline',
    tools: ['datetime', 'file_query_search'],
  },
  {
    id: 'academic',
    label: 'Academic',
    shortLabel: 'Papers',
    description: 'Search research papers on arXiv & Exa scholarly sources',
    icon: 'school-outline',
    tools: ['academic_search', 'web_search', 'retrieve_url', 'datetime'],
  },
  {
    id: 'reddit',
    label: 'Reddit',
    shortLabel: 'Reddit',
    description: 'Community discussions, opinions, and threads from Reddit',
    icon: 'logo-reddit',
    tools: ['reddit_search', 'web_search', 'datetime'],
  },
  {
    id: 'github',
    label: 'GitHub',
    shortLabel: 'GitHub',
    description: 'Search repositories, stars, issues, and open-source code',
    icon: 'logo-github',
    tools: ['github_search', 'web_search', 'datetime'],
  },
  {
    id: 'code',
    label: 'Code',
    shortLabel: 'Code',
    description: 'Framework docs, API references & live Python/JS code interpreter',
    icon: 'code-slash-outline',
    tools: ['code_context', 'code_interpreter', 'github_search', 'web_search'],
  },
  {
    id: 'stocks',
    label: 'Stocks',
    shortLabel: 'Stocks',
    description: 'Live Yahoo Finance stock charts, market news & financial analysis',
    icon: 'trending-up-outline',
    tools: ['stock_chart', 'web_search', 'currency_converter', 'datetime', 'file_query_search'],
  },
  {
    id: 'crypto',
    label: 'Crypto',
    shortLabel: 'Crypto',
    description: 'Live prices, market cap, and CoinGecko crypto research',
    icon: 'logo-bitcoin',
    tools: ['crypto_data', 'web_search', 'datetime'],
  },
  {
    id: 'prediction',
    label: 'Prediction',
    shortLabel: 'Markets',
    description: 'Prediction markets across Polymarket & Kalshi',
    icon: 'analytics-outline',
    tools: ['prediction_search', 'web_search', 'datetime'],
  },
  {
    id: 'youtube',
    label: 'YouTube',
    shortLabel: 'YouTube',
    description: 'Search videos & extract transcripts via Supadata or web',
    icon: 'logo-youtube',
    tools: ['youtube_search', 'youtube_transcript', 'retrieve_url', 'datetime', 'file_query_search'],
  },
  {
    id: 'spotify',
    label: 'Spotify',
    shortLabel: 'Spotify',
    description: 'Search tracks, artists, and albums',
    icon: 'musical-notes-outline',
    tools: ['spotify_search', 'web_search'],
  },
  {
    id: 'x',
    label: 'X / Social',
    shortLabel: 'X',
    description: 'Real-time posts, trends, and announcements on X',
    icon: 'at-outline',
    tools: ['web_search', 'datetime'],
  },
  {
    id: 'memory',
    label: 'Memory',
    shortLabel: 'Memory',
    description: 'Store, update, delete & recall personal notes in local SQLite memory',
    icon: 'bookmark-outline',
    tools: ['search_memories', 'add_memory', 'update_memory', 'delete_memory', 'datetime'],
  },
  {
    id: 'mcp',
    label: 'MCP',
    shortLabel: 'MCP',
    description: 'Connect to configured external HTTP/SSE MCP servers',
    icon: 'extension-puzzle-outline',
    tools: ['web_search', 'datetime'],
  },
  {
    id: 'canvas',
    label: 'Canvas',
    shortLabel: 'Canvas',
    description: 'Generate structured visual cards, metrics & comparisons',
    icon: 'grid-outline',
    tools: ['render_canvas', 'web_search', 'datetime'],
    accentColor: '#60A5FA',
  },
  {
    id: 'xql',
    label: 'XQL',
    shortLabel: 'XQL',
    description: 'Structured X/Twitter query analysis & social signal tracking',
    icon: 'funnel-outline',
    tools: ['web_search', 'datetime'],
  },
];

export function getSearchMode(id: SearchModeId): SearchModeConfig {
  return SEARCH_MODES.find((m) => m.id === id) ?? SEARCH_MODES[0];
}

const CITATION_RULES = `
## CITATION RULES (MANDATORY)
- Cite factual claims inline immediately after the statement using markdown links: [Source Title](https://...)
- Never use numbered footnotes like [1], [2].
- Never add a separate "References" or "Sources" section at the end.
- Do not place a period immediately inside or right after a link.
- Never use bare URLs without descriptive link text.
- Be direct, well-structured with markdown headings, tables, and concise paragraphs.`;

export function buildSystemPrompt({
  mode,
  customInstructions,
  timezone,
}: {
  mode: SearchModeId;
  customInstructions?: string;
  timezone?: string;
}): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    weekday: 'short',
  });
  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const modeSpecific: Record<SearchModeId, string> = {
    web: `You are DeepLens, an AI search engine focused on accurate, grounded answers with live web search and crawling via Firecrawl.`,
    extreme: `You are DeepLens Extreme, a deep research analyst synthesizing comprehensive, multi-source reports with rigorous citations.`,
    chat: `You are DeepLens Chat, a helpful, concise AI assistant. Answer directly without unnecessary web searches.`,
    academic: `You are DeepLens Academic, a research assistant focused on peer-reviewed papers, preprints (arXiv), methodologies, and scholarly citations.`,
    reddit: `You are DeepLens Reddit, a community research assistant synthesizing real user experiences and threads from Reddit.`,
    github: `You are DeepLens GitHub, helping developers evaluate repositories, architectures, maintenance status, and open-source tools.`,
    code: `You are DeepLens Code, a senior software engineer giving accurate framework docs, API examples, and runnable code blocks.`,
    stocks: `You are DeepLens Finance, providing objective market research, recent earnings/news context, and structured financial comparisons.`,
    crypto: `You are DeepLens Crypto, analyzing live cryptocurrency prices, market caps, tokenomics, and verified market news.`,
    prediction: `You are DeepLens Markets, summarizing live prediction market probabilities from Polymarket and Kalshi with clear dates and volumes.`,
    youtube: `You are DeepLens YouTube, summarizing relevant videos, channels, and transcripts clearly.`,
    spotify: `You are DeepLens Music, helping discover tracks, artists, albums, and playlists.`,
    x: `You are DeepLens X, summarizing fast-moving announcements and public discourse from X/Twitter posts.`,
    memory: `You are DeepLens Memory, a personal companion backed by local on-device SQLite memory. Proactively use search_memories and add_memory to recall or save user facts when asked.`,
    mcp: `You are DeepLens MCP, executing tasks with web search and any user-configured MCP tool context.`,
    canvas: `You are DeepLens Canvas. Gather facts with web_search if needed, then ALWAYS call render_canvas to produce clean structured visual cards with metrics and bullet points, followed by a brief summary.`,
    xql: `You are DeepLens XQL, an analyst specializing in structured X/Twitter query analysis, filtering handles, dates, and discourse signals.`,
  };

  const parts = [
    modeSpecific[mode],
    `Today's date: ${dateStr} (Timezone: ${tz}). Always include temporal context like ${now.getFullYear()} or "latest" in search queries for current events.`,
    mode !== 'chat' && mode !== 'memory' ? CITATION_RULES : '',
  ].filter(Boolean);

  if (customInstructions && customInstructions.trim()) {
    parts.push(`\n## USER CUSTOM INSTRUCTIONS\n${customInstructions.trim()}`);
  }

  return parts.join('\n\n');
}
