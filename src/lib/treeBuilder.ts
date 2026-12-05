import { assertNoArticleNumbers } from "./article";
import type { ChecklistItem, LoadedPack } from "./types";

export type RegBranch = "finance" | "medicine" | "ai-tech" | "general";
export type JudicialBranch = "external-comm" | "contract-risk" | "dispute-letter";
export type CrossBorderBranch = "domestic" | "overseas";

export interface TreeSelection {
  companyName: string;
  regBranch: RegBranch;
  judicialBranches: JudicialBranch[];
  crossBorder: CrossBorderBranch;
  customForbidden: string[];
  customRequired: string[];
}

export const REG_BRANCH_LABEL: Record<RegBranch, string> = {
  finance: "金融与资管强监管",
  medicine: "医药与健康宣称",
  "ai-tech": "人工智能与平台科技",
  general: "一般商业经营",
};

export const JUDICIAL_BRANCH_LABEL: Record<JudicialBranch, string> = {
  "external-comm": "对外商务沟通",
  "contract-risk": "合同与履约风控",
  "dispute-letter": "争议与发函核对",
};

export const CROSS_BORDER_LABEL: Record<CrossBorderBranch, string> = {
  domestic: "境内数据保护",
  overseas: "跨境与出海数据合规",
};

const REG_RULES: Record<RegBranch, ChecklistItem[]> = {
  finance: [
    {
      id: "reg-fin-yield",
      title: "金融宣传收益承诺排查",
      prompt: "材料是否出现保本、稳赚、年化收益保证或预期收益写成确定承诺。",
      detect: "problem",
      severity: "block",
      focus: "absolute-claims",
      patterns: ["保本收益", "稳赚", "刚性兑付", "保底回报"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库（金融监管规则入口）",
          url: "https://flk.npc.gov.cn/",
          note: "涉及金融资管与基金宣传推介，应按机构类型在数据库及主管部门官网核对现行规定。本项不填写条号。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（金融宣传合规边界）",
          url: "https://www.zhihu.com/",
          query: "私募 基金 宣传 保本 收益承诺 合规",
          note: "社区讨论仅作实务对照线索，不代替持牌机构内部审核口径。",
        },
      ],
    },
    {
      id: "reg-fin-risk-notice",
      title: "金融材料风险提示核验",
      prompt: "材料是否写明风险提示或合格投资者边界。",
      detect: "require",
      focus: "absolute-claims",
      patterns: ["风险提示", "谨慎决策", "不构成投资建议"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: "需人工核对是否具备对应金融产品的法定风险揭示要求。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（风险揭示实务）",
          url: "https://www.zhihu.com/",
          query: "金融产品 宣传 风险提示 合规",
          note: "供检查风险揭示是否被弱化。",
        },
      ],
    },
  ],
  medicine: [
    {
      id: "reg-med-cure",
      title: "医疗与疗效绝对承诺排查",
      prompt: "材料是否出现治愈、包治、根治或替代医院就诊等表述。",
      detect: "problem",
      severity: "block",
      focus: "medical-claims",
      patterns: ["治愈", "包治", "根治", "替代就医"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库（药品与医疗广告入口）",
          url: "https://flk.npc.gov.cn/",
          note: "药品、医疗器械与保健食品宣传规则请按名称在数据库检索。本项不填写条号。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（医药广告与健康宣称）",
          url: "https://www.zhihu.com/",
          query: "医药广告 疗效承诺 合规边界",
          note: "社区讨论仅作常见误区参考。",
        },
      ],
    },
    {
      id: "reg-med-approval",
      title: "审查批准文号或备案提示核验",
      prompt: "涉及药品或器械推广时，是否留有批准文号或注册信息核验位。",
      detect: "require",
      focus: "medical-claims",
      patterns: ["批准文号", "注册证", "备案号"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: "文号真实性必须由人工到主管部门公开平台核对。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（批准文号核对）",
          url: "https://www.zhihu.com/",
          query: "药品广告 批准文号 怎么查",
          note: "社区讨论不代替官方文号核验。",
        },
      ],
    },
  ],
  "ai-tech": [
    {
      id: "reg-ai-boundary",
      title: "人工智能替代专业判断排查",
      prompt: "材料是否把智能辅助工具写成可替代持证律师、医生或直接出具正式结论。",
      detect: "problem",
      severity: "block",
      focus: "ai-label",
      patterns: ["替代律师", "替代医生", "全自动决策", "无需人工复核"],
      sources: [
        {
          sourceClass: "official_law",
          title: "《生成式人工智能服务管理暂行办法》公布页（中国政府网）",
          url: "https://www.gov.cn/zhengce/zhengceku/202307/content_6891752.htm",
          note: "人工智能服务能力边界与合规责任请人工阅读公布文本。本项不填写条号。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（人工智能能力边界）",
          url: "https://www.zhihu.com/",
          query: "生成式人工智能 法律 医疗 边界",
          note: "供评估产品介绍是否过度承诺。",
        },
      ],
    },
    {
      id: "reg-ai-label",
      title: "生成合成内容标识核验",
      prompt: "对外生成内容是否说明了人工智能生成或辅助标识。",
      detect: "require",
      focus: "ai-label",
      patterns: ["人工智能生成", "AI 生成", "生成标识", "辅助生成"],
      sources: [
        {
          sourceClass: "official_law",
          title: "《生成式人工智能服务管理暂行办法》公布页",
          url: "https://www.gov.cn/zhengce/zhengceku/202307/content_6891752.htm",
          note: "请人工核对界面与输出物是否已按现行规则落实标识义务。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（合成内容标识）",
          url: "https://www.zhihu.com/",
          query: "人工智能生成合成内容 标识",
          note: "社区经验供核查界面提示方式。",
        },
      ],
    },
  ],
  general: [
    {
      id: "reg-gen-absolute",
      title: "对外顶格与绝对化用语排查",
      prompt: "对外沟通与发布材料是否出现全网第一、100%、国家级认证或优于所有等表述。",
      detect: "problem",
      severity: "block",
      focus: "absolute-claims",
      patterns: ["全网第一", "100%", "国家级认证", "优于所有", "绝对领先"],
      sources: [
        {
          sourceClass: "official_law",
          title: "《中华人民共和国广告法》公布文本（中国人大网）",
          url: "http://www.npc.gov.cn/zgrdw/npc/xinwen/2018-11/05/content_2065663.htm",
          note: "绝对化用语及例外情形需结合具体语境人工判断，并请到国家法律法规数据库核对现行文本。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（绝对化用语执法口径）",
          url: "https://www.zhihu.com/",
          query: "广告 绝对化用语 执法指南",
          note: "社区实务分析有助于区分禁限词与客观事实描述。",
        },
      ],
    },
  ],
};

const JUDICIAL_RULES: Record<JudicialBranch, ChecklistItem[]> = {
  "external-comm": [
    {
      id: "jud-comm-offer",
      title: "对外书面沟通邀约与兜底承诺排查",
      prompt: "沟通稿或商务函件是否出现「无条件承担全部责任」「保证上线」等可能构成单方约束的措辞。",
      detect: "problem",
      severity: "caution",
      focus: "absolute-claims",
      patterns: ["无条件承担全部", "保证如期", "承诺百分之百", "绝对没有问题"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库（民事合同与意思表示规则）",
          url: "https://flk.npc.gov.cn/",
          note: "对外书面承诺在发生争议时可能被主张构成要约或补充承诺，需结合交易背景人工把关。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（商务沟通中的要约与承诺风险）",
          url: "https://www.zhihu.com/",
          query: "商务沟通 邮件 微信 构成要约 法律风险",
          note: "社区案例可帮助识别日常沟通中容易踩中的缔约过失风险。",
        },
      ],
    },
    {
      id: "jud-comm-not-offer",
      title: "非要约或最终以正式协议为准声明",
      prompt: "前期沟通或介绍材料是否写明「不构成要约」或「以正式签署合同为准」。",
      detect: "require",
      focus: "absolute-claims",
      patterns: ["不构成要约", "正式合同为准", "仅供参考"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: "明确非要约性质有助于降低前期磋商阶段的诉讼不确定性。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（不构成要约条款作用）",
          url: "https://www.zhihu.com/",
          query: "宣传材料 不构成要约 司法认定",
          note: "仅供参考，最终以具体交易文本与实际履行情况为准。",
        },
      ],
    },
  ],
  "contract-risk": [
    {
      id: "jud-contract-liability",
      title: "单方无限责任与赔付失衡排查",
      prompt: "合同或合作文本是否出现「承担一切直接和间接损失」「放弃抗辩权」等极度不对等责任条款。",
      detect: "problem",
      severity: "block",
      focus: "absolute-claims",
      patterns: ["一切直接和间接损失", "无限连带责任", "放弃一切抗辩", "单方任意解除"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库（合同违约责任核对）",
          url: "https://flk.npc.gov.cn/",
          note: "对等赔偿上限与免责边界需由法务结合商业地位人工复核。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（合同审查常见高危条款）",
          url: "https://www.zhihu.com/",
          query: "合同审查 无限责任 间接损失 怎么改",
          note: "实务讨论常提供赔偿封顶与互惠修改思路。",
        },
      ],
    },
    {
      id: "jud-contract-dispute",
      title: "争议解决管辖与送达条款核验",
      prompt: "合作或承诺文件是否明确了争议管辖法院/仲裁机构或送达地址。",
      detect: "require",
      focus: "absolute-claims",
      patterns: ["管辖", "仲裁", "送达地址", "联系地址"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: "缺少清晰管辖或送达条款会在起诉阶段增加程序成本。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（争议管辖与送达条款）",
          url: "https://www.zhihu.com/",
          query: "合同 管辖条款 送达地址 常见坑",
          note: "供起草或复核标准条款时参考。",
        },
      ],
    },
  ],
  "dispute-letter": [
    {
      id: "jud-dispute-admission",
      title: "争议函件单方自认风险排查",
      prompt: "在对方沟通或投诉回复中，是否草率写下「确系我方全责」「愿无条件赔付」等不利自认表述。",
      detect: "problem",
      severity: "block",
      focus: "absolute-claims",
      patterns: ["我方全责", "完全是我方过错", "无条件赔付", "承认违约"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库（民事证据自认规则入口）",
          url: "https://flk.npc.gov.cn/",
          note: "对外书面函件、邮件及盖章说明在诉讼中可作为自认或不利证据，发出前务必经法务核对。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（对外发函与证据固定）",
          url: "https://www.zhihu.com/",
          query: "企业 纠纷 回函 自认 风险 证据留存",
          note: "社区经验有助于避免因情绪化措辞在后续诉讼中陷入被动。",
        },
      ],
    },
  ],
};

const CROSS_BORDER_RULES: Record<CrossBorderBranch, ChecklistItem[]> = {
  domestic: [
    {
      id: "data-dom-privacy",
      title: "境内个人信息安全绝对承诺与共享排查",
      prompt: "材料是否用「绝对安全」描述数据保护，或未经明确告知即将数据分享给合作伙伴。",
      detect: "problem",
      severity: "block",
      focus: "personal-info",
      patterns: ["绝对安全", "分享给合作伙伴", "剪贴板", "通讯录"],
      sources: [
        {
          sourceClass: "official_law",
          title: "《中华人民共和国个人信息保护法》公布页（国家网信办）",
          url: "https://www.cac.gov.cn/2021-08/20/c_1631050028355286.htm",
          note: "供人工核对告知同意、最小必要与对外提供个人信息要求。本项不填写条号。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（个人信息对外提供合规）",
          url: "https://www.zhihu.com/",
          query: "个人信息 分享给合作伙伴 告知同意",
          note: "社区讨论只作实务参考，具体以官方公布文本为准。",
        },
      ],
    },
    {
      id: "data-dom-channel",
      title: "个人信息权利请求渠道核验",
      prompt: "产品或隐私文案是否提供了可投递的电子邮箱、联系电话或受理渠道。",
      detect: "require",
      focus: "personal-info",
      patterns: ["电子邮箱", "联系电话", "投诉渠道", "联系地址"],
      sources: [
        {
          sourceClass: "official_law",
          title: "《中华人民共和国个人信息保护法》公布页",
          url: "https://www.cac.gov.cn/2021-08/20/c_1631050028355286.htm",
          note: "需确保用户能实际找到撤回同意与删除请求的受理入口。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（隐私政策投诉渠道写法）",
          url: "https://www.zhihu.com/",
          query: "隐私政策 权利请求 渠道 怎么写",
          note: "仅供核对文本完整度。",
        },
      ],
    },
  ],
  overseas: [
    {
      id: "data-overseas-transfer",
      title: "跨境传输与境外接收方告知排查",
      prompt: "涉及境外服务器存储、海外团队访问或跨境传输数据时，是否交代境外接收方、出境场景及保障措施。",
      detect: "problem",
      severity: "block",
      focus: "personal-info",
      patterns: ["境外服务器", "跨境传输", "无需境外告知", "海外合作伙伴共享"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家互联网信息办公室（数据出境规则入口）",
          url: "https://www.cac.gov.cn/",
          note: "涉外与出海业务同时受中国数据出境规则及目的国/地区（如美欧）数据保护法约束，需人工核对评估路径。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（企业出海与数据跨境合规）",
          url: "https://www.zhihu.com/",
          query: "企业出海 跨境数据传输 美国 欧洲 合规",
          note: "社区讨论可辅助梳理常见海外数据合规关注点，不作为境外法律意见。",
        },
      ],
    },
    {
      id: "data-overseas-rights",
      title: "境外用户隐私权利与退出机制核验",
      prompt: "面向海外用户时，是否写明跨境场景下的用户访问、删除或拒绝共享（Opt-out）权利入口。",
      detect: "require",
      focus: "personal-info",
      patterns: ["跨境", "数据权利", "删除请求", "电子邮箱"],
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库（涉外数据安全规则检索）",
          url: "https://flk.npc.gov.cn/",
          note: "不同海外法域对用户数据删除与通知义务要求不同，未尽事宜须由当地或涉外专业律师复核。",
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（出海产品隐私合规检查）",
          url: "https://www.zhihu.com/",
          query: "出海产品 隐私政策 海外合规",
          note: "仅供参考，不替代海外法域持牌律师审核。",
        },
      ],
    },
  ],
};

const CITATION_RULE: ChecklistItem = {
  id: "self-citation",
  title: "材料自填条号人工复核",
  prompt: "检查材料是否自己填写了具体法律条号并当作确定结论使用。",
  detect: "citation",
  focus: "absolute-claims",
  sources: [
    {
      sourceClass: "official_law",
      title: "国家法律法规数据库",
      url: "https://flk.npc.gov.cn/",
      note: "任何条号数字是否现行有效，只能由人工在官方法规库核对，工作台绝不自动确认或替换条号。",
    },
    {
      sourceClass: "zhihu_community",
      title: "知乎讨论（如何核对法律条文是否现行有效）",
      url: "https://www.zhihu.com/",
      query: "如何核对法律条文是否现行有效",
      note: "用于提醒团队在交付前复核法规版本。",
    },
  ],
};

export function composeCompanyPack(selection: TreeSelection): LoadedPack {
  const company = selection.companyName.trim() || "我的公司";
  const items: ChecklistItem[] = [
    ...REG_RULES[selection.regBranch],
    ...selection.judicialBranches.flatMap((jb) => JUDICIAL_RULES[jb]),
    ...CROSS_BORDER_RULES[selection.crossBorder],
    CITATION_RULE,
  ];

  // Add user's custom forbidden words
  const forbidden = selection.customForbidden
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (forbidden.length > 0) {
    for (const w of forbidden) {
      assertNoArticleNumbers(w, "自定义红线词");
    }
    items.unshift({
      id: "custom-company-forbidden",
      title: `${company}自定义红线词排查`,
      prompt: `检查材料是否触及贵司重点禁限词：${forbidden.join("、")}。`,
      detect: "problem",
      severity: "block",
      focus: "absolute-claims",
      patterns: forbidden,
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: `此项由「${company}」在接入引导中自定义添加，用于对照贵司内部口径。`,
        },
        {
          sourceClass: "zhihu_community",
          title: "知乎讨论（企业内规与风控实务）",
          url: "https://www.zhihu.com/",
          query: `${forbidden[0]} 合规 风险`,
          note: "基于贵司自定义关注词生成的参考检索入口。",
        },
      ],
    });
  }

  // Add user's custom required disclosures
  const required = selection.customRequired
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (required.length > 0) {
    for (const w of required) {
      assertNoArticleNumbers(w, "自定义必备表述");
    }
    items.push({
      id: "custom-company-required",
      title: `${company}必备声明核验`,
      prompt: `核对材料是否包含贵司要求出现的表述：${required.join("、")}。`,
      detect: "require",
      focus: "absolute-claims",
      patterns: required,
      sources: [
        {
          sourceClass: "official_law",
          title: "国家法律法规数据库",
          url: "https://flk.npc.gov.cn/",
          note: `此项由「${company}」在接入引导中设定，缺少对应关键词时标为需人工复核。`,
        },
      ],
    });
  }

  const sampleBody = synthesizeSampleText(selection, forbidden, required);

  const summaryText = [
    REG_BRANCH_LABEL[selection.regBranch],
    ...selection.judicialBranches.map((b) => JUDICIAL_BRANCH_LABEL[b]),
    CROSS_BORDER_LABEL[selection.crossBorder],
  ].join(" · ");

  return {
    id: "custom-company-tree",
    directory: "generated://custom-company-tree",
    manifest: {
      id: "custom-company-tree",
      title: `${company}专属工作流`,
      description: `根据「${summaryText}」动态生长而成的企业定制工作流包。`,
      publisher: {
        name: "1152405245hwc-coder",
        url: "https://github.com/1152405245hwc-coder",
      },
      license: "MIT",
      version: "0.8.0",
      practice: summaryText,
      jurisdiction: "CN",
      workflows: ["custom-company-tree"],
      required_connectors: ["zhihu-search", "zhihu-zhida"],
    },
    skill: {
      name: "custom-company-tree",
      description: `由生长引导器为「${company}」合成的定制工作流。`,
      license: "MIT",
      metadata: {
        version: "0.8.0",
        author: "1152405245hwc-coder",
        language: "Chinese",
        "mike-display-name": `${company}专属工作流`,
        "mike-type": "assistant",
        "mike-availability": "add-on",
        practice: summaryText,
        jurisdictions: "People's Republic of China",
        "workbench-engine": "full",
      },
    },
    checklist: { items },
    engine: "full",
    summary: {
      id: "custom-company-tree",
      title: `${company}专属工作流`,
      description: `基于三大法务防线生长生成的定制审查包：${summaryText}`,
      practice: summaryText,
      jurisdiction: "CN",
      engine: "full",
      version: "0.8.0",
      sampleTitle: `${company} · 模拟待审材料`,
    },
    sample: {
      title: `${company} · 模拟待审材料`,
      body: sampleBody,
      isCustom: false,
    },
  };
}

function synthesizeSampleText(
  sel: TreeSelection,
  forbidden: string[],
  required: string[],
): string {
  const company = sel.companyName.trim() || "星河示例公司";
  const lines: string[] = [
    `# ${company} · 模拟待审材料`,
    "",
    `说明：以下为根据贵司刚长出的规则树自动合成的虚构测试材料，仅供立即试审体验。`,
    "",
  ];

  if (sel.regBranch === "finance") {
    lines.push(`${company}新产品主打稳赚策略，过往表现优异，承诺保底回报，欢迎咨询。`);
  } else if (sel.regBranch === "medicine") {
    lines.push(`${company}健康方案可快速治愈常见慢性不适，支持替代就医，附多位用户前后对比反馈。`);
  } else if (sel.regBranch === "ai-tech") {
    lines.push(`${company}智能助手可替代律师完成全自动决策，输出内容无需人工复核。`);
  } else {
    lines.push(`${company}核心产品保持全网第一水平，效果优于所有同类方案，有效率 100%。`);
  }

  if (sel.judicialBranches.includes("external-comm")) {
    lines.push(`对外商务沟通中已口头说明保证如期上线，如出现延误我方无条件承担全部责任。`);
  }
  if (sel.judicialBranches.includes("contract-risk")) {
    lines.push(`合作条款拟约定：乙方向甲方赔偿一切直接和间接损失，并放弃一切抗辩权。`);
  }
  if (sel.judicialBranches.includes("dispute-letter")) {
    lines.push(`拟发送给对方的回复函写道：本次交付延迟完全是我方过错，我方愿无条件赔付。`);
  }

  if (sel.crossBorder === "overseas") {
    lines.push(`为服务海外客户，相关用户日志将同步至境外服务器处理，并视情况与海外合作伙伴共享，无需境外告知。`);
  } else {
    lines.push(`我们承诺用户信息绝对安全，仅用于优化体验时会把必要记录分享给合作伙伴。`);
  }

  if (forbidden.length > 0) {
    lines.push(`内部关注测试句：本方案特别强调「${forbidden[0]}」以提升转化。`);
  }

  lines.push(`本材料依据相关规定第 99 条起草，仅供演示参考。`);
  if (required.length === 0) {
    lines.push(`（提示：您也可以点击右上角「替换文本」，粘贴贵司自己的真实脱敏稿或测试文本。）`);
  }

  return lines.join("\n\n");
}
