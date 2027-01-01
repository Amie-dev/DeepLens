import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '@/contexts/AppContext';
import {
  API_KEY_SPECS,
  type ApiKeyProvider,
  deleteApiKey,
  getAllApiKeys,
  setApiKey,
  testApiKey,
} from '@/security/keys';
import {
  deleteAllChats,
  getCustomInstructions,
  getPreference,
  saveCustomInstructions,
  setPreference,
} from '@/db/queries';
import { getModelLabel } from '@/ai/models';
import { ModelPickerModal } from '@/components/Pickers';
import { SquashToggle } from '@/components/motion/SquashToggle';
import { HoldToConfirmButton } from '@/components/motion/HoldToConfirmButton';
import { useIsland } from '@/components/motion/DynamicIslandToast';

export default function SettingsScreen() {
  const {
    colors,
    themeMode,
    setThemeMode,
    defaultModel,
    setDefaultModel,
    extremeModel,
    setExtremeModel,
    refreshKeyStatus,
  } = useApp();
  const { showIsland } = useIsland();

  const [keys, setKeys] = useState<Partial<Record<ApiKeyProvider, string>>>({});
  const [drafts, setDrafts] = useState<Partial<Record<ApiKeyProvider, string>>>({});
  const [testing, setTesting] = useState<Partial<Record<ApiKeyProvider, boolean>>>({});
  const [testMessages, setTestMessages] = useState<
    Partial<Record<ApiKeyProvider, { ok: boolean; msg: string }>>
  >({});

  const [ciContent, setCiContent] = useState('');
  const [ciEnabled, setCiEnabled] = useState(true);
  const [autoRouter, setAutoRouter] = useState(false);
  const [autoMemory, setAutoMemory] = useState(true);
  const [modelPickerTarget, setModelPickerTarget] = useState<'default' | 'extreme' | null>(null);

  const load = useCallback(async () => {
    const [storedKeys, ci, ar, am] = await Promise.all([
      getAllApiKeys(),
      getCustomInstructions(),
      getPreference<boolean>('auto_router_enabled', false),
      getPreference<boolean>('auto_memory_enabled', true),
    ]);
    setKeys(storedKeys);
    setDrafts(storedKeys);
    setCiContent(ci.content);
    setCiEnabled(ci.enabled);
    setAutoRouter(ar);
    setAutoMemory(am);
    await refreshKeyStatus();
  }, [refreshKeyStatus]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleSaveKey = async (provider: ApiKeyProvider) => {
    const val = (drafts[provider] ?? '').trim();
    if (!val) {
      await deleteApiKey(provider);
      setKeys((prev) => ({ ...prev, [provider]: undefined }));
      setTestMessages((prev) => ({ ...prev, [provider]: undefined }));
    } else {
      await setApiKey(provider, val);
      setKeys((prev) => ({ ...prev, [provider]: val }));
      setTestMessages((prev) => ({ ...prev, [provider]: { ok: true, msg: 'Saved in SecureStore.' } }));
      showIsland({
        title: 'API Key Saved',
        subtitle: `${provider} encrypted on-device`,
        icon: 'shield-checkmark',
        tone: 'success',
      });
    }
    await refreshKeyStatus();
  };

  const handleTestKey = async (provider: ApiKeyProvider) => {
    setTesting((prev) => ({ ...prev, [provider]: true }));
    try {
      const res = await testApiKey(provider, drafts[provider]);
      setTestMessages((prev) => ({ ...prev, [provider]: { ok: res.ok, msg: res.message } }));
    } finally {
      setTesting((prev) => ({ ...prev, [provider]: false }));
    }
  };

  const handleClearHistory = async () => {
    await deleteAllChats();
    showIsland({
      title: 'History Cleared',
      subtitle: 'All local SQLite chats removed',
      icon: 'trash',
      tone: 'danger',
    });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* General Preferences */}
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>PREFERENCES</Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.prefRow}>
          <Text style={[styles.prefLabel, { color: colors.text }]}>Dark Mode</Text>
          <SquashToggle
            value={themeMode === 'dark'}
            onValueChange={(v) => {
              void setThemeMode(v ? 'dark' : 'light');
            }}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
        <Pressable
          style={styles.prefRow}
          onPress={() => setModelPickerTarget('default')}
        >
          <Text style={[styles.prefLabel, { color: colors.text }]}>Default Model</Text>
          <Text style={[styles.prefValue, { color: colors.textSecondary }]}>
            {getModelLabel(defaultModel)} ›
          </Text>
        </Pressable>
        <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
        <Pressable
          style={styles.prefRow}
          onPress={() => setModelPickerTarget('extreme')}
        >
          <Text style={[styles.prefLabel, { color: colors.text }]}>Extreme Search Model</Text>
          <Text style={[styles.prefValue, { color: colors.textSecondary }]}>
            {getModelLabel(extremeModel)} ›
          </Text>
        </Pressable>
        <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
        <View style={styles.prefRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.prefLabel, { color: colors.text }]}>Auto-Router Mode</Text>
            <Text style={{ fontSize: 11, color: colors.textMuted }}>
              Picks the best OpenRouter model per query automatically
            </Text>
          </View>
          <SquashToggle
            value={autoRouter}
            onValueChange={async (v) => {
              setAutoRouter(v);
              await setPreference('auto_router_enabled', v);
            }}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
        <View style={styles.prefRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.prefLabel, { color: colors.text }]}>Auto-Memory (SQLite FTS5)</Text>
            <Text style={{ fontSize: 11, color: colors.textMuted }}>
              Automatically recalls relevant local memories in every chat mode
            </Text>
          </View>
          <SquashToggle
            value={autoMemory}
            onValueChange={async (v) => {
              setAutoMemory(v);
              await setPreference('auto_memory_enabled', v);
            }}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
        <Pressable
          style={styles.prefRow}
          onPress={() => router.push('/mcp-servers')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="extension-puzzle-outline" size={16} color={colors.textSecondary} />
            <Text style={[styles.prefLabel, { color: colors.text }]}>MCP Servers</Text>
          </View>
          <Text style={[styles.prefValue, { color: colors.textSecondary }]}>Manage ›</Text>
        </Pressable>
      </View>

      {/* Custom Instructions */}
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>CUSTOM INSTRUCTIONS</Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
        <View style={styles.prefRow}>
          <Text style={[styles.prefLabel, { color: colors.text }]}>Enable Instructions</Text>
          <SquashToggle
            value={ciEnabled}
            onValueChange={async (v) => {
              setCiEnabled(v);
              await saveCustomInstructions(ciContent, v);
            }}
          />
        </View>
        <TextInput
          value={ciContent}
          onChangeText={setCiContent}
          placeholder="e.g. Always reply concisely with bullet points and code in TypeScript."
          placeholderTextColor={colors.textMuted}
          style={[styles.ciInput, { color: colors.text, borderColor: colors.border }]}
          multiline
        />
        <Pressable
          onPress={async () => {
            await saveCustomInstructions(ciContent, ciEnabled);
            Alert.alert('Saved', 'Custom instructions updated in SQLite.');
          }}
          style={[styles.saveBtn, { backgroundColor: colors.accent }]}
        >
          <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 13 }}>
            Save Instructions
          </Text>
        </Pressable>
      </View>

      {/* BYOK API Keys Vault */}
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
        BYOK API KEYS (ENCRYPTED IN SECURESTORE)
      </Text>
      <View style={styles.keysList}>
        {API_KEY_SPECS.map((spec) => {
          const configured = Boolean(keys[spec.provider]);
          const msg = testMessages[spec.provider];
          const isTesting = Boolean(testing[spec.provider]);

          return (
            <View
              key={spec.provider}
              style={[
                styles.keyCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.keyHeader}>
                <View style={styles.keyTitleRow}>
                  <Text style={[styles.keyTitle, { color: colors.text }]}>{spec.label}</Text>
                  {spec.required && (
                    <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
                      <Text style={[styles.badgeText, { color: colors.warning }]}>REQUIRED</Text>
                    </View>
                  )}
                  {configured && (
                    <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                  )}
                </View>
                <Text style={[styles.keyDesc, { color: colors.textMuted }]}>
                  {spec.description}
                </Text>
              </View>

              <TextInput
                value={drafts[spec.provider] ?? ''}
                onChangeText={(val) =>
                  setDrafts((prev) => ({ ...prev, [spec.provider]: val }))
                }
                placeholder={spec.placeholder}
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.keyInput, { color: colors.text, borderColor: colors.border }]}
              />

              <View style={styles.keyActions}>
                <Pressable
                  onPress={() => {
                    void handleSaveKey(spec.provider);
                  }}
                  style={[styles.keyBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '700' }}>
                    Save
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void handleTestKey(spec.provider);
                  }}
                  style={[
                    styles.keyBtn,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1 },
                  ]}
                >
                  {isTesting ? (
                    <ActivityIndicator size="small" color={colors.text} />
                  ) : (
                    <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                      Test Key
                    </Text>
                  )}
                </Pressable>
                {configured && (
                  <Pressable
                    onPress={async () => {
                      await deleteApiKey(spec.provider);
                      setKeys((prev) => ({ ...prev, [spec.provider]: undefined }));
                      setDrafts((prev) => ({ ...prev, [spec.provider]: '' }));
                      setTestMessages((prev) => ({ ...prev, [spec.provider]: undefined }));
                      await refreshKeyStatus();
                    }}
                    style={[styles.keyBtn, { backgroundColor: colors.dangerSoft }]}
                  >
                    <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>
                      Clear
                    </Text>
                  </Pressable>
                )}
              </View>

              {msg && (
                <Text
                  style={{
                    fontSize: 12,
                    color: msg.ok ? colors.success : colors.danger,
                  }}
                >
                  {msg.msg}
                </Text>
              )}
            </View>
          );
        })}
      </View>

      {/* Danger Zone */}
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>LOCAL STORAGE (SQLITE)</Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <HoldToConfirmButton
          label="Hold 1s to Clear All Chat History"
          holdingLabel="Keep holding to wipe…"
          icon="trash-outline"
          durationMs={1000}
          variant="danger"
          onConfirm={handleClearHistory}
        />
      </View>

      <Text style={[styles.footerNote, { color: colors.textMuted }]}>
        100% Standalone • No Login • No Payments • No Backend • No Docker{'\n'}
        All keys stay encrypted on your device. All data stays in SQLite.
      </Text>

      <ModelPickerModal
        visible={modelPickerTarget !== null}
        selected={modelPickerTarget === 'extreme' ? extremeModel : defaultModel}
        onSelect={(m) => {
          if (modelPickerTarget === 'extreme') {
            void setExtremeModel(m);
          } else {
            void setDefaultModel(m);
          }
        }}
        onClose={() => setModelPickerTarget(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 14, paddingBottom: 110, gap: 10 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginTop: 8, marginLeft: 4 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14 },
  prefRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  prefLabel: { fontSize: 14, fontWeight: '600' },
  prefValue: { fontSize: 13 },
  divider: { height: 1, marginVertical: 8 },
  ciInput: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 13, minHeight: 72 },
  saveBtn: { paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  keysList: { gap: 10 },
  keyCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  keyHeader: { gap: 3 },
  keyTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyTitle: { fontSize: 14, fontWeight: '700' },
  keyDesc: { fontSize: 12, lineHeight: 16 },
  badge: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  badgeText: { fontSize: 9, fontWeight: '800' },
  keyInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  keyActions: { flexDirection: 'row', gap: 8 },
  keyBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dangerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  footerNote: { fontSize: 11, textAlign: 'center', lineHeight: 16, marginTop: 12 },
});
