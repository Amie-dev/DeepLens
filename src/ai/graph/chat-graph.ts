import { Annotation, END, START, StateGraph } from '@langchain/langgraph/web';
import { AIMessage, type BaseMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { callOpenRouterMessages } from '@/ai/openrouter';
import { buildSystemPrompt } from '@/ai/groups';
import { buildToolsForMode } from '@/ai/tools/registry';
import type { AttachedFileItem } from '@/ai/tools/extra-tools';
import { loadUserMcpTools } from '@/ai/mcp-client';
import type { ApiKeysMap } from '@/ai/tools/providers';
import type { SearchModeId } from '@/db/queries';
import type { GraphStreamEvent, SourceItem } from './types';

const ChatGraphState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (curr, next) => curr.concat(next),
    default: () => [],
  }),
  steps: Annotation<number>({
    reducer: (_curr, next) => next,
    default: () => 0,
  }),
});

export interface RunChatGraphParams {
  mode: SearchModeId;
  model: string;
  keys: ApiKeysMap;
  history: Array<{ role: 'user' | 'assistant'; content: string; images?: string[] }>;
  attachedFiles?: AttachedFileItem[];
  customInstructions?: string;
  maxSteps?: number;
  signal?: AbortSignal;
  onEvent: (event: GraphStreamEvent) => void;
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

function buildHumanMessage(text: string, images?: string[]): HumanMessage {
  if (!images || images.length === 0) {
    return new HumanMessage(text);
  }
  return new HumanMessage({
    content: [
      { type: 'text', text },
      ...images.map((url) => ({
        type: 'image_url' as const,
        image_url: { url },
      })),
    ],
  });
}

export async function runChatGraph(params: RunChatGraphParams): Promise<void> {
  const startedAt = Date.now();
  const openrouterKey = params.keys.openrouter;
  if (!openrouterKey) {
    params.onEvent({
      type: 'error',
      message: 'OpenRouter API key is missing. Go to Settings → API Keys to add your BYOK key.',
    });
    return;
  }

  const collectedSources: SourceItem[] = [];
  const baseTools = buildToolsForMode({
    mode: params.mode,
    keys: params.keys,
    attachedFiles: params.attachedFiles,
    collectedSources,
    onToolEvent: (data) => params.onEvent({ type: 'tool', data }),
    onRichData: (data) => params.onEvent({ type: 'rich', data }),
    onSources: (sources) => params.onEvent({ type: 'sources', sources }),
  });

  const mcpTools =
    params.mode === 'mcp'
      ? await loadUserMcpTools((data) => params.onEvent({ type: 'tool', data }))
      : [];

  const tools = [...baseTools, ...mcpTools];
  const toolMap = new Map<string, (typeof tools)[number]>();
  for (const t of tools) {
    toolMap.set(t.name, t);
  }

  const fileHint =
    params.attachedFiles && params.attachedFiles.length > 0
      ? `\n\nThe user attached ${params.attachedFiles.length} file(s): ${params.attachedFiles.map((f) => f.name).join(', ')}. Use the file_query_search tool to answer questions about them.`
      : '';

  const systemPrompt =
    buildSystemPrompt({
      mode: params.mode,
      customInstructions: params.customInstructions,
    }) + fileHint;

  const initialMessages: BaseMessage[] = [
    new SystemMessage(systemPrompt),
    ...params.history.map((m) =>
      m.role === 'user' ? buildHumanMessage(m.content, m.images) : new AIMessage(m.content),
    ),
  ];

  const maxSteps = params.maxSteps ?? (tools.length === 0 ? 1 : 4);

  const graph = new StateGraph(ChatGraphState)
    .addNode('agent', async (state) => {
      if (params.signal?.aborted) throw new Error('Generation stopped by user.');
      const response = await callOpenRouterMessages({
        apiKey: openrouterKey,
        model: params.model,
        messages: state.messages,
        tools: state.steps < maxSteps - 1 ? tools : tools.length > 0 && state.steps === 0 ? tools : undefined,
        temperature: params.mode === 'chat' ? 0.6 : 0.25,
        signal: params.signal,
      });
      return { messages: [response], steps: state.steps + 1 };
    })
    .addNode('tools', async (state) => {
      const last = state.messages[state.messages.length - 1];
      if (!(last instanceof AIMessage) || !last.tool_calls || last.tool_calls.length === 0) {
        return { messages: [] };
      }

      const toolMessages: ToolMessage[] = [];
      for (const call of last.tool_calls) {
        if (params.signal?.aborted) throw new Error('Generation stopped by user.');
        const matched = toolMap.get(call.name);
        if (!matched) {
          toolMessages.push(
            new ToolMessage({
              content: `Tool "${call.name}" is not available.`,
              tool_call_id: call.id || call.name,
            }),
          );
          continue;
        }
        try {
          const out = await matched.invoke(call.args as Record<string, unknown>);
          toolMessages.push(
            new ToolMessage({
              content: typeof out === 'string' ? out : JSON.stringify(out),
              tool_call_id: call.id || call.name,
            }),
          );
        } catch (err) {
          toolMessages.push(
            new ToolMessage({
              content: `Error executing ${call.name}: ${err instanceof Error ? err.message : 'Unknown error'}`,
              tool_call_id: call.id || call.name,
            }),
          );
        }
      }

      return { messages: toolMessages };
    })
    .addEdge(START, 'agent')
    .addConditionalEdges('agent', (state) => {
      const last = state.messages[state.messages.length - 1];
      if (
        last instanceof AIMessage &&
        last.tool_calls &&
        last.tool_calls.length > 0 &&
        state.steps < maxSteps
      ) {
        return 'tools';
      }
      return END;
    })
    .addEdge('tools', 'agent')
    .compile();

  try {
    const finalState = await graph.invoke({ messages: initialMessages, steps: 0 });
    const lastMsg = finalState.messages[finalState.messages.length - 1];
    const content = extractText(lastMsg?.content);
    const usage = (lastMsg as AIMessage | undefined)?.usage_metadata;

    params.onEvent({ type: 'text_replace', text: content });
    params.onEvent({
      type: 'finish',
      content,
      sources: collectedSources,
      inputTokens: usage?.input_tokens,
      outputTokens: usage?.output_tokens,
      totalTokens: usage?.total_tokens,
      completionTime: (Date.now() - startedAt) / 1000,
    });
  } catch (err) {
    console.error('[chat-graph] error:', err);
    params.onEvent({
      type: 'error',
      message: err instanceof Error ? err.message : 'Something went wrong while running the LangGraph agent.',
    });
  }
}
