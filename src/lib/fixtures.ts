import { FIXTURE_LABEL, SOURCE_CLASS_LABEL, type SourceAnchor } from "./types";

export function zhihuSearchUrl(query: string): string {
  return `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(query)}`;
}

export function fixtureSearchHit(query: string, note?: string): SourceAnchor {
  return {
    sourceClass: "zhihu_community",
    sourceClassLabel: SOURCE_CLASS_LABEL.zhihu_community,
    title: `演示夹具 · 检索词「${query}」`,
    url: zhihuSearchUrl(query),
    excerpt:
      note ??
      "本地夹具只保留检索词和知乎搜索页链接，不编造回答、作者或条号。",
    query,
    fixture: true,
    label: FIXTURE_LABEL,
  };
}

export function fixtureZhidaHit(note?: string): SourceAnchor {
  return {
    sourceClass: "zhida_answer",
    sourceClassLabel: SOURCE_CLASS_LABEL.zhida_answer,
    title: "演示夹具：直答未调用",
    url: "https://developer.zhihu.com/",
    excerpt:
      note ??
      "未配置 ZHIHU_ACCESS_SECRET，因此没有调用知乎直答。此处不是模型生成的法律结论。",
    fixture: true,
    label: FIXTURE_LABEL,
  };
}
