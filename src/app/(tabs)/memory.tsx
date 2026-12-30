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
import { useFocusEffect } from 'expo-router';
import { useApp } from '@/contexts/AppContext';
import { addMemoryDb, deleteMemoryDb, listMemories, type MemoryRow } from '@/db/queries';

export default function MemoryScreen() {
  const { colors } = useApp();
  const [memories, setMemories] = useState<MemoryRow[]>([]);
  const [newMemory, setNewMemory] = useState('');
  const [category, setCategory] = useState('general');

  const load = useCallback(async () => {
    setMemories(await listMemories());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleAdd = async () => {
    if (!newMemory.trim()) return;
    await addMemoryDb(newMemory.trim(), category.trim() || 'general');
    setNewMemory('');
    await load();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.addCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.label, { color: colors.textMuted }]}>ADD LOCAL MEMORY (SQLITE)</Text>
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
            placeholder="Category"
            placeholderTextColor={colors.textMuted}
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

      <FlatList
        data={memories}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="bookmark-outline" size={34} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
              No local memories saved yet. Use Memory mode in Search or add notes above.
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
            </View>
            <Pressable
              onPress={async () => {
                await deleteMemoryDb(item.id);
                await load();
              }}
              style={{ padding: 6 }}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  addCard: { margin: 14, padding: 14, borderRadius: 14, borderWidth: 1, gap: 10 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 14, minHeight: 54 },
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
  list: { paddingHorizontal: 14, gap: 10, paddingBottom: 24 },
  empty: { alignItems: 'center', paddingTop: 48, gap: 10, paddingHorizontal: 32 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  catBadge: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  content: { fontSize: 14, lineHeight: 20 },
});
