import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PanResponderGestureState,
} from 'react-native';
import { Button } from './ui';
import {
  FULL_RECT,
  fitResize,
  isFullRect,
  moveRect,
  resizeRect,
  toPixelCrop,
  type Corner,
  type NormRect,
} from '../lib/cropMath';
import { colors, fontSize, radius, spacing } from '../theme';

interface Props {
  /** 原始未裁剪图片 URI；每次重新框选都从原图裁，避免二次压缩损失 */
  uri: string;
  busy: boolean;
  onCropSolve: (cropped: { uri: string; width: number; height: number }) => void;
  onFullSolve: () => void;
  onError: (message: string) => void;
}

const STAGE_HEIGHT = 300;
const HANDLE_HIT = 38; // 手柄触控热区
const HANDLE_DOT = 14;

export function ImageCropper({ uri, busy, onCropSolve, onFullSolve, onError }: Props) {
  const [rect, setRect] = useState<NormRect>(FULL_RECT);
  const [stage, setStage] = useState({ w: 320, h: STAGE_HEIGHT });
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [manipulating, setManipulating] = useState(false);

  const rectRef = useRef(rect);
  rectRef.current = rect;
  const startRectRef = useRef<NormRect>(FULL_RECT);
  const dispRef = useRef({ w: 1, h: 1 });

  useEffect(() => {
    setRect(FULL_RECT);
    setNat(null);
    let alive = true;
    Image.getSize(
      uri,
      (w, h) => {
        if (alive && w > 0 && h > 0) setNat({ w, h });
      },
      () => {
        // onLoad 回调里还有兜底尺寸
      },
    );
    return () => {
      alive = false;
    };
  }, [uri]);

  // 计算原图以 contain 方式放进舞台后的实际显示区域（选框只落在图片像素范围内）
  const disp = useMemo(() => {
    if (!nat) return { left: 0, top: 0, w: stage.w, h: stage.h };
    const scale = Math.min(stage.w / nat.w, stage.h / nat.h);
    const w = nat.w * scale;
    const h = nat.h * scale;
    return { left: (stage.w - w) / 2, top: (stage.h - h) / 2, w, h };
  }, [nat, stage.w, stage.h]);

  dispRef.current = { w: disp.w, h: disp.h };

  const box = {
    left: disp.left + rect.x * disp.w,
    top: disp.top + rect.y * disp.h,
    w: rect.w * disp.w,
    h: rect.h * disp.h,
  };

  const createPan = (kind: 'move' | Corner) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        startRectRef.current = rectRef.current;
      },
      onPanResponderMove: (_evt: GestureResponderEvent, gs: PanResponderGestureState) => {
        const dx = gs.dx / dispRef.current.w;
        const dy = gs.dy / dispRef.current.h;
        setRect(kind === 'move' ? moveRect(startRectRef.current, dx, dy) : resizeRect(startRectRef.current, kind, dx, dy));
      },
      onPanResponderRelease: () => {
        startRectRef.current = rectRef.current;
      },
      onPanResponderTerminate: () => {
        startRectRef.current = rectRef.current;
      },
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    });

  const pans = useMemo(
    () => ({
      move: createPan('move'),
      tl: createPan('tl'),
      tr: createPan('tr'),
      bl: createPan('bl'),
      br: createPan('br'),
    }),
    [],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) setStage({ w: width, h: height });
  };

  const onImageLoad = (e: { nativeEvent: { source?: { width?: number; height?: number }; target?: unknown } }) => {
    const src = e.nativeEvent.source;
    if (src?.width && src.height) {
      setNat((prev) => prev ?? { w: src.width!, h: src.height! });
      return;
    }
    const target = e.nativeEvent.target as { naturalWidth?: number; naturalHeight?: number } | undefined;
    if (target?.naturalWidth && target?.naturalHeight) {
      setNat((prev) => prev ?? { w: target.naturalWidth!, h: target.naturalHeight! });
    }
  };

  const applyCropAndSolve = async () => {
    if (!nat || manipulating || busy) return;
    setManipulating(true);
    try {
      const pixelCrop = toPixelCrop(rectRef.current, nat.w, nat.h);
      const resize = fitResize(pixelCrop.width, pixelCrop.height);
      const actions = resize ? [{ crop: pixelCrop }, { resize }] : [{ crop: pixelCrop }];
      const out = await manipulateAsync(uri, actions, { compress: 0.85, format: SaveFormat.JPEG });
      onCropSolve({ uri: out.uri, width: out.width, height: out.height });
    } catch (e) {
      onError(e instanceof Error ? `裁剪图片失败：${e.message}` : '裁剪图片失败，请重试或选择整图识别');
    } finally {
      setManipulating(false);
    }
  };

  const pixelCrop = nat ? toPixelCrop(rect, nat.w, nat.h) : null;
  const resize = pixelCrop ? fitResize(pixelCrop.width, pixelCrop.height) : null;
  const full = isFullRect(rect);
  const cornerPos: Record<Corner, { left: number; top: number }> = {
    tl: { left: box.left - HANDLE_HIT / 2, top: box.top - HANDLE_HIT / 2 },
    tr: { left: box.left + box.w - HANDLE_HIT / 2, top: box.top - HANDLE_HIT / 2 },
    bl: { left: box.left - HANDLE_HIT / 2, top: box.top + box.h - HANDLE_HIT / 2 },
    br: { left: box.left + box.w - HANDLE_HIT / 2, top: box.top + box.h - HANDLE_HIT / 2 },
  };

  const cornerCursor = (c: Corner) =>
    Platform.OS === 'web'
      ? ({ cursor: c === 'tl' || c === 'br' ? 'nwse-resize' : 'nesw-resize' } as object)
      : null;

  return (
    <View>
      <View style={styles.toolbar}>
        <Text style={styles.tip}>拖动四角手柄框选要识别的区域，按住框内可移动</Text>
        {!full ? (
          <Pressable onPress={() => setRect(FULL_RECT)} hitSlop={8}>
            <Text style={styles.resetText}>重置选框</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.stage} onLayout={onLayout}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" onLoad={onImageLoad} />

        {/* 四块半透明遮罩，不拦截手势 */}
        <View pointerEvents="none" style={[styles.mask, { left: 0, right: 0, top: 0, height: Math.max(0, box.top) }]} />
        <View
          pointerEvents="none"
          style={[styles.mask, { left: 0, right: 0, top: box.top + box.h, height: Math.max(0, stage.h - box.top - box.h) }]}
        />
        <View
          pointerEvents="none"
          style={[styles.mask, { left: 0, width: Math.max(0, box.left), top: box.top, height: box.h }]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.mask,
            { left: box.left + box.w, width: Math.max(0, stage.w - box.left - box.w), top: box.top, height: box.h },
          ]}
        />

        {/* 框内移动热区 */}
        <View
          {...pans.move.panHandlers}
          style={[
            styles.moveArea,
            { left: box.left, top: box.top, width: box.w, height: box.h },
            Platform.OS === 'web' ? ({ cursor: 'move', touchAction: 'none' } as object) : null,
          ]}
        >
          <View pointerEvents="none" style={[styles.gridLineV, { left: '33.33%' }]} />
          <View pointerEvents="none" style={[styles.gridLineV, { left: '66.66%' }]} />
          <View pointerEvents="none" style={[styles.gridLineH, { top: '33.33%' }]} />
          <View pointerEvents="none" style={[styles.gridLineH, { top: '66.66%' }]} />
        </View>

        {/* 四角拖拽手柄 */}
        {(Object.keys(cornerPos) as Corner[]).map((c) => (
          <View
            key={c}
            {...pans[c].panHandlers}
            style={[styles.handleHit, cornerPos[c], Platform.OS === 'web' ? ({ touchAction: 'none' } as object) : null, cornerCursor(c)]}
          >
            <View style={[styles.cornerMark, cornerStyle[c]]} />
          </View>
        ))}
      </View>

      <Text style={styles.sizeText}>
        {pixelCrop
          ? `选框约 ${pixelCrop.width} × ${pixelCrop.height} px` +
            (resize ? `，自动压缩到 ${resize.width} × ${resize.height} px` : '') +
            ' · JPG 85% 质量上传'
          : '正在读取图片尺寸…'}
      </Text>

      <Button
        label={busy ? '正在识别并生成讲解…' : full ? '识别整个选框' : '裁剪并识别此区域'}
        onPress={() => void applyCropAndSolve()}
        loading={manipulating || busy}
        disabled={!nat}
        style={{ marginTop: spacing.sm }}
      />
      <Button
        label="不裁剪，直接用原图识别"
        variant="ghost"
        onPress={onFullSolve}
        disabled={busy || manipulating}
        style={{ marginTop: spacing.xs }}
      />
      <Text style={styles.loadingHint}>识别在手机上完成裁剪与压缩后再上传；多题同框时只框其中一道题最准。</Text>
    </View>
  );
}

const cornerBase = {
  position: 'absolute',
  width: HANDLE_DOT + 8,
  height: HANDLE_DOT + 8,
  borderColor: '#FFFFFF',
  backgroundColor: colors.primary,
  borderRadius: 4,
} as const;
const cornerStyle: Record<Corner, object> = {
  tl: { top: 6, left: 6, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 4 },
  tr: { top: 6, right: 6, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 4 },
  bl: { bottom: 6, left: 6, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 4 },
  br: { bottom: 6, right: 6, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 4 },
};

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm, gap: spacing.sm },
  tip: { flex: 1, fontSize: fontSize.caption, color: colors.textMuted },
  resetText: { fontSize: fontSize.caption, color: colors.primary, fontWeight: '600' },
  stage: {
    width: '100%',
    height: STAGE_HEIGHT,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  mask: { position: 'absolute', backgroundColor: 'rgba(15,23,42,0.55)' },
  moveArea: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: '#FFFFFF',
    zIndex: 5,
  },
  gridLineV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.25)' },
  gridLineH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.25)' },
  handleHit: { position: 'absolute', width: HANDLE_HIT, height: HANDLE_HIT, zIndex: 10, alignItems: 'center', justifyContent: 'center' },
  cornerMark: { ...cornerBase, borderWidth: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  sizeText: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.text, textAlign: 'center' },
  loadingHint: { marginTop: spacing.sm, fontSize: fontSize.caption, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
});
