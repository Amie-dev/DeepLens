import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SquashToggle } from '@/components/motion/SquashToggle';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useApp } from '@/contexts/AppContext';
import {
  deleteMcpServer,
  listMcpServers,
  type McpServerRow,
  saveMcpServer,
  toggleMcpServer,
  updateMcpDisabledTools,
  updateMcpServerTestStatus,
} from '@/db/queries';
import { deleteMcpServerSecret, setMcpServerSecret } from '@/security/keys';
import { discoverMcpTools, type McpToolDefinition } from '@/ai/mcp-client';

export default function McpServersScreen() {
  const { colors } = useApp();
  const [servers, setServers] = useState<McpServerRow[]>([]);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [authType, setAuthType] = useState<'none' | 'bearer' | 'header'>('none');
  const [headerName, setHeaderName] = useState('X-API-Key');
  const [secret, setSecret] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<Record<string, { ok: boolean; msg: string; tools?: McpToolDefinition[] }>>({});

  const load = useCallback(async () => {
    setServers(await listMcpServers());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleAdd = async () => {
    if (!name.trim() || !url.trim()) {
      Alert.alert('Missing fields', 'Please enter a server name and URL.');
      return;
    }
    if (!/^https?:\/\//.test(url.trim())) {
      Alert.alert('Invalid URL', 'URL must start with http:// or https://');
      return;
    }
    const id = await saveMcpServer({
      name: name.trim(),
      transport_type: 'http',
      url: url.trim(),
      auth_type: authType,
      header_name: authType === 'header' ? headerName.trim() : null,
      is_enabled: true,
    });
    if (authType !== 'none' && secret.trim()) {
      await setMcpServerSecret(id, secret.trim());
    }
    setName('');
    setUrl('');
    setSecret('');
    setAuthType('none');
    await load();
  };

  const handleTest = async (server: McpServerRow) => {
    setTestingId(server.id);
    try {
      const { tools } = await discoverMcpTools(server);
      await updateMcpServerTestStatus(server.id, null);
      setDiscovered((prev) => ({
        ...prev,
        [server.id]: {
          ok: true,
          msg: `Connected! Discovered ${tools.length} tool(s).`,
          tools,
        },
      }));
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.';
      await updateMcpServerTestStatus(server.id, msg);
      setDiscovered((prev) => ({
        ...prev,
        [server.id]: {
          ok: false,
          msg,
        },
      }));
      await load();
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleTool = async (server: McpServerRow, toolName: string, enable: boolean) => {
    let disabled: string[] = [];
    try {
      disabled = JSON.parse(server.disabled_tools_json) as string[];
    } catch {
      disabled = [];
    }
    const set = new Set(disabled);
    if (enable) {
      set.delete(toolName);
    } else {
      set.add(toolName);
    }
    await updateMcpDisabledTools(server.id, Array.from(set));
    await load();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.label, { color: colors.textMuted }]}>ADD MCP SERVER (HTTP / SSE)</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Server name (e.g. Context7, Linear)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder="https://mcp.example.com/mcp"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <View style={styles.authRow}>
          {(['none', 'bearer', 'header'] as const).map((type) => {
            const active = authType === type;
            return (
              <Pressable
                key={type}
                onPress={() => setAuthType(type)}
                style={[
                  styles.authPill,
                  {
                    backgroundColor: active ? colors.accent : colors.surfaceElevated,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.accentText : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {type.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {authType === 'header' && (
          <TextInput
            value={headerName}
            onChangeText={setHeaderName}
            placeholder="Header name (e.g. X-API-Key)"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
        )}
        {authType !== 'none' && (
          <TextInput
            value={secret}
            onChangeText={setSecret}
            placeholder={authType === 'bearer' ? 'Bearer token (encrypted)' : 'Header value (encrypted)'}
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            autoCapitalize="none"
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
        )}
        <Pressable
          onPress={() => {
            void handleAdd();
          }}
          style={[styles.addBtn, { backgroundColor: colors.accent }]}
        >
          <Ionicons name="add-circle-outline" size={16} color={colors.accentText} />
          <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 13 }}>
            Save MCP Server
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={servers}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.textMuted }]}>
            No MCP servers configured yet. Add any HTTP/SSE MCP server to use its tools inside MCP mode.
          </Text>
        }
        renderItem={({ item }) => {
          const status = discovered[item.id];
          return (
            <View
              style={[
                styles.serverCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.serverTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.serverName, { color: colors.text }]}>{item.name}</Text>
                  <Text style={[styles.serverUrl, { color: colors.textMuted }]} numberOfLines={1}>
                    {item.url}
                  </Text>
                </View>
                <SquashToggle
                  value={item.is_enabled === 1}
                  onValueChange={async (v) => {
                    await toggleMcpServer(item.id, v);
                    await load();
                  }}
                />
              </View>

              <View style={styles.serverActions}>
                <Pressable
                  onPress={() => {
                    void handleTest(item);
                  }}
                  style={[
                    styles.actionBtn,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1 },
                  ]}
                >
                  {testingId === item.id ? (
                    <ActivityIndicator size="small" color={colors.text} />
                  ) : (
                    <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                      Test & Discover Tools
                    </Text>
                  )}
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await deleteMcpServer(item.id);
                    await deleteMcpServerSecret(item.id);
                    await load();
                  }}
                  style={[styles.actionBtn, { backgroundColor: colors.dangerSoft }]}
                >
                  <Ionicons name="trash-outline" size={14} color={colors.danger} />
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>
                    Remove
                  </Text>
                </Pressable>
              </View>

              {status && (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, color: status.ok ? colors.success : colors.danger }}>
                    {status.msg}
                  </Text>
                  {status.tools && status.tools.length > 0 && (
                    <View style={{ gap: 4 }}>
                      {status.tools.map((t) => {
                        let disabled: string[] = [];
                        try {
                          disabled = JSON.parse(item.disabled_tools_json) as string[];
                        } catch {
                          disabled = [];
                        }
                        const isToolEnabled = !disabled.includes(t.name);
                        return (
                          <View
                            key={t.name}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              paddingVertical: 2,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                color: isToolEnabled ? colors.text : colors.textMuted,
                                flex: 1,
                              }}
                              numberOfLines={1}
                            >
                              {t.name}
                            </Text>
                            <SquashToggle
                              value={isToolEnabled}
                              onValueChange={(v) => {
                                void handleToggleTool(item, t.name, v);
                              }}
                            />
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  formCard: { margin: 14, padding: 14, borderRadius: 14, borderWidth: 1, gap: 9 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  authRow: { flexDirection: 'row', gap: 8 },
  authPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  list: { paddingHorizontal: 14, gap: 10, paddingBottom: 30 },
  empty: { textAlign: 'center', paddingTop: 32, fontSize: 13, paddingHorizontal: 24 },
  serverCard: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 10 },
  serverTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  serverName: { fontSize: 15, fontWeight: '700' },
  serverUrl: { fontSize: 12, marginTop: 2 },
  serverActions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
});
