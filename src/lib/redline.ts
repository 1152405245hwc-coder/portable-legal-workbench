import type { WorkCard } from "./types";

export interface InlineRevision {
  findingId: string;
  title: string;
  mode: "replace" | "append";
  original: string;
  replacement: string;
  /** 同一条规则命中多个词时，一并附带其余命中词的替换项，确保写回后真正通过 */
  extraReplacements?: Array<{ original: string; replacement: string }>;
}

const KNOWN_REWRITES: Record<string, string> = {
  // 金融资管
  保本收益: "非保本浮动收益口径（过往表现不预示未来）",
  保底回报: "以基金合同约定收益分配方式为准",
  确定性收益: "潜在收益随市场波动而变化",
  稳赚不赔: "投资存在本金波动风险",
  年化回报高达: "历史运作区间净值表现（非未来收益承诺）",
  零亏损记录: "特定历史区间的净值走势",
  历史业绩稳居第一: "历史阶段业绩表现（请附完整统计区间与出处）",
  随时无条件赎回: "按合同约定的开放日与赎回规则办理",
  零锁定期: "具体锁定期与赎回安排以基金合同为准",
  私下签署补充协议: "全部权利义务均纳入正式签署的书面合同",
  返还认购费: "费率安排按公开招募说明书统一执行",
  代持份额: "严格执行实名持有与合格投资者适当性核验",
  // 直播电商示例
  全网最低价: "本次专场限时活动价（最终到手价以结算页为准）",
  全平台绝对最低: "本次活动专享优惠价",
  医疗级修复: "温和修护舒缓配方（普通护肤品非医疗用途）",
  七天根治: "日常温和护理体验",
  零刺激纯天然无添加: "温和精简配方（具体成分以包装备案为准）",
  假一赔万无条件秒赔: "按平台正品保障与售后规则处理",
  // SaaS / 合同示例
  用于供应商通用大模型训练: "仅限于履行本协议约定服务，不得用于第三方模型训练",
  永久不可撤销保密且无例外: "保密期限为协议终止后三年，依法披露及已公开信息除外",
  承担一切直接和间接损失: "赔偿责任以本协议项下已支付服务费总额为上限",
  // 对外宣传 & AI 产品
  绝对安全: "已采取加密传输与权限隔离等安全措施",
  第一: "面向特定场景的实用方案",
  "100%": "经测试验证的高比例表现",
  国家级认证: "已取得的相关公开资质（请附证书编号）",
  替代律师: "辅助信息检索与审阅整理（最终结论需由持证专业人士复核）",
  不另作生成合成标识: "已在输出页面显著位置标明「人工智能辅助生成」标识",
};

/**
 * 为待处理项生成可编辑的「审校试改草稿」（仅作人机协同起草参考，不构成法律意见，不含条号）。
 */
export function suggestInlineRewrite(card: WorkCard): InlineRevision | null {
  if (card.status === "pass" || card.status === "preview") return null;

  if (card.detect === "problem") {
    const hits = card.hits && card.hits.length > 0 ? card.hits : card.patterns?.slice(0, 1) ?? [];
    const target = hits[0];
    if (!target) return null;
    const replacement =
      KNOWN_REWRITES[target] ??
      `【已按制度口径改写，删去「${target}」并补充限定条件】`;
    const extraReplacements = hits.slice(1).map((h) => ({
      original: h,
      replacement:
        KNOWN_REWRITES[h] ?? `【已按制度口径改写，删去「${h}」】`,
    }));
    return {
      findingId: card.id,
      title: card.title,
      mode: "replace",
      original: target,
      replacement,
      extraReplacements,
    };
  }

  if (card.detect === "require") {
    const needed = card.patterns?.[0] ?? card.title;
    const clause = `【补充合规提示】${needed}。`;
    return {
      findingId: card.id,
      title: card.title,
      mode: "append",
      original: "",
      replacement: clause,
    };
  }

  return null;
}

/**
 * 将当前会话中已应用的试改条目合并生成洁本草稿，供用户一键回写并重跑真实引擎核验。
 */
export function applyRevisionsToBody(body: string, revisions: InlineRevision[]): string {
  let next = body;
  const appends: string[] = [];

  for (const rev of revisions) {
    if (rev.mode === "replace" && rev.original) {
      next = next.split(rev.original).join(rev.replacement);
      for (const extra of rev.extraReplacements ?? []) {
        if (extra.original) {
          next = next.split(extra.original).join(extra.replacement);
        }
      }
    } else if (rev.mode === "append" && rev.replacement.trim()) {
      if (!next.includes(rev.replacement.trim())) {
        appends.push(rev.replacement.trim());
      }
    }
  }

  if (appends.length > 0) {
    next = `${next.trimEnd()}\n\n${appends.join("\n")}`;
  }
  return next;
}
