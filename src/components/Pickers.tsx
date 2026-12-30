import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/contexts/AppContext';
import { SEARCH_MODES, type SearchModeConfig } from '@/ai/groups';
import { OPENROUTER_MODELS, type OpenRouterModel } from '@/ai/models';
import type { SearchModeId } from '@/db/queries';

export function ModePickerModal({
  visible,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  selected: SearchModeId;
  onSelect: (mode: SearchModeId) => void;
  onClose: () => void;
}) {
  const { colors } = useApp();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => {}}
        >
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Search Mode</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>
          <FlatList
            data={SEARCH_MODES}
            keyExtractor={(item) => item.id}
            renderItem={({ item }: { item: SearchModeConfig }) => {
              const active = item.id === selected;
              return (
                <Pressable
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  style={[
                    styles.row,
                    {
                      backgroundColor: active ? colors.accentSoft : 'transparent',
                      borderColor: active ? colors.border : 'transparent',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.iconWrap,
                      { backgroundColor: colors.surfaceElevated },
                    ]}
                  >
                    <Ionicons
                      name={item.icon as keyof typeof Ionicons.glyphMap}
                      size={18}
                      color={item.accentColor || colors.text}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>{item.label}</Text>
                    <Text style={[styles.rowDesc, { color: colors.textMuted }]} numberOfLines={1}>
                      {item.description}
                    </Text>
                  </View>
                  {active && <Ionicons name="checkmark" size={18} color={colors.text} />}
                </Pressable>
              );
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ModelPickerModal({
  visible,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  selected: string;
  onSelect: (modelId: string) => void;
  onClose: () => void;
}) {
  const { colors } = useApp();
  const [customId, setCustomId] = useState('');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => {}}
        >
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>OpenRouter Model</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={[styles.customRow, { borderColor: colors.border, backgroundColor: colors.surfaceElevated }]}>
            <TextInput
              value={customId}
              onChangeText={setCustomId}
              placeholder="Custom ID (e.g. anthropic/claude-3.7-sonnet)"
              placeholderTextColor={colors.textMuted}
              style={[styles.customInput, { color: colors.text }]}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Pressable
              onPress={() => {
                if (customId.trim()) {
                  onSelect(customId.trim());
                  setCustomId('');
                  onClose();
                }
              }}
              style={[styles.useBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '700' }}>Use</Text>
            </Pressable>
          </View>

          <FlatList
            data={OPENROUTER_MODELS}
            keyExtractor={(item) => item.id}
            renderItem={({ item }: { item: OpenRouterModel }) => {
              const active = item.id === selected;
              return (
                <Pressable
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  style={[
                    styles.row,
                    {
                      backgroundColor: active ? colors.accentSoft : 'transparent',
                      borderColor: active ? colors.border : 'transparent',
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.badgeRow}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>{item.label}</Text>
                      {item.free && (
                        <View style={[styles.tag, { backgroundColor: colors.successSoft }]}>
                          <Text style={[styles.tagText, { color: colors.success }]}>FREE</Text>
                        </View>
                      )}
                      {item.reasoning && (
                        <View style={[styles.tag, { backgroundColor: colors.warningSoft }]}>
                          <Text style={[styles.tagText, { color: colors.warning }]}>THINK</Text>
                        </View>
                      )}
                      {item.fast && (
                        <View style={[styles.tag, { backgroundColor: colors.citationBg }]}>
                          <Text style={[styles.tagText, { color: colors.citationText }]}>FAST</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.rowDesc, { color: colors.textMuted }]} numberOfLines={1}>
                      {item.provider} • {item.description}
                    </Text>
                  </View>
                  {active && <Ionicons name="checkmark" size={18} color={colors.text} />}
                </Pressable>
              );
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '78%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700' },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 10,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  customInput: { flex: 1, fontSize: 13 },
  useBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowDesc: { fontSize: 12, marginTop: 1 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  tagText: { fontSize: 9, fontWeight: '800' },
});
