export function sentenceAt(text: string, index: number): string {
  const marks = "。！？\n";
  let start = 0;
  for (let i = index; i >= 0; i -= 1) {
    if (marks.includes(text[i] ?? "")) {
      start = i + 1;
      break;
    }
  }
  let end = text.length;
  for (let i = index; i < text.length; i += 1) {
    if (marks.includes(text[i] ?? "")) {
      end = i + 1;
      break;
    }
  }
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

export function earliestLiteral(
  text: string,
  patterns: string[],
): { index: number; pattern: string } | null {
  let best: { index: number; pattern: string } | null = null;
  for (const pattern of patterns) {
    const index = text.indexOf(pattern);
    if (index >= 0 && (best === null || index < best.index)) {
      best = { index, pattern };
    }
  }
  return best;
}

export function firstHeading(markdown: string, fallback: string): string {
  const line = markdown.split(/\r?\n/).find((row) => row.startsWith("# "));
  return line ? line.replace(/^#\s+/, "").trim() : fallback;
}

/** 返回材料中出现过的全部检查词（按首次出现位置排序，去重） */
export function allLiterals(text: string, patterns: string[]): string[] {
  return patterns
    .filter((pattern) => pattern && text.includes(pattern))
    .map((pattern) => ({ pattern, index: text.indexOf(pattern) }))
    .sort((a, b) => a.index - b.index)
    .map((hit) => hit.pattern)
    .filter((pattern, idx, arr) => arr.indexOf(pattern) === idx);
}

export interface LiteralMatch {
  index: number;
  end: number;
  pattern: string;
}

/**
 * 查找所有有效命中位置：若同一句内出现任一 excludePatterns（如「不承诺保本」「非保本」），
 * 则忽略该处命中，避免否定语境或免责声明被误判为违规。
 */
export function findEffectiveMatches(
  text: string,
  patterns: string[],
  excludePatterns: string[] = [],
): LiteralMatch[] {
  const cleanExcludes = excludePatterns.map((e) => e.trim()).filter(Boolean);
  const matches: LiteralMatch[] = [];

  for (const rawPattern of patterns) {
    const pattern = rawPattern.trim();
    if (!pattern) continue;
    let searchFrom = 0;
    while (searchFrom < text.length) {
      const idx = text.indexOf(pattern, searchFrom);
      if (idx === -1) break;
      const sentence = sentenceAt(text, idx);
      const excluded = cleanExcludes.some((ex) => sentence.includes(ex));
      if (!excluded) {
        matches.push({ index: idx, end: idx + pattern.length, pattern });
      }
      searchFrom = idx + pattern.length;
    }
  }

  matches.sort((a, b) => a.index - b.index || b.end - a.end);
  return matches;
}
