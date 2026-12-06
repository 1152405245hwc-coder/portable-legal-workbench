import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import {
  buildPackFromCompiledDraft,
  type CompiledPlaybookDraft,
  type CompiledRuleCard,
  type TrialMaterial,
} from "./docCompiler";
import { hasArticleNumber, redactArticleNumbers } from "./article";
import type { LoadedPack } from "./types";

/**
 * 企业自己的审查工作流（FDE 模式下的核心资产）。
 *
 * - `draft`：法务校对过的规则卡 + 源制度原文，可回到「搭建工作流」继续修改
 * - `trialMaterial`：业务部门交来的一份真实待审材料，用于试审
 *
 * 工作流可以导出为单个 `.plw.yaml` 文件，在另一台电脑或另一位同事处原样导入；
 * 文件里同时带有标准的 pack / checklist 段，实施工程师可据此落到 `packs/` 目录。
 */
export interface SavedWorkflow {
  id: string;
  name: string;
  draft: CompiledPlaybookDraft;
  trialMaterial: TrialMaterial;
  createdAt: string;
  updatedAt: string;
  /** 从哪个示例模板起步（若有） */
  basedOn?: string | null;
}

export const WORKFLOW_FILE_FORMAT = "plw-workflow/v1";

export function newWorkflowId(): string {
  return `wf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function workflowToPack(wf: SavedWorkflow): LoadedPack {
  const draft: CompiledPlaybookDraft = { ...wf.draft, companyName: wf.name };
  const pack = buildPackFromCompiledDraft(draft, { id: wf.id, trialMaterial: wf.trialMaterial });
  const title = wf.name;
  return {
    ...pack,
    manifest: { ...pack.manifest, title },
    summary: { ...pack.summary, title },
  };
}

export function renderWorkflowFile(wf: SavedWorkflow): string {
  const pack = workflowToPack(wf);
  const doc = {
    format: WORKFLOW_FILE_FORMAT,
    name: wf.name,
    saved_at: wf.updatedAt,
    说明: "这是一份企业自建的审查工作流。可在「工作流库 → 导入」中原样载入；deploy 段可直接落成 packs/<id>/pack.yaml 与 checklist.yaml。",
    deploy: {
      pack: pack.manifest,
      checklist: { items: pack.checklist.items },
    },
    editable: {
      rules: wf.draft.rules,
      source_docs: wf.draft.sourceDocs ?? [],
      trial_material: wf.trialMaterial,
      based_on: wf.basedOn ?? null,
    },
  };
  return stringifyYaml(doc, { lineWidth: 0 });
}

export function parseWorkflowFile(text: string): SavedWorkflow {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch {
    throw new Error("文件不是有效的 YAML");
  }
  const doc = raw as {
    format?: string;
    name?: string;
    editable?: {
      rules?: CompiledRuleCard[];
      source_docs?: Array<{ name: string; content: string }>;
      trial_material?: TrialMaterial;
      based_on?: string | null;
    };
  };
  if (doc?.format !== WORKFLOW_FILE_FORMAT) {
    throw new Error("这不是本台导出的工作流文件（缺少 format: plw-workflow/v1）");
  }
  const rules = Array.isArray(doc.editable?.rules) ? doc.editable!.rules! : [];
  if (rules.length === 0) throw new Error("工作流文件里没有规则");
  const normalizedRules: CompiledRuleCard[] = [];
  for (const rule of rules) {
    if (!rule?.id || !rule?.title || !["problem", "require", "citation"].includes(rule.detect)) {
      throw new Error("工作流文件中有格式不完整的规则");
    }
    if (hasArticleNumber(rule.prompt ?? "")) {
      throw new Error(`规则「${rule.title}」的说明里含有条号，本台不接收自动条号`);
    }
    const patterns = Array.isArray(rule.patterns)
      ? rule.patterns.map((p) => String(p).trim()).filter(Boolean)
      : [];
    const excludePatterns = Array.isArray(rule.excludePatterns)
      ? rule.excludePatterns.map((p) => String(p).trim()).filter(Boolean)
      : [];
    const pillar =
      rule.pillar === "regulation" ||
      rule.pillar === "judicial" ||
      rule.pillar === "crossborder" ||
      rule.pillar === "custom"
        ? rule.pillar
        : "custom";
    const severity =
      rule.severity === "block" || rule.severity === "caution"
        ? rule.severity
        : rule.detect === "problem"
          ? "block"
          : "caution";
    normalizedRules.push({
      id: String(rule.id),
      pillar,
      title: redactArticleNumbers(String(rule.title)).text,
      prompt: String(rule.prompt || `核查「${rule.title}」。`),
      detect: rule.detect,
      severity,
      patterns,
      excludePatterns,
      enabled: rule.enabled !== false,
      sourceDocName: redactArticleNumbers(String(rule.sourceDocName || "导入的工作流")).text,
      sourceExcerpt: redactArticleNumbers(String(rule.sourceExcerpt || rule.prompt || "导入规则")).text,
      zhihuQuery: redactArticleNumbers(
        String(rule.zhihuQuery || (patterns[0] ? `${patterns[0]} 合规 风险` : `${rule.title} 合规`)),
      ).text,
    });
  }
  const name = String(doc.name ?? "导入的工作流");
  const sourceDocs = Array.isArray(doc.editable?.source_docs)
    ? doc.editable!.source_docs.filter((d) => d && typeof d.name === "string" && typeof d.content === "string")
    : [];
  const now = new Date().toISOString();
  return {
    id: newWorkflowId(),
    name,
    draft: {
      companyName: name,
      docNames: sourceDocs.map((d) => d.name),
      compiledAt: now,
      summaryLine: `导入的工作流，共 ${normalizedRules.length} 条规则`,
      rules: normalizedRules,
      synthesizedSampleTitle: "",
      synthesizedSampleBody: "",
      sourceDocs,
    },
    trialMaterial: doc.editable?.trial_material ?? { title: "", body: "" },
    createdAt: now,
    updatedAt: now,
    basedOn: doc.editable?.based_on ?? null,
  };
}
