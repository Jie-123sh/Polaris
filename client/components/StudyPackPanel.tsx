import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';
import { usePreviewMode } from '../lib/previewMode';
import { DERIVE_ITEMS } from '../lib/docKind';
import type { DocumentSummary } from '../lib/types';
import { colors, radius, spacing } from '../theme';

type DeriveType = (typeof DERIVE_ITEMS)[number]['type'];

const SHORT_LABELS: Record<string, string> = {
  mindmap: '思维导图',
  compare: '对比表',
  cheatsheet: '速记单',
  podcast: '播客',
  video: '概览',
};

const EXPECTED_SUFFIX: Record<DeriveType, string> = {
  mindmap: '思维导图',
  compare: '易混对比表',
  cheatsheet: '速记单',
  podcast: '音频播客',
  video: '讲解概览',
};

const SUFFIX_RE = /\s*·\s*(思维导图|易混对比表|对比表|速记单|音频播客|播客|讲解概览|讲解视频)\s*$/;

export function expectedDeriveTitle(sourceTitle: string, type: DeriveType): string {
  const base = sourceTitle.replace(SUFFIX_RE, '').trim().slice(0, 50) || '学习材料';
  return `${base} · ${EXPECTED_SUFFIX[type]}`;
}

export default function StudyPackPanel({
  sourceDoc,
  onGenerated,
  embedded = false,
}: {
  sourceDoc: { id: string; title: string; subject?: string | null };
  onGenerated?: () => void;
  embedded?: boolean;
}) {
  const router = useRouter();
  const { effectiveWidth } = usePreviewMode();
  const isCompact = effectiveWidth < 640; // 手机端卡片单列排列，避免文字被挤压省略
  const [existing, setExisting] = useState<Record<string, string>>({}); // type -> docId
  const [busyType, setBusyType] = useState<DeriveType | null>(null);
  const [packBusy, setPackBusy] = useState(false);
  const [packDone, setPackDone] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<{ documents: DocumentSummary[] }>('/documents');
      const map: Record<string, string> = {};
      for (const item of DERIVE_ITEMS) {
        const targetTitle = expectedDeriveTitle(sourceDoc.title, item.type);
        const found = res.documents.find((d) => d.title === targetTitle && d.kind === item.kind);
        if (found) map[item.type] = found.id;
      }
      setExisting(map);
    } catch {
      // 列表拉不到时仍允许点击触发生成（后端幂等复用）
    }
  }, [sourceDoc.title]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const runOne = async (type: DeriveType, force: boolean): Promise<string> => {
    const res = await api.post<{ document: { id: string } }>(`/documents/${sourceDoc.id}/derive`, { type, force });
    return res.document.id;
  };

  const onTapItem = async (type: DeriveType) => {
    if (busyType || packBusy) return;
    const existId = existing[type];
    if (existId) {
      router.push(`/documents/${existId}`);
      return;
    }
    setBusyType(type);
    setError(null);
    setNotice(null);
    try {
      const id = await runOne(type, false);
      setExisting((prev) => ({ ...prev, [type]: id }));
      router.push(`/documents/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '生成失败，请稍后重试');
    } finally {
      setBusyType(null);
    }
  };

  const generateAll = async () => {
    if (packBusy || busyType) return;
    setPackBusy(true);
    setPackDone(0);
    setError(null);
    setNotice(null);
    const missing = DERIVE_ITEMS.filter((item) => !existing[item.type]);
    if (!missing.length) {
      setPackDone(DERIVE_ITEMS.length);
      setNotice('这份提纲的 5 类学习包都已生成，点下面卡片即可直接打开');
      setPackBusy(false);
      return;
    }
    let ok = 0;
    const results = await Promise.all(
      missing.map(async (item) => {
        try {
          await runOne(item.type, false);
          ok += 1;
          setPackDone(ok);
          return true;
        } catch {
          setPackDone((c) => c + 0);
          return false;
        }
      }),
    );
    await refresh();
    const okCount = results.filter(Boolean).length;
    setPackBusy(false);
    onGenerated?.();
    if (okCount === missing.length) {
      setNotice(`学习包已补齐！产物已自动放进「${sourceDoc.subject || '未分类'}」科目文件夹`);
    } else {
      setNotice(`已完成 ${okCount}/${missing.length} 项，部分未成功的可以单独点击卡片重试`);
    }
  };

  return (
    <View style={[styles.wrap, embedded && styles.wrapEmbedded]}>
      <View style={styles.headRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>AI 学习包工坊</Text>
          <Text style={styles.subtitle} numberOfLines={1}>5 种形态 · 自动按科目归档</Text>
        </View>
        <Pressable
          style={[styles.packBtn, packBusy && { opacity: 0.6 }]}
          disabled={packBusy || busyType !== null}
          onPress={generateAll}
        >
          <Text style={styles.packBtnText}>
            {packBusy ? `生成中 ${packDone}/${DERIVE_ITEMS.length}` : '一键生成整套'}
          </Text>
        </Pressable>
      </View>

      {isCompact ? (
        <View style={styles.compactRow}>
          {DERIVE_ITEMS.map((item) => {
            const docId = existing[item.type];
            const busy = busyType === item.type;
            const shortLabel = SHORT_LABELS[item.type] ?? item.label;
            return (
              <Pressable
                key={item.type}
                style={({ pressed }) => [styles.compactTile, pressed && { opacity: 0.82 }]}
                disabled={packBusy || busyType !== null}
                onPress={() => onTapItem(item.type)}
              >
                <View style={[styles.compactIcon, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon} size={19} color={item.color} />
                </View>
                <Text style={styles.compactLabel} numberOfLines={1}>{shortLabel}</Text>
                <Text style={[styles.compactState, { color: docId ? item.color : colors.textMuted }]} numberOfLines={1}>
                  {busy ? '生成中' : docId ? '已生成' : '点生成'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.grid}>
          {DERIVE_ITEMS.map((item) => {
            const docId = existing[item.type];
            const busy = busyType === item.type;
            return (
              <Pressable
                key={item.type}
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
                disabled={packBusy || busyType !== null}
                onPress={() => onTapItem(item.type)}
              >
                <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon} size={20} color={item.color} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.cardLabel}>{item.label}</Text>
                  <Text style={styles.cardDesc} numberOfLines={1}>
                    {busy ? 'AI 正在生成中…' : docId ? '已生成 · 点击查看' : item.desc}
                  </Text>
                </View>
                <View style={[styles.statusPill, docId ? { backgroundColor: item.color } : null]}>
                  <Text style={[styles.statusText, docId ? { color: '#fff' } : null]}>
                    {busy ? '…' : docId ? '查看' : '生成'}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  wrapEmbedded: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, padding: 0 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  packBtn: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  packBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  compactRow: { flexDirection: 'row', gap: 6, alignItems: 'stretch' },
  compactTile: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 9,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  compactIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  compactLabel: { fontSize: 10, fontWeight: '700', color: colors.text, marginTop: 5 },
  compactState: { fontSize: 9, marginTop: 3, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: {
    flexGrow: 1,
    flexBasis: 170,
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
  },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cardLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  cardDesc: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  statusPill: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { fontSize: 11, fontWeight: '700', color: colors.primary },
  notice: { fontSize: 12, color: colors.success, marginTop: spacing.sm, lineHeight: 18 },
  error: { fontSize: 12, color: colors.danger, marginTop: spacing.sm, lineHeight: 18 },
});
