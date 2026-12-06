import path from "node:path";
import { describe, expect, it } from "vitest";
import { redactArticleNumbers, hasArticleNumber } from "../src/lib/article";
import {
  answersFromSteps,
  buildDynamicAutoPreviewPack,
  buildWorkspace,
  GRILL_QUESTIONS,
} from "../src/lib/grill";
import { renderDocMemo, renderMemo } from "../src/lib/memo";
import { loadAllPacks, loadPack } from "../src/lib/packs";
import { buildHighlightedSegments, guidanceFor, guidanceForCard, validateAllGuidanceSafe } from "../src/lib/guidance";
import { reviewLoadedPack } from "../src/lib/review";
import { buildSeedBlueprint, renderSeedYaml } from "../src/lib/seed";
import { MANUAL_REVIEW } from "../src/lib/types";
import { composeCompanyPack } from "../src/lib/treeBuilder";
import {
  buildPackFromCompiledDraft,
  compilePolicyDocuments,
  DEMO_POLICY_LIVE_ECOMMERCE,
  DEMO_POLICY_SAAS_NDA,
  draftFromPack,
} from "../src/lib/docCompiler";
import {
  newWorkflowId,
  parseWorkflowFile,
  renderWorkflowFile,
  workflowToPack,
  type SavedWorkflow,
} from "../src/lib/workflowFile";
import { createConnector, readZhidaText, readZhihuItems } from "../src/lib/zhihu";

const ROOT = path.resolve(__dirname, "..");

describe("packs and review engine", () => {
  it("loads all four canonical packs with finance showcase first", () => {
    const packs = loadAllPacks(ROOT);
    expect(packs.map((p) => p.id)).toEqual([
      "finance-compliance",
      "public-materials",
      "ai-product-compliance",
      "medicine-claims",
    ]);
  });

  it("reviews public-materials with unified card contract and honest fixture labels", async () => {
    const pack = loadPack("public-materials", ROOT);
    const result = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
    });
    expect(result.mode).toBe("full");
    expect(result.counts.block).toBeGreaterThan(0);
    expect(result.counts.unverified).toBeGreaterThan(0);
    expect(result.connector.mode).toBe("fixture");
    for (const card of result.cards) {
      expect(card).toHaveProperty("status");
      expect(card).toHaveProperty("severity");
      expect(card).toHaveProperty("evidence");
      expect(card).toHaveProperty("source_anchor");
      expect(card).toHaveProperty("artifacts");
      if (card.status === "unverified") {
        expect(card.evidence.reason).toContain(MANUAL_REVIEW);
      }
    }
  });

  it("supports custom pasted material review without mutating built-in sample", async () => {
    const pack = loadPack("public-materials", ROOT);
    const result = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
      customSample: {
        title: "自定义测试",
        body: "本产品虚构展示，不构成要约。绝对安全，欢迎来联系地址查看。",
      },
    });
    expect(result.sample?.isCustom).toBe(true);
    expect(result.counts.block).toBe(1);
    const md = renderMemo(result, "counsel");
    const doc = renderDocMemo(result, "counsel");
    expect(md).toContain("自定义输入");
    expect(doc).toContain("审查底稿");
  });

  it("keeps medicine-claims strictly in preview mode", async () => {
    const pack = loadPack("medicine-claims", ROOT);
    const result = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
    });
    expect(result.mode).toBe("preview");
    expect(result.previewBanner).toContain("预览包");
    expect(result.cards.every((c) => c.status === "preview")).toBe(true);
  });

  it("redacts any article numbers in external responses", () => {
    expect(hasArticleNumber("依据《广告法》第 9 条规定")).toBe(true);
    expect(hasArticleNumber("依据《广告法》第九条第三项")).toBe(true);
    const redacted = redactArticleNumbers("依据《广告法》第9条和第 28 条及第九条");
    expect(redacted.redacted).toBe(true);
    expect(hasArticleNumber(redacted.text)).toBe(false);
  });
});

describe("grill me onboarding", () => {
  it("has 7 unified questions and supports dynamic automotive preview", () => {
    expect(GRILL_QUESTIONS).toHaveLength(7);
    const answers = answersFromSteps(
      {
        role: "law-firm",
        industry: "automotive",
        task: "ai-label",
        output: "memo",
        sources: "both",
        display: "all",
        uncertainty: "manual",
      },
      "CN",
    );
    const ws = buildWorkspace(answers);
    expect(ws.activePackId).toBe("auto-compliance-preview");
    expect(ws.engine).toBe("preview");
    expect(ws.displayPreference).toBe("all");
    expect(buildDynamicAutoPreviewPack().checklist.items.length).toBeGreaterThanOrEqual(4);
  });
});

describe("zhihu payload parsing", () => {
  it("parses search items and redacts article numbers", () => {
    const items = readZhihuItems({
      code: 0,
      data: {
        items: [
          {
            Title: "广告绝对化用语边界",
            Url: "https://www.zhihu.com/question/1",
            ContentText: "讨论提到第 9 条的适用争议",
            AuthorName: "知友",
          },
        ],
      },
    });
    expect(items).toHaveLength(1);
    expect(hasArticleNumber(items[0].excerpt)).toBe(false);
  });

  it("parses zhida chat completion payload", () => {
    const text = readZhidaText({
      choices: [{ message: { content: "社区讨论只作背景对照，不替代官方公布文本。" } }],
    });
    expect(text).toContain("社区讨论");
  });
});

describe("fde seed blueprint", () => {
  it("builds 5 FDE capability slots and valid YAML export", () => {
    const bp = buildSeedBlueprint(null, "public-materials", "live", "某虚构科技公司");
    expect(bp.slots).toHaveLength(5);
    expect(bp.slots.find((s) => s.id === "knowledge-connector")?.currentState).toBe("live");
    const yaml = renderSeedYaml(bp);
    expect(yaml).toContain("企业土壤适配种子");
    expect(yaml).toContain("法条条号脱敏拦截: true");
  });

  it("provides plain-language guidance without article numbers and highlights sample terms", async () => {
    validateAllGuidanceSafe();
    const pack = loadPack("public-materials", ROOT);
    const res = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
    });
    const segments = buildHighlightedSegments(res.sample?.body ?? "", res.findings);
    expect(segments.some((s) => s.findingId === "absolute-claims" && s.status === "block")).toBe(true);
    expect(segments.some((s) => s.findingId === "self-citation" && s.status === "unverified")).toBe(true);
    expect(guidanceFor("absolute-claims", "block").suggestion.length).toBeGreaterThan(5);
  });
});

describe("tree builder composable workflows", () => {
  it("composes 3-pillar company workflow pack with custom redlines and reviews synthesized sample", async () => {
    validateAllGuidanceSafe();
    const pack = composeCompanyPack({
      companyName: "明远私募合规部",
      regBranch: "finance",
      judicialBranches: ["external-comm", "contract-risk", "dispute-letter"],
      crossBorder: "overseas",
      customForbidden: ["绝对安全", "内部消息"],
      customRequired: ["仅供合格投资者参考"],
    });

    expect(pack.id).toBe("custom-company-tree");
    expect(pack.engine).toBe("full");
    expect(pack.manifest.title).toContain("明远私募合规部");
    const ruleIds = pack.checklist.items.map((item) => item.id);
    expect(ruleIds.some((id) => id.startsWith("reg-"))).toBe(true);
    expect(ruleIds.some((id) => id.startsWith("jud-"))).toBe(true);
    expect(ruleIds.some((id) => id.startsWith("data-"))).toBe(true);
    expect(ruleIds).toContain("custom-company-forbidden");
    expect(ruleIds).toContain("custom-company-required");

    for (const item of pack.checklist.items) {
      expect(hasArticleNumber(item.prompt)).toBe(false);
    }

    const review = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
    });
    expect(review.pack.id).toBe("custom-company-tree");
    expect(review.counts.block).toBeGreaterThan(0);
    expect(review.cards.every((c) => !hasArticleNumber(c.evidence.reason ?? ""))).toBe(true);
  });

  it("handles domestic branch and empty custom rules cleanly", () => {
    const pack = composeCompanyPack({
      companyName: "",
      regBranch: "general",
      judicialBranches: ["external-comm"],
      crossBorder: "domestic",
      customForbidden: [],
      customRequired: [],
    });
    const ruleIds = pack.checklist.items.map((item) => item.id);
    expect(ruleIds).not.toContain("custom-company-forbidden");
    expect(ruleIds).not.toContain("custom-company-required");
    expect(ruleIds).not.toContain("data-crossborder-notice");
  });
});

describe("flagship finance showcase & document reverse-engineering compiler", () => {
  it("reviews finance-compliance showcase pack with deep regulatory traps and redacted citations", async () => {
    const pack = loadPack("finance-compliance", ROOT);
    const review = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
    });
    expect(review.mode).toBe("full");
    expect(review.counts.block).toBeGreaterThanOrEqual(3);
    expect(review.counts.unverified).toBeGreaterThanOrEqual(1);
    const selfCit = review.cards.find((c) => c.id === "fin-self-citation");
    expect(selfCit?.status).toBe("unverified");
    expect(review.cards.every((c) => !hasArticleNumber(c.evidence.reason ?? ""))).toBe(true);
  });

  it("reverse-compiles unstructured ecommerce & SaaS policies into runnable packs", async () => {
    const ecomDraft = compilePolicyDocuments(
      DEMO_POLICY_LIVE_ECOMMERCE.docs,
      DEMO_POLICY_LIVE_ECOMMERCE.companyName,
    );
    expect(ecomDraft.rules.length).toBeGreaterThanOrEqual(4);
    expect(ecomDraft.rules.some((r) => r.detect === "problem")).toBe(true);
    expect(ecomDraft.rules.some((r) => r.detect === "require")).toBe(true);
    expect(ecomDraft.rules.some((r) => r.detect === "citation")).toBe(true);

    // Disable one rule and verify hot-load skips disabled items
    ecomDraft.rules[0].enabled = false;
    const disabledId = ecomDraft.rules[0].id;

    const ecomPack = buildPackFromCompiledDraft(ecomDraft);
    expect(ecomPack.id).toBe("custom-company-tree");
    expect(ecomPack.checklist.items.some((i) => i.id === disabledId)).toBe(false);

    const ecomReview = await reviewLoadedPack(ecomPack, {
      connector: createConnector({ accessSecret: "" }),
    });
    expect(ecomReview.counts.block).toBeGreaterThan(0);

    const saasDraft = compilePolicyDocuments(
      DEMO_POLICY_SAAS_NDA.docs,
      DEMO_POLICY_SAAS_NDA.companyName,
    );
    const saasPack = buildPackFromCompiledDraft(saasDraft);
    expect(saasPack.manifest.title).toContain("SaaS");
  });
});

describe("v1.0 FDE workflow model", () => {
  it("highlights every hit term of a rule, not just the first", async () => {
    const pack = loadPack("finance-compliance", ROOT);
    const review = await reviewLoadedPack(pack, { connector: createConnector({ accessSecret: "" }) });
    const multi = review.findings.find((f) => (f.hits ?? []).length > 1);
    expect(multi).toBeTruthy();
    const segments = buildHighlightedSegments(review.sample?.body ?? "", review.findings);
    for (const term of multi!.hits!) {
      expect(segments.some((s) => s.findingId === multi!.id && s.text === term)).toBe(true);
    }
  });

  it("marks a missing required statement as caution, not unverified", async () => {
    const pack = loadPack("public-materials", ROOT);
    const review = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
      customSample: { title: "缺声明", body: "这是一段普通介绍。" },
    });
    const required = review.cards.filter((c) => c.detect === "require");
    expect(required.length).toBeGreaterThan(0);
    expect(required.every((c) => c.status === "caution")).toBe(true);
  });

  it("builds a saved workflow from company policy, traces rules to the policy text, and round-trips the file", async () => {
    const draft = compilePolicyDocuments(DEMO_POLICY_SAAS_NDA.docs, "云栖法务组");
    const wf: SavedWorkflow = {
      id: newWorkflowId(),
      name: "云栖采购审查",
      draft,
      trialMaterial: DEMO_POLICY_SAAS_NDA.trialMaterial,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const pack = workflowToPack(wf);
    expect(pack.id).toBe(wf.id);
    expect(pack.sample?.body).toBe(DEMO_POLICY_SAAS_NDA.trialMaterial.body);
    expect(pack.checklist.items.every((i) => i.origin?.doc)).toBe(true);

    const review = await reviewLoadedPack(pack, { connector: createConnector({ accessSecret: "" }) });
    expect(review.counts.block).toBeGreaterThan(0);
    const flagged = review.cards.find((c) => c.status === "block")!;
    expect(guidanceForCard(flagged).plainWhy).toContain("你们的《");
    // company approval gates fire as manual-review items
    expect(review.cards.some((c) => c.detect === "citation" && c.status === "unverified")).toBe(true);

    const file = renderWorkflowFile(wf);
    const back = parseWorkflowFile(file);
    expect(back.name).toBe("云栖采购审查");
    expect(back.draft.rules.length).toBe(draft.rules.length);
    expect(back.trialMaterial.body).toBe(wf.trialMaterial.body);
    expect(() => parseWorkflowFile("format: other")).toThrow();
  });

  it("starts a new workflow from a template pack", () => {
    const pack = loadPack("ai-product-compliance", ROOT);
    const draft = draftFromPack(pack);
    expect(draft.rules.length).toBe(pack.checklist.items.length);
    expect(draft.rules.every((r) => !hasArticleNumber(r.prompt))).toBe(true);
  });
});
