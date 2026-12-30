import React, { useCallback, useState } from 'react';
import {
  Alert,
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
import { type ChatRow, deleteChat, listChats, toggleChatPin } from '@/db/queries';
import { getSearchMode } from '@/ai/groups';

export default function HistoryScreen() {
  const { colors } = useApp();
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [query, setQuery] = useState('');

  const load = useCallback(async (q = query) => {
    const rows = await listChats(undefined, q);
    setChats(rows);
  }, [query]);

  useFocusEffect(
    useCallback(() => {
      void load(query);
    }, [load, query]),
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
            void load(text);
          }}
          placeholder="Search SQLite chat history..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text }]}
        />
        {query ? (
          <Pressable
            onPress={() => {
              setQuery('');
              void load('');
            }}
          >
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={chats}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="chatbubbles-outline" size={36} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 14 }}>
              No saved searches yet. Everything is stored locally in SQLite.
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
                  onPress={async () => {
                    await toggleChatPin(item.id, item.is_pinned !== 1);
                    await load();
                  }}
                  style={styles.actionBtn}
                >
                  <Ionicons
                    name={item.is_pinned === 1 ? 'pin' : 'pin-outline'}
                    size={18}
                    color={item.is_pinned === 1 ? colors.warning : colors.textMuted}
                  />
                </Pressable>
                <Pressable onPress={() => handleDelete(item)} style={styles.actionBtn}>
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
            </Pressable>
          );
        }}
      />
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
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  list: { paddingHorizontal: 14, paddingBottom: 24, gap: 10 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 64, gap: 10, paddingHorizontal: 24 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  iconBox: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 14, fontWeight: '600', flex: 1 },
  meta: { fontSize: 11, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionBtn: { padding: 6 },
});
