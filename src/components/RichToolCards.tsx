import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/contexts/AppContext';
import type { RichCardData } from '@/ai/graph/types';

function MiniSparkline({ points, positive }: { points: number[]; positive: boolean }) {
  const { colors } = useApp();
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const barColor = positive ? colors.success : colors.danger;

  return (
    <View style={styles.sparkWrap}>
      {points.map((p, idx) => {
        const pct = Math.max(0.12, (p - min) / span);
        return (
          <View
            key={idx}
            style={{
              flex: 1,
              height: Math.round(pct * 36),
              backgroundColor: barColor,
              opacity: 0.45 + (idx / points.length) * 0.55,
              borderRadius: 2,
            }}
          />
        );
      })}
    </View>
  );
}

export function RichToolCard({ card }: { card: RichCardData }) {
  const { colors } = useApp();

  if (card.kind === 'weather') {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>WEATHER</Text>
            <Text style={[styles.bigTitle, { color: colors.text }]}>{card.location}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{card.condition}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.tempText, { color: colors.text }]}>{Math.round(card.tempC)}°C</Text>
            {card.feelsLikeC !== undefined && (
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                Feels {Math.round(card.feelsLikeC)}°C
              </Text>
            )}
          </View>
        </View>
        <View style={styles.metaRow}>
          {card.humidity !== undefined && (
            <Text style={[styles.metaChip, { color: colors.textSecondary, backgroundColor: colors.surfaceElevated }]}>
              Humidity {card.humidity}%
            </Text>
          )}
          {card.windKmh !== undefined && (
            <Text style={[styles.metaChip, { color: colors.textSecondary, backgroundColor: colors.surfaceElevated }]}>
              Wind {card.windKmh} km/h
            </Text>
          )}
        </View>
      </View>
    );
  }

  if (card.kind === 'stock') {
    const pos = card.changePercent >= 0;
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>{card.symbol}</Text>
            <Text style={[styles.bigTitle, { color: colors.text }]} numberOfLines={1}>
              {card.name}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.priceText, { color: colors.text }]}>
              {card.price.toFixed(2)} {card.currency}
            </Text>
            <Text style={{ color: pos ? colors.success : colors.danger, fontSize: 12, fontWeight: '700' }}>
              {pos ? '+' : ''}
              {card.changePercent.toFixed(2)}% (1M)
            </Text>
          </View>
        </View>
        <MiniSparkline points={card.points} positive={pos} />
        {(card.high !== undefined || card.low !== undefined) && (
          <View style={styles.metaRow}>
            <Text style={[styles.metaChip, { color: colors.textMuted, backgroundColor: colors.surfaceElevated }]}>
              Day High: {card.high?.toFixed(2) ?? 'N/A'}
            </Text>
            <Text style={[styles.metaChip, { color: colors.textMuted, backgroundColor: colors.surfaceElevated }]}>
              Day Low: {card.low?.toFixed(2) ?? 'N/A'}
            </Text>
          </View>
        )}
      </View>
    );
  }

  if (card.kind === 'crypto') {
    const pos = card.change24h >= 0;
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>{card.symbol.toUpperCase()}</Text>
            <Text style={[styles.bigTitle, { color: colors.text }]}>{card.name}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.priceText, { color: colors.text }]}>
              ${card.priceUsd.toLocaleString()}
            </Text>
            <Text style={{ color: pos ? colors.success : colors.danger, fontSize: 12, fontWeight: '700' }}>
              {pos ? '+' : ''}
              {card.change24h.toFixed(2)}% (24h)
            </Text>
          </View>
        </View>
        <MiniSparkline points={card.points} positive={pos} />
        {card.marketCapUsd !== undefined && (
          <Text style={{ fontSize: 11, color: colors.textMuted }}>
            Market Cap: ${Math.round(card.marketCapUsd).toLocaleString()}
          </Text>
        )}
      </View>
    );
  }

  if (card.kind === 'code') {
    return (
      <View style={[styles.card, { backgroundColor: colors.codeBg, borderColor: colors.border }]}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="terminal-outline" size={14} color={colors.textSecondary} />
            <Text style={[styles.kicker, { color: colors.textSecondary }]}>
              {card.language.toUpperCase()} SANDBOX
            </Text>
          </View>
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: card.exitCode === 0 ? colors.success : colors.danger,
            }}
          >
            exit {card.exitCode}
          </Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Text style={[styles.mono, { color: colors.text }]}>{card.code}</Text>
        </ScrollView>
        <View style={[styles.outputBox, { borderTopColor: colors.borderSubtle }]}>
          <Text style={[styles.kicker, { color: colors.textMuted }]}>OUTPUT</Text>
          <Text selectable style={[styles.mono, { color: colors.textSecondary }]}>
            {card.stdout || '(no stdout)'}
          </Text>
          {card.stderr ? (
            <Text selectable style={[styles.mono, { color: colors.danger }]}>
              {card.stderr}
            </Text>
          ) : null}
        </View>
      </View>
    );
  }

  // Canvas structured cards
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.kicker, { color: colors.warning }]}>CANVAS</Text>
      <Text style={[styles.bigTitle, { color: colors.text }]}>{card.title}</Text>
      {card.sections.map((sec, idx) => (
        <View key={idx} style={[styles.canvasSec, { borderTopColor: colors.borderSubtle }]}>
          <Text style={[styles.canvasHeading, { color: colors.text }]}>{sec.heading}</Text>
          {sec.metrics && sec.metrics.length > 0 && (
            <View style={styles.metaRow}>
              {sec.metrics.map((m, mi) => (
                <View key={mi} style={[styles.metricBox, { backgroundColor: colors.surfaceElevated }]}>
                  <Text style={{ fontSize: 10, color: colors.textMuted }}>{m.label}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{m.value}</Text>
                </View>
              ))}
            </View>
          )}
          {sec.bullets?.map((b, bi) => (
            <Text key={bi} style={{ fontSize: 13, color: colors.textSecondary, lineHeight: 19 }}>
              • {b}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  bigTitle: { fontSize: 16, fontWeight: '700', marginTop: 1 },
  tempText: { fontSize: 26, fontWeight: '800' },
  priceText: { fontSize: 17, fontWeight: '800' },
  sparkWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 40, paddingTop: 4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaChip: { fontSize: 11, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, overflow: 'hidden' },
  mono: { fontFamily: 'monospace', fontSize: 12, lineHeight: 18 },
  outputBox: { borderTopWidth: 1, paddingTop: 8, gap: 4 },
  canvasSec: { borderTopWidth: 1, paddingTop: 8, gap: 5 },
  canvasHeading: { fontSize: 14, fontWeight: '700' },
  metricBox: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, gap: 2 },
});
