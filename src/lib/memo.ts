import { DEMO_DISCLAIMER, STATUS_LABEL, type ReviewResult } from "./types";

export function renderMemo(review: ReviewResult, reader: "counsel" | "business" = "counsel"): string {
  const lines: string[] = [];
  lines.push(`# 审查底稿 · ${review.pack.title}`);
  lines.push("");
  lines.push(`> ${DEMO_DISCLAIMER}`);
  lines.push("");
  lines.push(`- 包：${review.pack.title}（${review.pack.id} ${review.pack.version}）`);
  lines.push(
    `- 模式：${review.mode === "preview" ? "仅预览，未运行审查" : "清单审查"}`,
  );
  lines.push(`- 生成时间：${review.generatedAt}`);
  lines.push(`- 依据层：${review.connector.label}`);
  if (review.sample) {
    lines.push(
      `- 样本：${review.sample.title}（${review.sample.isCustom ? "自定义输入" : "虚构"}）`,
    );
  }
  lines.push("");

  if (review.mode === "preview") {
    lines.push("## 预览清单");
    lines.push("");
    lines.push(review.previewBanner ?? "此包只供预览。");
    lines.push("");
    for (const item of review.previewItems) {
      lines.push(`### ${item.title}`);
      lines.push("");
      lines.push(item.prompt);
      lines.push("");
      if (item.queries.length > 0) {
        lines.push(`若以后接入检索，查询词：${item.queries.join("；")}`);
        lines.push("");
      }
      for (const source of item.sources) {
        lines.push(`- [${source.title}](${source.url}) · ${source.label}`);
      }
      lines.push("");
    }
    lines.push("本预览没有阻断、注意、通过或未核验结论。");
    return lines.join("\n");
  }

  const open = review.findings.filter((item) => item.status !== "pass");
  const passed = review.findings.filter((item) => item.status === "pass");

  lines.push("## 先看这些例外");
  lines.push("");
  lines.push(
    `阻断 ${review.counts.block} · 注意 ${review.counts.caution} · 未核验 ${review.counts.unverified} · 通过 ${review.counts.pass}（通过项列在后面）`,
  );
  lines.push("");
  if (open.length === 0) {
    lines.push("没有需要展开的例外。");
    lines.push("");
  }

  for (const finding of open) {
    lines.push(`### ${STATUS_LABEL[finding.status]} · ${finding.title}`);
    lines.push("");
    lines.push(finding.statusText);
    lines.push("");
    lines.push(`摘录：${finding.excerpt}`);
    lines.push("");
    if (reader === "counsel") {
      if (finding.rationale !== finding.statusText) {
        lines.push(finding.rationale);
        lines.push("");
      }
      lines.push(`检查说明：${finding.prompt}`);
      lines.push("");
    }
    lines.push("依据：");
    for (const source of finding.sources) {
      lines.push(`- [${source.title}](${source.url}) · ${source.sourceClassLabel} · ${source.label}`);
    }
    lines.push("");
  }

  lines.push("## 通过项");
  lines.push("");
  lines.push("界面里这些项默认折叠。");
  lines.push("");
  for (const finding of passed) {
    lines.push(`- ${finding.title}：${finding.excerpt}`);
  }
  lines.push("");

  if (review.zhida) {
    lines.push("## 直答");
    lines.push("");
    lines.push(`${review.zhida.label}：${review.zhida.excerpt}`);
    lines.push("");
    lines.push(`[${review.zhida.title}](${review.zhida.url})`);
    lines.push("");
  }

  if (review.connector.notes.length > 0) {
    lines.push("## 连接器备注");
    lines.push("");
    for (const note of review.connector.notes) {
      lines.push(`- ${note}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderDocMemo(
  review: ReviewResult,
  reader: "counsel" | "business" = "counsel",
): string {
  const open = review.findings.filter((item) => item.status !== "pass");
  const passed = review.findings.filter((item) => item.status === "pass");
  const rows =
    review.mode === "preview"
      ? review.previewItems
          .map(
            (item) => `
          <tr>
            <td>未审查</td>
            <td><strong>${escapeHtml(item.title)}</strong></td>
            <td>${escapeHtml(item.prompt)}</td>
            <td>${item.sources.map((s) => `<a href="${escapeHtml(s.url)}">${escapeHtml(s.title)}</a>`).join("<br/>")}</td>
          </tr>`,
          )
          .join("")
      : [...open, ...passed]
          .map(
            (f) => `
          <tr>
            <td>${escapeHtml(STATUS_LABEL[f.status])}</td>
            <td><strong>${escapeHtml(f.title)}</strong>${reader === "counsel" ? `<br/><small>${escapeHtml(f.prompt)}</small>` : ""}</td>
            <td><p>${escapeHtml(f.evidence.rationale)}</p><p><em>摘录：${escapeHtml(f.evidence.excerpt)}</em></p></td>
            <td>${f.source_anchor.map((a) => `<a href="${escapeHtml(a.url)}">${escapeHtml(a.title)}</a> (${escapeHtml(a.label)})`).join("<br/>")}</td>
          </tr>`,
          )
          .join("");

  return `<!doctype html>
<html lang="zh-Hans">
<head>
<meta charset="utf-8" />
<title>审查底稿 · ${escapeHtml(review.pack.title)}</title>
<style>
  body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; color: #1c1915; line-height: 1.55; margin: 32px; }
  h1 { font-size: 20px; border-bottom: 2px solid #3c342c; padding-bottom: 8px; }
  .disclaimer { background: #f6f1e6; border: 1px solid #e4d7c2; padding: 10px 12px; font-size: 12px; }
  .meta { font-size: 13px; color: #5c574f; margin: 12px 0 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { border: 1px solid #d5cec3; padding: 8px 10px; vertical-align: top; text-align: left; }
  th { background: #f3f0ea; }
</style>
</head>
<body>
  <h1>审查底稿 · ${escapeHtml(review.pack.title)}</h1>
  <div class="disclaimer">${escapeHtml(DEMO_DISCLAIMER)}</div>
  <div class="meta">
    工作流包：${escapeHtml(review.pack.title)}（${escapeHtml(review.pack.id)} ${escapeHtml(review.pack.version)}） |
    模式：${review.mode === "preview" ? "仅预览，未运行审查" : `阻断 ${review.counts.block} / 注意 ${review.counts.caution} / 未核验 ${review.counts.unverified} / 通过 ${review.counts.pass}`} |
    依据层：${escapeHtml(review.connector.label)} |
    生成时间：${escapeHtml(review.generatedAt)}
  </div>
  <table>
    <thead>
      <tr>
        <th style="width: 72px;">状态</th>
        <th style="width: 220px;">检查项</th>
        <th>审查说明与样本摘录</th>
        <th style="width: 260px;">可核对依据</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
  ${review.zhida ? `<h3>知乎直答补充</h3><p>${escapeHtml(review.zhida.excerpt)}</p>` : ""}
</body>
</html>`;
}
