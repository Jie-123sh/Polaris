import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, CardBox, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Stats } from '../../lib/types';
import { colors, fontSize, spacing } from '../../theme';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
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

  return (
    <Screen>
      <Text style={styles.title}>我的</Text>

      <CardBox style={{ marginTop: spacing.lg }}>
        <Text style={styles.nickname}>{user?.nickname ?? '同学'}</Text>
        <Text style={styles.email}>{user?.email ?? ''}</Text>
      </CardBox>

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

      <Button label="退出登录" variant="danger" onPress={signOut} style={{ marginTop: spacing.lg }} />
      <Text style={styles.footer}>CS385FZ Final Project · QuizForge 0.1.0</Text>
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
  title: { fontSize: fontSize.heading, fontWeight: '700', color: colors.text },
  nickname: { fontSize: fontSize.title, fontWeight: '700', color: colors.text },
  email: { marginTop: spacing.xs, fontSize: fontSize.caption, color: colors.textMuted },
  sectionLabel: { fontSize: fontSize.caption, color: colors.textMuted, marginBottom: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  rowLabel: { fontSize: fontSize.body, color: colors.textMuted },
  rowValue: { fontSize: fontSize.body, color: colors.text, fontWeight: '600' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.md, height: 70 },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  bar: { width: '70%', borderRadius: 4, backgroundColor: colors.primary },
  barLabel: { fontSize: 10, color: colors.textMuted },
  footer: { marginTop: spacing.xl, textAlign: 'center', fontSize: fontSize.caption, color: colors.textMuted },
});
