import { Image, StyleSheet, View } from 'react-native';

/** 登录 / 注册页背景：暖米白 + 浅色植物线描，叠一层半透明底保证表单文字清晰 */
export default function AuthBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image
        source={require('../assets/backgrounds/auth-bg.jpg')}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <View style={styles.tint} />
    </View>
  );
}

const styles = StyleSheet.create({
  tint: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(249, 248, 245, 0.20)' },
});
