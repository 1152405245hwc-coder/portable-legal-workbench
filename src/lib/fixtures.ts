import { FIXTURE_LABEL, SOURCE_CLASS_LABEL, type SourceAnchor } from "./types";

export function zhihuSearchUrl(query: string): string {
  return `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(query)}`;
}

export function fixtureSearchHit(query: string, note?: string): SourceAnchor {
  return {
    sourceClass: "zhihu_community",
    sourceClassLabel: SOURCE_CLASS_LABEL.zhihu_community,
    title: `演示数据 · 检索词「${query}」`,
    url: zhihuSearchUrl(query),
    excerpt:
      note ??
      "本地演示数据只保留检索词和知乎搜索页链接，不编造回答、作者或条号。",
    query,
    fixture: true,
    label: FIXTURE_LABEL,
  };
}

export function fixtureZhidaHit(note?: string): SourceAnchor {
  return {
    sourceClass: "zhida_answer",
    sourceClassLabel: SOURCE_CLASS_LABEL.zhida_answer,
    title: "演示数据：直答未调用",
    url: "https://developer.zhihu.com/",
    excerpt:
      note ??
      "尚未连接知乎开放平台，这里没有调用知乎直答，也不是模型生成的法律结论。可在「工作流库 → 知乎依据连接」中填入密钥。",
    fixture: true,
    label: FIXTURE_LABEL,
  };
}
