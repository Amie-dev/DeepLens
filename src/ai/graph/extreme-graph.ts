import { Annotation, END, START, StateGraph } from '@langchain/langgraph/web';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { callOpenRouterMessages } from '@/ai/openrouter';
import { buildSystemPrompt } from '@/ai/groups';
import { type ApiKeysMap, runRetrieveUrl, runWebSearch } from '@/ai/tools/providers';
import type { GraphStreamEvent, SourceItem } from './types';

interface ResearchPlanStep {
  title: string;
  todos: string[];
}

interface CrawledDoc {
  title: string;
  url: string;
  content: string;
  favicon?: string;
}

const ExtremeGraphState = Annotation.Root({
  question: Annotation<string>({ reducer: (_c, n) => n, default: () => '' }),
  round: Annotation<number>({ reducer: (_c, n) => n, default: () => 0 }),
  plan: Annotation<ResearchPlanStep[]>({ reducer: (_c, n) => n, default: () => [] }),
  queries: Annotation<string[]>({ reducer: (_c, n) => n, default: () => [] }),
  sources: Annotation<SourceItem[]>({ reducer: (_c, n) => n, default: () => [] }),
  crawledDocs: Annotation<CrawledDoc[]>({ reducer: (_c, n) => n, default: () => [] }),
  finalAnswer: Annotation<string>({ reducer: (_c, n) => n, default: () => '' }),
});

export interface RunExtremeSearchParams {
  question: string;
  model: string;
  keys: ApiKeysMap;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  customInstructions?: string;
  signal?: AbortSignal;
  onEvent: (event: GraphStreamEvent) => void;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (typeof c === 'string' ? c : (c as { text?: string })?.text || ''))
      .join('');
  }
  return '';
}

/**
 * Multi-round iterative Extreme Search StateGraph:
 *   START → plan → search → crawl → evaluate → (search round 2 if gaps, else synthesize) → END
 */
export async function runExtremeSearchGraph(params: RunExtremeSearchParams): Promise<void> {
  const startedAt = Date.now();
  const openrouterKey = params.keys.openrouter;
  if (!openrouterKey) {
    params.onEvent({
      type: 'error',
      message: 'OpenRouter API key is required for Extreme Search. Add it in Settings → API Keys.',
    });
    return;
  }

  const checkAbort = () => {
    if (params.signal?.aborted) {
      throw new Error('Extreme Search stopped by user.');
    }
  };

  let collectedSources: SourceItem[] = [];
  let tokenStats: { inputTokens?: number; outputTokens?: number; totalTokens?: number } = {};

  const graph = new StateGraph(ExtremeGraphState)
    .addNode('planNode', async (state) => {
      checkAbort();
      params.onEvent({
        type: 'extreme',
        data: { kind: 'plan', status: { title: 'Planning deep research...' } },
      });

      const currentYear = new Date().getFullYear();
      const prompt = `You are DeepLens Extreme Search's research planner.
Break down the user's question into a focused research plan with 3-4 concrete web search queries.
Include temporal context (${currentYear}) where appropriate.

Respond ONLY with valid JSON:
{
  "plan": [{ "title": "Short step title", "todos": ["subtask 1", "subtask 2"] }],
  "queries": ["query 1", "query 2", "query 3", "query 4"]
}

User question: "${state.question}"`;

      const res = await callOpenRouterMessages({
        apiKey: openrouterKey,
        model: params.model,
        messages: [new HumanMessage(prompt)],
        temperature: 0.2,
        maxTokens: 900,
        signal: params.signal,
      });
      const parsed = parseJsonObject(extractText(res.content));

      const plan: ResearchPlanStep[] = Array.isArray(parsed?.plan)
        ? (parsed.plan as ResearchPlanStep[]).slice(0, 4)
        : [
            { title: 'Broad Web Discovery', todos: ['Search authoritative primary sources'] },
            { title: 'Deep Crawl & Verification', todos: ['Extract full page content via Firecrawl'] },
            { title: 'Gap Check & Synthesis', todos: ['Cross-check claims and write cited report'] },
          ];

      const queries: string[] = Array.isArray(parsed?.queries)
        ? (parsed.queries as string[]).filter((q) => typeof q === 'string' && q.trim()).slice(0, 4)
        : [
            `${state.question} ${currentYear}`,
            `${state.question} analysis overview`,
            `${state.question} latest updates`,
          ];

      params.onEvent({
        type: 'extreme',
        data: {
          kind: 'plan',
          status: { title: `Research plan ready (${queries.length} queries)` },
          plan,
        },
      });

      return { plan, queries, round: 1 };
    })
    .addNode('searchNode', async (state) => {
      checkAbort();
      const seenUrls = new Set<string>(state.sources.map((s) => s.url));
      const sources: SourceItem[] = [...state.sources];
      const offset = state.round > 1 ? 10 : 0;

      for (let i = 0; i < state.queries.length; i++) {
        checkAbort();
        const query = state.queries[i];
        const queryId = `q_${offset + i}`;

        params.onEvent({
          type: 'extreme',
          data: {
            kind: 'query',
            queryId,
            query,
            index: i,
            total: state.queries.length,
            status: 'started',
          },
        });

        try {
          const results = await runWebSearch(query, params.keys, { limit: 5 });
          for (const r of results) {
            if (r.url && !seenUrls.has(r.url)) {
              seenUrls.add(r.url);
              sources.push(r);
              params.onEvent({
                type: 'extreme',
                data: { kind: 'source', queryId, source: r },
              });
            }
          }
          params.onEvent({
            type: 'extreme',
            data: {
              kind: 'query',
              queryId,
              query,
              index: i,
              total: state.queries.length,
              status: 'completed',
            },
          });
        } catch {
          params.onEvent({
            type: 'extreme',
            data: {
              kind: 'query',
              queryId,
              query,
              index: i,
              total: state.queries.length,
              status: 'error',
            },
          });
        }
      }

      collectedSources = sources;
      params.onEvent({ type: 'sources', sources });

      return { sources };
    })
    .addNode('crawlNode', async (state) => {
      checkAbort();
      const alreadyCrawled = new Set(state.crawledDocs.map((d) => d.url));
      const candidates = state.sources.filter((s) => !alreadyCrawled.has(s.url)).slice(0, 3);
      if (candidates.length === 0) {
        return {};
      }

      params.onEvent({
        type: 'extreme',
        data: {
          kind: 'thinking',
          thinkingId: `crawl_r${state.round}`,
          thought: `Deep-crawling ${candidates.length} sources via Firecrawl (round ${state.round}) to verify facts and gather full context.`,
          nextStep: state.round === 1 ? 'Check for information gaps' : 'Synthesize report',
        },
      });

      const newDocs: CrawledDoc[] = [];
      for (let i = 0; i < candidates.length; i++) {
        checkAbort();
        const src = candidates[i];
        try {
          const doc = await runRetrieveUrl(src.url, params.keys);
          const entry: CrawledDoc = {
            title: doc.title || src.title,
            url: doc.url,
            content: doc.content.slice(0, 4000),
            favicon: src.favicon,
          };
          newDocs.push(entry);
          params.onEvent({
            type: 'extreme',
            data: {
              kind: 'content',
              queryId: `crawl_r${state.round}_${i}`,
              content: {
                title: entry.title,
                url: entry.url,
                text: entry.content.slice(0, 220),
                favicon: entry.favicon,
              },
            },
          });
        } catch {
          // Skip failed URL
        }
      }

      return { crawledDocs: [...state.crawledDocs, ...newDocs] };
    })
    .addNode('evaluateNode', async (state) => {
      checkAbort();
      if (state.round >= 2 || state.sources.length >= 12) {
        return { queries: [], round: state.round + 1 };
      }

      const evalPrompt = `You evaluated ${state.sources.length} sources for: "${state.question}".
Are there critical missing facts or angles that need 1-2 follow-up search queries?
Respond ONLY with JSON: {"followUpQueries": ["..."]} (empty array [] if coverage is already sufficient).`;

      try {
        const res = await callOpenRouterMessages({
          apiKey: openrouterKey,
          model: params.model,
          messages: [new HumanMessage(evalPrompt)],
          temperature: 0.2,
          maxTokens: 300,
          signal: params.signal,
        });
        const parsed = parseJsonObject(extractText(res.content));
        const followUps = Array.isArray(parsed?.followUpQueries)
          ? (parsed.followUpQueries as string[]).filter((q) => typeof q === 'string' && q.trim()).slice(0, 2)
          : [];
        if (followUps.length > 0) {
          params.onEvent({
            type: 'extreme',
            data: {
              kind: 'thinking',
              thinkingId: 'gap_check',
              thought: `Identified ${followUps.length} follow-up angle(s) for deeper verification.`,
              nextStep: 'Run follow-up search round',
            },
          });
        }
        return { queries: followUps, round: state.round + 1 };
      } catch {
        return { queries: [], round: state.round + 1 };
      }
    })
    .addNode('synthesizeNode', async (state) => {
      checkAbort();
      const systemPrompt = buildSystemPrompt({
        mode: 'extreme',
        customInstructions: params.customInstructions,
      });

      const sourceDigest = state.sources
        .slice(0, 18)
        .map(
          (s, idx) =>
            `Source ${idx + 1}: ${s.title}\nURL: ${s.url}\nSnippet: ${s.snippet || 'N/A'}`,
        )
        .join('\n\n');

      const crawledDigest = state.crawledDocs
        .map(
          (d, idx) =>
            `Crawled Page ${idx + 1}: ${d.title}\nURL: ${d.url}\nContent:\n${d.content}`,
        )
        .join('\n\n---\n\n');

      const conversationContext = (params.history ?? [])
        .slice(-4)
        .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
        .join('\n');

      const synthRes = await callOpenRouterMessages({
        apiKey: openrouterKey,
        model: params.model,
        messages: [
          new SystemMessage(systemPrompt),
          new HumanMessage(`${conversationContext ? `Recent conversation:\n${conversationContext}\n\n` : ''}Research Question: ${state.question}

## Discovered Sources (${state.sources.length})
${sourceDigest || 'No sources discovered.'}

## Deep-Crawled Full Content
${crawledDigest || 'No full pages crawled.'}

Write a comprehensive, deeply researched, well-structured markdown report answering the question.
Use inline citations like [Source Title](URL) directly after factual claims. Include markdown comparison tables where helpful. Do not invent facts not supported by the sources.`),
        ],
        temperature: 0.3,
        maxTokens: 4096,
        signal: params.signal,
      });

      const finalAnswer = extractText(synthRes.content);
      if (synthRes.usage_metadata) {
        tokenStats = {
          inputTokens: synthRes.usage_metadata.input_tokens,
          outputTokens: synthRes.usage_metadata.output_tokens,
          totalTokens: synthRes.usage_metadata.total_tokens,
        };
      }
      params.onEvent({ type: 'text_replace', text: finalAnswer });

      params.onEvent({
        type: 'extreme',
        data: {
          kind: 'done',
          summary: `Completed deep research across ${state.sources.length} sources (${state.crawledDocs.length} crawled).`,
        },
      });

      return { finalAnswer };
    })
    .addEdge(START, 'planNode')
    .addEdge('planNode', 'searchNode')
    .addEdge('searchNode', 'crawlNode')
    .addEdge('crawlNode', 'evaluateNode')
    .addConditionalEdges('evaluateNode', (state) => {
      if (state.queries.length > 0 && state.round <= 2) {
        return 'searchNode';
      }
      return 'synthesizeNode';
    })
    .addEdge('synthesizeNode', END)
    .compile();

  try {
    const result = await graph.invoke({
      question: params.question,
      round: 0,
      plan: [],
      queries: [],
      sources: [],
      crawledDocs: [],
      finalAnswer: '',
    });

    params.onEvent({
      type: 'finish',
      content: result.finalAnswer,
      sources: collectedSources,
      inputTokens: tokenStats.inputTokens,
      outputTokens: tokenStats.outputTokens,
      totalTokens: tokenStats.totalTokens,
      completionTime: (Date.now() - startedAt) / 1000,
    });
  } catch (err) {
    console.error('[extreme-graph] error:', err);
    params.onEvent({
      type: 'error',
      message: err instanceof Error ? err.message : 'Extreme Search failed.',
    });
  }
}
