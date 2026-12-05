import { assertNoArticleNumbers } from "./article";
import type { ReviewFinding, WorkStatus } from "./types";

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
};

export function guidanceFor(id: string, status: WorkStatus): ItemGuidance {
  const known = GUIDANCE_BY_ID[id];
  if (known) return known;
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
    const term = hitMatch?.[1];
    if (term) {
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
    } else if (f.id === "self-citation") {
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
