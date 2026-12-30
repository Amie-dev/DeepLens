export interface SourceItem {
  title: string;
  url: string;
  snippet?: string;
  favicon?: string;
  publishedDate?: string;
  source?: string;
}

export type ExtremeEventPart =
  | {
      kind: 'plan';
      status: { title: string };
      plan?: Array<{ title: string; todos: string[] }>;
    }
  | {
      kind: 'query';
      queryId: string;
      query: string;
      index: number;
      total: number;
      status: 'started' | 'reading_content' | 'completed' | 'error';
    }
  | {
      kind: 'source';
      queryId: string;
      source: SourceItem;
    }
  | {
      kind: 'content';
      queryId: string;
      content: { title: string; url: string; text: string; favicon?: string };
    }
  | {
      kind: 'thinking';
      thinkingId: string;
      thought: string;
      nextStep?: string;
    }
  | {
      kind: 'done';
      summary: string;
    };

export interface ToolEventPart {
  id: string;
  toolName: string;
  status: 'running' | 'completed' | 'error';
  query?: string;
  summary?: string;
  sources?: SourceItem[];
}

export type RichCardData =
  | {
      kind: 'weather';
      location: string;
      tempC: number;
      feelsLikeC?: number;
      humidity?: number;
      windKmh?: number;
      condition: string;
    }
  | {
      kind: 'stock';
      symbol: string;
      name: string;
      price: number;
      currency: string;
      changePercent: number;
      points: number[];
      high?: number;
      low?: number;
    }
  | {
      kind: 'crypto';
      name: string;
      symbol: string;
      priceUsd: number;
      change24h: number;
      marketCapUsd?: number;
      points: number[];
    }
  | {
      kind: 'code';
      language: string;
      code: string;
      stdout: string;
      stderr?: string;
      exitCode: number;
    }
  | {
      kind: 'canvas';
      title: string;
      sections: Array<{
        heading: string;
        bullets?: string[];
        metrics?: Array<{ label: string; value: string }>;
      }>;
    };

export interface ChatMessagePart {
  type: 'text' | 'extreme' | 'tool' | 'sources' | 'rich' | 'error';
  text?: string;
  extreme?: ExtremeEventPart;
  tool?: ToolEventPart;
  sources?: SourceItem[];
  rich?: RichCardData;
  error?: string;
}

export type GraphStreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'text_replace'; text: string }
  | { type: 'extreme'; data: ExtremeEventPart }
  | { type: 'tool'; data: ToolEventPart }
  | { type: 'rich'; data: RichCardData }
  | { type: 'sources'; sources: SourceItem[] }
  | { type: 'auto_routed'; model: string; route: string }
  | { type: 'follow_ups'; questions: string[] }
  | {
      type: 'finish';
      content: string;
      sources: SourceItem[];
      inputTokens?: number;
      outputTokens?: number;
      totalTokens?: number;
      completionTime: number;
    }
  | { type: 'error'; message: string };
