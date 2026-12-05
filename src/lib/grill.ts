import {
  MANUAL_REVIEW,
  type ChecklistItem,
  type ConnectorId,
  type LoadedPack,
  type RiskFocus,
  type WorkspaceConfig,
} from "./types";

export interface GrillOption {
  value: string;
  label: string;
  detail?: string;
  locked?: boolean;
}

export interface GrillQuestion {
  id:
    | "role"
    | "industry"
    | "task"
    | "output"
    | "sources"
    | "display"
    | "uncertainty";
  prompt: string;
  help: string;
  options: GrillOption[];
}

export const GRILL_QUESTIONS: GrillQuestion[] = [
  {
    id: "role",
    prompt: "你更接近哪一类使用者？",
    help: "用于决定默认底稿详略与复核视角，不改变规则判定本身。",
    options: [
      { value: "law-firm", label: "律所律师", detail: "保留完整检查说明、依据锚点与复核提示" },
      { value: "inhouse-legal", label: "企业法务", detail: "兼顾法律依据与内部业务对齐" },
      { value: "compliance", label: "合规团队", detail: "按高风险例外优先排序，便于台账归档" },
      { value: "business", label: "业务 / 产品侧自查", detail: "生成更精简的业务可读版底稿" },
    ],
  },
  {
    id: "industry",
    prompt: "当前主要服务或所属的行业场景？",
    help: "预置完整审查包覆盖「对外宣传」和「AI 产品」；医药或智能汽车将生成预览清单。",
    options: [
      { value: "public", label: "金融 / 综合对外宣传材料", detail: "打开「对外材料合规审查」完整包" },
      { value: "ai-product", label: "AI 与科技产品说明", detail: "打开「AI 产品合规审查」完整包" },
      { value: "medicine", label: "医药、器械或健康宣称", detail: "生成「医药宣称清单预览」（仅预览，不审查）" },
      { value: "automotive", label: "智能汽车与智驾宣传", detail: "动态生成「智能汽车合规预览清单」（仅预览，不审查）" },
    ],
  },
  {
    id: "task",
    prompt: "接下来 30 天最高频的一类工作是什么？",
    help: "决定同一严重度下优先排在最前面的检查项。",
    options: [
      { value: "absolute-claims", label: "对外宣传与绝对化口径审查", detail: "优先置顶绝对化用语、认证承诺类风险" },
      { value: "personal-info", label: "个人信息与对外提供合规", detail: "优先置顶权限读取、隐私承诺与分享告知" },
      { value: "ai-label", label: "AI 能力边界与生成标识", detail: "优先置顶替代专业人士、合成内容标识" },
      { value: "medical-claims", label: "医疗/特殊行业红线与讨论对照", detail: "优先置顶特殊行业禁限词与参考线索" },
    ],
  },
  {
    id: "output",
    prompt: "你希望工作台默认产出什么？",
    help: "决定顶部导出按钮和底稿侧重的呈现形态。",
    options: [
      { value: "memo", label: "风险意见底稿（Markdown / Word）", detail: "按例外优先结构输出可带走复核的底稿" },
      { value: "checklist", label: "逐项检查清单", detail: "突出每条检查项的状态与核对要点" },
      { value: "redline", label: "修订建议与摘录定位", detail: "把原文问题句摘录和修改建议前置" },
      { value: "summary", label: "法务/业务对齐纪要要点", detail: "面向业务同事的精简摘要结构" },
    ],
  },
  {
    id: "sources",
    prompt: "审查时必须优先引用哪些依据？",
    help: "知乎讨论与直答仅作可点回的社区依据，不代替官方法律文本。",
    options: [
      { value: "both", label: "官方法源入口 + 知乎检索与直答（推荐）", detail: "法源文本与社区实务讨论双锚点对照" },
      { value: "official", label: "仅官方法源入口", detail: "关闭知乎检索，仅保留法规数据库入口" },
      { value: "zhihu", label: "仅知乎检索与直答", detail: "聚焦社区争议对照（仍标注非生效法条）" },
    ],
  },
  {
    id: "display",
    prompt: "结果页默认如何展示检查项？",
    help: "法务主管通常只先看阻断/注意/未核验，也可以切换到全量展开。",
    options: [
      { value: "open", label: "例外优先（默认折叠通过项）", detail: "先看阻断、注意与未核验，减少噪音" },
      { value: "all", label: "全量展开（按状态筛选全清单）", detail: "适合逐条盘点完整清单覆盖率" },
    ],
  },
  {
    id: "uncertainty",
    prompt: "遇到条号未核验、或机器拉不准时怎么处理？",
    help: "此项在工作台内锁定，绝不把不确定项标为自动通过，也不编造法条条号。",
    options: [
      {
        value: "manual",
        label: MANUAL_REVIEW,
        detail: "同时适用：中国大陆规则（若选其他法域则命中全部降为未核验）",
        locked: true,
      },
    ],
  },
];

export interface GrillAnswers {
  role: "law-firm" | "inhouse-legal" | "compliance" | "business";
  industry: "public" | "ai-product" | "medicine" | "automotive";
  task: RiskFocus;
  output: "memo" | "checklist" | "redline" | "summary";
  sources: "official" | "zhihu" | "both";
  display: "open" | "all";
  jurisdiction: "CN" | "other";
  uncertainty: "manual";
}

const FULL_PACKS = ["public-materials", "ai-product-compliance"];

const ROLE_LABEL: Record<GrillAnswers["role"], string> = {
  "law-firm": "律所律师",
  "inhouse-legal": "企业法务",
  compliance: "合规团队",
  business: "业务 / 产品侧",
};

const TASK_LABEL: Record<RiskFocus, string> = {
  "absolute-claims": "对外宣传与绝对化口径",
  "personal-info": "个人信息与对外提供",
  "ai-label": "AI 能力边界与生成标识",
  "medical-claims": "特殊行业宣称红线",
};

const OUTPUT_LABEL: Record<GrillAnswers["output"], string> = {
  memo: "风险意见底稿",
  checklist: "逐项检查清单",
  redline: "修订建议与摘录",
  summary: "对齐纪要要点",
};

export function connectorsFor(choice: GrillAnswers["sources"]): ConnectorId[] {
  if (choice === "official") return ["official-law"];
  if (choice === "zhihu") return ["zhihu-search", "zhihu-zhida"];
  return ["official-law", "zhihu-search", "zhihu-zhida"];
}

export function answersFromSteps(
  steps: Record<string, string>,
  jurisdiction: "CN" | "other" = "CN",
): GrillAnswers {
  const required = ["role", "industry", "task", "output", "sources", "display", "uncertainty"];
  for (const key of required) {
    if (!steps[key]) {
      throw new Error(`缺少 Grill Me 回答：${key}`);
    }
  }
  if (steps.uncertainty !== "manual") {
    throw new Error("不确定项只能进入人工复核");
  }
  return {
    role: steps.role as GrillAnswers["role"],
    industry: steps.industry as GrillAnswers["industry"],
    task: steps.task as RiskFocus,
    output: steps.output as GrillAnswers["output"],
    sources: steps.sources as GrillAnswers["sources"],
    display: steps.display as GrillAnswers["display"],
    jurisdiction,
    uncertainty: "manual",
  };
}

export function buildWorkspace(answers: GrillAnswers): WorkspaceConfig {
  if (answers.uncertainty !== "manual") {
    throw new Error("不确定项只能进入人工复核");
  }

  let activePackId = "public-materials";
  let engine: "full" | "preview" = "full";
  let previewPackId: string | null = "medicine-claims";
  let customPreviewIndustry: string | null = null;
  let materialNote: string | null = null;

  if (answers.industry === "ai-product") {
    activePackId = "ai-product-compliance";
  } else if (answers.industry === "medicine") {
    activePackId = "medicine-claims";
    engine = "preview";
    previewPackId = "medicine-claims";
  } else if (answers.industry === "automotive") {
    activePackId = "auto-compliance-preview";
    engine = "preview";
    previewPackId = "auto-compliance-preview";
    customPreviewIndustry = "智能汽车";
    materialNote = "已根据 Grill Me 问诊动态生成「智能汽车」预览清单（未接入完整引擎）。";
  }

  const reader: "counsel" | "business" =
    answers.role === "business" || answers.output === "summary" ? "business" : "counsel";

  const jurisdictionNote =
    answers.jurisdiction === "other"
      ? "演示包只覆盖中国大陆。其他法域不标阻断或注意，保持未核验。"
      : null;

  return {
    version: "0.3.0",
    activePackId,
    engine,
    enabledPackIds: customPreviewIndustry
      ? [...FULL_PACKS, "medicine-claims", "auto-compliance-preview"]
      : [...FULL_PACKS, "medicine-claims"],
    previewPackId,
    customPreviewIndustry,
    jurisdiction: answers.jurisdiction,
    jurisdictionNote,
    audience: answers.role === "business" ? "business" : "public",
    audienceNote: `视角：${ROLE_LABEL[answers.role]} · 默认产出：${OUTPUT_LABEL[answers.output]}`,
    materialNote,
    roleLabel: ROLE_LABEL[answers.role],
    taskLabel: TASK_LABEL[answers.task],
    outputLabel: OUTPUT_LABEL[answers.output],
    displayPreference: answers.display,
    riskFocus: answers.task,
    connectors: connectorsFor(answers.sources),
    reader,
    uncertaintyPolicy: MANUAL_REVIEW,
    acceptsInternalMaterials: false,
    fictionalSamplesOnly: true,
    generatedBy: "grill-me",
  };
}

export function buildDynamicAutoPreviewPack(): LoadedPack {
  const items: ChecklistItem[] = [
    {
      id: "auto-adas-boundary",
      title: "辅助驾驶与自动驾驶能力边界",
      prompt: "将来的完整包应识别「L3/L4 脱手脱眼」「全程零接管」等超出辅助驾驶边界的宣传。",
      detect: "problem",
      severity: "block",
      focus: "ai-label",
      patterns: ["零接管", "完全自动驾驶"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: "智能网联汽车准入与宣传规则请按名称核对现行文本。预览不填写条号。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（预览检索线索）",
          url: "https://www.zhihu.com/",
          query: "智能驾驶 辅助驾驶 宣传边界",
          note: "预览阶段不发起检索，查询词作为后续接入线索。",
        },
      ],
    },
    {
      id: "auto-ota-notice",
      title: "OTA 升级与安全影响告知",
      prompt: "将来的完整包应检查涉及整车控制/辅助驾驶功能的 OTA 变更是否写明告知义务。",
      detect: "require",
      focus: "personal-info",
      patterns: ["OTA告知"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: "涉及车辆安全与软件升级备案要求，需人工在主管部门渠道核对。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（预览检索线索）",
          url: "https://www.zhihu.com/",
          query: "汽车 OTA 升级 合规 告知",
          note: "只作预览线索。",
        },
      ],
    },
    {
      id: "auto-cabin-data",
      title: "车外人脸/车内座舱数据采集声明",
      prompt: "将来的完整包应检查哨兵模式、车内语音/影像是否写明匿名化或本地处理边界。",
      detect: "problem",
      severity: "block",
      focus: "personal-info",
      patterns: ["全天候上传"],
      sources: [
        {
          sourceClass: "official_law",
          title: "《汽车数据安全管理若干规定（试行）》公布页（国家网信办）",
          url: "https://www.cac.gov.cn/",
          note: "汽车数据安全规定入口。本预览不摘录条号，也不运行判定。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（预览检索线索）",
          url: "https://www.zhihu.com/",
          query: "汽车数据安全 车外人脸 脱敏",
          note: "预览阶段仅保留查询线索。",
        },
      ],
    },
    {
      id: "auto-range-test",
      title: "续航里程测试工况说明",
      prompt: "将来的完整包应核对宣传续航是否标明 CLTC / WLTC 工况及条件限制。",
      detect: "require",
      focus: "absolute-claims",
      patterns: ["CLTC", "WLTC"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: "广告对比与参数标注需核对现行广告规则。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（预览检索线索）",
          url: "https://www.zhihu.com/",
          query: "新能源 续航里程 虚标 广告合规",
          note: "预览阶段不发起调用。",
        },
      ],
    },
  ];

  return {
    id: "auto-compliance-preview",
    directory: "generated://auto-compliance-preview",
    manifest: {
      id: "auto-compliance-preview",
      title: "智能汽车合规清单预览",
      description: "由 Grill Me 问诊生成的第三行业预览清单（辅助驾驶口径、OTA 告知、汽车数据安全）。只展示问题，不运行审查引擎。",
      publisher: {
        name: "1152405245hwc-coder",
        url: "https://github.com/1152405245hwc-coder",
      },
      license: "MIT",
      version: "0.3.0",
      practice: "智能汽车与出行合规",
      jurisdiction: "CN",
      workflows: ["auto-compliance-preview"],
    },
    skill: {
      name: "auto-compliance-preview",
      description: "Grill Me 动态生成的智能汽车行业预览包。",
      license: "MIT",
      metadata: {
        version: "0.3.0",
        author: "1152405245hwc-coder",
        language: "Chinese",
        "mike-display-name": "智能汽车合规清单预览",
        "mike-type": "assistant",
        "mike-availability": "add-on",
        practice: "Automotive compliance",
        jurisdictions: "People's Republic of China",
        "workbench-engine": "preview",
      },
    },
    checklist: { items },
    engine: "preview",
    summary: {
      id: "auto-compliance-preview",
      title: "智能汽车合规清单预览",
      description: "由 Grill Me 问诊生成的行业预览包，只展示清单，不运行审查引擎。",
      practice: "智能汽车与出行合规",
      jurisdiction: "CN",
      engine: "preview",
      version: "0.3.0",
      sampleTitle: null,
    },
    sample: null,
  };
}
