import { t } from "../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { FocusPlan, ReviewPreset, ReviewPresetId, ReviewStep, ReviewStepType, StudyPlanResponse } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';
import { useReviewSession } from './ReviewSession';
import { Button, Chip, LinkButton } from './ui';

const STEP_COLORS: Record<ReviewStepType, {color: string;bg: string;}> = {
  mindmap: { color: '#9C8AA5', bg: '#F0EAF2' },
  compare: { color: '#7F9FA8', bg: '#E8F0F1' },
  cheatsheet: { color: '#A98C4E', bg: '#F5EEDD' },
  podcast: { color: '#B98584', bg: '#F6E9E8' },
  feynman: { color: '#8C7A62', bg: '#EFE7D8' },
  quiz: { color: colors.primaryDeep, bg: colors.primarySoft }
};

const CUSTOM_ORDER: {type: ReviewStepType;label: string;mins: number;}[] = [
{ type: 'mindmap', get label() { return t("思维导图"); }, mins: 3 },
{ type: 'compare', get label() { return t("易混对比表"); }, mins: 3 },
{ type: 'cheatsheet', get label() { return t("一页速记单"); }, mins: 4 },
{ type: 'podcast', get label() { return t("音频播客"); }, mins: 6 },
{ type: 'feynman', get label() { return t("费曼复述"); }, mins: 4 },
{ type: 'quiz', get label() { return t("刷题自测"); }, mins: 10 }];


const PRESET_LABEL: Record<string, string> = {
  get balanced() { return t("均衡提分包"); },
  get light() { return t("碎片轻松包"); },
  get intensive() { return t("薄弱攻坚包"); }
};

const FLOW_SHORT: Record<ReviewStepType, string> = {
  get mindmap() { return t("导图"); },
  get compare() { return t("对比"); },
  get cheatsheet() { return t("速记"); },
  get podcast() { return t("播客"); },
  get feynman() { return t("复述"); },
  get quiz() { return t("刷题"); }
};

export default function ReviewPlanCard({
  focus,
  plan,
  onPlanChange




}: {focus: FocusPlan | null;plan: StudyPlanResponse | null;onPlanChange: (p: StudyPlanResponse) => void;}) {
  const router = useRouter();
  const { user, updateProfile } = useAuth();
  const { startFlow, openSingle } = useReviewSession();
  const presets = useMemo(() => focus?.presets ?? [], [focus]);

  const [selectedId, setSelectedId] = useState<ReviewPresetId>(
    () => user?.reviewPreset as ReviewPresetId || presets.find((p) => p.recommended)?.id || 'balanced'
  );
  const initializedRef = useRef(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customTypes, setCustomTypes] = useState<ReviewStepType[]>(() =>
  user?.reviewTypes?.length ? user.reviewTypes as ReviewStepType[] : ['mindmap', 'quiz']
  );
  const [customDocId, setCustomDocId] = useState<string | null>(null);
  const [futureOpen, setFutureOpen] = useState(false);
  const [weakOpen, setWeakOpen] = useState(false);
  const [skipBusy, setSkipBusy] = useState<string | null>(null);

  useEffect(() => {
    if (initializedRef.current || presets.length === 0) return;
    initializedRef.current = true;
    const fromPref = user?.reviewPreset as ReviewPresetId || null;
    const valid = fromPref && presets.some((p) => p.id === fromPref);
    const target = valid ? fromPref : presets.find((p) => p.recommended)?.id ?? presets[0]!.id;
    setSelectedId(target);
  }, [presets, user?.reviewPreset]);

  const selected = presets.find((p) => p.id === selectedId) ?? presets[0] ?? null;

  useEffect(() => {
    if (!selected) return;
    const next: Record<string, boolean> = {};
    for (const s of selected.steps) next[s.key] = true;
    setChecked(next);
    // 每次换预设时清空提示文案
    setNotice(null);
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedSteps = useMemo(
    () => selected ? selected.steps.filter((s) => checked[s.key] !== false) : [],
    [selected, checked]
  );
  const selectedMinutes = selectedSteps.reduce((s, x) => s + x.estMinutes, 0);

  const selectPreset = (p: ReviewPreset) => {
    setSelectedId(p.id);
    setNotice(null);
    if ((user?.reviewPreset ?? 'balanced') !== p.id) {
      updateProfile({ reviewPreset: p.id }).
      then(() => setNotice(t("已记住「{0}」为默认方案，可在「设置 → 复习偏好」修改", { 0: p.name }))).
      catch(() => {});
    }
  };

  const startSelected = () => {
    if (!selected) return;
    startFlow(selected.name, selectedSteps);
  };

  const startCustom = (asDefault: boolean) => {
    const ordered = CUSTOM_ORDER.filter((c) => customTypes.includes(c.type));
    if (ordered.length === 0) {
      setNotice(t("请先勾选至少一种复习方式"));
      return;
    }
    const fallbackDocId = focus?.items[0]?.documentId ?? null;
    const docId = customDocId ?? fallbackDocId;
    const srcStep = presets.flatMap((p) => p.steps).find((s) => s.documentId === docId) ?? presets[0]?.steps[0];
    if (!srcStep && !docId) {
      setNotice(t("先导入一篇提纲，再来自由组合复习方式"));
      return;
    }
    const docTitle = srcStep?.documentTitle ?? '';
    const docSubject = srcStep?.subject ?? null;
    const steps: ReviewStep[] = ordered.map((c) => ({
      key: `custom-${c.type}`,
      type: c.type,
      typeLabel: c.label,
      actionLabel: c.label,
      documentId: srcStep?.documentId ?? docId!,
      documentTitle: docTitle,
      subject: docSubject,
      targetDocId: presets.flatMap((p) => p.steps).find((s) => s.type === c.type && s.documentId === (srcStep?.documentId ?? docId))?.targetDocId ?? null,
      deckId: c.type === 'quiz' || c.type === 'feynman' ? srcStep?.deckId ?? null : null,
      reason: t("自定义组合步骤"),
      estMinutes: c.mins,
      count: c.type === 'quiz' ? 8 : c.type === 'feynman' ? 3 : 0
    }));
    if (asDefault) {
      updateProfile({ reviewTypes: customTypes }).
      then(() => setNotice(t("已保存为默认复习方式组合（设置页也可修改）"))).
      catch(() => {});
    }
    startFlow(t("自定义组合"), steps);
  };

  const skipFutureItem = async (itemId: string) => {
    if (skipBusy || !plan) return;
    setSkipBusy(itemId);
    try {
      const res = await api.post<{plan: StudyPlanResponse;}>(`/plan/items/${itemId}/skip`, {});
      onPlanChange(res.plan);
    } catch {
      setNotice(t("暂时无法顺延这项任务"));
    } finally {
      setSkipBusy(null);
    }
  };

  const futureDays = (plan?.days ?? []).filter((d) => d.dayIndex >= 1 && d.items.length > 0).slice(0, 3);
  const tomorrowCount = futureDays.find((d) => d.dayIndex === 1)?.items.length ?? 0;
  const sourceOptions = (focus?.items ?? []).slice(0, 6);

  if (presets.length === 0) {
    return (
      <View style={styles.card}>
        <View style={styles.headRow}>
          <View style={[styles.titleIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="sparkles-outline" size={15} color={colors.primaryDeep} />
          </View>
          <Text style={styles.title}>{t("今日复习方案")}</Text>
        </View>
        <Text style={styles.emptyText}>{t("库里还没有源提纲，先导入一篇材料生成提纲，系统就会为你配好 3 套复习方案。")}</Text>
        <Button label={t("导入第一篇材料")} onPress={() => router.push('/library/new' as never)} style={{ marginTop: spacing.md }} />
      </View>);

  }

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          <View style={[styles.titleIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="compass-outline" size={15} color={colors.primaryDeep} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t("今日复习方案")}</Text>
            {focus?.headline ? <Text style={styles.subHint} numberOfLines={1}>{t("建议关注：{0}", { 0: focus.headline })}</Text> : null}
          </View>
        </View>
        <View style={styles.budgetPill}>
          <Text style={styles.budgetText}>{t("已选 {0} 分钟", { 0: selectedMinutes })}</Text>
        </View>
      </View>

      {/* 三套预设方案三选一 */}
      <View style={{ gap: 8, marginTop: spacing.sm }}>
        {presets.map((p) => {
          const active = p.id === selected?.id;
          return (
            <Pressable
              key={p.id}
              onPress={() => selectPreset(p)}
              style={[styles.presetRow, active && styles.presetRowOn]}
            >
              <View style={[styles.radio, active && styles.radioOn]}>
                {active ? <View style={styles.radioInner} /> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={styles.presetName}>{p.name}</Text>
                  {p.recommended ?
                  <View style={styles.recTag}>
                      <Text style={styles.recTagText}>{t("系统建议")}</Text>
                    </View> :
                  null}
                </View>
                <Text style={styles.presetTagline} numberOfLines={1}>{p.tagline}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                <Text style={styles.presetMins}>{t("{0} 分", { 0: p.estMinutes })}</Text>
                <Text style={styles.presetFlow} numberOfLines={1}>
                  {p.steps.map((s) => FLOW_SHORT[s.type]).join(' → ')}
                </Text>
              </View>
            </Pressable>);

        })}
      </View>

      {/* 当前选中方案的步骤微调 */}
      {selected ?
      <View style={styles.stepsBox}>
          <View style={styles.stepsHead}>
            <Text style={styles.stepsTitle}>{t("{0} · 步骤清单（可取消勾选）", { 0: selected.name })}</Text>
            <Text style={styles.stepsCount}>{t("{0}/{1} 步", { 0: selectedSteps.length, 1: selected.steps.length })}</Text>
          </View>
          {selected.steps.map((s) => {
          const on = checked[s.key] !== false;
          const palette = STEP_COLORS[s.type];
          return (
            <View key={s.key} style={[styles.stepRow, !on && { opacity: 0.55 }]}>
                <Pressable
                onPress={() => setChecked((prev) => ({ ...prev, [s.key]: !on }))}
                style={[styles.checkbox, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                hitSlop={6}
                accessibilityLabel={t("勾选{0}", { 0: s.typeLabel })}
              >
                  {on ? <Ionicons name="checkmark" size={13} color="#fff" /> : null}
                </Pressable>
                <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => setChecked((prev) => ({ ...prev, [s.key]: !on }))}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <View style={[styles.kindPill, { backgroundColor: palette.bg }]}>
                      <Text style={[styles.kindPillText, { color: palette.color }]}>{s.typeLabel}</Text>
                    </View>
                    <Text style={styles.stepDoc} numberOfLines={1}>{s.documentTitle}</Text>
                  </View>
                  <Text style={styles.stepReason} numberOfLines={2}>{s.reason}</Text>
                </Pressable>
                <View style={styles.stepRight}>
                  <Text style={styles.stepMin}>{t("{0}分", { 0: s.estMinutes })}</Text>
                  <LinkButton label={t("单练")} onPress={() => openSingle(s)} style={{ paddingVertical: 0 }} />
                </View>
              </View>);

        })}

          <Button
          label={selectedSteps.length > 0 ? t("开始这套复习（{0} 步 · 约 {1} 分钟）", { 0: selectedSteps.length, 1: selectedMinutes }) : t("请先勾选至少一步")}
          onPress={startSelected}
          disabled={selectedSteps.length === 0}
          style={{ marginTop: spacing.md }}
        />

          <Pressable onPress={() => setCustomOpen(!customOpen)} style={styles.customToggle}>
            <Text style={styles.customToggleText}>
              {customOpen ? t("收起自由组合 ▲") : t("想完全自己搭？展开自由组合 ▼")}
            </Text>
          </Pressable>

          {customOpen ?
        <View style={styles.customBox}>
              <Text style={styles.customLabel}>{t("1. 选要复习的提纲材料")}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {sourceOptions.map((it) => {
              const on = (customDocId ?? sourceOptions[0]?.documentId) === it.documentId;
              return (
                <Chip
                  key={it.documentId}
                  label={it.title}
                  active={on}
                  onPress={() => setCustomDocId(it.documentId)}
                  style={{ maxWidth: 180, height: 30 }}
                  textStyle={{ fontSize: 11 }}
                />);

            })}
              </ScrollView>
              <Text style={styles.customLabel}>{t("2. 勾选复习方式（多选）")}</Text>
              <View style={styles.customGrid}>
                {CUSTOM_ORDER.map((c) =>
            <Chip
              key={c.type}
              label={c.label}
              active={customTypes.includes(c.type)}
              onPress={() =>
              setCustomTypes((prev) =>
              prev.includes(c.type) ? prev.filter((t) => t !== c.type) : [...prev, c.type]
              )
              }
              style={{ height: 30 }}
              textStyle={{ fontSize: 11 }}
            />
            )}
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                <Button label={t("开始我的组合")} size="sm" onPress={() => startCustom(false)} style={{ flex: 1 }} />
                <Button label={t("存为默认")} size="sm" variant="accent" onPress={() => startCustom(true)} style={{ flex: 0.8 }} />
              </View>
            </View> :
        null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        </View> :
      null}

      {/* 未来几天计划精简条 */}
      <Pressable onPress={() => setFutureOpen(!futureOpen)} style={styles.futureBar}>
        <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
        <Text style={styles.futureText}>{t("未来安排：明天{0} 项{1}", { 0:
            tomorrowCount, 1: futureDays.length > 1 ? t(" · 后续还有 {0} 天有计划", { 0: futureDays.length - 1 }) : '' })}
        </Text>
        <Text style={styles.futureLink}>{futureOpen ? t("收起 ▲") : t("查看 ›")}</Text>
      </Pressable>
      {futureOpen ?
      <View style={styles.futureList}>
          {futureDays.length === 0 ?
        <Text style={styles.futureEmpty}>{t("后续几天暂时没有排入专属计划，可在设置调整预算后重新生成。")}</Text> :

        futureDays.map((d) =>
        <View key={d.dayIndex} style={{ marginBottom: spacing.sm }}>
                <Text style={styles.futureDayTitle}>{t("第 {0} 天 · {1} 分钟", { 0: d.dayIndex + 1, 1: d.totalMinutes })}</Text>
                {d.items.map((it) =>
          <View key={it.id} style={styles.futureItemRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.futureItemTitle} numberOfLines={1}>{it.kpName}</Text>
                      <Text style={styles.futureItemMeta}>{t("{0} · {1} 分钟", { 0: it.typeLabel, 1: it.estMinutes })}</Text>
                    </View>
                    <Pressable
              disabled={skipBusy !== null}
              onPress={() => skipFutureItem(it.id)}
              hitSlop={6}
              style={({ pressed }) => [styles.futureSkipBtn, pressed && { backgroundColor: colors.primarySoft }]}
            >
                      <Text style={styles.futureSkipText}>{skipBusy === it.id ? '…' : t("顺延")}</Text>
                    </Pressable>
                  </View>
          )}
              </View>
        )
        }
        </View> :
      null}

      {/* 按材料看薄弱点（折叠保留原复习方向信息） */}
      {focus && focus.items.length > 0 ?
      <>
          <Pressable onPress={() => setWeakOpen(!weakOpen)} style={styles.futureBar}>
            <Ionicons name="list-outline" size={14} color={colors.textMuted} />
            <Text style={styles.futureText}>{t("按材料看复习依据（{0} 篇）", { 0: focus.items.length })}</Text>
            <Text style={styles.futureLink}>{weakOpen ? t("收起 ▲") : t("展开 ›")}</Text>
          </Pressable>
          {weakOpen ?
        <View style={styles.futureList}>
              {focus.items.map((it) =>
          <Pressable key={it.documentId} onPress={() => router.push(`/documents/${it.documentId}` as never)} style={styles.weakRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.futureItemTitle} numberOfLines={1}>{it.title}</Text>
                    <Text style={styles.futureItemMeta} numberOfLines={2}>{it.reason}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                </Pressable>
          )}
            </View> :
        null}
        </> :
      null}

      <Text style={styles.footNote}>{t("提示：当前默认方案为「{0}」，可在设置 → 复习偏好中修改。", { 0: PRESET_LABEL[user?.reviewPreset ?? 'balanced'] ?? t("均衡提分包") })}</Text>
    </View>);

}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04), 0 6px 18px rgba(92, 78, 52, 0.05)'
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  titleIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  subHint: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  budgetPill: { backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  budgetText: { fontSize: 11, fontWeight: '700', color: colors.primaryDeep },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg
  },
  presetRowOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.primary },
  radioInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  presetName: { fontSize: 14, fontWeight: '700', color: colors.text },
  recTag: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 1 },
  recTagText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  presetTagline: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  presetMins: { fontSize: 12, fontWeight: '700', color: colors.primaryDeep },
  presetFlow: { fontSize: 10, color: colors.textMuted },
  stepsBox: { marginTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  stepsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  stepsTitle: { fontSize: 12, fontWeight: '700', color: colors.text },
  stepsCount: { fontSize: 11, color: colors.textMuted },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  kindPill: { borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 },
  kindPillText: { fontSize: 10, fontWeight: '700' },
  stepDoc: { fontSize: 12, fontWeight: '700', color: colors.text, flexShrink: 1, maxWidth: '62%' },
  stepReason: { fontSize: 11, color: colors.textMuted, marginTop: 3, lineHeight: 16 },
  stepRight: { alignItems: 'flex-end', gap: 4 },
  stepMin: { fontSize: 11, fontWeight: '700', color: colors.primaryDeep },
  singleLink: { fontSize: 11, color: colors.primaryDeep, fontWeight: '600' },
  customToggle: { marginTop: spacing.sm, alignSelf: 'center', paddingVertical: 6 },
  customToggleText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  customBox: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm, gap: 6, marginTop: 4 },
  customLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted, marginTop: 4 },
  miniChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, maxWidth: 180 },
  miniChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  miniChipText: { fontSize: 11, color: colors.text, fontWeight: '600' },
  customGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  customChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  customChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  customChipText: { fontSize: 11, fontWeight: '600', color: colors.text },
  notice: { fontSize: 11, color: colors.success, marginTop: spacing.sm, lineHeight: 16 },
  futureBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.sm },
  futureText: { flex: 1, fontSize: 12, color: colors.textMuted, fontWeight: '500' },
  futureLink: { fontSize: 11, color: colors.primaryDeep, fontWeight: '600' },
  futureList: { marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm },
  futureEmpty: { fontSize: 11, color: colors.textMuted, lineHeight: 17 },
  futureDayTitle: { fontSize: 11, fontWeight: '700', color: colors.text, marginBottom: 4 },
  futureItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, gap: 8 },
  futureItemTitle: { fontSize: 12, fontWeight: '600', color: colors.text },
  futureItemMeta: { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  futureSkipBtn: { backgroundColor: colors.surface, borderRadius: radius.sm, paddingHorizontal: 10, height: 28, justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  futureSkipText: { fontSize: 10, color: colors.textMuted },
  weakRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  footNote: { fontSize: 10, color: colors.textMuted, marginTop: spacing.sm, lineHeight: 15 },
  emptyText: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 22, marginTop: spacing.sm }
});