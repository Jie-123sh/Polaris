import { t, getLang } from "../../lib/i18n";import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import DeckIcon from '../../components/DeckIcon';
import PersonalizeSheet from '../../components/PersonalizeSheet';
import { useCustomization } from '../../components/CustomizationProvider';
import ReviewPlanCard from '../../components/ReviewPlanCard';
import StudyPackPanel from '../../components/StudyPackPanel';
import VoiceMicButton from '../../components/VoiceMicButton';
import { Button, Chip, Empty, ErrorText, Loading, Screen } from '../../components/ui';
import { useVoiceInput } from '../../lib/voiceInput';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { DeckSummary, DocumentSummary, FocusPlan, Stats, StudyPlanResponse } from '../../lib/types';
import { colors, fontSize, radius, spacing } from '../../theme';

// 首页 Bento 仪表盘：宽屏自动展开双栏，手机自动收成单列
export default function HomeScreen() {
  const router = useRouter();
  // Polaris 为移动应用，首页固定单列手机布局
  const isWide = false;

  const [searchInput, setSearchInput] = useState('');
  const goSearch = () => {
    const q = searchInput.trim();
    if (q.length >= 2) router.push({ pathname: '/search', params: { q } });else
    router.push('/search' as never);
  };
  const { user } = useAuth();
  const { deckStyle, setDeckStyle, resetDeckStyle } = useCustomization();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [deckPicker, setDeckPicker] = useState<DeckSummary | null>(null);
  const [sourceDocs, setSourceDocs] = useState<DocumentSummary[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [focus, setFocus] = useState<FocusPlan | null>(null);
  const [plan, setPlan] = useState<StudyPlanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 语音搜索 / 答疑：说完自动带进搜索页，和手动输入走同一条链路
  const voice = useVoiceInput({
    onTranscript: (text) => {
      setSearchInput(text);
      router.push({ pathname: '/search', params: { q: text } });
    },
    onPartial: (text) => setSearchInput(text)
  });

  const load = useCallback(async () => {
    try {
      const [deckRes, statsRes, focusRes, docsRes, planResult] = await Promise.all([
      api.get<{decks: DeckSummary[];}>('/decks'),
      api.get<Stats>('/stats'),
      api.get<FocusPlan>(`/library/focus?locale=${getLang()}`),
      api.get<{documents: DocumentSummary[];}>('/documents').catch(() => ({ documents: [] as DocumentSummary[] })),
      api.
      get<StudyPlanResponse>(`/plan?locale=${getLang()}`).
      then((r) => ({ data: r })).
      catch(() => ({ data: null as StudyPlanResponse | null }))]
      );
      setDecks(deckRes.decks);
      setStats(statsRes);
      setFocus(focusRes);
      setSourceDocs(docsRes.documents);
      setPlan(planResult.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("加载失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const candidateSources = useMemo(
    () => sourceDocs.filter((d) => d.kind === 'outline' || d.kind === 'search').slice(0, 8),
    [sourceDocs]
  );
  const selectedSource =
  candidateSources.find((d) => d.id === selectedSourceId) ?? candidateSources[0] ?? null;

  if (loading) {
    return (
      <Screen maxWidth={isWide ? 1120 : 430}>
        <Loading />
      </Screen>);

  }

  const profile = focus?.profile;

  const profileBlock =
  profile && profile.kpCount > 0 ?
  <View style={styles.profileCard}>
        <View style={styles.planHeader}>
          <View style={styles.cardTitleRow}>
            <View style={[styles.titleIcon, { backgroundColor: colors.successSoft }]}>
              <Ionicons name="stats-chart-outline" size={14} color={colors.success} />
            </View>
            <Text style={styles.profileTitle}>{t("学习状态画像")}</Text>
          </View>
          <Text style={styles.budgetLabel}>{t("整体掌握度 {0}%", { 0: profile.overallMastery })}</Text>
        </View>
        <View style={styles.distRow}>
          <DistPill label={t("已掌握")} count={profile.distribution.mastered} color={colors.success} />
          <DistPill label={t("巩固中")} count={profile.distribution.consolidating} color={colors.warning} />
          <DistPill label={t("薄弱")} count={profile.distribution.weak} color={colors.danger} />
          <DistPill label={t("未摸底")} count={profile.distribution.untested} color={colors.textMuted} />
        </View>
        {profile.weakKps.length > 0 ?
    <Text style={styles.profileWeakLine} numberOfLines={2}>{t("优先补强：{0}", { 0:
        profile.weakKps.slice(0, 3).map((k) => `${k.name}（${k.masteryScore}%）`).join(' · ') })}
    </Text> :
    null}
      </View> :
  null;

  const decksBlock =
  <View style={styles.decksWrap}>
      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>{t("我的卡组（{0}）", { 0: decks.length })}</Text>
        <Button label={t("+ 新建卡组")} size="sm" variant="soft" onPress={() => router.push('/deck/new' as never)} />
      </View>
      {decks.length === 0 ?
    <Empty icon="albums-outline" title={t("还没有卡组")} hint={t("建一篇提纲后，从提纲里出题就能生成卡组")} /> :

    <View style={styles.deckGrid}>
          {[...decks]
        .sort((a, b) => Number(Boolean(deckStyle(b.id).pinned)) - Number(Boolean(deckStyle(a.id).pinned)))
        .slice(0, isWide ? 6 : 4)
        .map((deck) => {
          const style = deckStyle(deck.id);
          return (
      <Pressable
        key={deck.id}
        style={({ pressed }) => [styles.deckCard, isWide && { width: '48.5%' }, pressed && { backgroundColor: colors.surfaceAlt }]}
        onPress={() => router.push(`/deck/${deck.id}` as never)}
        onLongPress={() => setDeckPicker(deck)}
        delayLongPress={350}
        accessibilityHint={t("长按可换图标、主题色或置顶")}
      >
              <DeckIcon size={36} icon={style.icon} color={style.color} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.deckTitleRow}>
                  <Text style={styles.deckTitle} numberOfLines={1}>
                    {deck.title}
                  </Text>
                  {style.pinned ? (
                    <View style={styles.deckPin}>
                      <Text style={styles.deckPinText}>{t("置顶")}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.deckMeta}>{t("{0} 道题{1}", { 0:
              deck.cardCount, 1: deck.dueCount > 0 ? t(" · {0} 道待复习", { 0: deck.dueCount }) : '' })}
          </Text>
              </View>
              {deck.dueCount > 0 ?
        <View style={styles.badge}>
                  <Text style={styles.badgeText}>{deck.dueCount}</Text>
                </View> :

        <Ionicons name="chevron-forward" size={18} color={colors.border} />
        }
            </Pressable>
          );
        })}
        </View>
    }
      {decks.length > 0 ? (
        <Text style={styles.deckTip}>{t("长按卡组可换图标、主题色或置顶")}</Text>
      ) : null}
    </View>;


  const reviewCard =
  <ReviewPlanCard focus={focus} plan={plan} onPlanChange={setPlan} />;


  const todaySteps = plan?.days?.[0]?.items?.length ?? 0;
  const todayDate = new Date();
  const weekLabel = [t("周日"), t("周一"), t("周二"), t("周三"), t("周四"), t("周五"), t("周六")][todayDate.getDay()];

  return (
    <Screen maxWidth={1120}>
      <View style={styles.hero}>
        <Image
          source={require('../../assets/backgrounds/home-hero-bg.jpg')}
          style={styles.heroBg}
          resizeMode="cover"
        />
        <View style={styles.heroTint} pointerEvents="none" />
        <View style={styles.heroTop}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroDate}>{t("{0}月{1}日 · {2}", { 0:
                todayDate.getMonth() + 1, 1: todayDate.getDate(), 2: weekLabel })}
            </Text>
            <Text style={styles.heroTitle} numberOfLines={1}>
              Hi，{user?.nickname ?? t("同学")}
            </Text>
            <Text style={styles.heroSub}>{t("选一个顺手的方案，今天一步步来")}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable
              onPress={() => router.push('/profile')}
              accessibilityLabel={t("个人信息")}
              style={({ pressed }) => [styles.heroIcon, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="person-outline" size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings')}
              accessibilityLabel={t("设置")}
              style={({ pressed }) => [styles.heroIcon, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
        <View style={styles.heroPills}>
          <HeroPill label={t("待复习")} value={t("{0} 道", { 0: focus?.summary.dueCards ?? 0 })} />
          <HeroPill label={t("掌握度")} value={profile ? `${profile.overallMastery}%` : '—'} />
          <HeroPill label={t("今日方案")} value={t("{0} 步", { 0: todaySteps })} />
        </View>
      </View>

      <View style={styles.searchWrap}>
        <View style={styles.searchBar}>
          <Pressable onPress={goSearch} hitSlop={8}>
            <Ionicons name="search" size={17} color={colors.textMuted} />
          </Pressable>
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={voice.listening ? t("正在聆听，请说话…") : t("搜我的材料，或直接问 AI 问题…")}
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            onSubmitEditing={goSearch}
            returnKeyType="search"
          />
          <VoiceMicButton phase={voice.phase} onPress={voice.toggle} />
          <Pressable onPress={goSearch} hitSlop={8} accessibilityLabel={t("搜索")}>
            <Ionicons name="arrow-forward-circle" size={24} color={colors.primary} />
          </Pressable>
        </View>
        {voice.error || voice.notice ? (
          <Text style={[styles.voiceHint, voice.error ? styles.voiceError : null]}>{voice.error ?? voice.notice}</Text>
        ) : null}
      </View>

      <View style={styles.quickRow}>
        <QuickAction
          icon="document-text-outline"
          title={t("导入材料")}
          hint={t("生成提纲与学习包")}
          color={colors.primary}
          bg={colors.primarySoft}
          onPress={() => router.push('/library/new' as never)}
          isWide={isWide}
        />
        <QuickAction
          icon="camera-outline"
          title={t("拍照解题")}
          hint={t("拍一张题给讲解")}
          color={colors.warning}
          bg={colors.warningSoft}
          onPress={() => router.push('/solve' as never)}
          isWide={isWide}
        />
      </View>

      {reviewCard}

      <View style={styles.packPanelWrap}>
        <View style={styles.packTopRow}>
          <View style={styles.metricInline}>
            <MetricInline label={t("学习资料")} value={focus?.summary.documents ?? sourceDocs.length} />
            <View style={styles.metricDot} />
            <MetricInline label={t("题目")} value={stats?.cards ?? 0} />
            <View style={styles.metricDot} />
            <MetricInline label={t("正确率")} value={`${stats?.accuracy ?? 0}%`} />
          </View>
          {candidateSources.length > 1 ?
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={isWide ? { maxWidth: '62%' } : { width: '100%', marginTop: 4 }}
            contentContainerStyle={styles.chipRow}
          >
              {candidateSources.map((s) => {
              const active = s.id === selectedSource?.id;
              return (
                <Chip
                  key={s.id}
                  label={s.title}
                  active={active}
                  onPress={() => setSelectedSourceId(s.id)}
                  style={{ maxWidth: 220, height: 30 }}
                  textStyle={{ fontSize: 12 }}
                />);

            })}
            </ScrollView> :
          null}
        </View>
        {selectedSource ?
        <StudyPackPanel
          embedded
          key={selectedSource.id}
          sourceDoc={{ id: selectedSource.id, title: selectedSource.title, subject: selectedSource.subject }}
          onGenerated={load}
        /> :

        <Pressable style={styles.packEmptyBox} onPress={() => router.push('/library/new' as never)}>
            <Ionicons name="sparkles-outline" size={22} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.packEmptyTitle}>{t("导入第一篇材料，解锁完整 AI 学习包")}</Text>
              <Text style={styles.packHint}>{t("生成提纲后，可一键扩展思维导图、易混对比表、一页速记单、音频播客和讲解概览")}</Text>
            </View>
            <Text style={styles.packEmptyAction}>{t("去导入 ›")}</Text>
          </Pressable>
        }
      </View>

      <ErrorText message={error} />

      {decksBlock}
      {profileBlock}

      <PersonalizeSheet
        visible={deckPicker !== null}
        onClose={() => setDeckPicker(null)}
        mode="deck"
        previewTitle={deckPicker?.title ?? ''}
        previewSubtitle={deckPicker ? t("{0} 道题", { 0: deckPicker.cardCount }) : undefined}
        deckIcon={deckPicker ? deckStyle(deckPicker.id).icon : 'stack'}
        deckColor={deckPicker ? deckStyle(deckPicker.id).color : 'oat'}
        onDeckIcon={(icon) => {
          if (deckPicker) setDeckStyle(deckPicker.id, { icon });
        }}
        onDeckColor={(color) => {
          if (deckPicker) setDeckStyle(deckPicker.id, { color });
        }}
        pinned={deckPicker ? Boolean(deckStyle(deckPicker.id).pinned) : false}
        onPinnedChange={(pinned) => {
          if (deckPicker) setDeckStyle(deckPicker.id, { pinned });
        }}
        onReset={() => {
          if (deckPicker) resetDeckStyle(deckPicker.id);
        }}
      />
    </Screen>);

}

function QuickAction({
  icon,
  title,
  hint,
  color,
  bg,
  onPress,
  isWide








}: {icon: keyof typeof Ionicons.glyphMap;title: string;hint: string;color: string;bg: string;onPress: () => void;isWide: boolean;}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.quickCard, { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 10 }, pressed && { backgroundColor: colors.surfaceAlt }]}
      onPress={onPress}
    >
      <View style={[styles.quickIconBox, { backgroundColor: bg, width: 34, height: 34 }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={{ marginLeft: 8, flex: 1, minWidth: 0 }}>
        <Text style={styles.quickTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.quickHint} numberOfLines={1}>{hint}</Text>
      </View>
    </Pressable>);

}

function MetricInline({ label, value }: {label: string;value: number | string;}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
      <Text style={styles.metricInlineValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>);

}

function HeroPill({ label, value }: {label: string;value: string;}) {
  return (
    <View style={styles.heroPill}>
      <Text style={styles.heroPillValue}>{value}</Text>
      <Text style={styles.heroPillLabel}>{label}</Text>
    </View>);

}

function DistPill({ label, count, color }: {label: string;count: number;color: string;}) {
  return (
    <View style={styles.distPill}>
      <Text style={[styles.distCount, { color }]}>{count}</Text>
      <Text style={styles.distLabel}>{label}</Text>
    </View>);

}

const styles = StyleSheet.create({
  // 鼠尾草绿 Hero 卡：问候 + 日期 + 3 个小胶囊
  hero: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: colors.primary,
    borderRadius: 24,
    padding: spacing.lg,
    paddingBottom: spacing.lg,
    marginBottom: spacing.md,
    boxShadow: '0 8px 22px rgba(126, 155, 121, 0.30)'
  },
  heroBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 1 },
  heroTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(48, 78, 48, 0.08)'
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  heroDate: { fontSize: 12, color: 'rgba(255,255,255,0.82)', fontWeight: '600', letterSpacing: 0.4 },
  heroTitle: { marginTop: 4, fontSize: 24, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3, lineHeight: 30 },
  heroSub: { marginTop: 4, fontSize: 13, color: 'rgba(255,255,255,0.88)', lineHeight: 19 },
  heroIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.20)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroPills: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  heroPill: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center'
  },
  heroPillValue: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  heroPillLabel: { marginTop: 2, fontSize: 11, color: 'rgba(255,255,255,0.82)' },
  searchWrap: { marginBottom: spacing.md },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: spacing.lg,
    paddingRight: 10,
    height: 46,
    marginBottom: 0,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.05)'
  },
  searchInput: { flex: 1, fontSize: fontSize.body, color: colors.text, height: '100%', outlineStyle: 'none' } as never,
  voiceHint: { marginTop: 6, marginHorizontal: spacing.xs, fontSize: 12, color: colors.primaryDeep, lineHeight: 17 },
  voiceError: { color: colors.danger },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  metricLabel: { fontSize: fontSize.caption, color: colors.textMuted },
  metricInline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metricInlineValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  metricDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.border },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  titleIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  planHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm, gap: spacing.sm },
  budgetLabel: {
    fontSize: 11,
    color: colors.textMuted,
    flexShrink: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    overflow: 'hidden'
  },
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.04), 0 6px 18px rgba(92, 78, 52, 0.05)'
  },
  profileTitle: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: -0.2 },
  distRow: { flexDirection: 'row', gap: spacing.sm },
  distPill: { flex: 1, alignItems: 'center', backgroundColor: colors.bg, borderRadius: radius.md, paddingVertical: spacing.sm },
  distCount: { fontSize: fontSize.body, fontWeight: '700' },
  distLabel: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  profileWeakLine: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted },
  decksWrap: { marginTop: spacing.xs, marginBottom: spacing.lg },
  quickRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  quickCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    alignItems: 'center',
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.05)'
  },
  quickCardWide: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: spacing.lg },
  quickIconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  quickHint: { marginTop: 2, fontSize: 11, color: colors.textMuted, lineHeight: 15 },
  packPanelWrap: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.lg
  },
  packTopRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 4 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 220
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  packEmptyBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primarySoft, borderRadius: radius.lg, padding: spacing.lg },
  packEmptyTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  packHint: { fontSize: fontSize.caption, color: colors.textMuted, marginTop: 4 },
  packEmptyAction: { color: colors.primaryDeep, fontWeight: '700', fontSize: fontSize.body },
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  col: { flex: 1, minWidth: 0 },
  deckGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  deckCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    boxShadow: '0 1px 2px rgba(92, 78, 52, 0.05)'
  },
  deckIconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  deckTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  deckTitle: { flexShrink: 1, fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  deckPin: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 },
  deckPinText: { fontSize: 9, fontWeight: '800', color: colors.primaryDeep },
  deckTip: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted },
  deckMeta: { marginTop: 3, fontSize: fontSize.caption, color: colors.textMuted },
  badge: { minWidth: 26, height: 26, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: colors.primaryDeep, fontWeight: '700', fontSize: fontSize.caption }
});
