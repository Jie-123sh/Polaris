import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { isFolderIconStyle, type FolderIconStyle } from '../lib/folderIcons';

interface Palette {
  back: string;
  tab: string;
  front: string;
  border: string;
  hi: string;
  paper: string;
  accent: string;
  ink: string;
}

const PALETTES: Record<FolderIconStyle, Palette> = {
  oat: {
    back: '#C8B596',
    tab: '#BDAA8B',
    front: '#E2D2B7',
    border: '#C9B79B',
    hi: '#F5EBD8',
    paper: '#FFFBF2',
    accent: '#FBF2DE',
    ink: '#8F7757',
  },
  sage: {
    back: '#9CB196',
    tab: '#8CA587',
    front: '#B8CDAF',
    border: '#95AE8E',
    hi: '#E4F0DD',
    paper: '#FBFCF4',
    accent: '#F8F6E6',
    ink: '#5D7C58',
  },
  mist: {
    back: '#A6B6BE',
    tab: '#95A8B0',
    front: '#C4D2D7',
    border: '#A3B4BC',
    hi: '#ECF3F4',
    paper: '#FCF9F0',
    accent: '#F8F4E8',
    ink: '#5C747E',
  },
  clay: {
    back: '#C8957B',
    tab: '#BB866C',
    front: '#DDB096',
    border: '#C69379',
    hi: '#F5DFCE',
    paper: '#FFF8ED',
    accent: '#F9E9D8',
    ink: '#9A5B44',
  },
  butter: {
    back: '#D8BF7D',
    tab: '#C9AE6C',
    front: '#ECD9A5',
    border: '#D5BC80',
    hi: '#FDF3D4',
    paper: '#FFFDF4',
    accent: '#FFF7DF',
    ink: '#A27F3B',
  },
  plum: {
    back: '#A68B97',
    tab: '#947985',
    front: '#C3A9B4',
    border: '#A68995',
    hi: '#EDDEE4',
    paper: '#FBF6F5',
    accent: '#F8EEF1',
    ink: '#775968',
  },
};

const TAB_LAYOUT: Record<FolderIconStyle, { left: number; width: number; height: number; top: number }> = {
  oat: { left: 3, width: 18, height: 9, top: 1 },
  sage: { left: 7, width: 17, height: 9, top: 0 },
  mist: { left: 27, width: 18, height: 9, top: 1 },
  clay: { left: 2, width: 23, height: 8, top: 1 },
  butter: { left: 4, width: 15, height: 10, top: 0 },
  plum: { left: 27, width: 16, height: 9, top: 0 },
};

const PAPER_LAYOUT: Record<FolderIconStyle, { left: number; width: number; top: number }> = {
  oat: { left: 9, width: 28, top: 3 },
  sage: { left: 10, width: 26, top: 4 },
  mist: { left: 8, width: 28, top: 4 },
  clay: { left: 9, width: 25, top: 4 },
  butter: { left: 11, width: 29, top: 3 },
  plum: { left: 10, width: 26, top: 4 },
};

/**
 * 手绘感文件夹图标（纯 View + Ionicons，无图片资源）：
 * 暖驼经典 / 鼠尾草叶 / 雾蓝信笺 / 陶土花笺 / 奶黄书签 / 梅子手账
 */
export default function FolderIcon({ size = 44, variant = 'oat' }: { size?: number; variant?: FolderIconStyle }) {
  const id = isFolderIconStyle(variant) ? variant : 'oat';
  const p = PALETTES[id];
  const k = size / 48;
  const u = (n: number) => n * k;
  const tab = TAB_LAYOUT[id];
  const paper = PAPER_LAYOUT[id];
  const frontTop = 11;

  return (
    <View style={{ width: size, height: u(43) }}>
      {/* 后页标签 */}
      <View
        style={{
          position: 'absolute',
          top: u(tab.top),
          left: u(tab.left),
          width: u(tab.width),
          height: u(tab.height),
          backgroundColor: p.tab,
          borderTopLeftRadius: u(5),
          borderTopRightRadius: u(5),
          borderBottomRightRadius: u(1),
        }}
      />
      {/* 后页 */}
      <View
        style={{
          position: 'absolute',
          top: u(5),
          left: u(1),
          width: u(46),
          height: u(37),
          backgroundColor: p.back,
          borderRadius: u(7),
        }}
      />
      {/* 露出的纸页 */}
      <View
        style={{
          position: 'absolute',
          top: u(paper.top),
          left: u(paper.left),
          width: u(paper.width),
          height: u(12),
          backgroundColor: p.paper,
          borderTopLeftRadius: u(2.5),
          borderTopRightRadius: u(2.5),
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            marginTop: u(3.2),
            marginLeft: u(3.5),
            width: u(paper.width * 0.45),
            height: u(1.4),
            borderRadius: u(1),
            backgroundColor: p.border,
            opacity: 0.55,
          }}
        />
      </View>

      {/* 前页主体 */}
      <View
        style={{
          position: 'absolute',
          top: u(frontTop),
          left: 0,
          width: size,
          height: u(31),
          backgroundColor: p.front,
          borderRadius: u(7),
          borderWidth: Math.max(1, u(1)),
          borderColor: p.border,
          overflow: 'hidden',
        }}
      >
        {/* 顶部高光 */}
        <View
          style={{
            position: 'absolute',
            top: u(2),
            left: u(6),
            width: u(36),
            height: u(2),
            borderRadius: u(1),
            backgroundColor: p.hi,
            opacity: 0.9,
          }}
        />

        {id === 'oat' ? (
          <>
            {/* 挂签丝带 */}
            <View
              style={{
                position: 'absolute',
                top: u(-1),
                right: u(6),
                width: u(6),
                height: u(13),
                backgroundColor: p.accent,
                borderBottomLeftRadius: u(2.5),
                borderBottomRightRadius: u(2.5),
              }}
            >
              <View
                style={{
                  marginTop: u(7),
                  alignSelf: 'center',
                  width: u(2),
                  height: u(2),
                  borderRadius: u(1),
                  backgroundColor: p.ink,
                  opacity: 0.55,
                }}
              />
            </View>
            <View
              style={{
                position: 'absolute',
                top: u(15.5),
                left: u(7),
                width: u(18),
                height: u(1.8),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.28,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: u(20),
                left: u(7),
                width: u(11),
                height: u(1.8),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.18,
              }}
            />
          </>
        ) : null}

        {id === 'sage' ? (
          <>
            {/* 叶形贴纸 */}
            <View
              style={{
                position: 'absolute',
                top: u(9.5),
                right: u(4),
                width: u(16),
                height: u(16),
                borderRadius: u(8),
                backgroundColor: p.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="leaf-outline" size={u(10.5)} color={p.ink} />
            </View>
            <View
              style={{
                position: 'absolute',
                top: u(12),
                left: u(6),
                width: u(16),
                height: u(2),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.32,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: u(16.5),
                left: u(6),
                width: u(11),
                height: u(2),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.2,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: u(21),
                left: u(6),
                width: u(14),
                height: u(2),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.12,
              }}
            />
          </>
        ) : null}

        {id === 'mist' ? (
          <>
            {/* 信封翻盖 */}
            <View
              style={{
                position: 'absolute',
                top: u(-12),
                left: u(13.5),
                width: u(20),
                height: u(20),
                backgroundColor: p.accent,
                borderBottomLeftRadius: u(1),
                borderBottomRightRadius: u(1),
                borderWidth: u(1),
                borderColor: p.border,
                transform: [{ rotate: '45deg' }],
              }}
            />
            {/* 封口圆点 */}
            <View
              style={{
                position: 'absolute',
                top: u(10.5),
                left: u(21.5),
                width: u(5),
                height: u(5),
                borderRadius: u(2.5),
                backgroundColor: p.tab,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: u(22),
                left: u(8),
                width: u(15),
                height: u(2),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.18,
              }}
            />
          </>
        ) : null}

        {id === 'clay' ? (
          <>
            {/* 手写标签贴 */}
            <View
              style={{
                position: 'absolute',
                top: u(9),
                left: u(6),
                width: u(25),
                height: u(13),
                borderRadius: u(3),
                backgroundColor: p.accent,
              }}
            >
              <View
                style={{
                  marginTop: u(3.5),
                  marginLeft: u(3.2),
                  width: u(14),
                  height: u(1.8),
                  borderRadius: u(1),
                  backgroundColor: p.ink,
                  opacity: 0.4,
                }}
              />
              <View
                style={{
                  marginTop: u(3),
                  marginLeft: u(3.2),
                  width: u(9),
                  height: u(1.8),
                  borderRadius: u(1),
                  backgroundColor: p.ink,
                  opacity: 0.25,
                }}
              />
            </View>
            <View
              style={{
                position: 'absolute',
                top: u(10),
                right: u(5),
                width: u(11),
                height: u(11),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="flower-outline" size={u(10.5)} color={p.accent} />
            </View>
          </>
        ) : null}

        {id === 'butter' ? (
          <>
            {/* 书签丝带 + 燕尾缺口 */}
            <View
              style={{
                position: 'absolute',
                top: u(-1),
                left: u(7),
                width: u(7),
                height: u(19),
                backgroundColor: p.accent,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: u(16.2),
                left: u(7.6),
                width: u(5.8),
                height: u(5.8),
                backgroundColor: p.front,
                transform: [{ rotate: '45deg' }],
              }}
            />
            {/* 小太阳 */}
            <View
              style={{
                position: 'absolute',
                top: u(10),
                right: u(4),
                width: u(15),
                height: u(15),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="sunny-outline" size={u(11)} color={p.ink} />
            </View>
            <View
              style={{
                position: 'absolute',
                top: u(22),
                left: u(18),
                width: u(18),
                height: u(1.8),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.2,
              }}
            />
          </>
        ) : null}

        {id === 'plum' ? (
          <>
            {/* 手账松紧带 */}
            <View
              style={{
                position: 'absolute',
                top: 0,
                right: u(8),
                width: u(4),
                height: u(31),
                backgroundColor: p.accent,
                opacity: 0.92,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: u(10),
                left: u(8),
                width: u(15),
                height: u(15),
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="grid-outline" size={u(10.5)} color={p.accent} />
            </View>
            <View
              style={{
                position: 'absolute',
                top: u(22),
                left: u(20),
                width: u(11),
                height: u(1.8),
                borderRadius: u(1),
                backgroundColor: p.ink,
                opacity: 0.25,
              }}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}