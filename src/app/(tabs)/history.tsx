import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '@/contexts/AppContext';
import {
  type ChatRow,
  deleteChat,
  listChats,
  listMessages,
  type SearchModeId,
  toggleChatPin,
  updateChatTitle,
} from '@/db/queries';
import { getSearchMode } from '@/ai/groups';

const FILTER_MODES: Array<SearchModeId | 'all'> = [
  'all',
  'web',
  'extreme',
  'chat',
  'code',
  'github',
  'stocks',
  'crypto',
  'memory',
  'mcp',
];

export default function HistoryScreen() {
  const { colors } = useApp();
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<SearchModeId | 'all'>('all');
  const [renameTarget, setRenameTarget] = useState<ChatRow | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const load = useCallback(
    async (q = query, mf = modeFilter) => {
      const rows = await listChats(undefined, q, mf);
      setChats(rows);
    },
    [modeFilter, query],
  );

  useFocusEffect(
    useCallback(() => {
      void load(query, modeFilter);
    }, [load, modeFilter, query]),
  );

  const handleDelete = (item: ChatRow) => {
    Alert.alert('Delete Chat', `Delete "${item.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteChat(item.id);
          await load();
        },
      },
    ]);
  };

  const handleExport = async (item: ChatRow) => {
    const msgs = await listMessages(item.id);
    const md = [
      `# ${item.title}`,
      '',
      ...msgs.map((m) =>
        m.role === 'user' ? `## You\n\n${m.content}\n` : `## DeepLens (${m.model || item.model})\n\n${m.content}\n`,
      ),
    ].join('\n---\n\n');
    await Share.share({ message: md, title: `${item.title}.md` });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Ionicons name="search" size={16} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            void load(text, modeFilter);
          }}
          placeholder="Search SQLite chat history..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text }]}
        />
        {query ? (
          <Pressable
            onPress={() => {
              setQuery('');
              void load('', modeFilter);
            }}
          >
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 38 }}
        contentContainerStyle={styles.filterRow}
      >
        {FILTER_MODES.map((m) => {
          const active = modeFilter === m;
          return (
            <Pressable
              key={m}
              onPress={() => {
                setModeFilter(m);
                void load(query, m);
              }}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? colors.accent : colors.surface,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '600',
                  color: active ? colors.accentText : colors.textSecondary,
                  textTransform: 'capitalize',
                }}
              >
                {m}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <FlatList
        data={chats}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="chatbubbles-outline" size={36} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 14, textAlign: 'center' }}>
              No saved searches match. Everything is stored locally in SQLite.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const modeCfg = getSearchMode(item.mode);
          const dateStr = new Date(item.updated_at).toLocaleDateString();
          return (
            <Pressable
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.cardLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.surfaceElevated }]}>
                  <Ionicons
                    name={modeCfg.icon as keyof typeof Ionicons.glyphMap}
                    size={16}
                    color={modeCfg.accentColor || colors.textSecondary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    {item.is_pinned === 1 && (
                      <Ionicons name="pin" size={12} color={colors.warning} />
                    )}
                    <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                  </View>
                  <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
                    {modeCfg.label} • {item.model.split('/').pop()} • {dateStr}
                  </Text>
                </View>
              </View>

              <View style={styles.actions}>
                <Pressable
                  onPress={() => {
                    setRenameTarget(item);
                    setRenameDraft(item.title);
                  }}
                  style={styles.actionBtn}
                >
                  <Ionicons name="pencil-outline" size={16} color={colors.textMuted} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    void handleExport(item);
                  }}
                  style={styles.actionBtn}
                >
                  <Ionicons name="share-outline" size={16} color={colors.textMuted} />
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await toggleChatPin(item.id, item.is_pinned !== 1);
                    await load();
                  }}
                  style={styles.actionBtn}
                >
                  <Ionicons
                    name={item.is_pinned === 1 ? 'pin' : 'pin-outline'}
                    size={16}
                    color={item.is_pinned === 1 ? colors.warning : colors.textMuted}
                  />
                </Pressable>
                <Pressable onPress={() => handleDelete(item)} style={styles.actionBtn}>
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </Pressable>
              </View>
            </Pressable>
          );
        }}
      />

      <Modal
        visible={renameTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameTarget(null)}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setRenameTarget(null)}
        >
          <Pressable
            style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => {}}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Rename Chat</Text>
            <TextInput
              value={renameDraft}
              onChangeText={setRenameDraft}
              style={[styles.renameInput, { color: colors.text, borderColor: colors.border }]}
              autoFocus
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <Pressable onPress={() => setRenameTarget(null)} style={{ padding: 8 }}>
                <Text style={{ color: colors.textMuted }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (renameTarget && renameDraft.trim()) {
                    await updateChatTitle(renameTarget.id, renameDraft.trim());
                    await load();
                  }
                  setRenameTarget(null);
                }}
                style={[styles.saveBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={{ color: colors.accentText, fontWeight: '700' }}>Save</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  filterRow: { paddingHorizontal: 14, gap: 6, paddingBottom: 8, alignItems: 'center' },
  filterChip: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 14, borderWidth: 1 },
  list: { paddingHorizontal: 14, paddingBottom: 100, paddingTop: 4, gap: 10 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 64, gap: 10, paddingHorizontal: 24 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconBox: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 14, fontWeight: '600', flex: 1 },
  meta: { fontSize: 11, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  actionBtn: { padding: 5 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  modal: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
  renameInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  saveBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
});
