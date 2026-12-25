import { View } from 'react-native';

// 纯 View 画的文件夹图标，不依赖第三方图标库
export default function FolderIcon({ size = 40 }: { size?: number }) {
  const s = size / 40;
  return (
    <View style={{ width: size, height: 32 * s }}>
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 2 * s,
          width: 17 * s,
          height: 8 * s,
          backgroundColor: '#D97706',
          borderTopLeftRadius: 4 * s,
          borderTopRightRadius: 4 * s,
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 4 * s,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: '#F59E0B',
          borderRadius: 6 * s,
          borderWidth: 1,
          borderColor: '#D97706',
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 6 * s,
          left: 2 * s,
          right: 2 * s,
          height: 2 * s,
          backgroundColor: '#FCD34D',
          borderRadius: 2 * s,
        }}
      />
    </View>
  );
}
