import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';
import { AVATAR_PRESETS, type AvatarPresetId } from '../lib/customization';

/** 预设头像：默认首字 + 7 个暖调图形头像 */
export default function Avatar({
  size = 72,
  preset = 'initial',
  name = '',
}: {
  size?: number;
  preset?: AvatarPresetId;
  name?: string;
}) {
  const meta = AVATAR_PRESETS.find((item) => item.id === preset) ?? AVATAR_PRESETS[0]!;
  const initial = name.trim().slice(0, 1).toUpperCase() || '?';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: meta.bg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(43, 42, 38, 0.05)',
      }}
    >
      {meta.icon ? (
        <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={Math.round(size * 0.46)} color={meta.ink} />
      ) : (
        <Text style={{ fontSize: Math.round(size * 0.4), fontWeight: '800', color: meta.ink }}>{initial}</Text>
      )}
    </View>
  );
}