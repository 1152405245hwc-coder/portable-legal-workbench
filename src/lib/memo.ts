import { guidanceForCard } from "./guidance";
import { DEMO_DISCLAIMER, STATUS_LABEL, type ReviewResult, type WorkStatus } from "./types";

const DOC_STATUS_STYLE: Record<WorkStatus, string> = {
  block: "background:#FDF2F2;color:#9B2226;border:1px solid #F5C2C2;",
  caution: "background:#FEF7EA;color:#9A5B13;border:1px solid #F0D5A8;",
  unverified: "background:#F3F1EC;color:#57534E;border:1px dashed #BDB5A7;",
  pass: "background:#EFF8F3;color:#1E6B47;border:1px solid #BCE2CE;",
  preview: "background:#F3F1EC;color:#57534E;border:1px solid #D9CFBF;",
};

export function renderMemo(review: ReviewResult, reader: "counsel" | "business" = "counsel"): string {
  const lines: string[] = [];
  lines.push(`# 审查底稿 · ${review.pack.title}`);
  lines.push("");
  lines.push(`> ${DEMO_DISCLAIMER}`);
  lines.push("");
  lines.push(`- 工作流：${review.pack.title}（${review.pack.id} ${review.pack.version}）`);
  lines.push(
    `- 模式：${review.mode === "preview" ? "仅预览，未运行审查" : "清单审查"}`,
  );
  lines.push(`- 生成时间：${review.generatedAt}`);
  lines.push(`- 依据层：${review.connector.label}`);
  if (review.sample) {
    lines.push(
      `- 待审材料：${review.sample.title}（${review.sample.isCustom ? "自定义输入" : "虚构"}）`,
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
    lines.push("本预览没有阻断、注意、通过或需人工复核结论。");
    return lines.join("\n");
  }

  const open = review.findings.filter((item) => item.status !== "pass");
  const passed = review.findings.filter((item) => item.status === "pass");

  lines.push("## 先看这些待处理项");
  lines.push("");
  lines.push(
    `阻断 ${review.counts.block} · 注意 ${review.counts.caution} · 需人工复核 ${review.counts.unverified} · 通过 ${review.counts.pass}（通过项列在后面）`,
  );
  lines.push("");
  if (open.length === 0) {
    lines.push("没有需要展开的待处理项。");
    lines.push("");
  }

  for (const finding of open) {
    const guide = guidanceForCard(finding);
    lines.push(`### ${STATUS_LABEL[finding.status]} · ${finding.title}`);
    lines.push("");
    lines.push(`- 为什么要看：${guide.plainWhy}`);
    lines.push(`- 建议怎么改：${guide.suggestion}`);
    lines.push(`- 材料原句：${finding.excerpt}`);
    if (finding.origin) {
      lines.push(`- 规则出处（企业制度）：《${finding.origin.doc}》——「${finding.origin.excerpt}」`);
    }
    if (reader === "counsel") {
      lines.push(`- 核验判定：${finding.statusText}`);
      if (finding.rationale !== finding.statusText) {
        lines.push(`- 规则明细：${finding.rationale}`);
      }
      lines.push(`- 检查说明：${finding.prompt}`);
    }
    lines.push("");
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
    lines.push("## 知乎直答参考");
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
            <td><span class="pill" style="${DOC_STATUS_STYLE.preview}">未审查</span></td>
            <td><strong>${escapeHtml(item.title)}</strong></td>
            <td>${escapeHtml(item.prompt)}</td>
            <td>${item.sources.map((s) => `<a href="${escapeHtml(s.url)}">${escapeHtml(s.title)}</a>`).join("<br/>")}</td>
          </tr>`,
          )
          .join("")
      : [...open, ...passed]
          .map((f) => {
            const guide = guidanceForCard(f);
            const originHtml = f.origin
              ? `<div class="origin"><strong>规则出处：</strong>《${escapeHtml(f.origin.doc)}》——「${escapeHtml(f.origin.excerpt)}」</div>`
              : "";
            const suggestionHtml =
              f.status !== "pass"
                ? `<p class="suggest"><strong>建议怎么改：</strong>${escapeHtml(guide.suggestion)}</p>`
                : "";
            return `
          <tr>
            <td><span class="pill" style="${DOC_STATUS_STYLE[f.status]}">${escapeHtml(STATUS_LABEL[f.status])}</span></td>
            <td><strong>${escapeHtml(f.title)}</strong>${reader === "counsel" ? `<br/><small class="muted">${escapeHtml(f.prompt)}</small>` : ""}</td>
            <td>
              <p>${escapeHtml(guide.plainWhy)}</p>
              ${suggestionHtml}
              <p class="excerpt"><em>材料原句：${escapeHtml(f.evidence.excerpt)}</em></p>
              ${originHtml}
            </td>
            <td>${f.source_anchor.map((a) => `<a href="${escapeHtml(a.url)}">${escapeHtml(a.title)}</a> <span class="muted">(${escapeHtml(a.label)})</span>`).join("<br/>")}</td>
          </tr>`;
          })
          .join("");

  return `<!doctype html>
<html lang="zh-Hans">
<head>
<meta charset="utf-8" />
<title>审查底稿 · ${escapeHtml(review.pack.title)}</title>
<style>
  body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; color: #1c1915; background: #fffdf9; line-height: 1.6; margin: 32px; }
  h1 { font-size: 20px; border-bottom: 2px solid #8d2f2a; padding-bottom: 8px; color: #1c1915; }
  .disclaimer { background: #faf7f2; border: 1px solid #e4d7c2; padding: 10px 12px; font-size: 12px; color: #4a433a; }
  .meta { font-size: 13px; color: #5c574f; margin: 12px 0 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { border: 1px solid #d5cec3; padding: 9px 10px; vertical-align: top; text-align: left; }
  th { background: #f4efe6; color: #1c1915; }
  p { margin: 0 0 6px; }
  .pill { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .suggest { color: #8d2f2a; }
  .excerpt { color: #4a433a; background: #f4efe6; padding: 4px 8px; border-radius: 4px; }
  .origin { margin-top: 6px; padding-left: 8px; border-left: 2px solid #cfc4b2; font-size: 12px; color: #4a433a; }
  .muted { color: #766d62; font-size: 12px; }
</style>
</head>
<body>
  <h1>审查底稿 · ${escapeHtml(review.pack.title)}</h1>
  <div class="disclaimer">${escapeHtml(DEMO_DISCLAIMER)}</div>
  <div class="meta">
    工作流：${escapeHtml(review.pack.title)}（${escapeHtml(review.pack.id)} ${escapeHtml(review.pack.version)}） |
    ${review.sample ? `待审材料：${escapeHtml(review.sample.title)} | ` : ""}
    模式：${review.mode === "preview" ? "仅预览，未运行审查" : `阻断 ${review.counts.block} / 注意 ${review.counts.caution} / 需人工复核 ${review.counts.unverified} / 通过 ${review.counts.pass}`} |
    依据层：${escapeHtml(review.connector.label)} |
    生成时间：${escapeHtml(review.generatedAt)}
  </div>
  <table>
    <thead>
      <tr>
        <th style="width: 88px;">状态</th>
        <th style="width: 210px;">检查项</th>
        <th>原因、改稿建议、原句与制度出处</th>
        <th style="width: 240px;">可核对依据</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
  ${review.zhida ? `<h3>知乎直答参考</h3><p>${escapeHtml(review.zhida.excerpt)}</p>` : ""}
</body>
</html>`;
}
