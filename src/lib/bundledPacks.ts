import financePackYaml from "../../packs/finance-compliance-pack/pack.yaml?raw";
import financeSkillMd from "../../packs/finance-compliance-pack/finance-compliance-review/SKILL.md?raw";
import financeChecklistYaml from "../../packs/finance-compliance-pack/finance-compliance-review/checklist.yaml?raw";
import financeSampleMd from "../../samples/finance-compliance.md?raw";

import publicPackYaml from "../../packs/public-materials-pack/pack.yaml?raw";
import publicSkillMd from "../../packs/public-materials-pack/public-disclosure-review/SKILL.md?raw";
import publicChecklistYaml from "../../packs/public-materials-pack/public-disclosure-review/checklist.yaml?raw";
import publicSampleMd from "../../samples/public-materials.md?raw";

import aiPackYaml from "../../packs/ai-product-compliance-pack/pack.yaml?raw";
import aiSkillMd from "../../packs/ai-product-compliance-pack/ai-product-review/SKILL.md?raw";
import aiChecklistYaml from "../../packs/ai-product-compliance-pack/ai-product-review/checklist.yaml?raw";
import aiSampleMd from "../../samples/ai-product-compliance.md?raw";

import medicinePackYaml from "../../packs/medicine-claims-pack/pack.yaml?raw";
import medicineSkillMd from "../../packs/medicine-claims-pack/medicine-claims-preview/SKILL.md?raw";
import medicineChecklistYaml from "../../packs/medicine-claims-pack/medicine-claims-preview/checklist.yaml?raw";

import { parseLoadedPack, sortPacks } from "./packParser";
import type { LoadedPack } from "./types";

const SAMPLES: Record<string, string> = {
  "samples/finance-compliance.md": financeSampleMd,
  "samples/public-materials.md": publicSampleMd,
  "samples/ai-product-compliance.md": aiSampleMd,
};

let cachedPacks: LoadedPack[] | null = null;

export function loadBundledPacks(): LoadedPack[] {
  if (cachedPacks) return cachedPacks;
  const packs = [
    parseLoadedPack({
      folder: "finance-compliance-pack",
      directory: "packs/finance-compliance-pack",
      packYaml: financePackYaml,
      workflowDirs: ["finance-compliance-review"],
      workflowId: "finance-compliance-review",
      skillMd: financeSkillMd,
      checklistYaml: financeChecklistYaml,
      resolveSample: (p) => {
        const text = SAMPLES[p];
        if (!text) throw new Error(`找不到样本：${p}`);
        return text;
      },
    }),
    parseLoadedPack({
      folder: "public-materials-pack",
      directory: "packs/public-materials-pack",
      packYaml: publicPackYaml,
      workflowDirs: ["public-disclosure-review"],
      workflowId: "public-disclosure-review",
      skillMd: publicSkillMd,
      checklistYaml: publicChecklistYaml,
      resolveSample: (p) => {
        const text = SAMPLES[p];
        if (!text) throw new Error(`找不到样本：${p}`);
        return text;
      },
    }),
    parseLoadedPack({
      folder: "ai-product-compliance-pack",
      directory: "packs/ai-product-compliance-pack",
      packYaml: aiPackYaml,
      workflowDirs: ["ai-product-review"],
      workflowId: "ai-product-review",
      skillMd: aiSkillMd,
      checklistYaml: aiChecklistYaml,
      resolveSample: (p) => {
        const text = SAMPLES[p];
        if (!text) throw new Error(`找不到样本：${p}`);
        return text;
      },
    }),
    parseLoadedPack({
      folder: "medicine-claims-pack",
      directory: "packs/medicine-claims-pack",
      packYaml: medicinePackYaml,
      workflowDirs: ["medicine-claims-preview"],
      workflowId: "medicine-claims-preview",
      skillMd: medicineSkillMd,
      checklistYaml: medicineChecklistYaml,
    }),
  ];
  cachedPacks = sortPacks(packs);
  return cachedPacks;
}

export function loadBundledPack(id: string): LoadedPack {
  const pack = loadBundledPacks().find((item) => item.id === id);
  if (!pack) {
    throw new Error(`没有这个审查包：${id}`);
  }
  return pack;
}
