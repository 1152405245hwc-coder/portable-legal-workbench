import { loadBundledPack, loadBundledPacks } from "../lib/bundledPacks";
import { buildDynamicAutoPreviewPack } from "../lib/grill";
import { renderDocMemo, renderMemo } from "../lib/memo";
import { reviewLoadedPack } from "../lib/review";
import type {
  ConnectorId,
  PackSummary,
  ReviewResult,
  RiskFocus,
  ZhihuRuntimeConfig,
} from "../lib/types";
import { createConnector } from "../lib/zhihu";

export interface ReviewRequestInput {
  packId?: string;
  connectors?: ConnectorId[];
  focus?: RiskFocus;
  jurisdiction?: "CN" | "other";
  reader?: "counsel" | "business";
  customSample?: { title?: string; body: string } | null;
  zhihuConfig?: ZhihuRuntimeConfig | null;
  includeAutoPreview?: boolean;
}

export interface SaveMemoInput {
  review: ReviewResult;
  reader: "counsel" | "business";
  format: "md" | "doc";
  filename: string;
}

export interface WorkbenchBridge {
  shell: "desktop" | "web";
  review(input: ReviewRequestInput): Promise<{ packs: PackSummary[]; review: ReviewResult }>;
  envStatus?(): Promise<{ hasEnvSecret: boolean }>;
  saveMemo(input: SaveMemoInput): Promise<{ saved: boolean; path?: string }>;
  openExternal(url: string): Promise<void> | void;
}

declare global {
  interface Window {
    portableLegal?: WorkbenchBridge;
  }
}

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getBridge(): WorkbenchBridge {
  if (window.portableLegal) return window.portableLegal;

  return {
    shell: "web",
    async review(input: ReviewRequestInput) {
      const all = loadBundledPacks();
      const autoPreview = buildDynamicAutoPreviewPack();
      const hasAuto = input.includeAutoPreview || input.packId === autoPreview.id;
      const packList = hasAuto ? [...all, autoPreview] : all;
      const packs = packList.map((p) => p.summary);
      const packId = input.packId || "public-materials";
      const pack = packId === autoPreview.id ? autoPreview : loadBundledPack(packId);
      const review = await reviewLoadedPack(pack, {
        connector: createConnector(input.zhihuConfig ?? undefined),
        connectors: input.connectors,
        riskFocus: input.focus,
        jurisdiction: input.jurisdiction,
        customSample: input.customSample,
      });
      return { packs, review };
    },
    async envStatus() {
      return { hasEnvSecret: false };
    },
    async saveMemo(input: SaveMemoInput) {
      const content =
        input.format === "doc"
          ? renderDocMemo(input.review, input.reader)
          : renderMemo(input.review, input.reader);
      const mime =
        input.format === "doc"
          ? "application/msword;charset=utf-8"
          : "text/markdown;charset=utf-8";
      downloadText(input.filename, content, mime);
      return { saved: true };
    },
    openExternal(url: string) {
      if (/^https?:\/\//.test(url)) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    },
  };
}
