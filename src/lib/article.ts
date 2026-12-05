export const ARTICLE_NUMBER = /第\s*[0-9０-９一二三四五六七八九十百千万零两]+\s*条/;

export function hasArticleNumber(text: string): boolean {
  return ARTICLE_NUMBER.test(text);
}

export function redactArticleNumbers(text: string): { text: string; redacted: boolean } {
  const next = text.replace(
    /第\s*[0-9０-９一二三四五六七八九十百千万零两]+\s*条/g,
    "〔条号已隐藏〕",
  );
  return { text: next, redacted: next !== text };
}

export function assertNoArticleNumbers(text: string, where: string): void {
  if (hasArticleNumber(text)) {
    throw new Error(`${where} 含有条号，已拒绝写入`);
  }
}
