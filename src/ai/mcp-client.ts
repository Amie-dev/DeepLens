import { type StructuredToolInterface, tool } from '@langchain/core/tools';
import { z } from 'zod';
import { listMcpServers, type McpServerRow } from '@/db/queries';
import { getMcpServerSecret } from '@/security/keys';
import type { ToolEventPart } from '@/ai/graph/types';

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

async function buildHeaders(server: McpServerRow): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (server.auth_type === 'bearer') {
    const token = await getMcpServerSecret(server.id);
    if (token) headers.Authorization = `Bearer ${token}`;
  } else if (server.auth_type === 'header' && server.header_name) {
    const secret = await getMcpServerSecret(server.id);
    if (secret) headers[server.header_name] = secret;
  }
  return headers;
}

async function rpcCall<T = unknown>(
  server: McpServerRow,
  method: string,
  params?: Record<string, unknown>,
  sessionId?: string | null,
): Promise<{ result: T; sessionId: string | null }> {
  const headers = await buildHeaders(server);
  if (sessionId) {
    headers['mcp-session-id'] = sessionId;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(server.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Math.floor(Math.random() * 1000000),
        method,
        ...(params ? { params } : {}),
      }),
      signal: controller.signal,
    });

    const newSessionId = res.headers.get('mcp-session-id') || sessionId || null;
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`MCP server returned ${res.status}: ${txt.slice(0, 140)}`);
    }

    const contentType = res.headers.get('content-type') || '';
    const raw = await res.text();

    let payload: { result?: T; error?: { message?: string; code?: number } } | null = null;

    if (contentType.includes('text/event-stream') || raw.includes('\ndata:') || raw.startsWith('data:')) {
      const lines = raw.split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        if (line.startsWith('data:')) {
          const dataStr = line.slice(5).trim();
          if (dataStr && dataStr !== '[DONE]') {
            try {
              payload = JSON.parse(dataStr);
              break;
            } catch {
              // continue scanning
            }
          }
        }
      }
    } else {
      payload = JSON.parse(raw);
    }

    if (!payload) {
      throw new Error('Empty or invalid JSON-RPC response from MCP server.');
    }
    if (payload.error) {
      throw new Error(payload.error.message || `MCP error ${payload.error.code ?? ''}`);
    }
    return { result: payload.result as T, sessionId: newSessionId };
  } finally {
    clearTimeout(timeout);
  }
}

export async function discoverMcpTools(server: McpServerRow): Promise<{
  tools: McpToolDefinition[];
  sessionId: string | null;
}> {
  let sessionId: string | null = null;
  try {
    const init = await rpcCall(server, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'scira-mobile', version: '1.0.0' },
    });
    sessionId = init.sessionId;
  } catch {
    // Some stateless HTTP MCP servers allow tools/list directly
  }

  const list = await rpcCall<{ tools?: McpToolDefinition[] }>(server, 'tools/list', {}, sessionId);
  return {
    tools: Array.isArray(list.result?.tools) ? list.result.tools : [],
    sessionId: list.sessionId,
  };
}

export async function callMcpTool(
  server: McpServerRow,
  toolName: string,
  args: Record<string, unknown>,
  sessionId?: string | null,
): Promise<string> {
  const res = await rpcCall<{
    content?: Array<{ type?: string; text?: string }>;
    structuredContent?: unknown;
  }>(server, 'tools/call', { name: toolName, arguments: args }, sessionId);

  if (Array.isArray(res.result?.content) && res.result.content.length > 0) {
    return res.result.content
      .map((c) => (typeof c.text === 'string' ? c.text : JSON.stringify(c)))
      .join('\n');
  }
  if (res.result?.structuredContent) {
    return JSON.stringify(res.result.structuredContent);
  }
  return JSON.stringify(res.result);
}

function safeSlug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20) || 'mcp';
}

export async function loadUserMcpTools(
  onToolEvent?: (event: ToolEventPart) => void,
): Promise<StructuredToolInterface[]> {
  const servers = (await listMcpServers()).filter((s) => s.is_enabled === 1);
  if (servers.length === 0) return [];

  const lcTools: StructuredToolInterface[] = [];

  for (const server of servers) {
    try {
      let disabled: string[] = [];
      try {
        disabled = JSON.parse(server.disabled_tools_json) as string[];
      } catch {
        disabled = [];
      }
      const disabledSet = new Set(disabled);
      const { tools, sessionId } = await discoverMcpTools(server);
      const prefix = safeSlug(server.name);

      for (const def of tools) {
        if (disabledSet.has(def.name)) continue;
        const qualifiedName = `${prefix}__${safeSlug(def.name)}`;

        lcTools.push(
          tool(
            async ({ argumentsJson }) => {
              const id = `mcp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
              onToolEvent?.({
                id,
                toolName: `${server.name}: ${def.name}`,
                status: 'running',
                query: argumentsJson?.slice(0, 80),
              });
              try {
                let parsedArgs: Record<string, unknown> = {};
                if (argumentsJson && argumentsJson.trim()) {
                  parsedArgs = JSON.parse(argumentsJson) as Record<string, unknown>;
                }
                const out = await callMcpTool(server, def.name, parsedArgs, sessionId);
                onToolEvent?.({
                  id,
                  toolName: `${server.name}: ${def.name}`,
                  status: 'completed',
                  summary: `Executed ${def.name}`,
                });
                return out.slice(0, 6000);
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'MCP tool failed';
                onToolEvent?.({
                  id,
                  toolName: `${server.name}: ${def.name}`,
                  status: 'error',
                  summary: msg,
                });
                return `Error: ${msg}`;
              }
            },
            {
              name: qualifiedName,
              description: `[MCP: ${server.name}] ${def.description || def.name}. Input JSON schema: ${JSON.stringify(def.inputSchema || {}).slice(0, 500)}`,
              schema: z.object({
                argumentsJson: z
                  .string()
                  .optional()
                  .describe('JSON string of arguments matching the tool input schema'),
              }),
            },
          ),
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to connect';
      onToolEvent?.({
        id: `mcp_err_${server.id}`,
        toolName: `MCP: ${server.name}`,
        status: 'error',
        summary: msg,
      });
    }
  }

  return lcTools;
}
