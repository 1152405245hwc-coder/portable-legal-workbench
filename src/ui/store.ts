import type { SavedWorkflow } from "../lib/workflowFile";
import type { ZhihuRuntimeConfig } from "../lib/types";

/** 本地持久化：企业工作流、上次停留位置、知乎凭证。全部只存在本机浏览器 / 桌面端本地存储。 */

const WORKFLOWS_KEY = "plw.workflows.v1";
const LAST_LOCATION_KEY = "plw.lastLocation.v1";
const ZHIHU_KEY = "plw.zhihu.v1";

export type ViewKey = "landing" | "builder" | "review" | "library";

export interface LastLocation {
  view: Exclude<ViewKey, "landing">;
  packId: string;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function readWorkflows(): SavedWorkflow[] {
  const list = readJson<SavedWorkflow[]>(WORKFLOWS_KEY);
  if (!Array.isArray(list)) return [];
  return list.filter((wf) => wf?.id && wf?.draft && Array.isArray(wf.draft.rules));
}

export function writeWorkflows(list: SavedWorkflow[]): void {
  window.localStorage.setItem(WORKFLOWS_KEY, JSON.stringify(list));
}

export function readLastLocation(): LastLocation | null {
  return readJson<LastLocation>(LAST_LOCATION_KEY);
}

export function writeLastLocation(loc: LastLocation): void {
  window.localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(loc));
}

export function readZhihuConfig(): ZhihuRuntimeConfig | null {
  return readJson<ZhihuRuntimeConfig>(ZHIHU_KEY);
}

export function writeZhihuConfig(next: ZhihuRuntimeConfig | null): void {
  if (next?.accessSecret?.trim()) {
    window.localStorage.setItem(ZHIHU_KEY, JSON.stringify(next));
  } else {
    window.localStorage.removeItem(ZHIHU_KEY);
  }
}
