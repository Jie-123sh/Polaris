import * as FileSystem from 'expo-file-system/legacy';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { buildMindmapSvg, countVisibleNodes, parseMindmapTree, type MindNode } from '../lib/mindmapSvg';
import { colors, radius, spacing } from '../theme';

function computeTwigFold(tree: MindNode): Set<string> {
  const fold = new Set<string>();
  const walk = (n: MindNode, depth: number) => {
    if (depth >= 1 && n.children.length) fold.add(n.id);
    n.children.forEach((c) => walk(c, depth + 1));
  };
  walk(tree, 0);
  return fold;
}

export default function MindMapView({
  markdown,
  title,
  initialRecall = false,
}: {
  markdown: string;
  title: string;
  initialRecall?: boolean;
}) {
  const baseTree = useMemo(() => parseMindmapTree(markdown, title), [markdown, title]);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() =>
    initialRecall ? computeTwigFold(baseTree) : new Set(),
  );
  // 手机屏窄，默认用竖排树状大纲（文字完整换行、上下滑即可看完，不用左右拉）
  const [viewMode, setViewMode] = useState<'outline' | 'graph'>('outline');
  const [zoom, setZoom] = useState(0.85);
  const [boxWidth, setBoxWidth] = useState(360);
  const hostRef = useRef<View | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const rootWithFold = useMemo(() => {
    const clone = (n: MindNode): MindNode => ({
      ...n,
      collapsed: collapsedIds.has(n.id),
      children: n.children.map(clone),
    });
    return clone(baseTree);
  }, [baseTree, collapsedIds]);

  const { svg, width, height } = useMemo(() => buildMindmapSvg(rootWithFold), [rootWithFold]);
  const visibleCount = useMemo(() => countVisibleNodes(rootWithFold), [rootWithFold]);

  useEffect(() => {
    if (Platform.OS !== 'web' || viewMode !== 'graph') return;
    const el = hostRef.current as unknown as HTMLElement | null;
    if (!el) return;
    const scaledW = Math.round(width * zoom);
    const scaledH = Math.round(height * zoom);
    el.innerHTML = svg
      .replace(`width="${width}" height="${height}"`, `width="${scaledW}" height="${scaledH}"`)
      .replace('viewBox="', `style="display:block;max-width:none" viewBox="`);
    const onClick = (ev: MouseEvent) => {
      const target = ev.target as Element | null;
      const g = target?.closest?.('[data-node-id]');
      const id = g?.getAttribute('data-node-id');
      if (id) {
        setCollapsedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      }
    };
    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, [svg, width, height, zoom, viewMode]);

  const toggleFold = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const fitToScreen = () => {
    const target = Math.max(0.32, Math.min(1.2, (boxWidth - 8) / width));
    setZoom(+target.toFixed(2));
  };

  const exportSvg = async () => {
    setNotice(null);
    try {
      const cleanSvg = svg.replace(/style="cursor:pointer"/g, '');
      const fileName = `${title.replace(/[\\/:*?"<>|\r\n]/g, '_')}.svg`;
      if (Platform.OS === 'web') {
        const blob = new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setNotice('已下载 SVG 矢量思维导图，可直接放大插入报告或 PPT');
      } else {
        const uri = `${FileSystem.cacheDirectory ?? ''}${Date.now()}.svg`;
        await FileSystem.writeAsStringAsync(uri, cleanSvg);
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/svg+xml' });
        else await Share.share({ message: markdown });
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '导出失败');
    }
  };

  return (
    <View style={styles.wrap}>
      {/* 视图切换：竖排大纲（手机默认）/ 彩色脑图 */}
      <View style={styles.viewSwitchRow}>
        <Pressable
          onPress={() => setViewMode('outline')}
          style={[styles.viewTab, viewMode === 'outline' && styles.viewTabOn]}
        >
          <Text style={[styles.viewTabText, viewMode === 'outline' && { color: '#fff' }]}>竖排大纲（好读）</Text>
        </Pressable>
        <Pressable
          onPress={() => setViewMode('graph')}
          style={[styles.viewTab, viewMode === 'graph' && styles.viewTabOn]}
        >
          <Text style={[styles.viewTabText, viewMode === 'graph' && { color: '#fff' }]}>彩色脑图</Text>
        </Pressable>
      </View>

      <View style={styles.toolbar}>
        <Text style={styles.stat}>{visibleCount} 个节点 · 点节点可折叠/展开</Text>
        <View style={styles.actions}>
          {viewMode === 'graph' && Platform.OS === 'web' ? (
            <>
              <SmallBtn label="－" onPress={() => setZoom((z) => Math.max(0.3, +(z - 0.15).toFixed(2)))} />
              <Text style={styles.zoomText}>{Math.round(zoom * 100)}%</Text>
              <SmallBtn label="＋" onPress={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))} />
              <SmallBtn label="适应屏宽" onPress={fitToScreen} />
            </>
          ) : null}
          <SmallBtn label="展开全部" onPress={() => setCollapsedIds(new Set())} />
          <SmallBtn label="收起细枝" onPress={() => setCollapsedIds(computeTwigFold(baseTree))} />
          <SmallBtn label="导出 SVG" primary onPress={exportSvg} />
        </View>
      </View>
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {viewMode === 'outline' ? (
        <View style={styles.outlineBox}>
          <OutlineNode
            node={rootWithFold}
            collapsedIds={collapsedIds}
            onToggle={toggleFold}
            depth={0}
            branchColor="#2F5BEA"
          />
        </View>
      ) : Platform.OS === 'web' ? (
        // 关键修复：只用单层横向 ScrollView，不再套竖向 ScrollView（竖向 ScrollView 的 overflow-x:hidden 会裁掉右侧节点）
        <View
          style={styles.canvasBox}
          onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator
            contentContainerStyle={{ flexGrow: 0, alignItems: 'flex-start' }}
          >
            <View
              ref={hostRef}
              style={{ width: Math.round(width * zoom), height: Math.round(height * zoom) }}
            />
          </ScrollView>
        </View>
      ) : (
        <ScrollView horizontal contentContainerStyle={{ paddingRight: spacing.lg }}>
          <View style={styles.nativeTree}>
            <OutlineNode node={rootWithFold} collapsedIds={collapsedIds} onToggle={toggleFold} depth={0} branchColor="#2F5BEA" />
          </View>
        </ScrollView>
      )}

      {viewMode === 'graph' && Platform.OS === 'web' ? (
        <Text style={styles.hint}>左右滑动查看整张脑图，点「适应屏宽」可缩到一屏看完，点节点可折叠分支。</Text>
      ) : null}
    </View>
  );
}

function SmallBtn({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.smallBtn, primary && styles.smallBtnPrimary, pressed && { opacity: 0.75 }]}>
      <Text style={[styles.smallBtnText, primary && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

const NATIVE_COLORS = ['#2F5BEA', '#7C3AED', '#0891B2', '#EA580C', '#16A34A', '#DB2777', '#4F46E5', '#0D9488'];

function OutlineNode({
  node,
  collapsedIds,
  onToggle,
  depth,
  branchColor,
}: {
  node: MindNode;
  collapsedIds: Set<string>;
  onToggle: (id: string) => void;
  depth: number;
  branchColor: string;
}) {
  const isFold = collapsedIds.has(node.id);
  const color = depth === 0 ? '#1E293B' : branchColor;
  return (
    <View style={{ marginLeft: depth === 0 ? 0 : 14, marginTop: depth === 0 ? 0 : 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        {depth > 0 ? <View style={{ width: 10, height: 2, backgroundColor: color, opacity: 0.5, marginRight: 4, marginTop: 17 }} /> : null}
        <Pressable
          onPress={() => (node.children.length ? onToggle(node.id) : undefined)}
          style={[
            styles.nativeNodeBox,
            depth === 0 && { backgroundColor: '#1E293B', borderColor: '#1E293B', paddingHorizontal: 14, paddingVertical: 11 },
            depth === 1 && { backgroundColor: color, borderColor: color },
            depth >= 2 && { backgroundColor: '#fff', borderColor: color, borderLeftWidth: 4 },
          ]}
        >
          <Text style={[styles.nativeNodeText, depth <= 1 && { color: '#fff', fontWeight: '700' }]}>{node.text}</Text>
          {node.children.length ? (
            <View style={[styles.foldPill, depth <= 1 && { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
              <Text style={[styles.foldBadge, depth <= 1 && { color: '#fff' }]}>{isFold ? `+${node.children.length}` : '−'}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
      {!isFold
        ? node.children.map((c, idx) => (
            <OutlineNode
              key={c.id}
              node={c}
              collapsedIds={collapsedIds}
              onToggle={onToggle}
              depth={depth + 1}
              branchColor={depth === 0 ? NATIVE_COLORS[idx % NATIVE_COLORS.length]! : branchColor}
            />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  viewSwitchRow: { flexDirection: 'row', gap: 6, marginBottom: spacing.sm, backgroundColor: colors.bg, padding: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  viewTab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  viewTabOn: { backgroundColor: colors.primary },
  viewTabText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  toolbar: { flexDirection: 'column', alignItems: 'flex-start', gap: 8, marginBottom: spacing.sm },
  stat: { fontSize: 11, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  zoomText: { fontSize: 12, color: colors.textMuted, minWidth: 36, textAlign: 'center' },
  smallBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  smallBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  smallBtnText: { fontSize: 11, fontWeight: '600', color: colors.text },
  notice: { fontSize: 12, color: colors.primary, marginBottom: spacing.sm },
  outlineBox: { backgroundColor: '#F8FAFF', borderRadius: radius.md, padding: 10 },
  canvasBox: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#F8FAFF', alignSelf: 'stretch' },
  hint: { fontSize: 11, color: colors.textMuted, marginTop: spacing.xs },
  nativeTree: { paddingVertical: 4, paddingRight: 24, minWidth: 560 },
  nativeNodeBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1.2,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  nativeNodeText: { fontSize: 13, lineHeight: 19, color: colors.text, fontWeight: '500', flex: 1, flexShrink: 1 },
  foldPill: { backgroundColor: colors.bg, borderRadius: 9, minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  foldBadge: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
});
