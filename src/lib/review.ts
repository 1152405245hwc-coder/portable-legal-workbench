import { assertNoArticleNumbers, hasArticleNumber, redactArticleNumbers } from "./article";
import { earliestLiteral, findEffectiveMatches, firstHeading, sentenceAt } from "./text";
import {
  MANUAL_REVIEW,
  SOURCE_CLASS_LABEL,
  STATUS_LABEL,
  type ChecklistItem,
  type ConnectorId,
  type LoadedPack,
  type PreviewItem,
  type ReviewCounts,
  type ReviewFinding,
  type ReviewResult,
  type RiskFocus,
  type SampleDoc,
  type SourceAnchor,
  type WorkCard,
  type WorkStatus,
} from "./types";
import type { ConnectorSearchResult, ZhihuConnector } from "./zhihu";

const RANK: Record<WorkStatus, number> = {
  block: 0,
  caution: 1,
  unverified: 2,
  pass: 3,
  preview: 4,
};

export interface ReviewOptions {
  connector: ZhihuConnector;
  connectors?: ConnectorId[];
  riskFocus?: RiskFocus;
  jurisdiction?: "CN" | "other";
  customSample?: { title?: string; body: string } | null;
}

export async function reviewLoadedPack(
  pack: LoadedPack,
  options: ReviewOptions,
): Promise<ReviewResult> {
  const connectors: ConnectorId[] = options.connectors ?? [
    "official-law",
    "zhihu-search",
    "zhihu-zhida",
  ];
  const notes: string[] = [];
  // 本台只服务中国大陆语境；旧版「其他法域降级」分支已移除，字段仅为兼容保留。
  const jurisdictionCovered = true;

  if (pack.engine === "preview") {
    return {
      pack: pack.summary,
      mode: "preview",
      previewBanner:
        "预览包：只展示清单，不运行审查引擎。这里没有审查结论，也不能当成该行业合规意见。",
      sample: null,
      findings: [],
      cards: pack.checklist.items.map((item) => previewCard(item)),
      previewItems: pack.checklist.items.map(toPreviewItem),
      counts: { block: 0, caution: 0, pass: 0, unverified: 0 },
      zhida: null,
      connector: {
        mode: options.connector.mode,
        label: options.connector.label,
        notes,
      },
      generatedAt: new Date().toISOString(),
      jurisdictionCovered,
    };
  }

  const effectiveSample: SampleDoc | null =
    options.customSample && options.customSample.body.trim().length > 0
      ? {
          title:
            options.customSample.title?.trim() ||
            firstHeading(options.customSample.body, `${pack.summary.title} · 自定义文本`),
          body: options.customSample.body,
          isCustom: true,
        }
      : pack.sample;

  if (!effectiveSample) {
    throw new Error(`${pack.id} 是完整审查包，但没有可用文本样本`);
  }

  const cache = new Map<string, Promise<ConnectorSearchResult>>();
  const search = (query: string) => {
    const existing = cache.get(query);
    if (existing) return existing;
    const pending = options.connector.search(query);
    cache.set(query, pending);
    return pending;
  };

  let usedLive = false;
  let fellBackToFixture = false;

  const findings: ReviewFinding[] = [];
  for (const item of pack.checklist.items) {
    const result = await findingForItem(pack, effectiveSample, item, {
      connectors,
      search,
      notes,
      jurisdictionCovered,
      onMode: (mode) => {
        if (mode === "live") usedLive = true;
        else if (options.connector.mode === "live") fellBackToFixture = true;
      },
    });
    findings.push(result);
  }

  let zhida: SourceAnchor | null = null;
  if (connectors.includes("zhihu-zhida")) {
    const asked = await options.connector.ask(
      `用两三句话说明：核验「${pack.summary.title}」时，为什么社区讨论不能代替官方法律文本。不要写条号。`,
    );
    if (asked.note) notes.push(asked.note);
    if (asked.mode === "live") usedLive = true;
    else if (options.connector.mode === "live") fellBackToFixture = true;
    zhida = asked.hits[0] ?? null;
    if (zhida && hasArticleNumber(zhida.excerpt)) {
      throw new Error("直答摘录仍含条号");
    }
  }

  findings.sort((a, b) => {
    const byStatus = RANK[a.status] - RANK[b.status];
    if (byStatus !== 0) return byStatus;
    const aFocus = options.riskFocus && a.focus === options.riskFocus ? 0 : 1;
    const bFocus = options.riskFocus && b.focus === options.riskFocus ? 0 : 1;
    return aFocus - bFocus;
  });

  for (const finding of findings) {
    assertNoArticleNumbers(finding.rationale, finding.id);
    assertNoArticleNumbers(finding.statusText, finding.id);
    for (const source of finding.sources) {
      if (source.sourceClass === "user_document") continue;
      assertNoArticleNumbers(source.title, source.title);
      assertNoArticleNumbers(source.excerpt, source.title);
      assertNoArticleNumbers(source.label, source.title);
    }
  }

  const effectiveMode: "live" | "fixture" =
    options.connector.mode === "live" && usedLive && !fellBackToFixture ? "live" : options.connector.mode === "live" && usedLive ? "live" : "fixture";
  const effectiveLabel =
    effectiveMode === "live"
      ? "知乎开放平台（实时检索）"
      : options.connector.mode === "live"
        ? "实时检索失败，已回退演示数据"
        : options.connector.label;

  return {
    pack: pack.summary,
    mode: "full",
    previewBanner: null,
    sample: effectiveSample,
    findings,
    cards: findings.map(toCard),
    previewItems: [],
    counts: countFindings(findings),
    zhida,
    connector: {
      mode: effectiveMode,
      label: effectiveLabel,
      notes: Array.from(new Set(notes)),
    },
    generatedAt: new Date().toISOString(),
    jurisdictionCovered,
  };
}

function countFindings(findings: ReviewFinding[]): ReviewCounts {
  return {
    block: findings.filter((item) => item.status === "block").length,
    caution: findings.filter((item) => item.status === "caution").length,
    pass: findings.filter((item) => item.status === "pass").length,
    unverified: findings.filter((item) => item.status === "unverified").length,
  };
}

function toPreviewItem(item: ChecklistItem): PreviewItem {
  return {
    id: item.id,
    title: item.title,
    prompt: item.prompt,
    queries: item.sources.flatMap((source) => (source.query ? [source.query] : [])),
    sources: item.sources
      .filter((source) => source.sourceClass === "official_law")
      .map((source) => ({
        sourceClass: source.sourceClass,
        sourceClassLabel: SOURCE_CLASS_LABEL[source.sourceClass],
        title: source.title,
        url: source.url,
        excerpt: source.note,
        query: source.query,
        fixture: false,
        label: "官方法源入口",
      })),
  };
}

async function findingForItem(
  pack: LoadedPack,
  sample: SampleDoc,
  item: ChecklistItem,
  ctx: {
    connectors: ConnectorId[];
    search: (query: string) => Promise<ConnectorSearchResult>;
    notes: string[];
    jurisdictionCovered: boolean;
    onMode: (mode: "live" | "fixture") => void;
  },
): Promise<ReviewFinding> {
  const text = sample.body;
  let status: WorkStatus = "pass";
  let excerpt = "未发现清单中的拦截表述。";
  let rationale = "未发现清单中的拦截表述。";
  let hits: string[] = [];

  if (item.detect === "citation" && item.origin) {
    // 企业制度里的人工复核节点：配置了触发词时，命中才提醒；未配置触发词时，每份材料都提醒。
    const patterns = item.patterns ?? [];
    const matches = patterns.length > 0 ? findEffectiveMatches(text, patterns, item.excludePatterns) : [];
    const hit = matches[0] ?? null;
    if (patterns.length === 0 || hit) {
      status = "unverified";
      excerpt = hit ? sentenceAt(text, hit.index) : `制度要求：${item.origin.excerpt}`;
      hits = Array.from(new Set(matches.map((m) => m.pattern)));
      rationale = hit
        ? `材料涉及「${redactArticleNumbers(hit.pattern).text}」，按制度需要人工复核。未完成自动核验，需人工复核。`
        : "制度要求这类材料经人工复核。未完成自动核验，需人工复核。";
    } else {
      rationale = `材料未涉及「${redactArticleNumbers(patterns.join("、")).text}」，本节点不触发。`;
      excerpt = rationale;
    }
  } else if (item.detect === "citation") {
    const match = /第\s*[0-9０-９一二三四五六七八九十百千万零两]+\s*条/.exec(text);
    if (match) {
      status = "unverified";
      excerpt = sentenceAt(text, match.index);
      rationale =
        "材料里写了条号。自动核验不会确认、补全或改写这个数字。未完成自动核验，需人工复核。";
    } else {
      rationale = "样本里没有自填条号。";
      excerpt = "样本里没有自填条号。";
    }
  } else if (item.detect === "problem") {
    const matches = findEffectiveMatches(text, item.patterns ?? [], item.excludePatterns);
    const hit = matches[0] ?? null;
    if (hit) {
      status = item.severity ?? "caution";
      excerpt = sentenceAt(text, hit.index);
      hits = Array.from(new Set(matches.map((m) => m.pattern)));
      const safeHits = hits.map((h) => redactArticleNumbers(h).text);
      const extra = safeHits.length > 1 ? `（共命中 ${safeHits.length} 处：${safeHits.join("、")}）` : "";
      rationale = `清单命中「${safeHits[0]}」${extra}。请先人工看这一处。这不是违法认定，也没有自动匹配条号。`;
    } else if ((item.excludePatterns ?? []).length > 0 && earliestLiteral(text, item.patterns ?? [])) {
      rationale = `原文虽含相关词句，但属于已配置的例外排除语境（${(item.excludePatterns ?? []).join("、")}），未触发拦截。`;
      excerpt = rationale;
    }
  } else {
    const hit = earliestLiteral(text, item.patterns ?? []);
    if (hit) {
      status = "pass";
      excerpt = sentenceAt(text, hit.index);
      rationale = `样本中出现了「${redactArticleNumbers(hit.pattern).text}」。`;
    } else {
      // 缺少必备表述是确定的缺口，标为「注意」；措辞可能不同，所以提示人工确认，而不是笼统的「未核验」。
      status = "caution";
      excerpt = "（材料中没有找到该项要求的表述）";
      rationale = `材料里没有找到「${redactArticleNumbers((item.patterns ?? []).join("、")).text}」。请补上，或确认已用其他说法写明。`;
    }
  }

  const statusText = status === "unverified" ? MANUAL_REVIEW : rationale;
  const sources = await sourcesFor(sample, pack, item, excerpt, status, ctx);
  return sealFinding({
    sample,
    pack,
    id: item.id,
    title: item.title,
    prompt: item.prompt,
    status,
    statusText,
    excerpt,
    rationale,
    sources,
    focus: item.focus,
    detect: item.detect,
    hits,
    patterns: item.patterns ?? [],
    excludePatterns: item.excludePatterns ?? [],
    origin: item.origin,
  });
}

function severityFor(status: WorkStatus): "high" | "medium" | "none" {
  if (status === "block") return "high";
  if (status === "caution") return "medium";
  return "none";
}

function anchorsFrom(sources: SourceAnchor[]): SourceAnchor[] {
  return sources
    .filter((source) => source.sourceClass !== "user_document")
    .map((source) => ({
      title: source.title,
      url: source.url,
      sourceClass: source.sourceClass,
      sourceClassLabel: source.sourceClassLabel,
      label: source.label,
      excerpt: source.excerpt,
      fixture: source.fixture,
      query: source.query,
    }));
}

function sealFinding(input: {
  sample: SampleDoc;
  pack: LoadedPack;
  id: string;
  title: string;
  prompt: string;
  status: WorkStatus;
  statusText: string;
  excerpt: string;
  rationale: string;
  sources: SourceAnchor[];
  focus?: RiskFocus;
  detect?: ChecklistItem["detect"];
  hits?: string[];
  patterns?: string[];
  excludePatterns?: string[];
  origin?: ChecklistItem["origin"];
}): ReviewFinding {
  return {
    id: input.id,
    title: input.title,
    prompt: input.prompt,
    status: input.status,
    severity: severityFor(input.status),
    evidence: {
      excerpt: input.excerpt,
      rationale: input.rationale,
      reason: input.status === "unverified" ? input.rationale : null,
    },
    source_anchor: anchorsFrom(input.sources),
    artifacts: [
      {
        kind: "sample",
        title: input.sample.title || input.pack.summary.title,
        href: "#sample",
      },
      { kind: "memo", title: "审查底稿", href: `memo:${input.pack.id}` },
    ],
    statusLabel: STATUS_LABEL[input.status],
    statusText: input.statusText,
    excerpt: input.excerpt,
    rationale: input.rationale,
    sources: input.sources,
    focus: input.focus,
    detect: input.detect,
    hits: input.hits ?? [],
    patterns: input.patterns ?? [],
    excludePatterns: input.excludePatterns ?? [],
    origin: input.origin,
  };
}

function toCard(finding: ReviewFinding): WorkCard {
  return {
    id: finding.id,
    title: finding.title,
    prompt: finding.prompt,
    status: finding.status,
    severity: finding.severity,
    evidence: finding.evidence,
    source_anchor: finding.source_anchor,
    artifacts: finding.artifacts,
    detect: finding.detect,
    hits: finding.hits,
    patterns: finding.patterns,
    excludePatterns: finding.excludePatterns,
    origin: finding.origin,
  };
}

function previewCard(item: ChecklistItem): WorkCard {
  const sources: SourceAnchor[] = item.sources
    .filter((source) => source.sourceClass === "official_law")
    .map((source) => ({
      sourceClass: source.sourceClass,
      sourceClassLabel: SOURCE_CLASS_LABEL[source.sourceClass],
      title: source.title,
      url: source.url,
      excerpt: source.note,
      query: source.query,
      fixture: false,
      label: "官方法源入口",
    }));
  const zhihuSources: SourceAnchor[] = item.sources
    .filter((source) => source.sourceClass === "zhihu_community" && source.query)
    .map((source) => ({
      sourceClass: source.sourceClass,
      sourceClassLabel: SOURCE_CLASS_LABEL[source.sourceClass],
      title: `预置检索线索 · 「${source.query}」`,
      url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(source.query ?? "")}`,
      excerpt: source.note,
      query: source.query,
      fixture: true,
      label: "预览检索线索（未触发调用）",
    }));
  return {
    id: item.id,
    title: item.title,
    prompt: item.prompt,
    status: "preview",
    severity: "none",
    evidence: {
      excerpt: item.prompt,
      rationale: "预览包不运行审查引擎。",
      reason: "只展示清单，没有对照样本。未完成自动核验，需人工复核。",
    },
    source_anchor: anchorsFrom([...sources, ...zhihuSources]),
    artifacts: [{ kind: "checklist", title: "预览清单", href: "#checklist" }],
    detect: item.detect,
    patterns: item.patterns ?? [],
    origin: item.origin,
  };
}

async function sourcesFor(
  sample: SampleDoc,
  pack: LoadedPack,
  item: ChecklistItem,
  excerpt: string,
  status: WorkStatus,
  ctx: {
    connectors: ConnectorId[];
    search: (query: string) => Promise<ConnectorSearchResult>;
    notes: string[];
    onMode: (mode: "live" | "fixture") => void;
  },
): Promise<SourceAnchor[]> {
  const sources: SourceAnchor[] = [
    {
      sourceClass: "user_document",
      sourceClassLabel: SOURCE_CLASS_LABEL.user_document,
      title: sample.title || pack.summary.title,
      url: "#sample",
      excerpt,
      fixture: false,
      label: sample.isCustom ? "自定义输入摘录" : "虚构样本摘录",
    },
  ];

  if (ctx.connectors.includes("official-law")) {
    for (const source of item.sources) {
      if (source.sourceClass !== "official_law") continue;
      assertNoArticleNumbers(source.note, `${item.id} 依据说明`);
      assertNoArticleNumbers(source.title, `${item.id} 依据标题`);
      sources.push({
        sourceClass: "official_law",
        sourceClassLabel: SOURCE_CLASS_LABEL.official_law,
        title: source.title,
        url: source.url,
        excerpt: source.note,
        fixture: false,
        label: "官方法源入口",
      });
    }
  }

  if (status !== "pass" && ctx.connectors.includes("zhihu-search")) {
    const queries = item.sources.flatMap((source) =>
      source.sourceClass === "zhihu_community" && source.query ? [source.query] : [],
    );
    if (queries.length === 0) {
      sources.push({
        sourceClass: "unverified",
        sourceClassLabel: SOURCE_CLASS_LABEL.unverified,
        title: "这项没有配置知乎检索词",
        url: "https://developer.zhihu.com/",
        excerpt: "没有检索词就不会编造讨论。",
        fixture: true,
        label: "未发起检索",
      });
    }
    for (const query of queries) {
      const result = await ctx.search(query);
      ctx.onMode(result.mode);
      if (result.note) ctx.notes.push(result.note);
      sources.push(...result.hits);
    }
  }

  if (!sources.some((source) => source.sourceClass !== "user_document")) {
    sources.push({
      sourceClass: "unverified",
      sourceClassLabel: SOURCE_CLASS_LABEL.unverified,
      title: "当前依据层没有官方法源或知乎检索",
      url: "https://flk.npc.gov.cn/",
      excerpt: "工作区关掉了对应连接器。此项不能自动核验。",
      fixture: false,
      label: "未核验",
    });
  }

  return sources;
}
