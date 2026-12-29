import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { POINT_TAG_COLORS } from '../lib/doc';
import {
  DOC_COLORS,
  type DocBlock,
  type Span,
  cardColumns,
  parseDocBlocks,
  tableColWeights,
} from '../lib/outlineDoc';
import { spacing } from '../theme';

const hex = (h: string) => `#${h}`;

export function RichSpans({
  spans,
  size = 14,
  lineHeight,
  baseColor = DOC_COLORS.ink,
  baseBold = false,
  maskBold = false,
  keyPrefix,
  revealedMap,
  onToggleKey,
}: {
  spans: Span[];
  size?: number;
  lineHeight?: number;
  baseColor?: string;
  baseBold?: boolean;
  maskBold?: boolean;
  keyPrefix?: string;
  revealedMap?: Record<string, boolean>;
  onToggleKey?: (k: string) => void;
}) {
  return (
    <Text
      style={{
        fontSize: size,
        lineHeight: lineHeight ?? Math.round(size * 1.55),
        color: hex(baseColor),
        fontWeight: baseBold ? '700' : '400',
      }}
    >
      {spans.map((s, i) => {
        const k = keyPrefix ? `${keyPrefix}-s${i}` : '';
        const hidden = Boolean(maskBold && s.bold && s.text.trim() && k && revealedMap && !revealedMap[k]);
        return (
          <Text
            key={i}
            onPress={hidden && onToggleKey ? () => onToggleKey(k) : undefined}
            style={{
              color: hidden ? 'transparent' : hex(s.color ?? baseColor),
              backgroundColor: hidden ? '#64748B' : undefined,
              fontWeight: s.bold || baseBold ? '700' : '400',
            }}
          >
            {s.text}
          </Text>
        );
      })}
    </Text>
  );
}

/** 渲染图解提纲 / 普通 Markdown；可选开启「对比表遮盖自测」或「速记单加粗词隐藏默背」 */
export default function MarkdownBlocks({
  markdown,
  maskColumns = false,
  maskBold = false,
}: {
  markdown: string;
  maskColumns?: boolean;
  maskBold?: boolean;
}) {
  const blocks = useMemo(() => parseDocBlocks(markdown), [markdown]);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setRevealed((prev) => ({ ...prev, [k]: !prev[k] }));

  return (
    <View>
      {blocks.map((b, idx) => (
        <BlockView
          key={idx}
          block={b}
          blockKey={`b${idx}`}
          maskColumns={maskColumns}
          maskBold={maskBold}
          revealed={revealed}
          onToggle={toggle}
        />
      ))}
    </View>
  );
}

function BlockView({
  block: b,
  blockKey,
  maskColumns,
  maskBold,
  revealed,
  onToggle,
}: {
  block: DocBlock;
  blockKey: string;
  maskColumns: boolean;
  maskBold: boolean;
  revealed: Record<string, boolean>;
  onToggle: (k: string) => void;
}) {
  const richProps = { maskBold, revealedMap: revealed, onToggleKey: onToggle };
  switch (b.kind) {
    case 'h1':
      return (
        <View style={styles.titleRow}>
          <View style={[styles.bar, { backgroundColor: hex(DOC_COLORS.blue), height: 26 }]} />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <RichSpans spans={b.spans} size={21} baseBold baseColor={DOC_COLORS.ink} />
          </View>
        </View>
      );

    case 'h2':
      return (
        <View style={styles.h2Wrap}>
          <View style={[styles.bar, { backgroundColor: hex(DOC_COLORS.blue), height: 20 }]} />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <Text style={styles.h2}>{b.text}</Text>
          </View>
        </View>
      );

    case 'quote':
      return (
        <View style={{ marginBottom: spacing.xs }}>
          <RichSpans spans={b.spans} size={11.5} baseColor={DOC_COLORS.gray} />
        </View>
      );

    case 'lead':
      return (
        <View style={styles.leadBox}>
          <View style={{ width: 4, backgroundColor: hex(DOC_COLORS.orange) }} />
          <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 10 }}>
            <RichSpans spans={b.spans} size={13} keyPrefix={blockKey} {...richProps} />
          </View>
        </View>
      );

    case 'h3':
      return (
        <View style={styles.h3Row}>
          <View style={[styles.bar, { backgroundColor: hex(b.color), height: 16 }]} />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <RichSpans spans={b.spans} size={15} baseBold />
          </View>
        </View>
      );

    case 'p':
      return (
        <View style={{ marginBottom: 5 }}>
          <RichSpans spans={b.spans} size={14} lineHeight={22} keyPrefix={blockKey} {...richProps} />
        </View>
      );

    case 'bullet': {
      const spans = b.tag
        ? [{ text: `【${b.tag}】 `, color: POINT_TAG_COLORS[b.tag]?.replace('#', '') ?? DOC_COLORS.blue, bold: true }, ...b.spans]
        : b.spans;
      return (
        <View style={styles.bulletRow}>
          <View style={styles.dot} />
          <View style={{ flex: 1 }}>
            <RichSpans spans={spans} size={13.5} lineHeight={21} keyPrefix={blockKey} {...richProps} />
          </View>
        </View>
      );
    }

    case 'table': {
      const weights = tableColWeights(b.rows);
      const cols = weights.length;
      return (
        <View style={styles.tableBox}>
          {b.rows.map((row, r) => (
            <View key={r} style={[styles.tr, r > 0 && { borderTopWidth: 1, borderTopColor: hex(DOC_COLORS.rule) }, r === 0 && { backgroundColor: hex(DOC_COLORS.headerBg) }]}>
              {Array.from({ length: cols }, (_, c) => {
                const cell = row[c] ?? { text: '', spans: [{ text: '' }] };
                const cellKey = `${blockKey}-r${r}c${c}`;
                const isMasked = maskColumns && r > 0 && c > 0 && !revealed[cellKey];
                return (
                  <View
                    key={c}
                    style={[
                      styles.td,
                      { flex: weights[c]! },
                      c > 0 && { borderLeftWidth: 1, borderLeftColor: hex(DOC_COLORS.rule) },
                    ]}
                  >
                    {isMasked ? (
                      <Pressable onPress={() => onToggle(cellKey)} style={styles.maskCell}>
                        <Text style={styles.maskCellText}>点击揭晓</Text>
                      </Pressable>
                    ) : (
                      <RichSpans spans={cell.spans} size={12.5} lineHeight={19} baseBold={r === 0} />
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      );
    }

    case 'red':
      return (
        <View style={styles.redBox}>
          {b.items.map((it, i) => (
            <View key={i} style={{ marginBottom: i < b.items.length - 1 ? 5 : 0 }}>
              <RichSpans spans={it.spans} size={13.5} lineHeight={21} keyPrefix={`${blockKey}-r${i}`} {...richProps} />
            </View>
          ))}
        </View>
      );

    case 'cards': {
      const cols = cardColumns(b.items.length);
      const rows: typeof b.items[] = [];
      for (let i = 0; i < b.items.length; i += cols) rows.push(b.items.slice(i, i + cols));
      return (
        <View style={{ marginBottom: spacing.sm }}>
          {rows.map((row, r) => (
            <View key={r} style={[styles.cardRow, r > 0 && { marginTop: spacing.sm }]}>
              {row.map((card, c) => (
                <View key={c} style={[styles.card, c > 0 && { marginLeft: spacing.sm }]}>
                  {card.title ? (
                    <View style={{ marginBottom: 4 }}>
                      <Text style={styles.cardTitle}>{card.title}</Text>
                    </View>
                  ) : null}
                  <RichSpans spans={card.spans} size={12.5} lineHeight={19} />
                </View>
              ))}
              {Array.from({ length: Math.max(0, cols - row.length) }, (_, k) => (
                <View key={`empty-${k}`} style={[styles.card, { marginLeft: spacing.sm, opacity: 0 }]} />
              ))}
            </View>
          ))}
        </View>
      );
    }
  }
}

const styles = StyleSheet.create({
  bar: { width: 4, borderRadius: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  h2Wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: `#${DOC_COLORS.rule}`,
  },
  h2: { fontSize: 17, fontWeight: '700', color: hex(DOC_COLORS.ink) },
  leadBox: {
    flexDirection: 'row',
    backgroundColor: hex(DOC_COLORS.fillGray),
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  h3Row: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 6 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 4 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: hex(DOC_COLORS.blue), marginTop: 8 },
  tableBox: {
    borderWidth: 1,
    borderColor: hex(DOC_COLORS.rule),
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: spacing.md,
  },
  tr: { flexDirection: 'row' },
  td: { paddingVertical: 7, paddingHorizontal: 8, justifyContent: 'center' },
  maskCell: {
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    minHeight: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  maskCellText: { fontSize: 11, color: '#475569', fontWeight: '600' },
  redBox: {
    backgroundColor: hex(DOC_COLORS.fillRed),
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 2,
    marginBottom: spacing.md,
  },
  cardRow: { flexDirection: 'row', alignItems: 'stretch' },
  card: {
    flex: 1,
    backgroundColor: hex(DOC_COLORS.fillGray),
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `#${DOC_COLORS.rule}`,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  cardTitle: { fontSize: 13, fontWeight: '700', color: hex(DOC_COLORS.blue) },
});
