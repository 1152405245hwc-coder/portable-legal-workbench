import { parse as parseYaml } from "yaml";
import { assertNoArticleNumbers } from "./article";
import { checklistSchema, packSchema, skillFrontmatterSchema } from "./schema";
import { firstHeading } from "./text";
import type { LoadedPack, SampleDoc } from "./types";

export const DISPLAY_ORDER = [
  "finance-compliance",
  "public-materials",
  "ai-product-compliance",
  "medicine-claims",
];

export function readFrontmatter(markdown: string, fileLabel: string): unknown {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    throw new Error(`${fileLabel} 缺少 YAML frontmatter`);
  }
  return parseYaml(match[1]);
}

export interface RawPackFiles {
  folder: string;
  directory: string;
  packYaml: string;
  workflowDirs: string[];
  workflowId: string;
  skillMd: string;
  checklistYaml: string;
  resolveSample?: (samplePath: string) => string;
}

export function parseLoadedPack(files: RawPackFiles): LoadedPack {
  if (!files.folder.endsWith("-pack")) {
    throw new Error(`${files.folder} 不是 pack 目录`);
  }
  const manifest = packSchema.parse(parseYaml(files.packYaml));
  const expectedFolder = `${manifest.id}-pack`;
  if (files.folder !== expectedFolder) {
    throw new Error(`${files.folder} 与 id ${manifest.id} 不一致，应为 ${expectedFolder}`);
  }
  const listed = [...manifest.workflows];
  const missing = listed.filter((id) => !files.workflowDirs.includes(id));
  const extra = files.workflowDirs.filter((id) => !listed.includes(id));
  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `${manifest.id} 的 workflows 与目录不一致。缺少：${missing.join(",") || "无"}；多出：${extra.join(",") || "无"}`,
    );
  }
  if (listed.length !== 1) {
    throw new Error(`${manifest.id} 在本演示里应只含一个 workflow`);
  }
  const workflowId = files.workflowId;
  const skillPath = `${files.directory}/${workflowId}/SKILL.md`;
  const skill = skillFrontmatterSchema.parse(readFrontmatter(files.skillMd, skillPath));
  if (skill.name !== workflowId) {
    throw new Error(`${skillPath} 的 name 应为 ${workflowId}`);
  }
  assertNoArticleNumbers(files.skillMd, skillPath);
  const engineValue = skill.metadata["workbench-engine"];
  if (engineValue !== "full" && engineValue !== "preview") {
    throw new Error(`${skillPath} 缺少 workbench-engine: full 或 preview`);
  }
  const checklist = checklistSchema.parse(parseYaml(files.checklistYaml));
  for (const item of checklist.items) {
    assertNoArticleNumbers(item.prompt, `${item.id} prompt`);
    assertNoArticleNumbers(item.title, `${item.id} title`);
    for (const source of item.sources) {
      assertNoArticleNumbers(source.note, `${item.id} note`);
      assertNoArticleNumbers(source.title, `${item.id} title`);
    }
  }
  let sample: SampleDoc | null = null;
  if (engineValue === "full") {
    if (!checklist.sample) {
      throw new Error(`${manifest.id} 缺少 checklist.sample`);
    }
    if (!files.resolveSample) {
      throw new Error(`${manifest.id} 缺少 sample 读取器`);
    }
    const body = files.resolveSample(checklist.sample);
    if (!body.includes("虚构")) {
      throw new Error(`${checklist.sample} 必须标明虚构`);
    }
    sample = { title: firstHeading(body, manifest.title), body };
  } else if (checklist.sample) {
    throw new Error(`${manifest.id} 是预览包，不能附带审查样本`);
  }

  return {
    id: manifest.id,
    directory: files.directory,
    manifest,
    skill,
    checklist,
    engine: engineValue,
    summary: {
      id: manifest.id,
      title: manifest.title,
      description: manifest.description,
      practice: manifest.practice ?? skill.metadata.practice,
      jurisdiction: manifest.jurisdiction ?? "CN",
      engine: engineValue,
      version: manifest.version,
      sampleTitle: sample?.title ?? null,
    },
    sample,
  };
}

export function sortPacks(packs: LoadedPack[]): LoadedPack[] {
  return [...packs].sort((a, b) => {
    const ai = DISPLAY_ORDER.indexOf(a.id);
    const bi = DISPLAY_ORDER.indexOf(b.id);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
}
