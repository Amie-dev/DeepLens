import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { callOpenRouterMessages } from '@/ai/openrouter';
import type { SearchModeId } from '@/db/queries';

export interface AutoRouterRoute {
  name: string;
  description: string;
  model: string;
}

export const DEFAULT_AUTO_ROUTES: AutoRouterRoute[] = [
  {
    name: 'coding',
    description: 'Programming, debugging, architecture, TypeScript, Python, APIs, algorithms',
    model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  },
  {
    name: 'reasoning',
    description: 'Complex math, logic, deep analysis, multi-step scientific or strategic problems',
    model: 'z-ai/glm-5.3:free',
  },
  {
    name: 'fast',
    description: 'Simple factual questions, quick lookups, summaries, translations, weather',
    model: 'prime-intellect/intellect-4:free',
  },
  {
    name: 'general',
    description: 'General web research, writing, comparisons, news, recommendations',
    model: 'nvidia/nemotron-3.5-lightning:free',
  },
];

export async function routeModelWithAutoRouter({
  apiKey,
  query,
  mode,
  fallbackModel,
}: {
  apiKey: string;
  query: string;
  mode: SearchModeId;
  fallbackModel: string;
}): Promise<{ model: string; route: string }> {
  try {
    const res = await callOpenRouterMessages({
      apiKey,
      model: 'nvidia/nemotron-3.5-lightning:free',
      messages: [
        new SystemMessage(`Pick the best route name for the user's request.
Routes:
${DEFAULT_AUTO_ROUTES.map((r) => `- ${r.name}: ${r.description}`).join('\n')}

Respond ONLY with JSON: {"route":"<route_name>"}`),
        new HumanMessage(`[mode=${mode}] ${query.slice(0, 300)}`),
      ],
      temperature: 0,
      maxTokens: 60,
    });

    const raw = typeof res.content === 'string' ? res.content : '';
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return { model: fallbackModel, route: 'general' };
    const parsed = JSON.parse(match[0]) as { route?: string };
    const matched = DEFAULT_AUTO_ROUTES.find((r) => r.name === parsed.route);
    return {
      model: matched?.model || fallbackModel,
      route: matched?.name || 'general',
    };
  } catch {
    return { model: fallbackModel, route: 'general' };
  }
}

export async function generateFollowUpQuestions({
  apiKey,
  model,
  question,
  answer,
}: {
  apiKey: string;
  model: string;
  question: string;
  answer: string;
}): Promise<string[]> {
  try {
    const res = await callOpenRouterMessages({
      apiKey,
      model: model || 'nvidia/nemotron-3.5-lightning:free',
      messages: [
        new SystemMessage(
          'Generate exactly 3 short, specific follow-up questions (max 10 words each) based on the Q&A. Respond ONLY with a JSON string array: ["q1","q2","q3"].',
        ),
        new HumanMessage(
          `Question: ${question.slice(0, 200)}\n\nAnswer snippet: ${answer.slice(0, 600)}`,
        ),
      ],
      temperature: 0.4,
      maxTokens: 160,
    });

    const raw = typeof res.content === 'string' ? res.content : '';
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return [];
    const arr = JSON.parse(match[0]) as unknown[];
    return arr
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 4)
      .slice(0, 3);
  } catch {
    return [];
  }
}
