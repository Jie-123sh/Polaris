// 裁剪框几何换算：状态统一存「相对原图的归一化坐标（0~1）」，
// 不随屏幕宽度、图片缩放或横竖屏变化而漂移。

export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Corner = 'tl' | 'tr' | 'bl' | 'br';

export const MIN_CROP_RATIO = 0.06; // 选框最小边不能小于原图边长的 6%，防止缩成一个点
export const MAX_UPLOAD_SIDE = 1600; // 裁剪后最长边压到 1600px，兼顾公式清晰度与上传体积

export const FULL_RECT: NormRect = { x: 0, y: 0, w: 1, h: 1 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function moveRect(start: NormRect, dx: number, dy: number): NormRect {
  return {
    x: clamp(start.x + dx, 0, 1 - start.w),
    y: clamp(start.y + dy, 0, 1 - start.h),
    w: start.w,
    h: start.h,
  };
}

export function resizeRect(start: NormRect, corner: Corner, dx: number, dy: number): NormRect {
  let left = start.x;
  let right = start.x + start.w;
  let top = start.y;
  let bottom = start.y + start.h;

  if (corner === 'tl' || corner === 'bl') left = clamp(left + dx, 0, right - MIN_CROP_RATIO);
  if (corner === 'tr' || corner === 'br') right = clamp(right + dx, left + MIN_CROP_RATIO, 1);
  if (corner === 'tl' || corner === 'tr') top = clamp(top + dy, 0, bottom - MIN_CROP_RATIO);
  if (corner === 'bl' || corner === 'br') bottom = clamp(bottom + dy, top + MIN_CROP_RATIO, 1);

  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** 归一化选框 → expo-image-manipulator 需要的原图像素裁剪参数（严格不越界） */
export function toPixelCrop(rect: NormRect, imgW: number, imgH: number) {
  const originX = clamp(Math.round(rect.x * imgW), 0, Math.max(0, imgW - 1));
  const originY = clamp(Math.round(rect.y * imgH), 0, Math.max(0, imgH - 1));
  const width = clamp(Math.round(rect.w * imgW), 1, Math.max(1, imgW - originX));
  const height = clamp(Math.round(rect.h * imgH), 1, Math.max(1, imgH - originY));
  return { originX, originY, width, height };
}

/** 等比压缩：最长边超过 maxSide 才缩放，返回 null 表示不用缩放 */
export function fitResize(w: number, h: number, maxSide = MAX_UPLOAD_SIDE) {
  const longest = Math.max(w, h);
  if (longest <= maxSide) return null;
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

export function isFullRect(rect: NormRect, epsilon = 0.002): boolean {
  return (
    Math.abs(rect.x) <= epsilon &&
    Math.abs(rect.y) <= epsilon &&
    Math.abs(rect.w - 1) <= epsilon &&
    Math.abs(rect.h - 1) <= epsilon
  );
}
