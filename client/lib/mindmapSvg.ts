// 纯函数：把思维导图 Markdown 解析成树，并布局成 SVG（Web 展示 + 导出矢量图）与折叠树数据（原生端）

export interface MindNode {
  id: string;
  text: string;
  children: MindNode[];
  collapsed?: boolean;
}

const BRANCH_COLORS = ['#2F5BEA', '#7C3AED', '#0891B2', '#EA580C', '#16A34A', '#DB2777', '#4F46E5', '#0D9488'];

export function parseMindmapTree(markdown: string, fallbackRoot = '学习主题'): MindNode {
  let seq = 0;
  const make = (text: string): MindNode => ({ id: `n${seq++}`, text: text.trim(), children: [] });
  let root: MindNode | null = null;
  let stack: { depth: number; node: MindNode }[] = [];

  for (const line of markdown.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('```')) continue;
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1) {
      root = make(h1[1]!);
      stack = [{ depth: 0, node: root }];
      continue;
    }
    if (!root) {
      root = make(fallbackRoot);
      stack = [{ depth: 0, node: root }];
    }
    const h2 = line.match(/^#{2,6}\s+(.+)$/);
    if (h2) {
      const node = make(h2[1]!);
      root.children.push(node);
      stack = [{ depth: 0, node: root }, { depth: 1, node }];
      continue;
    }
    const item = line.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.+)$/);
    if (item) {
      const spaces = item[1]!.replace(/\t/g, '  ').length;
      const depth = Math.min(5, Math.max(2, Math.floor(spaces / 2) + 2));
      const node = make(item[2]!.replace(/\*\*/g, '').replace(/`/g, ''));
      let parent = root;
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i]!.depth < depth) {
          parent = stack[i]!.node;
          break;
        }
      }
      parent.children.push(node);
      stack = stack.filter((s) => s.depth < depth);
      stack.push({ depth, node });
    }
  }
  return root ?? make(fallbackRoot);
}

export function countVisibleNodes(node: MindNode): number {
  if (node.collapsed) return 1;
  return 1 + node.children.reduce((s, c) => s + countVisibleNodes(c), 0);
}

export function collectBranchIds(node: MindNode, acc: string[] = []): string[] {
  if (node.children.length) acc.push(node.id);
  for (const c of node.children) collectBranchIds(c, acc);
  return acc;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function wrapText(text: string, maxUnits: number): string[] {
  const lines: string[] = [];
  let cur = '';
  let units = 0;
  for (const ch of text) {
    const w = ch.charCodeAt(0) > 255 ? 1 : 0.55;
    if (units + w > maxUnits && cur) {
      lines.push(cur);
      cur = ch;
      units = w;
      if (lines.length === 2) break;
    } else {
      cur += ch;
      units += w;
    }
  }
  if (cur && lines.length < 3) lines.push(cur);
  const joined = lines.join('');
  const last = lines.length ? lines[lines.length - 1]! : '';
  return text.replace(/\s+/g, '').length > joined.replace(/\s+/g, '').length + 2 && last.length >= maxUnits - 2
    ? [...lines.slice(0, 2), `${last.slice(0, -1)}…`]
    : lines.length
      ? lines
      : [text];
}

interface Box {
  node: MindNode;
  depth: number;
  branchIdx: number;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  blockH: number;
  color: string;
}

/** 布局树并生成完整 SVG 字符串（含浅色背景，支持点击节点折叠的 data-node-id 属性） */
export function buildMindmapSvg(root: MindNode): { svg: string; width: number; height: number } {
  const H_GAP = 52;
  const V_GAP = 12;
  const boxes: Box[] = [];

  const colW: number[] = [];
  const walkW = (node: MindNode, depth: number) => {
    const maxUnits = depth === 0 ? 11 : 12;
    const lines = wrapText(node.text, maxUnits);
    let maxLineUnits = 0;
    for (const l of lines) {
      let u = 0;
      for (const ch of l) u += ch.charCodeAt(0) > 255 ? 1 : 0.55;
      maxLineUnits = Math.max(maxLineUnits, u);
    }
    const w = Math.max(depth === 0 ? 116 : 96, Math.min(196, Math.ceil(maxLineUnits * 13) + 26));
    colW[depth] = Math.max(colW[depth] ?? 0, w);
    if (!node.collapsed) for (const c of node.children) walkW(c, depth + 1);
  };
  walkW(root, 0);

  const colX: number[] = [];
  let accX = 24;
  for (let d = 0; d < colW.length; d += 1) {
    colX[d] = accX;
    accX += colW[d]! + H_GAP;
  }
  const totalW = accX - H_GAP + 24;

  const measure = (node: MindNode, depth: number, branchIdx: number): number => {
    const lines = wrapText(node.text, 11);
    const w = colW[depth] ?? 120;
    const h = Math.max(38, lines.length * 17 + 16);
    const box: Box = {
      node,
      depth,
      branchIdx,
      x: colX[depth] ?? 24,
      y: 0,
      w,
      h,
      lines,
      blockH: h,
      color: depth === 0 ? '#1E293B' : BRANCH_COLORS[branchIdx % BRANCH_COLORS.length]!,
    };
    boxes.push(box);
    if (!node.collapsed && node.children.length) {
      let sum = 0;
      node.children.forEach((c, idx) => {
        const childBranch = depth === 0 ? idx : branchIdx;
        sum += measure(c, depth + 1, childBranch);
        if (idx < node.children.length - 1) sum += V_GAP;
      });
      box.blockH = Math.max(h, sum);
    }
    return box.blockH;
  };

  const rootH = measure(root, 0, 0);
  const byId = new Map<string, Box>(boxes.map((b) => [b.node.id, b]));

  const place = (box: Box, top: number) => {
    box.y = top + (box.blockH - box.h) / 2;
    const kids = box.node.collapsed ? [] : box.node.children;
    if (!kids.length) return;
    let cursor = top;
    kids.forEach((k, i) => {
      if (i > 0) cursor += V_GAP;
      const kb = byId.get(k.id)!;
      place(kb, cursor);
      cursor += kb.blockH;
    });
  };
  place(boxes[0]!, 20);
  const totalH = Math.max(rootH + 40, 240);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif">`,
  );
  parts.push(`<rect width="${totalW}" height="${totalH}" rx="16" fill="#F8FAFF"/>`);

  const parentMap = new Map<string, Box>();
  const linkParents = (box: Box) => {
    const kids = box.node.collapsed ? [] : box.node.children;
    for (const k of kids) {
      const kb = byId.get(k.id);
      if (kb) {
        parentMap.set(kb.node.id, box);
        linkParents(kb);
      }
    }
  };
  linkParents(boxes[0]!);

  for (const [childId, parent] of parentMap.entries()) {
    const child = byId.get(childId)!;
    const x1 = parent.x + parent.w;
    const y1 = parent.y + parent.h / 2;
    const x2 = child.x;
    const y2 = child.y + child.h / 2;
    const dx = Math.max(24, (x2 - x1) * 0.45);
    parts.push(
      `<path d="M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}" stroke="${child.color}" stroke-width="${child.depth === 1 ? 2.6 : 1.6}" fill="none" stroke-opacity="0.85"/>`,
    );
  }

  for (const b of boxes) {
    const isRoot = b.depth === 0;
    const isTop = b.depth === 1;
    const fill = isRoot || isTop ? b.color : '#FFFFFF';
    const textColor = isRoot || isTop ? '#FFFFFF' : '#1E293B';
    parts.push(`<g data-node-id="${b.node.id}" style="cursor:pointer">`);
    parts.push(
      `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${isRoot ? 14 : 10}" fill="${fill}" stroke="${b.color}" stroke-width="1.4"/>`,
    );
    const lineH = 17;
    const firstBaseline = b.y + b.h / 2 - ((b.lines.length - 1) * lineH) / 2 + 4.5;
    b.lines.forEach((line, i) => {
      parts.push(
        `<text x="${b.x + b.w / 2}" y="${firstBaseline + i * lineH}" text-anchor="middle" font-size="${isRoot ? 14 : 12.5}" font-weight="${isRoot || isTop ? 700 : 600}" fill="${textColor}">${escapeXml(line)}</text>`,
      );
    });
    if (b.node.collapsed && b.node.children.length) {
      parts.push(
        `<circle cx="${b.x + b.w - 3}" cy="${b.y + 3}" r="7" fill="${b.color}"/><text x="${b.x + b.w - 3}" y="${b.y + 7}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">+</text>`,
      );
    }
    parts.push(`</g>`);
  }

  parts.push(`</svg>`);
  return { svg: parts.join(''), width: totalW, height: totalH };
}
