import fs from "node:fs";
import path from "node:path";
import { parseLoadedPack, sortPacks } from "./packParser";
import type { LoadedPack } from "./types";

export function loadAllPacks(root = process.cwd()): LoadedPack[] {
  const packsDir = path.join(root, "packs");
  const dirs = fs
    .readdirSync(packsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.endsWith("-pack"))
    .map((entry) => path.join(packsDir, entry.name));
  const packs = dirs.map((dir) => loadPackDir(dir, root));
  return sortPacks(packs);
}

export function loadPack(id: string, root = process.cwd()): LoadedPack {
  const pack = loadAllPacks(root).find((item) => item.id === id);
  if (!pack) {
    throw new Error(`没有这个审查包：${id}`);
  }
  return pack;
}

function loadPackDir(dir: string, root: string): LoadedPack {
  const folder = path.basename(dir);
  const children = fs.readdirSync(dir, { withFileTypes: true });
  const workflowDirs = children.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const packYaml = fs.readFileSync(path.join(dir, "pack.yaml"), "utf8");
  const workflowId = workflowDirs[0] ?? "";
  const skillMd = workflowId
    ? fs.readFileSync(path.join(dir, workflowId, "SKILL.md"), "utf8")
    : "";
  const checklistYaml = workflowId
    ? fs.readFileSync(path.join(dir, workflowId, "checklist.yaml"), "utf8")
    : "";

  return parseLoadedPack({
    folder,
    directory: dir,
    packYaml,
    workflowDirs,
    workflowId,
    skillMd,
    checklistYaml,
    resolveSample: (samplePath: string) => fs.readFileSync(path.join(root, samplePath), "utf8"),
  });
}
