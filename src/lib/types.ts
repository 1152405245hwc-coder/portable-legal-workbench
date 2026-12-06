export const MANUAL_REVIEW = "未完成自动核验，需人工复核";
export const DEMO_DISCLAIMER =
  "这是虚构材料上的演示底稿，不构成法律意见，也不能代替律师复核。条号一律不自动确认。";
export const FIXTURE_LABEL = "演示数据，非实时检索";

export type WorkStatus = "block" | "caution" | "pass" | "unverified" | "preview";

export const STATUS_LABEL: Record<WorkStatus, string> = {
  block: "阻断",
  caution: "注意",
  pass: "通过",
  unverified: "需人工复核",
  preview: "未审查",
};

export type SourceClass =
  | "official_law"
  | "zhihu_community"
  | "zhida_answer"
  | "user_document"
  | "unverified";

export const SOURCE_CLASS_LABEL: Record<SourceClass, string> = {
  official_law: "官方法源",
  zhihu_community: "知乎讨论",
  zhida_answer: "知乎直答",
  user_document: "材料摘录",
  unverified: "未核验",
};

export type ConnectorId = "official-law" | "zhihu-search" | "zhihu-zhida";

export type RiskFocus =
  | "absolute-claims"
  | "personal-info"
  | "ai-label"
  | "medical-claims";

export interface ChecklistSource {
  sourceClass: SourceClass;
  title: string;
  url: string;
  note: string;
  instrument?: string;
  query?: string;
}

export interface ChecklistItem {
  id: string;
  title: string;
  prompt: string;
  detect: "problem" | "require" | "citation";
  severity?: "block" | "caution";
  patterns?: string[];
  /** 例外排除词：同一句中出现任意排除词时，不触发本条禁用拦截（例如「不承诺保本」） */
  excludePatterns?: string[];
  focus?: RiskFocus;
  sources: ChecklistSource[];
  /** 规则出处：来自企业自己投入的哪份制度、哪句原文（FDE 溯源） */
  origin?: RuleOrigin;
}

export interface RuleOrigin {
  doc: string;
  excerpt: string;
}

export interface ChecklistManifest {
  sample?: string;
  items: ChecklistItem[];
}

export interface PackManifest {
  $schema?: string;
  id: string;
  title: string;
  description: string;
  publisher: {
    name: string;
    url?: string | null;
  };
  license: string;
  version: string;
  practice?: string;
  jurisdiction?: string;
  source?: {
    repo?: string;
    ref?: string;
    path?: string;
    url?: string;
  } | null;
  workflows: string[];
  required_connectors?: string[];
}

export interface SkillFrontmatter {
  name: string;
  description: string;
  license: string;
  compatibility?: string;
  metadata: {
    version: string;
    author: string;
    language: string;
    "mike-display-name": string;
    "mike-type": "assistant" | "tabular";
    "mike-availability": "system" | "add-on";
    practice: string;
    jurisdictions: string;
    [key: string]: string;
  };
  "allowed-tools"?: string;
}

export interface PackSummary {
  id: string;
  title: string;
  description: string;
  practice: string;
  jurisdiction: string;
  engine: "full" | "preview";
  version: string;
  sampleTitle: string | null;
}

export interface SampleDoc {
  title: string;
  body: string;
  isCustom?: boolean;
}

export interface LoadedPack {
  id: string;
  directory: string;
  manifest: PackManifest;
  skill: SkillFrontmatter;
  checklist: ChecklistManifest;
  engine: "full" | "preview";
  summary: PackSummary;
  sample: SampleDoc | null;
}

export interface SourceAnchor {
  title: string;
  url: string;
  sourceClass: SourceClass;
  sourceClassLabel: string;
  label: string;
  excerpt: string;
  fixture: boolean;
  query?: string;
}

export interface ArtifactLink {
  kind: "sample" | "memo" | "checklist";
  title: string;
  href: string;
}

export interface WorkCard {
  id: string;
  title: string;
  prompt: string;
  status: WorkStatus;
  severity: "high" | "medium" | "none";
  evidence: {
    excerpt: string;
    rationale: string;
    reason: string | null;
  };
  source_anchor: SourceAnchor[];
  artifacts: ArtifactLink[];
  /** 规则类型：禁用表达 / 必备表述 / 人工复核 */
  detect?: ChecklistItem["detect"];
  /** 材料中实际命中的全部词（用于原文高亮） */
  hits?: string[];
  /** 规则配置的检查词 */
  patterns?: string[];
  /** 规则配置的例外排除词 */
  excludePatterns?: string[];
  origin?: RuleOrigin;
}

export interface ReviewFinding extends WorkCard {
  statusLabel: string;
  statusText: string;
  excerpt: string;
  rationale: string;
  sources: SourceAnchor[];
  focus?: RiskFocus;
}

export interface PreviewItem {
  id: string;
  title: string;
  prompt: string;
  queries: string[];
  sources: SourceAnchor[];
}

export interface ReviewCounts {
  block: number;
  caution: number;
  pass: number;
  unverified: number;
}

export interface ReviewResult {
  pack: PackSummary;
  mode: "full" | "preview";
  previewBanner: string | null;
  sample: SampleDoc | null;
  findings: ReviewFinding[];
  cards: WorkCard[];
  previewItems: PreviewItem[];
  counts: ReviewCounts;
  zhida: SourceAnchor | null;
  connector: {
    mode: "live" | "fixture";
    label: string;
    notes: string[];
  };
  generatedAt: string;
  jurisdictionCovered: boolean;
}

export interface WorkspaceConfig {
  version: string;
  activePackId: string;
  engine: "full" | "preview";
  enabledPackIds: string[];
  previewPackId: string | null;
  customPreviewIndustry?: string | null;
  jurisdiction: "CN" | "other";
  jurisdictionNote: string | null;
  audience: "public" | "business" | "internal-refused";
  audienceNote: string | null;
  materialNote: string | null;
  roleLabel: string;
  taskLabel: string;
  outputLabel: string;
  displayPreference: "open" | "all";
  riskFocus: RiskFocus;
  connectors: ConnectorId[];
  reader: "counsel" | "business";
  uncertaintyPolicy: string;
  acceptsInternalMaterials: false;
  fictionalSamplesOnly: true;
  generatedBy: "grill-me";
}

export interface ZhihuRuntimeConfig {
  accessSecret?: string;
  apiBase?: string;
  zhidaModel?: string;
}
