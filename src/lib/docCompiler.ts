import { assertNoArticleNumbers, redactArticleNumbers } from "./article";
import type { TreeSelection } from "./treeBuilder";
import type { ChecklistItem, LoadedPack } from "./types";

export interface PolicyDocumentInput {
  name: string;
  content: string;
}

export type RulePillar = "regulation" | "judicial" | "crossborder" | "custom";

export interface CompiledRuleCard {
  id: string;
  pillar: RulePillar;
  title: string;
  prompt: string;
  detect: "problem" | "require" | "citation";
  severity: "block" | "caution";
  patterns: string[];
  enabled: boolean;
  sourceExcerpt: string;
  sourceDocName: string;
  zhihuQuery: string;
}

export interface CompiledPlaybookDraft {
  companyName: string;
  docNames: string[];
  compiledAt: string;
  summaryLine: string;
  rules: CompiledRuleCard[];
  synthesizedSampleTitle: string;
  synthesizedSampleBody: string;
}

export const PILLAR_LABEL_ZH: Record<RulePillar, string> = {
  regulation: "行政监管",
  judicial: "司法与合同",
  crossborder: "数据与涉外",
  custom: "企业红线",
};

export const DEMO_POLICY_LIVE_ECOMMERCE: {
  companyName: string;
  docs: PolicyDocumentInput[];
} = {
  companyName: "星云严选直播电商（演示）",
  docs: [
    {
      name: "01-直播间违禁词与价格宣传红线.md",
      content: `# 星云严选直播带货合规红线

1. 价格与比较宣传：严禁主播口播或贴片出现「全网最低价」「全平台绝对最低」「亏本清仓最后一天」「限时秒杀永不返场」。
2. 功效与材质越界：普通日用食品与护肤品禁止宣传「医疗级修复」「七天根治」「零刺激纯天然无添加」。
3. 售后服务兜底：不得承诺「假一赔万无条件秒赔」「任何情况全额退运费」。
4. 必备观众提示：涉及跨店满减或赠品活动，直播画面及商品详情页必须标明「赠品数量与退换规则」与「最终到手价以结算页为准」。`,
    },
    {
      name: "02-海外品牌代购与直播审批清单.txt",
      content: `1. 涉外跨境直邮商品：不得隐瞒境外发货地与清关时效，必须告知「跨境商品个人自用申报与清关说明」。
2. 大牌联名或专柜口径：涉及品牌授权声明或达人背书话术，必须经过法务与招商团队人工复核留存授权链路。`,
    },
  ],
};

export const DEMO_POLICY_SAAS_NDA: {
  companyName: string;
  docs: PolicyDocumentInput[];
} = {
  companyName: "云栖智企 SaaS 采购法务组（演示）",
  docs: [
    {
      name: "SaaS标准采购与NDA审阅政策.md",
      content: `# 云栖智企 SaaS 采购与保密协议审阅政策

1. 赔偿责任红线：严禁对外签署「承担一切直接和间接损失」「无赔偿责任上限」「无限连带赔偿责任」条款。
2. 保密期限边界：一般商业保密信息不得约定「永久不可撤销保密且无例外」，须排除已公开信息及依法强制披露情形。
3. 客户数据隔离：禁止供应商将我方或终端客户业务数据「用于供应商通用大模型训练」或向境外关联方传输；如涉海外云节点，必须写明「跨境数据合规评估与出境告知」。
4. 必备平衡条款：任何正式采购协议与 NDA 必须包含「违约责任上限」与「争议管辖明确约定」。
5. 特殊条款升级：涉及知识产权全部买断或源代码托管，必须提交法务负责人人工复核签批。`,
    },
  ],
};

function inferPillar(line: string): RulePillar {
  if (/跨境|出海|境外|海外|出境|数据|隐私|个人信息|清关|大模型训练/.test(line)) {
    return "crossborder";
  }
  if (/合同|协议|赔偿|损失|违约|保密|NDA|管辖|连带|售后|退货|赔付|买断|背书/.test(line)) {
    return "judicial";
  }
  if (/监管|价格|宣传|疗效|医疗|绝对|低价|金融|保本|资质|赠品|广告/.test(line)) {
    return "regulation";
  }
  return "custom";
}

function extractQuotedTerms(line: string): string[] {
  const terms: string[] = [];
  const regex = /[「“"『]([^」”"』]{2,24})[」”"』]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(line)) !== null) {
    const cleaned = m[1].trim();
    if (cleaned && !terms.includes(cleaned)) {
      terms.push(cleaned);
    }
  }
  return terms;
}

function deriveShortTitle(rawLine: string, index: number, detect: CompiledRuleCard["detect"]): string {
  const prefixMatch = rawLine.match(/^(?:\d+[.、)）]\s*)?([^：:]{2,14})[：:]/);
  if (prefixMatch?.[1]) {
    const candidate = prefixMatch[1].trim();
    if (candidate.length >= 2 && candidate.length <= 14) {
      return detect === "require"
        ? `${candidate}必备核验`
        : detect === "citation"
          ? `${candidate}人工审批`
          : `${candidate}红线排查`;
    }
  }
  if (detect === "citation") return `制度复核节点 ${index + 1}`;
  if (detect === "require") return `必备声明校验 ${index + 1}`;
  return `禁用表达排查 ${index + 1}`;
}

function cleanLineForParsing(raw: string): string {
  return redactArticleNumbers(
    raw
      .replace(/^[-*•]\s*/, "")
      .replace(/^\d+[.、)）]\s*/, "")
      .trim(),
  ).text;
}

function splitIntoRuleCandidates(doc: PolicyDocumentInput): Array<{ line: string; docName: string }> {
  const lines = doc.content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 6 && !l.startsWith("#"));

  const out: Array<{ line: string; docName: string }> = [];
  for (const l of lines) {
    // Split multi-clause sentences cleanly if they contain Chinese semicolons with distinct rules
    const parts = l.split(/[；;]+/).map((p) => p.trim()).filter((p) => p.length >= 6);
    for (const part of parts) {
      out.push({ line: part, docName: doc.name });
    }
  }
  return out;
}

export function compilePolicyDocuments(
  docs: PolicyDocumentInput[],
  companyNameHint = "",
): CompiledPlaybookDraft {
  const validDocs = docs.filter((d) => d.content.trim().length > 0);
  if (validDocs.length === 0) {
    throw new Error("请至少上传或粘贴一份企业制度、合同或红线清单文本");
  }

  let detectedCompany = companyNameHint.trim();
  if (!detectedCompany) {
    for (const d of validDocs) {
      const heading = d.content.match(/^#\s*(.+)$/m)?.[1]?.trim();
      if (heading) {
        detectedCompany = heading.replace(/[合规红线政策指引审阅清单]+$/, "").trim() || heading;
        break;
      }
    }
  }
  const companyName = detectedCompany || "导入企业定制";

  const rules: CompiledRuleCard[] = [];
  const seenKeys = new Set<string>();

  for (const doc of validDocs) {
    const candidates = splitIntoRuleCandidates(doc);
    for (const { line, docName } of candidates) {
      const cleaned = cleanLineForParsing(line);
      const quoted = extractQuotedTerms(cleaned);

      const isGate = /人工复核|人工确认|法务.*确认|负责人.*签|提交法务|审批|备案|核验/.test(cleaned);
      const isForbid = /严禁|禁止|不得|切勿|禁用|违禁|红线|绝不/.test(cleaned);
      const isRequire = /必须|应当|须附|须包含|须写明|须排除|标明|告知|包含/.test(cleaned);

      if (!isGate && !isForbid && !isRequire && quoted.length === 0) {
        continue;
      }

      // Split mixed forbid+require sentences cleanly so mandatory disclosures aren't misread as forbidden phrases
      const forbidSegment = cleaned.split(/[，,](?:必须|应当|须附|须包含|须写明|标明|告知)/)[0] ?? cleaned;
      const forbidQuoted = extractQuotedTerms(forbidSegment);
      const forbidPatterns = [...forbidQuoted];
      if (forbidPatterns.length === 0 && isForbid) {
        const afterForbid = forbidSegment
          .match(/(?:严禁|禁止|不得|切勿|禁用)(?:出现|使用|宣传|承诺)?([^，。,；;]{2,16})/)?.[1]
          ?.trim();
        if (afterForbid) {
          forbidPatterns.push(afterForbid.replace(/[「」“”"]/g, ""));
        }
      }

      const reqMatch = cleaned.match(/(?:必须|应当|须附|须包含|须写明|须排除|标明|告知|包含)[\s\S]*$/);
      const reqSegment = reqMatch?.[0] ?? cleaned;
      const reqQuoted = extractQuotedTerms(reqSegment);
      const requirePatterns = [...reqQuoted];
      if (requirePatterns.length === 0 && isRequire) {
        const afterReq = reqSegment
          .match(/(?:必须|应当|须附|须包含|须写明|标明|告知|包含)(?:写明|提示)?([^，。,；;]{2,16})/)?.[1]
          ?.trim();
        if (afterReq) {
          requirePatterns.push(afterReq.replace(/[「」“”"]/g, ""));
        }
      }

      if (isForbid && forbidPatterns.length > 0) {
        const dedupeKey = `forbid:${forbidPatterns.join("|")}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          const idx = rules.length;
          rules.push({
            id: `compiled-forbid-${idx + 1}`,
            pillar: inferPillar(cleaned),
            title: deriveShortTitle(line, idx, "problem"),
            prompt: `依据《${docName}》排查是否出现禁限表达：${forbidPatterns.slice(0, 4).join("、")}。`,
            detect: "problem",
            severity: /严禁|禁止|红线|违禁|无限|保本|医疗级/.test(cleaned) ? "block" : "caution",
            patterns: forbidPatterns,
            enabled: true,
            sourceExcerpt: cleaned.slice(0, 88),
            sourceDocName: docName,
            zhihuQuery: `${forbidPatterns[0]} 合规 风险`,
          });
        }
      }

      if (isRequire && requirePatterns.length > 0) {
        const dedupeKey = `require:${requirePatterns.join("|")}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          const idx = rules.length;
          rules.push({
            id: `compiled-req-${idx + 1}`,
            pillar: inferPillar(cleaned),
            title: deriveShortTitle(line, idx, "require"),
            prompt: `依据《${docName}》核验材料是否写明必备提示：${requirePatterns.join("、")}。`,
            detect: "require",
            severity: "caution",
            patterns: requirePatterns,
            enabled: true,
            sourceExcerpt: cleaned.slice(0, 88),
            sourceDocName: docName,
            zhihuQuery: `${requirePatterns[0]} 信息披露 条款`,
          });
        }
      }

      if (isGate) {
        const dedupeKey = `gate:${cleaned.slice(0, 20)}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          const idx = rules.length;
          rules.push({
            id: `compiled-gate-${idx + 1}`,
            pillar: inferPillar(cleaned),
            title: deriveShortTitle(line, idx, "citation"),
            prompt: `依据《${docName}》保留人工签批与复核闸门，系统不自动替代审批。`,
            detect: "citation",
            severity: "caution",
            patterns: [],
            enabled: true,
            sourceExcerpt: cleaned.slice(0, 88),
            sourceDocName: docName,
            zhihuQuery: `${companyName} 法务审核 留痕`,
          });
        }
      }
    }
  }

  // Fallback safeguard if uploaded prose had no modal patterns
  if (rules.length === 0) {
    const snippet = cleanLineForParsing(validDocs[0].content).slice(0, 48);
    rules.push({
      id: "compiled-forbid-fallback",
      pillar: "custom",
      title: "企业导入文档重点词排查",
      prompt: `对照《${validDocs[0].name}》核查待审材料中的夸大或越界承诺。`,
      detect: "problem",
      severity: "caution",
      patterns: ["无条件保证", "绝对安全"],
      enabled: true,
      sourceExcerpt: snippet,
      sourceDocName: validDocs[0].name,
      zhihuQuery: "企业合规 宣传承诺 审查",
    });
    rules.push({
      id: "compiled-gate-fallback",
      pillar: "judicial",
      title: "法务人工复核闸门",
      prompt: "导入文档需人工确认具体适用条件，本台保留未核验提醒。",
      detect: "citation",
      severity: "caution",
      patterns: [],
      enabled: true,
      sourceExcerpt: snippet,
      sourceDocName: validDocs[0].name,
      zhihuQuery: "企业法务 人工复核 清单",
    });
  }

  const trimmedRules = rules.slice(0, 12);
  const sample = synthesizeCompiledSample(companyName, trimmedRules);

  return {
    companyName,
    docNames: validDocs.map((d) => d.name),
    compiledAt: new Date().toISOString(),
    summaryLine: `已从 ${validDocs.length} 份企业资料逆向抽取 ${trimmedRules.length} 条可执行规则卡`,
    rules: trimmedRules,
    synthesizedSampleTitle: sample.title,
    synthesizedSampleBody: sample.body,
  };
}

function synthesizeCompiledSample(companyName: string, rules: CompiledRuleCard[]) {
  const active = rules.filter((r) => r.enabled);
  const forbidHits = active
    .filter((r) => r.detect === "problem" && r.patterns.length > 0)
    .slice(0, 4)
    .map((r) => `「${r.patterns[0]}」`);

  const title = `${companyName} · 编译后模拟待审样本`;
  const lines = [
    `# ${title}`,
    "",
    "说明：以下为系统根据刚逆向编译出的企业规则卡片自动合成的虚构测试材料，用于立即验证工作台热加载效果。",
    "",
    forbidHits.length > 0
      ? `业务部门提交的待审草稿中暂含 ${forbidHits.join("、")} 等高频争议表述，尚未完成合规删改。`
      : `${companyName} 待审稿拟按常规对外宣传口径发布。`,
    "稿件末尾暂未补全制度要求的标准限定声明，如材料内含自填编号（如第 9 条口径），将由系统拦截并交由法务人工复核。",
  ];

  return {
    title,
    body: lines.join("\n"),
  };
}

export function draftToTreeSelection(draft: CompiledPlaybookDraft): TreeSelection {
  const active = draft.rules.filter((r) => r.enabled);
  const hasJudicial = active.some((r) => r.pillar === "judicial");
  const hasOverseas = active.some((r) => r.pillar === "crossborder");
  const titleContext = `${draft.companyName} ${draft.docNames.join(" ")}`;

  return {
    companyName: draft.companyName,
    regBranch: active.some((r) => /保本|金融|资管|私募/.test(r.sourceExcerpt))
      ? "finance"
      : active.some((r) => /模型|算法|AI|SaaS/.test(r.sourceExcerpt))
        ? "ai-tech"
        : /医药|医疗器械|药品|医院|处方/.test(titleContext)
          ? "medicine"
          : "general",
    judicialBranches: hasJudicial ? ["external-comm", "contract-risk"] : ["external-comm"],
    crossBorder: hasOverseas ? "overseas" : "domestic",
    customForbidden: active
      .filter((r) => r.detect === "problem")
      .flatMap((r) => r.patterns.slice(0, 1))
      .slice(0, 4),
    customRequired: active
      .filter((r) => r.detect === "require")
      .flatMap((r) => r.patterns.slice(0, 1))
      .slice(0, 2),
  };
}

export function buildPackFromCompiledDraft(draft: CompiledPlaybookDraft): LoadedPack {
  const activeRules = draft.rules.filter((r) => r.enabled);
  if (activeRules.length === 0) {
    throw new Error("请至少保留一条启用的规则卡片");
  }

  const items: ChecklistItem[] = activeRules.map((rule) => {
    assertNoArticleNumbers(rule.prompt, `${rule.id}:prompt`);
    return {
      id: rule.id,
      title: rule.title,
      prompt: rule.prompt,
      detect: rule.detect,
      severity: rule.severity,
      focus: rule.pillar === "crossborder" ? "personal-info" : "absolute-claims",
      patterns: rule.patterns,
      sources: [
        {
          sourceClass: "official_law",
          instrument: "企业导入制度 + 国家法律法规数据库",
          title: `来源制度《${rule.sourceDocName}》 · 国家法律法规数据库入口`,
          url: "https://flk.npc.gov.cn/",
          note: `依据导入片段：${rule.sourceExcerpt}。现行生效文本请通过官方法规库人工核对，本台不填写条号。`,
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎实务讨论（社区依据，不是法条）",
          url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(rule.zhihuQuery)}`,
          query: rule.zhihuQuery,
          note: "社区实务讨论帮助补充合规语境对照。",
        },
      ],
    };
  });

  const sample = synthesizeCompiledSample(draft.companyName, activeRules);
  const title = `${draft.companyName} · 定制工作流`;
  const id = "custom-company-tree";

  return {
    id,
    directory: `dynamic://${id}`,
    engine: "full",
    manifest: {
      id,
      title,
      description: draft.summaryLine,
      publisher: { name: draft.companyName, url: null },
      license: "MIT",
      version: "0.9.0",
      practice: `文档逆向编译（${draft.docNames.length} 份）`,
      jurisdiction: "CN",
      source: null,
      workflows: ["compiled-company-review"],
      required_connectors: ["zhihu-search", "zhihu-zhida"],
    },
    skill: {
      name: "compiled-company-review",
      description: title,
      license: "MIT",
      metadata: {
        version: "0.9.0",
        author: draft.companyName,
        language: "Chinese",
        "mike-display-name": title,
        "mike-type": "assistant",
        "mike-availability": "add-on",
        practice: title,
        jurisdictions: "People's Republic of China",
        "workbench-engine": "full",
      },
    },
    checklist: { items },
    summary: {
      id,
      title,
      description: draft.summaryLine,
      practice: `${PILLAR_LABEL_ZH.regulation}与${PILLAR_LABEL_ZH.judicial}`,
      jurisdiction: "CN",
      engine: "full",
      version: "0.9.0",
      sampleTitle: sample.title,
    },
    sample: {
      title: sample.title,
      body: sample.body,
    },
  };
}
