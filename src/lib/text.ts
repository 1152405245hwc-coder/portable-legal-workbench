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
