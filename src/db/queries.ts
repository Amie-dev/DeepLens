import { getDatabase } from './client';
import type { SQLiteDatabase } from 'expo-sqlite';

export function generateLocalId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`;
}

export type SearchModeId =
  | 'web'
  | 'chat'
  | 'extreme'
  | 'academic'
  | 'reddit'
  | 'github'
  | 'stocks'
  | 'crypto'
  | 'prediction'
  | 'youtube'
  | 'spotify'
  | 'code'
  | 'x'
  | 'xql'
  | 'memory'
  | 'mcp'
  | 'canvas';

export interface ChatRow {
  id: string;
  title: string;
  mode: SearchModeId;
  model: string;
  is_pinned: number;
  created_at: number;
  updated_at: number;
}

export interface MessageRow {
  id: string;
  chat_id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  parts_json: string;
  attachments_json: string;
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  completion_time: number | null;
  created_at: number;
}

export interface MemoryRow {
  id: string;
  content: string;
  category: string;
  created_at: number;
  updated_at: number;
}

export interface LookoutRow {
  id: string;
  title: string;
  prompt: string;
  search_mode: SearchModeId;
  frequency: 'once' | 'daily' | 'weekly' | 'monthly';
  status: 'active' | 'paused' | 'archived';
  last_run_at: number | null;
  last_run_chat_id: string | null;
  run_history_json: string;
  created_at: number;
  updated_at: number;
}

export interface McpServerRow {
  id: string;
  name: string;
  transport_type: 'http' | 'sse';
  url: string;
  auth_type: 'none' | 'bearer' | 'header';
  header_name: string | null;
  is_enabled: number;
  disabled_tools_json: string;
  last_tested_at: number | null;
  last_error: string | null;
  created_at: number;
  updated_at: number;
}

export interface ApiKeyMetaRow {
  provider: string;
  is_configured: number;
  last_tested_at: number | null;
  last_test_ok: number | null;
  updated_at: number;
}

async function resolveDb(db?: SQLiteDatabase): Promise<SQLiteDatabase> {
  return db ?? getDatabase();
}

// ── Chats ─────────────────────────────────────────────────────────────────────

export async function listChats(
  db?: SQLiteDatabase,
  search?: string,
  modeFilter?: SearchModeId | 'all',
): Promise<ChatRow[]> {
  const d = await resolveDb(db);
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (modeFilter && modeFilter !== 'all') {
    conditions.push('mode = ?');
    params.push(modeFilter);
  }
  if (search && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push('(title LIKE ? OR id IN (SELECT chat_id FROM messages WHERE content LIKE ?))');
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return d.getAllAsync<ChatRow>(
    `SELECT * FROM chats ${whereClause} ORDER BY is_pinned DESC, updated_at DESC LIMIT 200`,
    ...params,
  );
}

export async function getChat(chatId: string, db?: SQLiteDatabase): Promise<ChatRow | null> {
  const d = await resolveDb(db);
  return d.getFirstAsync<ChatRow>('SELECT * FROM chats WHERE id = ?', chatId);
}

export async function createChat(
  params: { id?: string; title?: string; mode: SearchModeId; model: string },
  db?: SQLiteDatabase,
): Promise<ChatRow> {
  const d = await resolveDb(db);
  const now = Date.now();
  const id = params.id ?? generateLocalId('chat');
  const title = params.title ?? 'New Search';
  await d.runAsync(
    `INSERT INTO chats (id, title, mode, model, is_pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    id,
    title,
    params.mode,
    params.model,
    now,
    now,
  );
  return {
    id,
    title,
    mode: params.mode,
    model: params.model,
    is_pinned: 0,
    created_at: now,
    updated_at: now,
  };
}

export async function updateChatTitle(chatId: string, title: string, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('UPDATE chats SET title = ?, updated_at = ? WHERE id = ?', title, Date.now(), chatId);
}

export async function toggleChatPin(chatId: string, isPinned: boolean, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('UPDATE chats SET is_pinned = ?, updated_at = ? WHERE id = ?', isPinned ? 1 : 0, Date.now(), chatId);
}

export async function updateChatModeAndModel(
  chatId: string,
  mode: SearchModeId,
  model: string,
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync(
    'UPDATE chats SET mode = ?, model = ?, updated_at = ? WHERE id = ?',
    mode,
    model,
    Date.now(),
    chatId,
  );
}

export async function deleteChat(chatId: string, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('DELETE FROM chats WHERE id = ?', chatId);
}

export async function deleteAllChats(db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('DELETE FROM chats');
}

// ── Messages ──────────────────────────────────────────────────────────────────

export async function listMessages(chatId: string, db?: SQLiteDatabase): Promise<MessageRow[]> {
  const d = await resolveDb(db);
  return d.getAllAsync<MessageRow>(
    'SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC',
    chatId,
  );
}

export async function saveMessage(
  msg: Omit<MessageRow, 'created_at'> & { created_at?: number },
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  const createdAt = msg.created_at ?? Date.now();
  await d.runAsync(
    `INSERT OR REPLACE INTO messages
     (id, chat_id, role, content, parts_json, attachments_json, model, input_tokens, output_tokens, total_tokens, completion_time, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    msg.id,
    msg.chat_id,
    msg.role,
    msg.content,
    msg.parts_json,
    msg.attachments_json,
    msg.model,
    msg.input_tokens,
    msg.output_tokens,
    msg.total_tokens,
    msg.completion_time,
    createdAt,
  );
  await d.runAsync('UPDATE chats SET updated_at = ? WHERE id = ?', Date.now(), msg.chat_id);
}

// ── Preferences ───────────────────────────────────────────────────────────────

export async function getPreference<T>(key: string, fallback: T, db?: SQLiteDatabase): Promise<T> {
  const d = await resolveDb(db);
  const row = await d.getFirstAsync<{ value_json: string }>(
    'SELECT value_json FROM preferences WHERE key = ?',
    key,
  );
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

export async function setPreference<T>(key: string, value: T, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync(
    `INSERT INTO preferences (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    key,
    JSON.stringify(value),
    Date.now(),
  );
}

// ── Custom Instructions ───────────────────────────────────────────────────────

export async function getCustomInstructions(
  db?: SQLiteDatabase,
): Promise<{ content: string; enabled: boolean }> {
  const d = await resolveDb(db);
  const row = await d.getFirstAsync<{ content: string; enabled: number }>(
    'SELECT content, enabled FROM custom_instructions WHERE id = ?',
    'default',
  );
  if (!row) return { content: '', enabled: true };
  return { content: row.content, enabled: row.enabled === 1 };
}

export async function saveCustomInstructions(
  content: string,
  enabled: boolean,
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync(
    `INSERT INTO custom_instructions (id, content, enabled, updated_at)
     VALUES ('default', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET content = excluded.content, enabled = excluded.enabled, updated_at = excluded.updated_at`,
    content,
    enabled ? 1 : 0,
    Date.now(),
  );
}

// ── Memories ──────────────────────────────────────────────────────────────────

export async function listMemories(db?: SQLiteDatabase, category?: string): Promise<MemoryRow[]> {
  const d = await resolveDb(db);
  if (category && category !== 'all') {
    return d.getAllAsync<MemoryRow>(
      'SELECT * FROM memories WHERE category = ? ORDER BY updated_at DESC',
      category,
    );
  }
  return d.getAllAsync<MemoryRow>('SELECT * FROM memories ORDER BY updated_at DESC');
}

function toFtsQuery(raw: string): string {
  const terms = raw
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .filter((t) => t.length > 1)
    .slice(0, 8);
  return terms.map((t) => `"${t}"*`).join(' OR ');
}

export async function searchMemoriesDb(query: string, limit = 10, db?: SQLiteDatabase): Promise<MemoryRow[]> {
  const d = await resolveDb(db);
  const trimmed = query.trim();
  if (!trimmed) {
    return d.getAllAsync<MemoryRow>('SELECT * FROM memories ORDER BY updated_at DESC LIMIT ?', limit);
  }

  // Prefer FTS5 BM25 ranked search when available
  const ftsQuery = toFtsQuery(trimmed);
  if (ftsQuery) {
    try {
      const ftsRows = await d.getAllAsync<MemoryRow>(
        `SELECT m.* FROM memories m
         JOIN memories_fts fts ON m.rowid = fts.rowid
         WHERE memories_fts MATCH ?
         ORDER BY bm25(memories_fts), m.updated_at DESC
         LIMIT ?`,
        ftsQuery,
        limit,
      );
      if (ftsRows.length > 0) return ftsRows;
    } catch {
      // Fallback to LIKE below
    }
  }

  const tokens = trimmed.split(/\s+/).filter((t) => t.length > 1).slice(0, 6);
  if (tokens.length === 0) {
    return d.getAllAsync<MemoryRow>('SELECT * FROM memories ORDER BY updated_at DESC LIMIT ?', limit);
  }
  const clauses = tokens.map(() => 'content LIKE ?').join(' OR ');
  const params = tokens.map((t) => `%${t}%`);
  return d.getAllAsync<MemoryRow>(
    `SELECT * FROM memories WHERE ${clauses} ORDER BY updated_at DESC LIMIT ?`,
    ...params,
    limit,
  );
}

export async function addMemoryDb(
  content: string,
  category = 'general',
  db?: SQLiteDatabase,
): Promise<MemoryRow> {
  const d = await resolveDb(db);
  const trimmed = content.trim();
  // Deduplicate exact case-insensitive matches locally
  const existing = await d.getFirstAsync<MemoryRow>(
    'SELECT * FROM memories WHERE LOWER(TRIM(content)) = LOWER(?) LIMIT 1',
    trimmed,
  );
  if (existing) {
    return existing;
  }
  const now = Date.now();
  const id = generateLocalId('mem');
  await d.runAsync(
    'INSERT INTO memories (id, content, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    id,
    trimmed,
    category,
    now,
    now,
  );
  return { id, content: trimmed, category, created_at: now, updated_at: now };
}

export async function updateMemoryDb(
  id: string,
  content: string,
  category: string,
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync(
    'UPDATE memories SET content = ?, category = ?, updated_at = ? WHERE id = ?',
    content.trim(),
    category.trim() || 'general',
    Date.now(),
    id,
  );
}

export async function deleteMemoryDb(id: string, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('DELETE FROM memories WHERE id = ?', id);
}

// ── Lookouts ──────────────────────────────────────────────────────────────────

export async function listLookouts(db?: SQLiteDatabase): Promise<LookoutRow[]> {
  const d = await resolveDb(db);
  return d.getAllAsync<LookoutRow>('SELECT * FROM lookouts ORDER BY updated_at DESC');
}

export async function createLookout(
  params: { title: string; prompt: string; search_mode: SearchModeId; frequency: LookoutRow['frequency'] },
  db?: SQLiteDatabase,
): Promise<LookoutRow> {
  const d = await resolveDb(db);
  const now = Date.now();
  const id = generateLocalId('lk');
  await d.runAsync(
    `INSERT INTO lookouts (id, title, prompt, search_mode, frequency, status, run_history_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', '[]', ?, ?)`,
    id,
    params.title,
    params.prompt,
    params.search_mode,
    params.frequency,
    now,
    now,
  );
  return {
    id,
    title: params.title,
    prompt: params.prompt,
    search_mode: params.search_mode,
    frequency: params.frequency,
    status: 'active',
    last_run_at: null,
    last_run_chat_id: null,
    run_history_json: '[]',
    created_at: now,
    updated_at: now,
  };
}

export async function updateLookoutRun(
  id: string,
  chatId: string,
  status: 'success' | 'error',
  error?: string,
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  const existing = await d.getFirstAsync<{ run_history_json: string }>(
    'SELECT run_history_json FROM lookouts WHERE id = ?',
    id,
  );
  const history = existing ? (JSON.parse(existing.run_history_json) as Array<Record<string, unknown>>) : [];
  history.unshift({ runAt: new Date().toISOString(), chatId, status, ...(error ? { error } : {}) });
  await d.runAsync(
    'UPDATE lookouts SET last_run_at = ?, last_run_chat_id = ?, run_history_json = ?, updated_at = ? WHERE id = ?',
    Date.now(),
    chatId,
    JSON.stringify(history.slice(0, 30)),
    Date.now(),
    id,
  );
}

export async function deleteLookout(id: string, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('DELETE FROM lookouts WHERE id = ?', id);
}

// ── MCP Servers ───────────────────────────────────────────────────────────────

export async function listMcpServers(db?: SQLiteDatabase): Promise<McpServerRow[]> {
  const d = await resolveDb(db);
  return d.getAllAsync<McpServerRow>('SELECT * FROM mcp_servers ORDER BY created_at DESC');
}

export async function saveMcpServer(
  server: {
    id?: string;
    name: string;
    transport_type: 'http' | 'sse';
    url: string;
    auth_type: 'none' | 'bearer' | 'header';
    header_name?: string | null;
    is_enabled?: boolean;
  },
  db?: SQLiteDatabase,
): Promise<string> {
  const d = await resolveDb(db);
  const now = Date.now();
  const id = server.id ?? generateLocalId('mcp');
  await d.runAsync(
    `INSERT INTO mcp_servers (id, name, transport_type, url, auth_type, header_name, is_enabled, disabled_tools_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       transport_type = excluded.transport_type,
       url = excluded.url,
       auth_type = excluded.auth_type,
       header_name = excluded.header_name,
       is_enabled = excluded.is_enabled,
       updated_at = excluded.updated_at`,
    id,
    server.name,
    server.transport_type,
    server.url,
    server.auth_type,
    server.header_name ?? null,
    server.is_enabled === false ? 0 : 1,
    now,
    now,
  );
  return id;
}

export async function toggleMcpServer(id: string, enabled: boolean, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('UPDATE mcp_servers SET is_enabled = ?, updated_at = ? WHERE id = ?', enabled ? 1 : 0, Date.now(), id);
}

export async function updateMcpServerTestStatus(
  id: string,
  lastError: string | null,
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync(
    'UPDATE mcp_servers SET last_tested_at = ?, last_error = ?, updated_at = ? WHERE id = ?',
    Date.now(),
    lastError,
    Date.now(),
    id,
  );
}

export async function updateMcpDisabledTools(
  id: string,
  disabledTools: string[],
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync(
    'UPDATE mcp_servers SET disabled_tools_json = ?, updated_at = ? WHERE id = ?',
    JSON.stringify(disabledTools),
    Date.now(),
    id,
  );
}

export async function deleteMcpServer(id: string, db?: SQLiteDatabase): Promise<void> {
  const d = await resolveDb(db);
  await d.runAsync('DELETE FROM mcp_servers WHERE id = ?', id);
}

// ── API Key Metadata ──────────────────────────────────────────────────────────

export async function upsertApiKeyMeta(
  provider: string,
  isConfigured: boolean,
  lastTestOk?: boolean | null,
  db?: SQLiteDatabase,
): Promise<void> {
  const d = await resolveDb(db);
  const now = Date.now();
  await d.runAsync(
    `INSERT INTO api_key_meta (provider, is_configured, last_tested_at, last_test_ok, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(provider) DO UPDATE SET
       is_configured = excluded.is_configured,
       last_tested_at = COALESCE(excluded.last_tested_at, api_key_meta.last_tested_at),
       last_test_ok = COALESCE(excluded.last_test_ok, api_key_meta.last_test_ok),
       updated_at = excluded.updated_at`,
    provider,
    isConfigured ? 1 : 0,
    lastTestOk !== undefined ? now : null,
    lastTestOk === undefined || lastTestOk === null ? null : lastTestOk ? 1 : 0,
    now,
  );
}

export async function listApiKeyMeta(db?: SQLiteDatabase): Promise<ApiKeyMetaRow[]> {
  const d = await resolveDb(db);
  return d.getAllAsync<ApiKeyMetaRow>('SELECT * FROM api_key_meta');
}
