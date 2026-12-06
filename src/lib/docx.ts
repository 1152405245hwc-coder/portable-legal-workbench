/**
 * 纯本地 Word (.docx) 文本提取器（零外部依赖，兼容现代浏览器、Electron 与 Node 22+）。
 * 按 ZIP 中央目录定位 `word/document.xml`，跳过 Word 修订模式下已删除的 `<w:del>` 内容，
 * 保留段落、换行与表格单元格结构，不上传任何文档内容。
 */

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

export const SUPPORTED_DOC_ACCEPT = ".txt,.md,.markdown,.docx";
export const SUPPORTED_DOC_RE = /\.(txt|md|markdown|docx)$/i;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#([0-9]+);/g, (_m, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("当前运行环境不支持本地解压 .docx，请改传 .txt 或 .md");
  }
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  const writePromise = writer
    .write(compressed as unknown as BufferSource)
    .then(() => writer.close());

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function findZipEntry(
  bytes: Uint8Array,
  targetPath: string,
): { method: number; compressed: Uint8Array } | null {
  if (bytes.byteLength < 22) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8");

  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  let pos = cdOffset;

  for (let i = 0; i < entryCount; i += 1) {
    if (pos + 46 > bytes.byteLength) break;
    if (view.getUint32(pos, true) !== CD_SIG) break;

    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);

    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    if (name === targetPath) {
      if (localHeaderOffset + 30 > bytes.byteLength) return null;
      if (view.getUint32(localHeaderOffset, true) !== LFH_SIG) return null;
      const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      if (dataStart + compressedSize > bytes.byteLength) return null;
      return {
        method,
        compressed: bytes.subarray(dataStart, dataStart + compressedSize),
      };
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }

  return null;
}

export function extractTextFromWordXml(xml: string): string {
  // 跳过 Word 修订中已标记删除的内容，避免旧删稿干扰审查
  const withoutDeleted = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, "");
  const paragraphs = withoutDeleted.split(/<\/w:p>/);
  const lines: string[] = [];

  for (const rawPara of paragraphs) {
    if (!rawPara.includes("<w:t") && !rawPara.includes("<w:br") && !rawPara.includes("<w:tab")) {
      continue;
    }
    let para = rawPara
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, "\n")
      .replace(/<\/w:tc>/g, "  ");

    const parts: string[] = [];
    const tokenRe = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>|(\n|\t)/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(para)) !== null) {
      if (m[1] !== undefined) {
        parts.push(decodeXmlEntities(m[1]));
      } else if (m[2]) {
        parts.push(m[2]);
      }
    }
    const line = parts
      .join("")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .trim();
    if (line) lines.push(line);
  }

  return lines.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function extractTextFromDocxBuffer(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const entry = findZipEntry(bytes, "word/document.xml");
  if (!entry) {
    throw new Error("无法在文件中找到 Word 正文（请确认是标准 .docx 文件，不支持旧版 .doc 二进制格式）");
  }
  let xmlBytes: Uint8Array;
  if (entry.method === 0) {
    xmlBytes = entry.compressed;
  } else if (entry.method === 8) {
    xmlBytes = await inflateRaw(entry.compressed);
  } else {
    throw new Error(`暂不支持该 .docx 压缩方式（method=${entry.method}）`);
  }
  const xml = new TextDecoder("utf-8").decode(xmlBytes);
  return extractTextFromWordXml(xml);
}

export async function readSupportedDocumentFile(
  file: File,
): Promise<{ name: string; content: string } | null> {
  if (!SUPPORTED_DOC_RE.test(file.name)) return null;
  if (/\.docx$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    const content = await extractTextFromDocxBuffer(buf);
    return content.trim() ? { name: file.name, content } : null;
  }
  const content = await file.text();
  return content.trim() ? { name: file.name, content } : null;
}
