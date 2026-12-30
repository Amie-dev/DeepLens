import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/contexts/AppContext';
import type { ExtremeEventPart } from '@/ai/graph/types';

interface Props {
  events: ExtremeEventPart[];
  isRunning?: boolean;
}

export function ExtremeProgress({ events, isRunning }: Props) {
  const { colors } = useApp();
  const [expanded, setExpanded] = useState(true);

  if (events.length === 0) return null;

  const latestPlan = [...events].reverse().find((e) => e.kind === 'plan');
  const doneEvent = [...events].reverse().find((e) => e.kind === 'done');
  const thoughtEvent = [...events].reverse().find((e) => e.kind === 'thinking');

  const queryMap = new Map<
    string,
    { query: string; status: 'started' | 'reading_content' | 'completed' | 'error' }
  >();
  for (const ev of events) {
    if (ev.kind === 'query') {
      queryMap.set(ev.queryId, { query: ev.query, status: ev.status });
    }
  }
  const queries = Array.from(queryMap.values());
  const sourceCount = events.filter((e) => e.kind === 'source').length;
  const crawledCount = events.filter((e) => e.kind === 'content').length;

  const headerTitle =
    doneEvent?.summary ||
    (isRunning
      ? latestPlan?.kind === 'plan'
        ? latestPlan.status.title
        : 'Running Extreme Search...'
      : `Extreme Search • ${sourceCount} sources`);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Pressable style={styles.header} onPress={() => setExpanded((v) => !v)}>
        <View style={styles.headerLeft}>
          {isRunning && !doneEvent ? (
            <ActivityIndicator size="small" color={colors.warning} />
          ) : (
            <Ionicons name="flash" size={16} color={colors.warning} />
          )}
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {headerTitle}
          </Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.textMuted}
        />
      </Pressable>

      {expanded && (
        <View style={[styles.body, { borderTopColor: colors.borderSubtle }]}>
          {latestPlan?.kind === 'plan' && latestPlan.plan && latestPlan.plan.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                RESEARCH PLAN
              </Text>
              {latestPlan.plan.map((step, i) => (
                <View key={i} style={styles.planStep}>
                  <Text style={[styles.planIndex, { color: colors.warning }]}>{i + 1}.</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.planTitle, { color: colors.text }]}>{step.title}</Text>
                    {step.todos.slice(0, 2).map((todo, j) => (
                      <Text key={j} style={[styles.planTodo, { color: colors.textSecondary }]}>
                        • {todo}
                      </Text>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}

          {queries.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                QUERIES ({queries.length})
              </Text>
              {queries.map((q, i) => (
                <View key={i} style={styles.queryRow}>
                  {q.status === 'completed' ? (
                    <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                  ) : q.status === 'error' ? (
                    <Ionicons name="alert-circle" size={14} color={colors.danger} />
                  ) : (
                    <ActivityIndicator size="small" color={colors.textSecondary} />
                  )}
                  <Text
                    style={[styles.queryText, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    {q.query}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {thoughtEvent?.kind === 'thinking' && (
            <Text style={[styles.thought, { color: colors.textMuted }]}>
              {thoughtEvent.thought}
            </Text>
          )}

          {(sourceCount > 0 || crawledCount > 0) && (
            <View style={styles.statsRow}>
              <View style={[styles.statPill, { backgroundColor: colors.surfaceElevated }]}>
                <Ionicons name="globe-outline" size={12} color={colors.textSecondary} />
                <Text style={[styles.statText, { color: colors.textSecondary }]}>
                  {sourceCount} sources
                </Text>
              </View>
              {crawledCount > 0 && (
                <View style={[styles.statPill, { backgroundColor: colors.surfaceElevated }]}>
                  <Ionicons name="document-text-outline" size={12} color={colors.textSecondary} />
                  <Text style={[styles.statText, { color: colors.textSecondary }]}>
                    {crawledCount} crawled via Firecrawl
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, overflow: 'hidden', marginBottom: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, marginRight: 8 },
  title: { fontSize: 13, fontWeight: '600', flex: 1 },
  body: { borderTopWidth: 1, padding: 12, gap: 10 },
  section: { gap: 5 },
  sectionLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  planStep: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  planIndex: { fontSize: 12, fontWeight: '700', width: 16 },
  planTitle: { fontSize: 13, fontWeight: '600' },
  planTodo: { fontSize: 12, marginTop: 1 },
  queryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  queryText: { fontSize: 12, flex: 1 },
  thought: { fontSize: 12, fontStyle: 'italic' },
  statsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statText: { fontSize: 11, fontWeight: '500' },
});
