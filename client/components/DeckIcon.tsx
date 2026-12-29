import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { PALETTES, type DeckIconStyle, type PaletteId } from '../lib/customization';

const DECK_ICONS: Record<DeckIconStyle, keyof typeof Ionicons.glyphMap> = {
  stack: 'layers-outline',
  bookmark: 'bookmark-outline',
  bolt: 'flash-outline',
  goal: 'trophy-outline',
  notes: 'create-outline',
  review: 'repeat-outline',
};

/** 卡组图标：6 种学习工具图形 + 6 套暖调配色，列表和详情共用 */
export default function DeckIcon({
  size = 40,
  icon = 'stack',
  color = 'oat',
}: {
  size?: number;
  icon?: DeckIconStyle;
  color?: PaletteId;
}) {
  const p = PALETTES[color];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        backgroundColor: p.soft,
        borderWidth: 1,
        borderColor: p.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={DECK_ICONS[icon] ?? DECK_ICONS.stack} size={Math.round(size * 0.5)} color={p.ink} />
      <View
        style={{
          position: 'absolute',
          right: Math.max(4, size * 0.12),
          bottom: Math.max(4, size * 0.12),
          width: Math.max(4, size * 0.12),
          height: Math.max(4, size * 0.12),
          borderRadius: size,
          backgroundColor: p.main,
        }}
      />
    </View>
  );
}