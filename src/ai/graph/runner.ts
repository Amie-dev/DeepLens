import { getCustomInstructions, getPreference, searchMemoriesDb, type SearchModeId } from '@/db/queries';
import { getAllApiKeys } from '@/security/keys';
import { generateFollowUpQuestions, routeModelWithAutoRouter } from '@/ai/auto-router';
import type { AttachedFileItem } from '@/ai/tools/extra-tools';
import { runChatGraph } from './chat-graph';
import { runExtremeSearchGraph } from './extreme-graph';
import type { GraphStreamEvent } from './types';

export interface RunSearchAgentParams {
  mode: SearchModeId;
  model: string;
  history: Array<{ role: 'user' | 'assistant'; content: string; images?: string[] }>;
  attachedFiles?: AttachedFileItem[];
  signal?: AbortSignal;
  onEvent: (event: GraphStreamEvent) => void;
}

export async function runSearchAgent(params: RunSearchAgentParams): Promise<void> {
  const [keys, ci, autoRouterEnabled, autoMemoryEnabled] = await Promise.all([
    getAllApiKeys(),
    getCustomInstructions(),
    getPreference<boolean>('auto_router_enabled', false),
    getPreference<boolean>('auto_memory_enabled', true),
  ]);
  const lastUser = [...params.history].reverse().find((m) => m.role === 'user');
  const userText = lastUser?.content || '';

  // Auto-inject top relevant local SQLite FTS5 memories into every mode
  let memoryContext = '';
  if (autoMemoryEnabled) {
    try {
      const relevant = await searchMemoriesDb(userText, 5);
      if (relevant.length > 0) {
        memoryContext = `## SAVED LOCAL MEMORIES (ON-DEVICE SQLITE)\nUse these personal facts naturally when relevant:\n${relevant
          .map((m) => `- [${m.category}] ${m.content}`)
          .join('\n')}`;
      }
    } catch {
      // Non-fatal
    }
  }

  const customInstructions = [
    ci.enabled ? ci.content.trim() : '',
    memoryContext,
  ]
    .filter(Boolean)
    .join('\n\n') || undefined;

  let resolvedModel = params.model;
  if (autoRouterEnabled && keys.openrouter && userText) {
    const routed = await routeModelWithAutoRouter({
      apiKey: keys.openrouter,
      query: userText,
      mode: params.mode,
      fallbackModel: params.model,
    });
    resolvedModel = routed.model;
    params.onEvent({ type: 'auto_routed', model: routed.model, route: routed.route });
  }

  let finishedContent = '';
  const wrappedOnEvent = (event: GraphStreamEvent) => {
    if (event.type === 'finish') {
      finishedContent = event.content;
    }
    params.onEvent(event);
  };

  if (params.mode === 'extreme') {
    await runExtremeSearchGraph({
      question: userText,
      model: resolvedModel,
      keys,
      history: params.history.slice(0, -1),
      customInstructions,
      signal: params.signal,
      onEvent: wrappedOnEvent,
    });
  } else {
    await runChatGraph({
      mode: params.mode,
      model: resolvedModel,
      keys,
      history: params.history,
      attachedFiles: params.attachedFiles,
      customInstructions,
      signal: params.signal,
      onEvent: wrappedOnEvent,
    });
  }

  // Generate Scira-style follow-up question chips
  if (finishedContent && keys.openrouter && !params.signal?.aborted) {
    const questions = await generateFollowUpQuestions({
      apiKey: keys.openrouter,
      model: 'nvidia/nemotron-3.5-lightning:free',
      question: userText,
      answer: finishedContent,
    });
    if (questions.length > 0) {
      params.onEvent({ type: 'follow_ups', questions });
    }
  }
}
