import { AIMessage, type BaseMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import type { StructuredToolInterface } from '@langchain/core/tools';
import { ChatOpenRouter } from '@langchain/openrouter';
import { z } from 'zod';

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

export interface CreateOpenRouterModelOptions {
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  streaming?: boolean;
}

export function createOpenRouterChatModel({
  apiKey,
  model,
  temperature = 0.3,
  maxTokens = 4096,
}: CreateOpenRouterModelOptions): ChatOpenRouter {
  return new ChatOpenRouter({
    model,
    apiKey,
    temperature,
    maxTokens,
    siteUrl: 'https://scira.ai',
    siteName: 'Scira Mobile',
  });
}

function serializeToolSchema(tool: StructuredToolInterface): Record<string, unknown> {
  const schema = tool.schema as unknown;
  if (schema && typeof schema === 'object') {
    // Zod v4 schema -> JSON Schema
    if ('_zod' in (schema as Record<string, unknown>)) {
      try {
        const json = z.toJSONSchema(schema as z.ZodType) as Record<string, unknown>;
        return json;
      } catch {
        // fallback below
      }
    }
    if ('type' in (schema as Record<string, unknown>)) {
      return schema as Record<string, unknown>;
    }
  }
  return { type: 'object', properties: {} };
}

function toOpenRouterMessages(messages: BaseMessage[]): Array<Record<string, unknown>> {
  return messages.map((msg) => {
    if (msg instanceof SystemMessage) {
      return { role: 'system', content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content) };
    }
    if (msg instanceof HumanMessage) {
      return { role: 'user', content: msg.content };
    }
    if (msg instanceof ToolMessage) {
      return {
        role: 'tool',
        tool_call_id: msg.tool_call_id,
        content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
      };
    }
    if (msg instanceof AIMessage) {
      const out: Record<string, unknown> = {
        role: 'assistant',
        content: typeof msg.content === 'string' ? msg.content : '',
      };
      if (msg.tool_calls && msg.tool_calls.length > 0) {
        out.tool_calls = msg.tool_calls.map((tc) => ({
          id: tc.id || `call_${Math.random().toString(36).slice(2, 10)}`,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.args ?? {}),
          },
        }));
      }
      return out;
    }
    return {
      role: 'user',
      content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
    };
  });
}

function safeParseArgs(raw: string | undefined): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const FREE_FALLBACK_MODELS = [
  'openrouter/free',
  'nvidia/nemotron-3.5-lightning:free',
  'particle-ai/particle-1:free',
  'prime-intellect/intellect-4:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
];

async function fetchOpenRouterOnce({
  apiKey,
  model,
  bodyBase,
  signal,
}: {
  apiKey: string;
  model: string;
  bodyBase: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; status: number; rawText: string }> {
  const res = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://scira.ai',
      'X-Title': 'Scira Mobile',
    },
    body: JSON.stringify({ ...bodyBase, model }),
    signal,
  });
  const rawText = await res.text();
  return { ok: res.ok, status: res.status, rawText };
}

/**
 * Hermes / React Native-safe OpenRouter chat completion call that speaks
 * standard LangChain BaseMessage / AIMessage / StructuredToolInterface types
 * directly over React Native's native fetch() — bypassing OpenAI SDK
 * polyfill/header bugs on Hermes. Automatically falls back across free models
 * when OpenRouter returns 429/502/503 on a `:free` model.
 */
export async function callOpenRouterMessages({
  apiKey,
  model,
  messages,
  tools,
  temperature = 0.3,
  maxTokens = 4096,
  signal,
}: {
  apiKey: string;
  model: string;
  messages: BaseMessage[];
  tools?: StructuredToolInterface[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<AIMessage> {
  const bodyBase: Record<string, unknown> = {
    messages: toOpenRouterMessages(messages),
    temperature,
    max_tokens: maxTokens,
  };

  if (tools && tools.length > 0) {
    bodyBase.tools = tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description || t.name,
        parameters: serializeToolSchema(t),
      },
    }));
    bodyBase.tool_choice = 'auto';
  }

  const isFree = model.endsWith(':free') || model === 'openrouter/free';
  const candidates = isFree
    ? [model, ...FREE_FALLBACK_MODELS.filter((m) => m !== model)]
    : [model];

  let lastStatus = 0;
  let lastRaw = '';
  let responseJson: {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
    }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
    error?: { message?: string };
  } | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const result = await fetchOpenRouterOnce({
      apiKey,
      model: candidate,
      bodyBase,
      signal,
    });
    lastStatus = result.status;
    lastRaw = result.rawText;

    if (result.ok) {
      responseJson = JSON.parse(result.rawText);
      break;
    }

    // Retry on rate limit / temporary provider overload for free models
    const shouldRetry = isFree && (result.status === 429 || result.status === 502 || result.status === 503);
    if (!shouldRetry || i === candidates.length - 1) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
  }

  if (!responseJson) {
    let detail = lastRaw.slice(0, 260);
    try {
      const errJson = JSON.parse(lastRaw) as { error?: { message?: string } };
      if (errJson?.error?.message) detail = errJson.error.message;
    } catch {
      // keep raw snippet
    }
    throw new Error(`OpenRouter error (${lastStatus}): ${detail}`);
  }

  const json = responseJson;

  if (json.error?.message) {
    throw new Error(`OpenRouter error: ${json.error.message}`);
  }

  const msg = json.choices?.[0]?.message;
  const content = typeof msg?.content === 'string' ? msg.content : '';
  const toolCalls = (msg?.tool_calls ?? [])
    .filter((tc) => Boolean(tc?.function?.name))
    .map((tc) => ({
      id: tc.id || `call_${Math.random().toString(36).slice(2, 10)}`,
      name: tc.function!.name!,
      args: safeParseArgs(tc.function?.arguments),
      type: 'tool_call' as const,
    }));

  return new AIMessage({
    content,
    tool_calls: toolCalls.length > 0 ? toolCalls : undefined,
    usage_metadata: json.usage
      ? {
          input_tokens: json.usage.prompt_tokens ?? 0,
          output_tokens: json.usage.completion_tokens ?? 0,
          total_tokens: json.usage.total_tokens ?? 0,
        }
      : undefined,
  });
}

export async function generateChatTitle({
  apiKey,
  model,
  userMessage,
}: {
  apiKey: string;
  model: string;
  userMessage: string;
}): Promise<string> {
  try {
    const res = await callOpenRouterMessages({
      apiKey,
      model,
      messages: [
        new SystemMessage(
          'Generate a concise 3-6 word title for this search query. No quotes, no trailing punctuation, plain text only.',
        ),
        new HumanMessage(userMessage.slice(0, 240)),
      ],
      temperature: 0.2,
      maxTokens: 24,
    });
    const text = typeof res.content === 'string' ? res.content : '';
    const cleaned = text.replace(/["'`]/g, '').replace(/[.!?]+$/, '').trim();
    return cleaned.slice(0, 60) || userMessage.slice(0, 48);
  } catch {
    return userMessage.trim().slice(0, 48) || 'New Search';
  }
}
