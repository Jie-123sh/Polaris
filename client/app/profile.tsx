import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CardBox, Screen } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Stats } from '../lib/types';
import { colors, fontSize, radius, spacing } from '../theme';

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      api
        .get<Stats>('/stats')
        .then((res) => {
          if (!cancelled) setStats(res);
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const weeklyAnswered = stats?.last7Days.reduce((sum, day) => sum + day.answered, 0) ?? 0;
  const weeklyCorrect = stats?.last7Days.reduce((sum, day) => sum + day.correct, 0) ?? 0;
  const weeklyAccuracy = weeklyAnswered === 0 ? 0 : Math.round((weeklyCorrect / weeklyAnswered) * 100);
  const initial = (user?.nickname ?? '?').trim().slice(0, 1).toUpperCase() || '?';
  const joined = user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '';

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.bigAvatar}>
          <Text style={styles.bigAvatarText}>{initial}</Text>
        </View>
        <Text style={styles.nickname}>{user?.nickname ?? '同学'}</Text>
        {user?.account ? (
          <Text style={styles.account} selectable>
            登录账号：{user.account}
          </Text>
        ) : null}
        {!user?.guest && user?.email ? <Text style={styles.email}>{user.email}</Text> : null}
        {joined ? <Text style={styles.joined}>加入于 {joined}</Text> : null}
        <Pressable style={styles.editButton} onPress={() => router.push('/settings')}>
          <Text style={styles.editText}>修改资料</Text>
        </Pressable>
      </View>

      <CardBox>
        <Text style={styles.sectionLabel}>累计</Text>
        <Row label="练习次数" value={`${stats?.attempts ?? 0} 次`} />
        <Row label="总正确率" value={`${stats?.accuracy ?? 0}%`} />
        <Row label="待复习" value={`${stats?.dueToday ?? 0} 道`} />
        <Row label="未解决错题" value={`${stats?.openWrongItems ?? 0} 道`} />
      </CardBox>

      <CardBox>
        <Text style={styles.sectionLabel}>最近 7 天</Text>
        <Row label="答题数" value={`${weeklyAnswered} 道`} />
        <Row label="本周正确率" value={`${weeklyAccuracy}%`} />
        <View style={styles.bars}>
          {stats?.last7Days.map((day) => {
            const height = Math.min(48, day.answered * 6);
            return (
              <View key={day.date} style={styles.barColumn}>
                <View style={[styles.bar, { height: Math.max(4, height) }]} />
                <Text style={styles.barLabel}>{day.date.slice(5)}</Text>
              </View>
            );
          })}
        </View>
      </CardBox>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: spacing.xl },
  bigAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigAvatarText: { color: '#fff', fontSize: 30, fontWeight: '700' },
  nickname: { marginTop: spacing.md, fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  account: { marginTop: spacing.xs, fontSize: fontSize.body, fontWeight: '700', color: colors.primary },
  email: { marginTop: 2, fontSize: fontSize.caption, color: colors.textMuted },
  joined: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  editButton: {
    marginTop: spacing.md,
    paddingVertical: 6,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  editText: { fontSize: fontSize.caption, fontWeight: '600', color: colors.primary },
  sectionLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  rowLabel: { fontSize: fontSize.body, color: colors.textMuted },
  rowValue: { fontSize: fontSize.body, color: colors.text, fontWeight: '600' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.md, height: 70 },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '70%', borderRadius: 4, backgroundColor: colors.primary },
  barLabel: { fontSize: 10, color: colors.textMuted },
});
