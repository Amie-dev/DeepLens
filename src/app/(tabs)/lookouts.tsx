import React, { useCallback, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '@/contexts/AppContext';
import {
  createLookout,
  deleteLookout,
  listLookouts,
  type LookoutRow,
  type SearchModeId,
} from '@/db/queries';

const LOOKOUT_MODES: SearchModeId[] = ['extreme', 'web', 'stocks', 'crypto', 'academic', 'reddit', 'github'];
const LOOKOUT_FREQS: LookoutRow['frequency'][] = ['once', 'daily', 'weekly', 'monthly'];

export default function LookoutsScreen() {
  const { colors } = useApp();
  const [lookouts, setLookouts] = useState<LookoutRow[]>([]);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<SearchModeId>('extreme');
  const [frequency, setFrequency] = useState<LookoutRow['frequency']>('daily');

  const load = useCallback(async () => {
    setLookouts(await listLookouts());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleCreate = async () => {
    if (!title.trim() || !prompt.trim()) return;
    await createLookout({
      title: title.trim(),
      prompt: prompt.trim(),
      search_mode: mode,
      frequency,
    });
    setTitle('');
    setPrompt('');
    await load();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.label, { color: colors.textMuted }]}>
          NEW RESEARCH LOOKOUT (ONE-TAP EXTREME SEARCH)
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Title (e.g. AI Agents Weekly)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <TextInput
          value={prompt}
          onChangeText={setPrompt}
          placeholder="Research prompt to run on demand..."
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, minHeight: 54 }]}
          multiline
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {LOOKOUT_MODES.map((m) => (
            <Pressable
              key={m}
              onPress={() => setMode(m)}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 5,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: mode === m ? colors.accent : colors.border,
                backgroundColor: mode === m ? colors.accentSoft : 'transparent',
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: mode === m ? colors.text : colors.textMuted }}>
                {m}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {LOOKOUT_FREQS.map((f) => (
            <Pressable
              key={f}
              onPress={() => setFrequency(f)}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 5,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: frequency === f ? colors.warning : colors.border,
                backgroundColor: frequency === f ? colors.warningSoft : 'transparent',
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: frequency === f ? colors.warning : colors.textMuted }}>
                {f}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={() => {
            void handleCreate();
          }}
          style={[styles.createBtn, { backgroundColor: colors.accent }]}
        >
          <Ionicons name="add-circle-outline" size={16} color={colors.accentText} />
          <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 13 }}>
            Save Lookout
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={lookouts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="telescope-outline" size={34} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
              Save recurring research topics here and run them anytime in Extreme Search mode.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.item,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={{ gap: 4, flex: 1 }}>
              <Text style={[styles.itemTitle, { color: colors.text }]}>{item.title}</Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                Mode: {item.search_mode} • Frequency: {item.frequency}
                {item.last_run_at ? ` • Last run: ${new Date(item.last_run_at).toLocaleDateString()}` : ''}
              </Text>
              <Text style={[styles.itemPrompt, { color: colors.textSecondary }]} numberOfLines={2}>
                {item.prompt}
              </Text>
            </View>
            <View style={styles.itemActions}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)',
                    params: { q: item.prompt, mode: item.search_mode },
                  })
                }
                style={[styles.runBtn, { backgroundColor: colors.warningSoft }]}
              >
                <Ionicons name="flash" size={14} color={colors.warning} />
                <Text style={{ color: colors.warning, fontWeight: '700', fontSize: 12 }}>Run</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await deleteLookout(item.id);
                  await load();
                }}
                style={{ padding: 6 }}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  card: { margin: 14, padding: 14, borderRadius: 14, borderWidth: 1, gap: 10 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  list: { paddingHorizontal: 14, gap: 10, paddingBottom: 100 },
  empty: { alignItems: 'center', paddingTop: 48, gap: 10, paddingHorizontal: 32 },
  item: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 10 },
  itemTitle: { fontSize: 15, fontWeight: '700' },
  itemPrompt: { fontSize: 13, lineHeight: 18 },
  itemActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  runBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
});
