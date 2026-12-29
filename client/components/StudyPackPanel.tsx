import { t } from "../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';
import { usePreviewMode } from '../lib/previewMode';
import { DERIVE_ITEMS } from '../lib/docKind';
import type { DocumentSummary } from '../lib/types';
import { colors, radius, spacing } from '../theme';
import { Button } from './ui';

type DeriveType = (typeof DERIVE_ITEMS)[number]['type'];

const SHORT_LABELS: Record<string, string> = {
  get mindmap() { return t("思维导图"); },
  get compare() { return t("对比表"); },
  get cheatsheet() { return t("速记单"); },
  get podcast() { return t("播客"); },
  get video() { return t("概览"); }
};

// 与后端生成标题的后缀保持一致（中/英两套），用于判断某形态是否已生成
const EXPECTED_SUFFIX: Record<DeriveType, string> = {
  mindmap: "思维导图",
  compare: "易混对比表",
  cheatsheet: "速记单",
  podcast: "音频播客",
  video: "讲解概览"
};

const EN_SUFFIX: Record<DeriveType, string> = {
  mindmap: "Mind Map",
  compare: "Comparison Table",
  cheatsheet: "Cheat Sheet",
  podcast: "Podcast",
  video: "Video Overview"
};

const SUFFIX_RE = /\s*·\s*(思维导图|易混对比表|对比表|速记单|音频播客|播客|讲解概览|讲解视频|Mind Map|Comparison Table|Cheat Sheet|Podcast|Video Overview)\s*$/;

function baseTitle(sourceTitle: string): string {
  return sourceTitle.replace(SUFFIX_RE, '').trim().slice(0, 50) || t("学习材料");
}

export function expectedDeriveTitle(sourceTitle: string, type: DeriveType, locale: 'zh' | 'en' = 'zh'): string {
  return `${baseTitle(sourceTitle)} · ${locale === 'en' ? EN_SUFFIX[type] : EXPECTED_SUFFIX[type]}`;
}

export default function StudyPackPanel({
  sourceDoc,
  onGenerated,
  embedded = false




}: {sourceDoc: {id: string;title: string;subject?: string | null;};onGenerated?: () => void;embedded?: boolean;}) {
  const router = useRouter();
  const { effectiveWidth } = usePreviewMode();
  const isCompact = effectiveWidth < 640; // 手机端卡片单列排列，避免文字被挤压省略
  const [existing, setExisting] = useState<Record<string, string>>({}); // type -> docId
  const [checked, setChecked] = useState(false);
  const [busyType, setBusyType] = useState<DeriveType | null>(null);
  const [packBusy, setPackBusy] = useState(false);
  const [packDone, setPackDone] = useState(0);
  const [packTotal, setPackTotal] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<{documents: DocumentSummary[];}>('/documents');
      const map: Record<string, string> = {};
      for (const item of DERIVE_ITEMS) {
        const sourceBase = baseTitle(sourceDoc.title);
        const found = res.documents.find(
          (d) =>
            d.kind === item.kind &&
            (baseTitle(d.title) === sourceBase || (!!d.originalTitle && baseTitle(d.originalTitle) === sourceBase)),
        );
        if (found) map[item.type] = found.id;
      }
      setExisting(map);
    } catch {

      // 列表拉不到时仍允许点击触发生成（后端幂等复用）
    } finally {
      setChecked(true);
    }}, [sourceDoc.title]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const runOne = async (type: DeriveType, force: boolean): Promise<string> => {
    const res = await api.post<{document: {id: string;};}>(`/documents/${sourceDoc.id}/derive`, { type, force });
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
      setError(e instanceof Error ? e.message : t("生成失败，请稍后重试"));
    } finally {
      setBusyType(null);
    }
  };

  const generateAll = async () => {
    if (packBusy || busyType) return;
    const missing = DERIVE_ITEMS.filter((item) => !existing[item.type]);
    if (!missing.length) return;
    setPackBusy(true);
    setPackTotal(missing.length);
    setPackDone(0);
    setError(null);
    setNotice(null);
    let ok = 0;
    const results = await Promise.all(
      missing.map(async (item) => {
        try {
          await runOne(item.type, false);
          ok += 1;
          setPackDone(ok);
          return true;
        } catch {
          return false;
        }
      })
    );
    await refresh();
    const okCount = results.filter(Boolean).length;
    setPackBusy(false);
    onGenerated?.();
    if (okCount === missing.length) {
      setNotice(t("学习包已补齐！产物已自动放进「{0}」科目文件夹", { 0: sourceDoc.subject || t("未分类") }));
    } else {
      setNotice(t("已完成 {0}/{1} 项，部分未成功的可以单独点击卡片重试", { 0: okCount, 1: missing.length }));
    }
  };

  const existingCount = DERIVE_ITEMS.filter((item) => existing[item.type]).length;
  const missingCount = DERIVE_ITEMS.length - existingCount;

  return (
    <View style={[styles.wrap, embedded && styles.wrapEmbedded]}>
      <View style={styles.headRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>{t("AI 学习包工坊")}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{t("5 种形态 · 自动按科目归档")}</Text>
        </View>
        {!checked ? (
          <Text style={styles.checkingText}>{t("检查中…")}</Text>
        ) : missingCount === 0 ? (
          <View style={styles.doneBadge}>
            <Ionicons name="checkmark-circle" size={14} color={colors.primaryDeep} />
            <Text style={styles.doneBadgeText}>{t("已全部生成")}</Text>
          </View>
        ) : (
          <Button
            label={
              packBusy
                ? t("生成中 {0}/{1}", { 0: packDone, 1: packTotal || missingCount })
                : existingCount > 0
                  ? t("补齐剩余 {0} 项", { 0: missingCount })
                  : t("批量生成 {0} 项", { 0: missingCount })
            }
            size="sm"
            variant="soft"
            onPress={generateAll}
            disabled={packBusy || busyType !== null}
          />
        )}
      </View>

      {isCompact ?
      <View style={styles.compactRow}>
          {DERIVE_ITEMS.map((item) => {
          const docId = existing[item.type];
          const busy = busyType === item.type;
          const shortLabel = SHORT_LABELS[item.type] ?? item.label;
          return (
            <Pressable
              key={item.type}
              style={({ pressed }) => [styles.compactTile, pressed && { backgroundColor: colors.surfaceAlt }]}
              disabled={packBusy || busyType !== null}
              onPress={() => onTapItem(item.type)}
            >
                <View style={[styles.compactIcon, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon} size={19} color={item.color} />
                </View>
                <Text style={styles.compactLabel} numberOfLines={1}>{shortLabel}</Text>
                <Text style={[styles.compactState, { color: docId ? item.color : colors.textMuted }]} numberOfLines={1}>
                  {busy ? t("生成中") : docId ? t("已生成") : t("点生成")}
                </Text>
              </Pressable>);

        })}
        </View> :

      <View style={styles.grid}>
          {DERIVE_ITEMS.map((item) => {
          const docId = existing[item.type];
          const busy = busyType === item.type;
          return (
            <Pressable
              key={item.type}
              style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.surfaceAlt }]}
              disabled={packBusy || busyType !== null}
              onPress={() => onTapItem(item.type)}
            >
                <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon} size={20} color={item.color} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.cardLabel}>{item.label}</Text>
                  <Text style={styles.cardDesc} numberOfLines={1}>
                    {busy ? t("AI 正在生成中…") : docId ? t("已生成 · 点击查看") : item.desc}
                  </Text>
                </View>
                <View style={[styles.statusPill, docId ? { backgroundColor: item.color } : null]}>
                  <Text style={[styles.statusText, docId ? { color: '#fff' } : null]}>
                    {busy ? '…' : docId ? t("查看") : t("生成")}
                  </Text>
                </View>
              </Pressable>);

        })}
        </View>
      }

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>);

}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  wrapEmbedded: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, padding: 0 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  checkingText: { fontSize: 11, color: colors.textMuted },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  doneBadgeText: { fontSize: 11, fontWeight: '700', color: colors.primaryDeep },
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
    alignItems: 'center'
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
    padding: 10
  },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cardLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  cardDesc: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  statusPill: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { fontSize: 11, fontWeight: '700', color: colors.primaryDeep },
  notice: { fontSize: 12, color: colors.success, marginTop: spacing.sm, lineHeight: 18 },
  error: { fontSize: 12, color: colors.danger, marginTop: spacing.sm, lineHeight: 18 }
});