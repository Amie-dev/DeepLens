import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/contexts/AppContext';

interface Props {
  content: string;
}

type Block =
  | { type: 'code'; lang: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' }
  | { type: 'heading'; level: number; text: string }
  | { type: 'quote'; text: string }
  | { type: 'list'; items: string[]; ordered: boolean }
  | { type: 'paragraph'; text: string };

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isSeparatorRow(line: string): boolean {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Empty line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_]){3,}\s*$/.test(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('> ')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        qLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push({ type: 'quote', text: qLines.join('\n') });
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'list', items, ordered: false });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'list', items, ordered: true });
      continue;
    }

    // Paragraph
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^\s*([-*_]){3,}\s*$/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) &&
      !lines[i].match(/^#{1,4}\s+/) &&
      !lines[i].trim().startsWith('> ') &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'paragraph', text: pLines.join('\n') });
  }

  return blocks;
}

function renderInline(
  text: string,
  colors: ReturnType<typeof useApp>['colors'],
  baseStyle: object,
): React.ReactNode[] {
  const pattern = /(\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      const [, label, url] = linkMatch;
      return (
        <Text
          key={idx}
          onPress={() => {
            void WebBrowser.openBrowserAsync(url);
          }}
          style={{
            color: colors.citationText,
            backgroundColor: colors.citationBg,
            fontSize: 13,
            fontWeight: '600',
          }}
        >
          {` ${label} ↗ `}
        </Text>
      );
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <Text key={idx} style={[baseStyle, { fontWeight: '700', color: colors.text }]}>
          {part.slice(2, -2)}
        </Text>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <Text
          key={idx}
          style={{
            fontFamily: 'monospace',
            fontSize: 13,
            backgroundColor: colors.codeBg,
            color: colors.text,
          }}
        >
          {` ${part.slice(1, -1)} `}
        </Text>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <Text key={idx} style={[baseStyle, { fontStyle: 'italic' }]}>
          {part.slice(1, -1)}
        </Text>
      );
    }

    return (
      <Text key={idx} style={baseStyle}>
        {part}
      </Text>
    );
  });
}

export function MarkdownView({ content }: Props) {
  const { colors } = useApp();
  const blocks = parseBlocks(content);
  const bodyStyle = { color: colors.text, fontSize: 15, lineHeight: 23 };

  return (
    <View style={styles.container}>
      {blocks.map((block, index) => {
        if (block.type === 'hr') {
          return (
            <View
              key={index}
              style={{ height: 1, backgroundColor: colors.border, marginVertical: 6 }}
            />
          );
        }

        if (block.type === 'table') {
          return (
            <ScrollView
              key={index}
              horizontal
              showsHorizontalScrollIndicator
              style={[
                styles.tableWrap,
                { borderColor: colors.border, backgroundColor: colors.surface },
              ]}
            >
              <View>
                <View
                  style={[
                    styles.tableRow,
                    { backgroundColor: colors.surfaceElevated, borderBottomColor: colors.border },
                  ]}
                >
                  {block.headers.map((h, ci) => (
                    <View key={ci} style={styles.tableCell}>
                      <Text style={[styles.tableHeaderText, { color: colors.text }]}>
                        {renderInline(h, colors, styles.tableHeaderText)}
                      </Text>
                    </View>
                  ))}
                </View>
                {block.rows.map((row, ri) => (
                  <View
                    key={ri}
                    style={[
                      styles.tableRow,
                      {
                        borderBottomColor: colors.borderSubtle,
                        borderBottomWidth: ri === block.rows.length - 1 ? 0 : 1,
                      },
                    ]}
                  >
                    {block.headers.map((_, ci) => (
                      <View key={ci} style={styles.tableCell}>
                        <Text style={[styles.tableCellText, { color: colors.textSecondary }]}>
                          {renderInline(row[ci] ?? '', colors, styles.tableCellText)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }

        if (block.type === 'code') {
          return (
            <View
              key={index}
              style={[
                styles.codeBlock,
                { backgroundColor: colors.codeBg, borderColor: colors.border },
              ]}
            >
              <View style={[styles.codeHeader, { borderBottomColor: colors.borderSubtle }]}>
                <Text style={[styles.codeLang, { color: colors.textMuted }]}>
                  {block.lang || 'code'}
                </Text>
                <Pressable
                  onPress={() => {
                    void Clipboard.setStringAsync(block.code);
                  }}
                  style={styles.copyBtn}
                >
                  <Ionicons name="copy-outline" size={14} color={colors.textSecondary} />
                  <Text style={[styles.copyText, { color: colors.textSecondary }]}>Copy</Text>
                </Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Text style={[styles.codeText, { color: colors.text }]}>{block.code}</Text>
              </ScrollView>
            </View>
          );
        }

        if (block.type === 'heading') {
          const sizes = [21, 18, 16, 15];
          const fontSize = sizes[Math.min(block.level - 1, 3)];
          return (
            <Text
              key={index}
              selectable
              style={[
                styles.heading,
                { color: colors.text, fontSize, marginTop: index === 0 ? 0 : 12 },
              ]}
            >
              {block.text}
            </Text>
          );
        }

        if (block.type === 'quote') {
          return (
            <View
              key={index}
              style={[
                styles.quote,
                { borderLeftColor: colors.accent, backgroundColor: colors.surfaceElevated },
              ]}
            >
              <Text selectable style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 21 }}>
                {renderInline(block.text, colors, { color: colors.textSecondary, fontSize: 14 })}
              </Text>
            </View>
          );
        }

        if (block.type === 'list') {
          return (
            <View key={index} style={styles.list}>
              {block.items.map((item, idx) => (
                <View key={idx} style={styles.listItem}>
                  <Text style={[styles.bullet, { color: colors.textMuted }]}>
                    {block.ordered ? `${idx + 1}.` : '•'}
                  </Text>
                  <Text selectable style={[bodyStyle, styles.listText]}>
                    {renderInline(item, colors, bodyStyle)}
                  </Text>
                </View>
              ))}
            </View>
          );
        }

        return (
          <Text key={index} selectable style={bodyStyle}>
            {renderInline(block.text, colors, bodyStyle)}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  heading: { fontWeight: '700', lineHeight: 26 },
  tableWrap: { borderWidth: 1, borderRadius: 10, marginVertical: 4 },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1 },
  tableCell: { width: 130, paddingHorizontal: 10, paddingVertical: 8 },
  tableHeaderText: { fontSize: 12, fontWeight: '700' },
  tableCellText: { fontSize: 12, lineHeight: 17 },
  codeBlock: { borderRadius: 10, borderWidth: 1, overflow: 'hidden', marginVertical: 4 },
  codeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  codeLang: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  copyText: { fontSize: 12 },
  codeText: { fontFamily: 'monospace', fontSize: 13, padding: 12, lineHeight: 19 },
  quote: { borderLeftWidth: 3, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 4 },
  list: { gap: 6 },
  listItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bullet: { fontSize: 15, lineHeight: 23, width: 18 },
  listText: { flex: 1 },
});
