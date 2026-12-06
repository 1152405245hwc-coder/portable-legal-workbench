import type { ChecklistItem, WorkStatus } from "../lib/types";
import type { BadgeTone } from "./primitives";

/**
 * 纸墨风设计令牌。正文辅助色统一用 #766D62（在 #FAF7F2 底上约 4.6:1，满足 AA），
 * 不再使用更浅的 #8C8275 作为文字色。
 */
export const ui = {
  label: "block text-xs font-medium text-[#4A433A]",
  input:
    "mt-1.5 w-full rounded-lg border border-[#D4C9B8] bg-[#FFFDF9] px-3 py-2 text-[13.5px] text-[#161310] placeholder:text-[#9A9083] shadow-[inset_0_1px_2px_rgba(25,22,19,0.03)] transition-[border-color,box-shadow] focus:border-[#8D2F2A] focus:shadow-[0_0_0_3px_rgba(141,47,42,0.09)] focus:outline-none",
  card: "rounded-xl border border-[#E3DACE] bg-[#FFFDF9] shadow-[0_1px_2px_rgba(25,22,19,0.04),0_12px_28px_-20px_rgba(25,22,19,0.2)]",
  muted: "text-[#766D62]",
  sectionTitle: "font-serif text-[15px] font-semibold text-[#161310]",
};

/** 规则类型：面向法务的叫法 */
export const DETECT_LABEL: Record<ChecklistItem["detect"], string> = {
  problem: "禁用表达",
  require: "必备表述",
  citation: "人工复核",
};

export const DETECT_HINT: Record<ChecklistItem["detect"], string> = {
  problem: "材料里出现这些词就提醒",
  require: "材料里出现其中任一，即视为已写明",
  citation: "涉及这些词时提醒人工复核（留空则每份材料都提醒）",
};

export function badgeToneFor(status: WorkStatus): BadgeTone {
  if (status === "block") return "danger";
  if (status === "caution") return "warning";
  if (status === "pass") return "success";
  return "unverified";
}
