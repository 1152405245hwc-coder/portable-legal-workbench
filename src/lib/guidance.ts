import { assertNoArticleNumbers } from "./article";
import type { ReviewFinding, WorkCard, WorkStatus } from "./types";

export interface ItemGuidance {
  plainWhy: string;
  suggestion: string;
}

const GUIDANCE_BY_ID: Record<string, ItemGuidance> = {
  "absolute-claims": {
    plainWhy: "对外宣传出现「第一」「100%」「国家级认证」等顶格表述，容易引发虚假宣传投诉或监管抽查。",
    suggestion: "建议替换为可提供公开检验报告或客观对比条件的事实描述，并补明适用前提。",
  },
  endorsement: {
    plainWhy: "以具体自然人名义做「本人推荐」，需要核验真实使用关系与代言合规边界。",
    suggestion: "建议核对是否具备书面授权与真实体验记录；如无授权，可改写为客观功能介绍。",
  },
  "privacy-absolute": {
    plainWhy: "技术上通常难以证明「绝对安全」，对外做绝对化安全承诺会扩大违约与合规责任。",
    suggestion: "建议改为客观说明已采取的加密、权限隔离或应急响应措施，避免笼统承诺绝对安全。",
  },
  "privacy-share": {
    plainWhy: "将用户日程或个人信息分享给合作伙伴时，需要把接收方、目的与用户选择权交代清楚。",
    suggestion: "建议补充单独告知说明与用户授权开关，明确合作伙伴范围及退出选择方式。",
  },
  "self-citation": {
    plainWhy: "材料中自填的具体法条数字容易出现版本过期、张冠李戴或过度承诺「已完全合规」。",
    suggestion: "建议补充适用背景说明，并交由法务人工在国家法律法规数据库核对现行有效文本。",
  },
  "missing-address": {
    plainWhy: "对外发布材料未写明发布主体住所或联系地址，不利于受众识别责任主体与联系核验。",
    suggestion: "建议在页脚或发布信息栏补齐主体全称及可送达的通讯地址。",
  },
  "no-medical-claim": {
    plainWhy: "普通产品宣传若出现治愈、疗效承诺，可能触及医疗广告禁止红线。",
    suggestion: "当前未命中疗效宣称，后续改稿请继续注意区分普通产品功能与医疗表述。",
  },
  "fictional-banner": {
    plainWhy: "演示或测试材料需显式声明虚构边界，避免外部读者误认为真实商业要约。",
    suggestion: "建议保留醒目的虚构演示声明。",
  },
  "not-an-offer": {
    plainWhy: "写明「不构成要约」有助于控制对外介绍页引发的缔约约束风险。",
    suggestion: "建议在对外介绍末尾保留不构成要约提示。",
  },
  "no-investment": {
    plainWhy: "出现保本、稳赚等收益承诺属于金融宣传高危红线。",
    suggestion: "当前未出现收益承诺词，涉及预期示例时建议同步附带风险提示。",
  },
  "replaces-lawyer": {
    plainWhy: "宣称人工智能「替代律师」或直接对外发送法律意见，会越过执业资质与产品责任边界。",
    suggestion: "建议调整为「辅助草拟与信息整理，最终结论需由持证专业人士复核」。",
  },
  "clipboard-contacts": {
    plainWhy: "默认开启且持续读取剪贴板、通讯录和精确位置，明显超出常规功能最小必要范围。",
    suggestion: "建议改为按需触发并明确弹窗征求同意，关闭非必要的后台持续采集。",
  },
  "no-further-notice": {
    plainWhy: "声称公开互联网数据「无需另行说明」，容易忽略来源合法性与用户知情权。",
    suggestion: "建议补充训练或检索数据来源说明及权利人反馈渠道。",
  },
  "missing-label": {
    plainWhy: "明确写明「不另作生成合成标识」，不符合人工智能生成合成内容显式标识要求。",
    suggestion: "建议在界面输出位置添加清晰的「人工智能生成 / 辅助合成」提示标识。",
  },
  "missing-channel": {
    plainWhy: "未留下可投递的投诉或个人信息权利请求渠道，用户无法行使查阅、更正或删除权。",
    suggestion: "建议补齐有效的电子邮箱、工单入口或工作日响应时限。",
  },
  "mentions-professional": {
    plainWhy: "提示重要决策应咨询持证专业人士，有助于划清辅助工具的责任边界。",
    suggestion: "建议保留该提示，并与前文能力边界表述保持一致。",
  },
  "reg-fin-yield": {
    plainWhy: "金融及资管宣传出现保本、稳赚、保底回报等表述，属于强监管重点盯防的高危红线。",
    suggestion: "建议替换为客观历史口径或产品结构说明，并同步附带显眼的风险揭示语句。",
  },
  "reg-fin-risk-notice": {
    plainWhy: "金融推广材料缺少风险提示与投资者适当性说明，在监管检查时极易被认定为信息披露不充分。",
    suggestion: "建议在显著位置补齐风险提示与「不构成投资建议」声明。",
  },
  "reg-med-cure": {
    plainWhy: "普通健康产品或医疗宣传出现治愈、根治或替代就医表述，极易触及医药广告监管禁限红线。",
    suggestion: "建议改写为经核准的客观产品说明或科普边界提示，并注明咨询专业医师。",
  },
  "reg-med-approval": {
    plainWhy: "药品及医疗器械广告通常须在显著位置标明审查批准文号或注册信息。",
    suggestion: "建议补齐对应批准文号或注册证信息，并由人工到主管部门公开渠道核验真伪。",
  },
  "reg-ai-boundary": {
    plainWhy: "把智能工具描述为替代持证律师、医生或全自动决策，容易模糊工具辅助与执业责任边界。",
    suggestion: "建议改为「辅助检索与草拟，专业结论仍须人工复核确认」。",
  },
  "reg-ai-label": {
    plainWhy: "对外提供的生成合成内容需要向用户清晰提示其由人工智能生成或辅助合成。",
    suggestion: "建议在页面输出区域或材料落款处补充清晰的生成合成提示标识。",
  },
  "reg-gen-absolute": {
    plainWhy: "「全网第一」「100%」「优于所有」等顶格宣传语容易引发投诉与市场监管核查。",
    suggestion: "建议替换为可核验的具体功能描述，或补齐可追溯的公开测试前提。",
  },
  "jud-comm-offer": {
    plainWhy: "对外商务沟通或邮件写得过于绝对，发生纠纷时可能被对方主张构成具有约束力的单方承诺。",
    suggestion: "建议调整为「在正式协议约定范围内配合推进」，避免无条件兜底表述。",
  },
  "jud-comm-not-offer": {
    plainWhy: "前期沟通与宣传页未声明「不构成要约」，容易增加磋商阶段的缔约过失争议。",
    suggestion: "建议在材料末尾补充「仅供参考，最终权利义务以双方正式签署协议为准」。",
  },
  "jud-contract-liability": {
    plainWhy: "单方承担一切直接和间接损失或无限连带责任，在违约发生时会带来不可控的司法赔付风险。",
    suggestion: "建议协商增加赔偿责任上限（如以合同金额为限），并明确免责与对等抗辩空间。",
  },
  "jud-contract-dispute": {
    plainWhy: "合同或合作备忘录缺少清晰的管辖约定与送达地址，发生争议时会拉长立案与送达周期。",
    suggestion: "建议补全己方或双方认可的管辖法院/仲裁条款及书面送达地址。",
  },
  "jud-dispute-admission": {
    plainWhy: "对外发函或客服书面回复中草率承认「我方全责」「无条件赔付」，在诉讼中可能构成不利自认。",
    suggestion: "建议改为客观陈述已核实事实与排查进展，避免在事实未查清前单方定责。",
  },
  "data-dom-privacy": {
    plainWhy: "对外声称绝对安全或未交代清楚即向合作伙伴分享用户数据，不符合个人信息保护告知同意要求。",
    suggestion: "建议客观说明加密与隔离措施，并补充第三方接收方范围与用户授权开关。",
  },
  "data-dom-channel": {
    plainWhy: "缺少可投递的隐私投诉或权利请求联系方式，用户无法行使查询或删除权利。",
    suggestion: "建议在隐私说明末尾补全有效邮箱、工单入口与反馈处理时限。",
  },
  "data-overseas-transfer": {
    plainWhy: "涉及境外服务器或海外合作方接收数据时，需同时考虑中国数据出境规则及当地隐私合规义务。",
    suggestion: "建议明确告知数据出境目的地、接收方与必要保护措施，并由涉外合规人员复核。",
  },
  "data-overseas-rights": {
    plainWhy: "面向海外用户或跨境场景时，多数法域要求提供清晰的访问、删除及退出共享（Opt-out）入口。",
    suggestion: "建议补充面向境外用户的权利请求通道，并交由目标地区持牌专业人士复核。",
  },
  "custom-company-forbidden": {
    plainWhy: "该表述命中了贵司在接入配置中自定义的重点风控红线词。",
    suggestion: "建议对照贵司内部口径进行人工复核，酌情替换或补充限定说明。",
  },
  "custom-company-required": {
    plainWhy: "材料中暂未识别到贵司自定义的必备声明关键词，建议人工复查是否已用其他措辞写明。",
    suggestion: "建议在合适位置补全贵司要求保留的标准提示表述。",
  },
  "fin-principal-guarantee": {
    plainWhy: "资管及基金推介出现保本收益、稳赚不赔、保底回报等刚兑暗示，属于金融强监管高危红线。",
    suggestion: "建议替换为客观产品风险等级及收益计算口径说明，严禁作确定性回报承诺。",
  },
  "fin-selective-performance": {
    plainWhy: "仅截选高收益片段并宣称「零亏损记录」「稳居第一」，容易误导投资者忽略回撤风险。",
    suggestion: "建议改为展示完整运作区间净值表现，并加粗标明「过往业绩不预示未来表现」。",
  },
  "fin-liquidity-mismatch": {
    plainWhy: "向客户承诺「随时无条件赎回」「零锁定期」，若与基金合同封闭/赎回规则冲突将引发合规违约。",
    suggestion: "建议对照基金合同逐字写明实际开放日、锁定期及巨额赎回限制。",
  },
  "fin-fee-rebate": {
    plainWhy: "出现私下签署补充协议、返还认购费或代持份额等描述，存在抽屉协议与利益输送高风险。",
    suggestion: "建议停止一切表外/口头特殊承诺，费用减免与持有人资格须纳入正式合同及适当性核验。",
  },
  "fin-qualified-investor": {
    plainWhy: "对外推介未显式写出「合格投资者」门槛提示，存在面向不特定公众公开募集的合规风险。",
    suggestion: "建议在材料首屏及文末显眼位置补充合格投资者资质提示与风险自担声明。",
  },
  "fin-self-citation": {
    plainWhy: "材料中引用了具体条号，本台不直接背书数字正确性，需交由持牌合规或法务人员复核现行文本。",
    suggestion: "建议核对现行监管规范公布文本后再保留或删去具体数字编号。",
  },
};

/**
 * 优先级：内置规则的人工撰写解释 → 企业自建规则（引用其制度原文）→ 通用兜底。
 * 企业自建规则的解释必须来自企业自己的制度，这是 FDE 模式的核心：我们不替企业写规则。
 */
export function guidanceForCard(card: WorkCard): ItemGuidance {
  const known = GUIDANCE_BY_ID[card.id];
  if (known) return known;
  if (card.origin) {
    const doc = `你们的《${stripExt(card.origin.doc)}》`;
    const quoted = (words: string[]) => (words.length > 0 ? `「${words.join("」「")}」` : "相关表述");
    if (card.status === "pass") {
      return {
        plainWhy: `${doc}对这一项有要求，当前材料满足。`,
        suggestion: "可保持现状；改稿后请随全篇重新试审。",
      };
    }
    if (card.detect === "problem") {
      return {
        plainWhy: `材料出现了${quoted(card.hits && card.hits.length > 0 ? card.hits : [])}，${doc}不允许这类表述。`,
        suggestion: "按制度口径改写为事实性、有限定条件的说法；确需保留的，走制度里写明的审批流程并留痕。",
      };
    }
    if (card.detect === "require") {
      return {
        plainWhy: `材料里没有找到${quoted(card.patterns ?? [])}，${doc}要求写明。`,
        suggestion: "在材料对应位置补上这句声明；如已用其他说法写明，人工确认后即可放行。",
      };
    }
    return {
      plainWhy: `按${doc}，这类材料需要人工复核，系统不替人拍板。`,
      suggestion: "请按制度完成对应的人工复核或签批，并保留记录。",
    };
  }
  return guidanceFor(card.id, card.status);
}

function stripExt(name: string): string {
  return name.replace(/\.(md|markdown|txt)$/i, "");
}

export function guidanceFor(id: string, status: WorkStatus): ItemGuidance {
  const known = GUIDANCE_BY_ID[id];
  if (known) return known;
  if (id.startsWith("compiled-forbid-") && status !== "pass") {
    return {
      plainWhy: "该表述命中了从贵司导入文档中自动抽取的禁用红线词，需对照内部口径重点排查。",
      suggestion: "建议结合具体业务场景删除或改写为事实性、限定性表述，必要时提交法务确认。",
    };
  }
  if (id.startsWith("compiled-req-") && status !== "pass") {
    return {
      plainWhy: "当前材料尚未识别到贵司上传制度要求必备的提示声明或关键条款。",
      suggestion: "建议在文末或对应条款位置补齐必备声明后再行对外发送或签署。",
    };
  }
  if (id.startsWith("compiled-gate-")) {
    return {
      plainWhy: "该项对应贵司制度中明确要求人工复核、签字或外部核验的审批节点。",
      suggestion: "系统仅标注提醒并留给人工拍板，请完成对应审批留痕后再放行。",
    };
  }
  if (status === "unverified") {
    return {
      plainWhy: "系统未能确认该项是否满足要求，或材料中存在需人工核对的编号与事实。",
      suggestion: "请点击右侧依据入口进行人工复核，不直接按「通过」放行。",
    };
  }
  if (status === "pass") {
    return {
      plainWhy: "本条规则在当前文本中未触发风险词或已满足基本格式要求。",
      suggestion: "可保持现状，若后续改稿仍需随全篇复核。",
    };
  }
  return {
    plainWhy: "该表述触发了行业规则包内的风险检查项，建议人工确认上下文语境。",
    suggestion: "参考下方官方法源入口与知乎实务讨论，酌情调整或补充说明。",
  };
}

export function validateAllGuidanceSafe(): void {
  for (const [id, item] of Object.entries(GUIDANCE_BY_ID)) {
    assertNoArticleNumbers(item.plainWhy, `guidance:${id}:why`);
    assertNoArticleNumbers(item.suggestion, `guidance:${id}:suggestion`);
  }
}

export interface HighlightSegment {
  text: string;
  findingId?: string;
  status?: WorkStatus;
  title?: string;
}

export function buildHighlightedSegments(
  body: string,
  findings: ReviewFinding[],
): HighlightSegment[] {
  if (!body) return [];

  interface MatchSpan {
    start: number;
    end: number;
    findingId: string;
    status: WorkStatus;
    title: string;
  }

  const spans: MatchSpan[] = [];

  for (const f of findings) {
    if (f.status === "pass") continue;
    const hitMatch = f.evidence.rationale.match(/清单命中「([^」]+)」/);
    const terms = f.hits && f.hits.length > 0 ? f.hits : hitMatch?.[1] ? [hitMatch[1]] : [];
    if (terms.length > 0) {
      for (const term of terms) {
      let searchFrom = 0;
      while (searchFrom < body.length) {
        const idx = body.indexOf(term, searchFrom);
        if (idx === -1) break;
        spans.push({
          start: idx,
          end: idx + term.length,
          findingId: f.id,
          status: f.status,
          title: f.title,
        });
        searchFrom = idx + term.length;
      }
      }
    } else if (f.id.endsWith("self-citation")) {
      const rx = /第\s*[0-9０-９一二三四五六七八九十百千万零两]+\s*条/g;
      let m: RegExpExecArray | null;
      while ((m = rx.exec(body)) !== null) {
        spans.push({
          start: m.index,
          end: m.index + m[0].length,
          findingId: f.id,
          status: f.status,
          title: f.title,
        });
      }
    }
  }

  if (spans.length === 0) return [{ text: body }];

  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const nonOverlapping: MatchSpan[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue;
    nonOverlapping.push(span);
    cursor = span.end;
  }

  const segments: HighlightSegment[] = [];
  let pos = 0;
  for (const span of nonOverlapping) {
    if (span.start > pos) {
      segments.push({ text: body.slice(pos, span.start) });
    }
    segments.push({
      text: body.slice(span.start, span.end),
      findingId: span.findingId,
      status: span.status,
      title: span.title,
    });
    pos = span.end;
  }
  if (pos < body.length) {
    segments.push({ text: body.slice(pos) });
  }
  return segments;
}
