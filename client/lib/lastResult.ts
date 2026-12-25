import type { AttemptResult } from './types';

// 成绩页要用答题页的结果，跨路由传 JSON 又长又容易出错，
// 这里用一个模块级变量暂存，页面销毁后自然失效
let lastResult: AttemptResult | null = null;

export function setLastResult(result: AttemptResult | null): void {
  lastResult = result;
}

export function getLastResult(): AttemptResult | null {
  return lastResult;
}
