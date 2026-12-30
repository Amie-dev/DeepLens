export interface OpenRouterModel {
  id: string;
  label: string;
  provider: string;
  description: string;
  vision?: boolean;
  reasoning?: boolean;
  fast?: boolean;
  free?: boolean;
  contextLabel?: string;
}

export const OPENROUTER_MODELS: OpenRouterModel[] = [
  // ── Free OpenRouter Models ──────────────────────────────────────────────────
  {
    id: 'openrouter/free',
    label: 'Free Models Router',
    provider: 'OpenRouter',
    description: 'Auto-routes to an available free model (200K ctx)',
    free: true,
    fast: true,
    contextLabel: '200K',
  },
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    label: 'Nemotron 3.5 Lightning',
    provider: 'NVIDIA',
    description: 'Top used free model • 70 t/s • 610ms • 1M ctx',
    free: true,
    fast: true,
    contextLabel: '1M',
  },
  {
    id: 'z-ai/glm-5.3:free',
    label: 'GLM 5.3',
    provider: 'Z.ai',
    description: 'Strong reasoning & deep research • 44 t/s • 1M ctx',
    free: true,
    reasoning: true,
    contextLabel: '1M',
  },
  {
    id: 'particle-ai/particle-1:free',
    label: 'Particle-1',
    provider: 'Particle AI',
    description: 'Balanced free flagship • 53 t/s • 767ms • 1M ctx',
    free: true,
    fast: true,
    contextLabel: '1M',
  },
  {
    id: 'recursive/flint-v1.1:free',
    label: 'Flint 1.1',
    provider: 'Recursive',
    description: 'General purpose free model • 31 t/s • 262K ctx',
    free: true,
    contextLabel: '262K',
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    label: 'Nemotron 3 Ultra 550B',
    provider: 'NVIDIA',
    description: 'Ultra-fast MoE • 171 t/s • 703ms • 1M ctx',
    free: true,
    fast: true,
    reasoning: true,
    contextLabel: '1M',
  },
  {
    id: 'scaledown/toolcall:free',
    label: 'ScaleDown Toolcall',
    provider: 'ScaleDown',
    description: 'Built for tool calling & agent loops • 1M ctx',
    free: true,
    contextLabel: '1M',
  },
  {
    id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    label: 'Nemotron 3 Nano Omni 30B',
    provider: 'NVIDIA',
    description: 'Fast multimodal reasoning • 52 t/s • 485ms • 256K ctx',
    free: true,
    vision: true,
    reasoning: true,
    fast: true,
    contextLabel: '256K',
  },
  {
    id: 'prime-intellect/intellect-4:free',
    label: 'INTELLECT-4',
    provider: 'Prime Intellect',
    description: 'Very fast • 195 t/s • 318ms • 1M ctx',
    free: true,
    fast: true,
    reasoning: true,
    contextLabel: '1M',
  },
  {
    id: 'liquid/lfm-3-1.7b:free',
    label: 'LFM3-1.7B',
    provider: 'LiquidAI',
    description: 'Tiny & fast • 172 t/s • 393ms • 262K ctx',
    free: true,
    fast: true,
    contextLabel: '262K',
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    label: 'Gemma 4 26B A4B',
    provider: 'Google',
    description: 'Efficient Google MoE • 37 t/s • 262K ctx',
    free: true,
    contextLabel: '262K',
  },
  {
    id: 'google/gemma-4-31b-it:free',
    label: 'Gemma 4 31B',
    provider: 'Google',
    description: 'Dense Google Gemma 4 • 29 t/s • 262K ctx',
    free: true,
    contextLabel: '262K',
  },
  {
    id: '~recursive/flint-latest:free',
    label: 'Flint Latest',
    provider: 'Recursive',
    description: 'Latest Recursive Flint free alias • 262K ctx',
    free: true,
    contextLabel: '262K',
  },
  {
    id: '~z-ai/glm-latest:free',
    label: 'GLM Latest',
    provider: 'Z.ai',
    description: 'Latest Z.ai GLM free alias • 1M ctx',
    free: true,
    contextLabel: '1M',
  },
  {
    id: 'perplexity/pplx-decider-flash-v1.3:free',
    label: 'Decider Flash V1.3',
    provider: 'Perplexity',
    description: 'Ultra-low latency router/decider • 160ms',
    free: true,
    fast: true,
  },
  {
    id: 'langchain/raven-1:free',
    label: 'raven-1',
    provider: 'LangChain',
    description: 'LangChain free model • 1.3s latency',
    free: true,
  },
  {
    id: 'antdigital/lingdt-decision-fast-1.0:free',
    label: 'LingDT Decision Fast 1.0',
    provider: 'Ant Digital',
    description: 'Fast decision model • 1.1s latency',
    free: true,
    fast: true,
  },
  {
    id: 'respan/span-01-lite:free',
    label: 'Span-01 Lite',
    provider: 'Respan',
    description: 'Free experimental model',
    free: true,
  },
  {
    id: '~perplexity/pplx-decider-flash-latest:free',
    label: 'Decider Flash Latest',
    provider: 'Perplexity',
    description: 'Latest Perplexity Decider Flash alias',
    free: true,
    fast: true,
  },
  {
    id: '~perplexity/pplx-decider-latest:free',
    label: 'Decider Latest',
    provider: 'Perplexity',
    description: 'Latest Perplexity Decider alias',
    free: true,
  },

  // ── Paid Flagship Models (BYOK OpenRouter Balance) ──────────────────────────
  {
    id: 'x-ai/grok-4.1-fast',
    label: 'Grok 4.1 Fast',
    provider: 'xAI',
    description: 'Fast multimodal default model (Scira default)',
    vision: true,
    fast: true,
  },
  {
    id: 'openai/gpt-4.1-mini',
    label: 'GPT-4.1 Mini',
    provider: 'OpenAI',
    description: 'Balanced speed, strong tool calling & citations',
    vision: true,
    fast: true,
  },
  {
    id: 'openai/gpt-4.1',
    label: 'GPT-4.1',
    provider: 'OpenAI',
    description: 'Flagship OpenAI model for research & coding',
    vision: true,
  },
  {
    id: 'openai/gpt-5',
    label: 'GPT-5',
    provider: 'OpenAI',
    description: 'Next-gen reasoning & agentic synthesis',
    vision: true,
    reasoning: true,
  },
  {
    id: 'anthropic/claude-sonnet-4.5',
    label: 'Claude Sonnet 4.5',
    provider: 'Anthropic',
    description: 'Excellent writing, research & tool reliability',
    vision: true,
  },
  {
    id: 'anthropic/claude-haiku-4.5',
    label: 'Claude Haiku 4.5',
    provider: 'Anthropic',
    description: 'Ultra-fast Anthropic model',
    vision: true,
    fast: true,
  },
  {
    id: 'anthropic/claude-opus-4.5',
    label: 'Claude Opus 4.5',
    provider: 'Anthropic',
    description: 'Deep analysis & complex synthesis',
    vision: true,
    reasoning: true,
  },
  {
    id: 'google/gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    provider: 'Google',
    description: 'Very fast long-context multimodal model',
    vision: true,
    fast: true,
  },
  {
    id: 'google/gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    provider: 'Google',
    description: 'Strong reasoning & massive context window',
    vision: true,
    reasoning: true,
  },
  {
    id: 'deepseek/deepseek-chat-v3-0324',
    label: 'DeepSeek V3',
    provider: 'DeepSeek',
    description: 'High quality open-weight model at low cost',
    fast: true,
  },
  {
    id: 'deepseek/deepseek-r1',
    label: 'DeepSeek R1',
    provider: 'DeepSeek',
    description: 'Open-weight reasoning model',
    reasoning: true,
  },
  {
    id: 'moonshotai/kimi-k2',
    label: 'Kimi K2',
    provider: 'Moonshot',
    description: 'Strong agentic tool-calling model',
  },
  {
    id: 'qwen/qwen3-235b-a22b',
    label: 'Qwen 3 235B',
    provider: 'Alibaba',
    description: 'Powerful multilingual MoE model',
    reasoning: true,
  },
];

export const DEFAULT_MODEL_ID = 'nvidia/nemotron-3.5-lightning:free';
export const DEFAULT_EXTREME_MODEL_ID = 'z-ai/glm-5.3:free';

export function getModelLabel(modelId: string): string {
  const found = OPENROUTER_MODELS.find((m) => m.id === modelId);
  if (found) return found.label;
  const parts = modelId.split('/');
  return parts[parts.length - 1] || modelId;
}
