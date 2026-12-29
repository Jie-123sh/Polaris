// 英文词典入口：按中文原文 key 合并各部分译文
import { en1 } from './en.part1';
import { en2 } from './en.part2';

export const en: Record<string, string> = { ...en1, ...en2 };