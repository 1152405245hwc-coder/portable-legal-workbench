import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { ArrowUpRight, Upload } from "lucide-react";
import { toast } from "sonner";
import { readSupportedDocumentFile, SUPPORTED_DOC_ACCEPT, SUPPORTED_DOC_RE } from "../lib/docx";
import { guidanceForCard } from "../lib/guidance";
import { STATUS_LABEL, type ReviewResult, type WorkCard, type ZhihuRuntimeConfig } from "../lib/types";
import { Badge, Button, SlideOverSheet } from "./primitives";
import { DETECT_LABEL, badgeToneFor, ui } from "./theme";

export function MaterialEditorSheet({
  open,
  onClose,
  initialTitle,
  initialBody,
  persistHint,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  initialTitle: string;
  initialBody: string;
  persistHint: string;
  onApply: (title: string, body: string) => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  async function loadFile(file: File) {
    if (!SUPPORTED_DOC_RE.test(file.name)) {
      toast.error("只支持 .docx（Word）/ .txt / .md 文件");
      return;
    }
    try {
      const parsed = await readSupportedDocumentFile(file);
      if (!parsed) {
        toast.error("文件中没有读到正文文字");
        return;
      }
      setTitle(parsed.name.replace(SUPPORTED_DOC_RE, ""));
      setBody(parsed.content);
      toast.success(`已读取「${parsed.name}」`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "读取文件失败");
    }
  }

  async function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = Array.from(e.dataTransfer.files)[0];
    if (file) await loadFile(file);
  }

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setBody(initialBody);
    }
  }, [open, initialTitle, initialBody]);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await loadFile(file);
  }

  return (
    <SlideOverSheet
      open={open}
      onClose={onClose}
      title="换一份待审材料"
      description={`材料只在本机处理，不会上传。${persistHint}`}
      footer={
        <>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept={SUPPORTED_DOC_ACCEPT}
              className="hidden"
              onChange={(e) => void handleFile(e)}
            />
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload size={13} strokeWidth={1.6} />
              上传 .docx / .txt / .md
            </Button>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={onClose}>
              取消
            </Button>
            <Button size="sm" variant="primary" disabled={!body.trim()} onClick={() => onApply(title, body)}>
              用这份材料审查
            </Button>
          </div>
        </>
      }
    >
      <label className={ui.label} htmlFor="mat-title">
        材料标题
      </label>
      <input
        id="mat-title"
        className={ui.input}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="例如：双十二直播脚本 v2"
      />
      <label className={`${ui.label} mt-4`} htmlFor="mat-body">
        材料正文
      </label>
      <textarea
        id="mat-body"
        rows={16}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => void handleDrop(e)}
        className={`${ui.input} font-serif text-[14px] leading-[1.9] ${dragging ? "drop-active bg-[#FDF6F3]" : ""}`}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="粘贴业务部门交来的宣传稿、合同条款、对外函件……也可以把 .docx / .txt / .md 文件拖到这里。"
      />
      <p className="mt-1.5 text-right text-[11.5px] tabular text-[#766D62]">{body.length} 字</p>
    </SlideOverSheet>
  );
}

export function CardDetailSheet({
  card,
  onClose,
  onOpenUrl,
}: {
  card: WorkCard | null;
  onClose: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const guide = card ? guidanceForCard(card) : null;

  return (
    <SlideOverSheet
      open={Boolean(card)}
      onClose={onClose}
      title={card?.title ?? ""}
      description={card?.prompt}
      footer={
        <>
          <span className="text-xs text-[#766D62]">依据仅供核对，条号一律留给人工确认</span>
          <Button size="sm" variant="primary" onClick={onClose}>
            关闭
          </Button>
        </>
      }
    >
      {card && guide ? (
        <>
          <div className="flex items-center gap-2">
            <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
            {card.detect ? <span className="text-xs text-[#766D62]">{DETECT_LABEL[card.detect]}</span> : null}
          </div>

          <div className="mt-5 text-xs font-medium text-[#766D62]">为什么要看</div>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[#1C1915]">{guide.plainWhy}</p>

          {card.status !== "pass" ? (
            <>
              <div className="mt-4 text-xs font-medium text-[#766D62]">建议怎么改</div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#8D2F2A]">{guide.suggestion}</p>
            </>
          ) : null}

          <div className="mt-4 text-xs font-medium text-[#766D62]">材料里的原句</div>
          <div className="mt-1 rounded-lg bg-[#F4EFE6] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#1C1915]">
            {card.evidence.excerpt}
          </div>

          {card.origin ? (
            <>
              <div className="mt-4 text-xs font-medium text-[#766D62]">规则出处（你们自己的制度）</div>
              <div className="mt-1 rounded-lg border border-[#E5DDD0] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#4A433A]">
                <div className="text-xs font-medium text-[#1C1915]">《{card.origin.doc}》</div>
                <div className="mt-1">「{card.origin.excerpt}」</div>
              </div>
            </>
          ) : null}

          <div className="mt-5 text-xs font-medium text-[#766D62]">外部依据（点击打开原文核对）</div>
          <div className="mt-2 divide-y divide-[#E8E0D3] border-t border-[#E8E0D3]">
            {card.source_anchor.map((anchor) => (
              <div key={`${card.id}-${anchor.url}-${anchor.title}`} className="py-3">
                <button
                  type="button"
                  onClick={() => onOpenUrl(anchor.url)}
                  className="inline-flex items-center gap-1 text-left text-[13px] font-medium text-[#1E435A] underline decoration-[#1E435A]/35 underline-offset-2 hover:decoration-[#1E435A] cursor-pointer"
                >
                  {anchor.title}
                  <ArrowUpRight size={13} strokeWidth={1.6} />
                </button>
                <div className="mt-1 text-xs text-[#766D62]">
                  {anchor.sourceClassLabel} · {anchor.label}
                  {anchor.fixture ? " · 演示数据，非实时检索" : ""}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-[#4A433A]">{anchor.excerpt}</div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </SlideOverSheet>
  );
}

export function ConnectorSheet({
  open,
  onClose,
  current,
  hasEnvSecret,
  connectorInfo,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  current: ZhihuRuntimeConfig | null;
  hasEnvSecret: boolean;
  connectorInfo: ReviewResult["connector"] | null;
  onSave: (next: ZhihuRuntimeConfig | null) => void;
}) {
  const [secret, setSecret] = useState(current?.accessSecret ?? "");
  const [apiBase, setApiBase] = useState(current?.apiBase ?? "https://developer.zhihu.com");
  const [model, setModel] = useState(current?.zhidaModel ?? "zhida-fast-1p5");

  useEffect(() => {
    if (open) {
      setSecret(current?.accessSecret ?? "");
      setApiBase(current?.apiBase ?? "https://developer.zhihu.com");
      setModel(current?.zhidaModel ?? "zhida-fast-1p5");
    }
  }, [open, current]);

  return (
    <SlideOverSheet
      open={open}
      onClose={onClose}
      title="知乎依据连接"
      description="密钥只保存在本机，不会写入任何仓库或导出文件。未连接时，依据区会明确标注为演示数据。"
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={() => onSave(null)}>
            断开，改用演示数据
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              onSave({ accessSecret: secret.trim(), apiBase: apiBase.trim(), zhidaModel: model.trim() })
            }
          >
            保存并重新审查
          </Button>
        </>
      }
    >
      <p className="text-xs text-[#766D62]">
        当前状态：{connectorInfo?.label ?? "未读取"}
        {hasEnvSecret ? "（已读取本机环境配置）" : ""}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[#766D62]">
        连接后只会把规则里的检索词发给知乎，不会发送待审材料原文。
      </p>

      <label className={`${ui.label} mt-4`} htmlFor="zh-secret">
        知乎开放平台密钥
      </label>
      <input
        id="zh-secret"
        className={ui.input}
        type="password"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        placeholder="在知乎开放平台申请的访问密钥"
      />
      <label className={`${ui.label} mt-4`} htmlFor="zh-base">
        接口地址
      </label>
      <input id="zh-base" className={ui.input} value={apiBase} onChange={(e) => setApiBase(e.target.value)} />
      <label className={`${ui.label} mt-4`} htmlFor="zh-model">
        知乎直答模型档位
      </label>
      <input id="zh-model" className={ui.input} value={model} onChange={(e) => setModel(e.target.value)} />
    </SlideOverSheet>
  );
}
