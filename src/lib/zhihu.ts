import { redactArticleNumbers } from "./article";
import { fixtureSearchHit, fixtureZhidaHit } from "./fixtures";
import { FIXTURE_LABEL, SOURCE_CLASS_LABEL, type SourceAnchor, type ZhihuRuntimeConfig } from "./types";

export interface ConnectorSearchResult {
  hits: SourceAnchor[];
  note: string | null;
  mode: "live" | "fixture";
}

export interface ZhihuConnector {
  id: string;
  mode: "live" | "fixture";
  label: string;
  search(query: string): Promise<ConnectorSearchResult>;
  ask(prompt: string): Promise<ConnectorSearchResult>;
}

interface NormalizedEnv {
  ZHIHU_ACCESS_SECRET?: string;
  ZHIHU_API_BASE?: string;
  ZHIHU_ZHIDA_MODEL?: string;
}

function readEnv(runtime?: ZhihuRuntimeConfig): NormalizedEnv {
  const procEnv = typeof process !== "undefined" && process.env ? process.env : {};
  return {
    ZHIHU_ACCESS_SECRET: runtime?.accessSecret?.trim() || procEnv.ZHIHU_ACCESS_SECRET?.trim(),
    ZHIHU_API_BASE: runtime?.apiBase?.trim() || procEnv.ZHIHU_API_BASE?.trim(),
    ZHIHU_ZHIDA_MODEL: runtime?.zhidaModel?.trim() || procEnv.ZHIHU_ZHIDA_MODEL?.trim(),
  };
}

function originOf(base?: string): string {
  const value = base?.trim() || "https://developer.zhihu.com";
  const url = new URL(value);
  if (url.protocol !== "https:") {
    throw new Error("ZHIHU_API_BASE 必须是 https");
  }
  return url.origin;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function stringField(row: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function readCode(root: Record<string, unknown>): unknown {
  if ("Code" in root) return root.Code;
  if ("code" in root) return root.code;
  return undefined;
}

export function readZhihuItems(payload: unknown): Array<{ title: string; url: string; excerpt: string; author?: string }> {
  const root = asRecord(payload);
  if (!root) return [];
  const code = readCode(root);
  if (code !== undefined && code !== 0 && code !== "0") {
    const message = stringField(root, "Message", "message") ?? "知乎接口返回失败";
    throw new Error(message);
  }
  const data = asRecord(root.data) ?? asRecord(root.Data) ?? root;
  const nested = asRecord(data.Data) ?? data;
  const items = nested.Items ?? nested.items;
  if (!Array.isArray(items)) return [];
  const parsed: Array<{ title: string; url: string; excerpt: string; author?: string }> = [];
  for (const item of items) {
    const row = asRecord(item);
    if (!row) continue;
    const url = stringField(row, "Url", "url");
    const title = stringField(row, "Title", "title");
    if (!url || !title) continue;
    const rawExcerptFull = (stringField(row, "ContentText", "summary", "excerpt") ?? "")
      .replace(/<\/?em>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const rawExcerpt =
      rawExcerptFull.length > 180 ? `${rawExcerptFull.slice(0, 180)}…` : rawExcerptFull;
    const redactedTitle = redactArticleNumbers(title);
    const redacted = redactArticleNumbers(rawExcerpt);
    const author = stringField(row, "AuthorName", "author_name");
    const anyRedacted = redacted.redacted || redactedTitle.redacted;
    parsed.push({
      title: redactedTitle.text,
      url,
      excerpt: anyRedacted
        ? `${redacted.text}（直答或摘要中的条号已隐藏，不能当作已核验法条。）`
        : rawExcerpt,
      author: author ?? undefined,
    });
  }
  return parsed;
}

export function readZhidaText(payload: unknown): string {
  const root = asRecord(payload);
  if (!root) throw new Error("直答返回为空");
  const code = readCode(root);
  if (code !== undefined && code !== 0 && code !== "0" && !("choices" in root)) {
    const message = stringField(root, "Message", "message") ?? "直答接口返回失败";
    throw new Error(message);
  }
  const choices = root.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error("直答没有返回内容");
  }
  const choice = asRecord(choices[0]);
  const message = choice ? asRecord(choice.message) : null;
  const content = message && typeof message.content === "string" ? message.content.trim() : "";
  if (!content) throw new Error("直答没有返回内容");
  return content;
}

function zhihuHeaders(secret: string): Record<string, string> {
  return {
    Authorization: `Bearer ${secret}`,
    "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
    "Content-Type": "application/json",
  };
}

export function createConnector(
  runtime?: ZhihuRuntimeConfig,
  fetchImpl: typeof fetch = fetch,
): ZhihuConnector {
  const normalized = readEnv(runtime);
  const secret = normalized.ZHIHU_ACCESS_SECRET?.trim() ?? "";
  const live = secret.length > 0;
  return {
    id: live ? "zhihu" : "fixture",
    mode: live ? "live" : "fixture",
    label: live ? "知乎开放平台" : FIXTURE_LABEL,
    search: (query: string) => searchZhihu(query, normalized, fetchImpl),
    ask: (prompt: string) => askZhida(prompt, normalized, fetchImpl),
  };
}

export async function searchZhihu(
  query: string,
  env: NormalizedEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<ConnectorSearchResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      hits: [fixtureSearchHit("（空检索词）", "检索词为空，未发起请求。")],
      note: "检索词为空",
      mode: "fixture",
    };
  }
  const secret = env.ZHIHU_ACCESS_SECRET?.trim();
  if (!secret) {
    return { hits: [fixtureSearchHit(trimmed)], note: null, mode: "fixture" };
  }
  try {
    const url = new URL("/api/v1/content/zhihu_search", originOf(env.ZHIHU_API_BASE));
    url.searchParams.set("Query", trimmed);
    url.searchParams.set("Count", "3");
    const response = await fetchImpl(url, {
      headers: zhihuHeaders(secret),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`知乎搜索 HTTP ${response.status}`);
    }
    const payload = await response.json();
    const items = readZhihuItems(payload);
    if (items.length === 0) {
      return {
        hits: [
          {
            sourceClass: "unverified",
            sourceClassLabel: SOURCE_CLASS_LABEL.unverified,
            title: "知乎搜索没有返回可引用条目",
            url: fixtureSearchHit(trimmed).url,
            excerpt: "接口已调用，但没有带链接的结果。这里不补写讨论。",
            query: trimmed,
            fixture: false,
            label: "知乎站内搜索",
          },
        ],
        note: null,
        mode: "live",
      };
    }
    return {
      hits: items.map((item) => ({
        sourceClass: "zhihu_community",
        sourceClassLabel: SOURCE_CLASS_LABEL.zhihu_community,
        title: item.title,
        url: item.url,
        excerpt: item.author
          ? `${item.excerpt} 作者昵称来自接口，未另行核验：${item.author}`
          : item.excerpt,
        query: trimmed,
        fixture: false,
        label: "知乎站内搜索",
      })),
      note: null,
      mode: "live",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "知乎搜索失败";
    return {
      hits: [
        fixtureSearchHit(
          trimmed,
          `实时检索失败（${reason}），已改用演示数据。演示数据不编造回答或条号。`,
        ),
      ],
      note: `知乎搜索失败，已改用演示数据：${reason}`,
      mode: "fixture",
    };
  }
}

export async function askZhida(
  prompt: string,
  env: NormalizedEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<ConnectorSearchResult> {
  const secret = env.ZHIHU_ACCESS_SECRET?.trim();
  if (!secret) {
    return { hits: [fixtureZhidaHit()], note: null, mode: "fixture" };
  }
  try {
    const url = new URL("/v1/chat/completions", originOf(env.ZHIHU_API_BASE));
    const response = await fetchImpl(url, {
      method: "POST",
      headers: zhihuHeaders(secret),
      body: JSON.stringify({
        model: env.ZHIHU_ZHIDA_MODEL?.trim() || "zhida-fast-1p5",
        messages: [
          {
            role: "system",
            content:
              "你是检索助手。不要写出法律、法规或规章的条号。不要说某条已被核实。如果只能确定法律名称，就只写名称。回答控制在三句话以内。",
          },
          { role: "user", content: prompt },
        ],
        stream: false,
      }),
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`知乎直答 HTTP ${response.status}`);
    }
    const payload = await response.json();
    const redacted = redactArticleNumbers(readZhidaText(payload));
    return {
      hits: [
        {
          sourceClass: "zhida_answer",
          sourceClassLabel: SOURCE_CLASS_LABEL.zhida_answer,
          title: "知乎直答",
          url: "https://developer.zhihu.com/",
          excerpt: redacted.redacted
            ? `${redacted.text} 直答原文中的条号已隐藏，不能当作已核验法条。`
            : redacted.text,
          fixture: false,
          label: "知乎直答",
        },
      ],
      note: redacted.redacted ? "直答返回中的条号已隐藏" : null,
      mode: "live",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "直答失败";
    return {
      hits: [
        fixtureZhidaHit(
          `直答调用失败（${reason}）。已改用演示数据，不生成法律结论。`,
        ),
      ],
      note: `知乎直答失败，已改用演示数据：${reason}`,
      mode: "fixture",
    };
  }
}
