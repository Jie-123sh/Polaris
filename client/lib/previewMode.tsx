import { createContext, useContext, type ReactNode } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

type PreviewModeValue = {
  /** Polaris 是移动应用，Web 浏览器端统一固定为手机单列布局 */
  mobilePreview: boolean;
  effectiveWidth: number;
};

const PreviewModeContext = createContext<PreviewModeValue>({ mobilePreview: true, effectiveWidth: 430 });

export function PreviewModeProvider({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const value = {
    mobilePreview: true,
    effectiveWidth: Platform.OS === 'web' ? 430 : width,
  };
  return <PreviewModeContext.Provider value={value}>{children}</PreviewModeContext.Provider>;
}

export function usePreviewMode() {
  return useContext(PreviewModeContext);
}
