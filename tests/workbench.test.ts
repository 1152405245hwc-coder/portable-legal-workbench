import path from "node:path";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { redactArticleNumbers, hasArticleNumber } from "../src/lib/article";
import { extractTextFromDocxBuffer, extractTextFromWordXml } from "../src/lib/docx";
import { applyRevisionsToBody, suggestInlineRewrite } from "../src/lib/redline";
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

  it("redacts article numbers in live Zhihu search titles as well as excerpts", () => {
    const items = readZhihuItems({
      code: 0,
      data: {
        items: [
          {
            Title: "如何理解《广告法》第九条对绝对化用语的界定？",
            Url: "https://www.zhihu.com/question/99",
            ContentText: "实务讨论涉及第 9 条和第 57 条的裁量尺度",
            AuthorName: "法务答主",
          },
        ],
      },
    });
    expect(items).toHaveLength(1);
    expect(hasArticleNumber(items[0].title)).toBe(false);
    expect(hasArticleNumber(items[0].excerpt)).toBe(false);
  });

  it("supports excludePatterns to prevent false positives in negated sentences while flagging real hits", async () => {
    const pack = loadPack("finance-compliance", ROOT);
    // 仅出现否定免责声明时不应触发保本阻断
    const safeReview = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
      customSample: {
        title: "免责说明测试",
        body: "本产品为非保本浮动收益型方案，管理人不承诺保本收益。本材料仅供合格投资者参考。",
      },
    });
    const safeGuarantee = safeReview.cards.find((c) => c.id === "fin-principal-guarantee");
    expect(safeGuarantee?.status).toBe("pass");

    // 同一文稿既有免责又有违规句时，只命中并高亮违规句
    const mixedBody = "第一句：管理人不承诺保本收益。第二句：渠道宣传该方案享有保本收益机制。";
    const mixedReview = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
      customSample: { title: "混合语境测试", body: mixedBody },
    });
    const mixedFinding = mixedReview.findings.find((f) => f.id === "fin-principal-guarantee");
    expect(mixedFinding?.status).toBe("block");
    expect(mixedFinding?.excerpt).toContain("第二句");
    const segs = buildHighlightedSegments(mixedBody, mixedReview.findings);
    const guaranteeMarks = segs.filter((s) => s.findingId === "fin-principal-guarantee");
    expect(guaranteeMarks).toHaveLength(1);
  });

  it("compiles unquoted Chinese policy prose and safely redacts article numbers in filenames", async () => {
    const draft = compilePolicyDocuments(
      [
        {
          name: "广告法第9条内部红线.md",
          content: [
            "1. 严禁对外宣传全网第一、绝对安全或零风险。",
            "2. 推广落地页必须写明风险提示、不构成投资建议。",
            "3. 涉及达人代言合作的，需提交法务部审批。",
          ].join("\n"),
        },
      ],
      "星海合规部",
    );
    const problemRule = draft.rules.find((r) => r.detect === "problem");
    const requireRule = draft.rules.find((r) => r.detect === "require");
    expect(problemRule?.patterns).toEqual(expect.arrayContaining(["全网第一", "绝对安全", "零风险"]));
    expect(requireRule?.patterns).toEqual(expect.arrayContaining(["风险提示", "不构成投资建议"]));

    const wf: SavedWorkflow = {
      id: newWorkflowId(),
      name: "星海推广审查",
      draft,
      trialMaterial: { title: "测试稿", body: "这款产品绝对安全，欢迎立即下单。" },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const review = await reviewLoadedPack(workflowToPack(wf), {
      connector: createConnector({ accessSecret: "" }),
    });
    expect(review.counts.block + review.counts.caution).toBeGreaterThan(0);

    // 审查底稿应包含制度出处、改稿建议和统一口径「需人工复核」
    const md = renderMemo(review, "counsel");
    const doc = renderDocMemo(review, "counsel");
    expect(md).toContain("规则出处（企业制度）");
    expect(md).toContain("建议怎么改");
    expect(md).toContain("需人工复核");
    expect(doc).toContain("规则出处");
    expect(doc).toContain("需人工复核");
  });

  it("extracts text from deflated .docx Word archives and ignores deleted tracked changes", async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>1. 严禁宣传「保本保收益」&amp;「稳赚不赔」。</w:t></w:r></w:p>
          <w:p><w:del><w:r><w:delText>已删除的旧条文</w:delText></w:r></w:del><w:r><w:t>2. 必须附带「不构成投资建议」。</w:t></w:r></w:p>
        </w:body>
      </w:document>`;
    expect(extractTextFromWordXml(xml)).toContain("「保本保收益」&「稳赚不赔」");
    expect(extractTextFromWordXml(xml)).not.toContain("已删除的旧条文");

    // 构造标准 deflated ZIP（含 EOCD + Central Directory + Local Header）
    const entryName = Buffer.from("word/document.xml", "utf8");
    const rawXml = Buffer.from(xml, "utf8");
    const deflated = deflateRawSync(rawXml);

    const lfh = Buffer.alloc(30 + entryName.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(8, 8); // deflate
    lfh.writeUInt32LE(deflated.length, 18);
    lfh.writeUInt32LE(rawXml.length, 22);
    lfh.writeUInt16LE(entryName.length, 26);
    entryName.copy(lfh, 30);

    const cdOffset = lfh.length + deflated.length;
    const cd = Buffer.alloc(46 + entryName.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(8, 10); // deflate
    cd.writeUInt32LE(deflated.length, 20);
    cd.writeUInt32LE(rawXml.length, 24);
    cd.writeUInt16LE(entryName.length, 28);
    cd.writeUInt32LE(0, 42); // local header offset
    entryName.copy(cd, 46);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(cd.length, 12);
    eocd.writeUInt32LE(cdOffset, 16);

    const zipBytes = Buffer.concat([lfh, deflated, cd, eocd]);
    const extracted = await extractTextFromDocxBuffer(zipBytes);
    expect(extracted).toContain("严禁宣传「保本保收益」&「稳赚不赔」");
    expect(extracted).toContain("必须附带「不构成投资建议」");
    expect(extracted).not.toContain("已删除的旧条文");
  });

  it("tolerates minimal hand-edited .plw.yaml files with missing optional rule metadata", () => {
    const minimalYaml = `
format: plw-workflow/v1
name: 手工精简工作流
editable:
  rules:
    - id: r1
      title: 禁止保本
      detect: problem
      patterns:
        - 保本
      excludePatterns:
        - 不承诺保本
`;
    const wf = parseWorkflowFile(minimalYaml);
    expect(wf.name).toBe("手工精简工作流");
    expect(wf.draft.rules[0].sourceDocName).toBe("导入的工作流");
    expect(wf.draft.rules[0].excludePatterns).toEqual(["不承诺保本"]);
    expect(wf.draft.rules[0].severity).toBe("block");
  });

  it("generates safe inline redline rewrites without article numbers and clears hits when committed", async () => {
    const pack = loadPack("finance-compliance", ROOT);
    const before = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
    });
    const guaranteeCard = before.cards.find((c) => c.id === "fin-principal-guarantee")!;
    const rev = suggestInlineRewrite(guaranteeCard);
    expect(rev).toBeTruthy();
    expect(rev?.mode).toBe("replace");
    expect(hasArticleNumber(rev!.replacement)).toBe(false);

    // 将全部可试改项写回正文并重跑引擎，应显著减少阻断项
    const allRevs = before.cards
      .map((c) => suggestInlineRewrite(c))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    const revisedBody = applyRevisionsToBody(before.sample!.body, allRevs);
    const after = await reviewLoadedPack(pack, {
      connector: createConnector({ accessSecret: "" }),
      customSample: { title: "修订后测试", body: revisedBody },
    });
    expect(after.counts.block).toBe(0);
  });
});
