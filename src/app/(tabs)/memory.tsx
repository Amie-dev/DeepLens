import React, { useCallback, useState } from 'react';
import {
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
import { useFocusEffect } from 'expo-router';
import { useApp } from '@/contexts/AppContext';
import {
  addMemoryDb,
  deleteMemoryDb,
  listMemories,
  type MemoryRow,
  searchMemoriesDb,
  updateMemoryDb,
} from '@/db/queries';

const CATEGORIES = ['all', 'general', 'preference', 'project', 'fact', 'person'] as const;

export default function MemoryScreen() {
  const { colors } = useApp();
  const [memories, setMemories] = useState<MemoryRow[]>([]);
  const [newMemory, setNewMemory] = useState('');
  const [category, setCategory] = useState('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');

  const [editingItem, setEditingItem] = useState<MemoryRow | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState('general');

  const load = useCallback(
    async (q = searchQuery, cat = activeFilter) => {
      if (q.trim()) {
        const rows = await searchMemoriesDb(q, 50);
        setMemories(cat === 'all' ? rows : rows.filter((r) => r.category === cat));
      } else {
        setMemories(await listMemories(undefined, cat));
      }
    },
    [activeFilter, searchQuery],
  );

  useFocusEffect(
    useCallback(() => {
      void load(searchQuery, activeFilter);
    }, [activeFilter, load, searchQuery]),
  );

  const handleAdd = async () => {
    if (!newMemory.trim()) return;
    await addMemoryDb(newMemory.trim(), category.trim().toLowerCase() || 'general');
    setNewMemory('');
    await load();
  };

  const handleExport = async () => {
    const all = await listMemories();
    await Share.share({
      message: JSON.stringify(all, null, 2),
      title: 'scira-memories.json',
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.addCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.topRow}>
          <Text style={[styles.label, { color: colors.textMuted }]}>
            LOCAL SQLITE MEMORY (FTS5)
          </Text>
          {memories.length > 0 && (
            <Pressable
              onPress={() => {
                void handleExport();
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Ionicons name="download-outline" size={14} color={colors.textSecondary} />
              <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: '600' }}>
                Export JSON
              </Text>
            </Pressable>
          )}
        </View>
        <TextInput
          value={newMemory}
          onChangeText={setNewMemory}
          placeholder="Remember a preference, fact, or project detail..."
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          multiline
        />
        <View style={styles.addRow}>
          <TextInput
            value={category}
            onChangeText={setCategory}
            placeholder="Category (e.g. preference)"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={[styles.catInput, { color: colors.text, borderColor: colors.border }]}
          />
          <Pressable
            onPress={() => {
              void handleAdd();
            }}
            style={[styles.addBtn, { backgroundColor: colors.accent }]}
          >
            <Ionicons name="add" size={16} color={colors.accentText} />
            <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 13 }}>Save</Text>
          </Pressable>
        </View>
      </View>

      {/* Search bar + Category filter */}
      <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search" size={15} color={colors.textMuted} />
        <TextInput
          value={searchQuery}
          onChangeText={(txt) => {
            setSearchQuery(txt);
            void load(txt, activeFilter);
          }}
          placeholder="Search memories (ranked FTS5)..."
          placeholderTextColor={colors.textMuted}
          style={{ flex: 1, fontSize: 13, color: colors.text }}
        />
        {searchQuery ? (
          <Pressable
            onPress={() => {
              setSearchQuery('');
              void load('', activeFilter);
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
        {CATEGORIES.map((cat) => {
          const active = activeFilter === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => {
                setActiveFilter(cat);
                void load(searchQuery, cat);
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
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <FlatList
        data={memories}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="bookmark-outline" size={34} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
              No local memories match. Save notes above or ask DeepLens in Memory mode.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.itemCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.catBadge, { color: colors.warning }]}>
                {item.category.toUpperCase()}
              </Text>
              <Text style={[styles.content, { color: colors.text }]}>{item.content}</Text>
              <Text style={{ fontSize: 10, color: colors.textMuted }}>
                Updated {new Date(item.updated_at).toLocaleDateString()}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 2 }}>
              <Pressable
                onPress={() => {
                  setEditingItem(item);
                  setEditContent(item.content);
                  setEditCategory(item.category);
                }}
                style={{ padding: 6 }}
              >
                <Ionicons name="pencil-outline" size={17} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                onPress={async () => {
                  await deleteMemoryDb(item.id);
                  await load();
                }}
                style={{ padding: 6 }}
              >
                <Ionicons name="trash-outline" size={17} color={colors.danger} />
              </Pressable>
            </View>
          </View>
        )}
      />

      {/* Edit Memory Modal */}
      <Modal
        visible={editingItem !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingItem(null)}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setEditingItem(null)}
        >
          <Pressable
            style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => {}}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Edit Memory</Text>
            <TextInput
              value={editContent}
              onChangeText={setEditContent}
              multiline
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
            />
            <TextInput
              value={editCategory}
              onChangeText={setEditCategory}
              autoCapitalize="none"
              style={[styles.catInput, { color: colors.text, borderColor: colors.border }]}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <Pressable onPress={() => setEditingItem(null)} style={{ padding: 8 }}>
                <Text style={{ color: colors.textMuted }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (editingItem && editContent.trim()) {
                    await updateMemoryDb(editingItem.id, editContent, editCategory);
                    await load();
                  }
                  setEditingItem(null);
                }}
                style={[styles.addBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={{ color: colors.accentText, fontWeight: '700', fontSize: 13 }}>
                  Save
                </Text>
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
  addCard: { margin: 14, marginBottom: 10, padding: 14, borderRadius: 14, borderWidth: 1, gap: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 14, minHeight: 50 },
  addRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  catInput: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterRow: { paddingHorizontal: 14, gap: 6, paddingBottom: 8, alignItems: 'center' },
  filterChip: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 14, borderWidth: 1 },
  list: { paddingHorizontal: 14, gap: 10, paddingBottom: 100, paddingTop: 4 },
  empty: { alignItems: 'center', paddingTop: 40, gap: 10, paddingHorizontal: 32 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  catBadge: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  content: { fontSize: 14, lineHeight: 20 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  modal: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
});
