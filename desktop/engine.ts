import { buildDynamicAutoPreviewPack } from "../src/lib/grill";
import { renderDocMemo, renderMemo } from "../src/lib/memo";
import { loadAllPacks, loadPack } from "../src/lib/packs";
import { reviewLoadedPack } from "../src/lib/review";
import type {
  ConnectorId,
  LoadedPack,
  PackSummary,
  ReviewResult,
  RiskFocus,
  ZhihuRuntimeConfig,
} from "../src/lib/types";
import { createConnector } from "../src/lib/zhihu";

export interface OpenPackInput {
  packId?: string;
  connectors?: ConnectorId[];
  focus?: RiskFocus;
  jurisdiction?: "CN" | "other";
  reader?: "counsel" | "business";
  customSample?: { title?: string; body: string } | null;
  customPack?: LoadedPack | null;
  zhihuConfig?: ZhihuRuntimeConfig | null;
  includeAutoPreview?: boolean;
}

export async function openPack(
  root: string,
  input: OpenPackInput = {},
): Promise<{ packs: PackSummary[]; review: ReviewResult }> {
  const all = loadAllPacks(root);
  const autoPreview = buildDynamicAutoPreviewPack();
  const baseList = input.includeAutoPreview || input.packId === autoPreview.id ? [...all, autoPreview] : all;
  const packList = input.customPack ? [...baseList, input.customPack] : baseList;
  const packs = packList.map((pack) => pack.summary);
  const packId = input.packId || "finance-compliance";
  const knownBuiltIn = all.find((p) => p.id === packId);
  const pack =
    input.customPack && packId === input.customPack.id
      ? input.customPack
      : packId === autoPreview.id
        ? autoPreview
        : knownBuiltIn
          ? loadPack(packId, root)
          : all[0] ?? loadPack("public-materials", root);

  const review = await reviewLoadedPack(pack, {
    connector: createConnector(input.zhihuConfig ?? undefined),
    connectors: input.connectors,
    riskFocus: input.focus,
    jurisdiction: input.jurisdiction,
    customSample: input.customSample,
  });

  return { packs, review };
}

export function memoFor(
  review: ReviewResult,
  reader: "counsel" | "business" = "counsel",
  format: "md" | "doc" = "md",
): string {
  return format === "doc" ? renderDocMemo(review, reader) : renderMemo(review, reader);
}
