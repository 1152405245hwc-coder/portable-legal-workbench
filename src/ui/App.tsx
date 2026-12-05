import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { answersFromSteps, buildWorkspace, GRILL_QUESTIONS } from "../lib/grill";
import {
  DEMO_DISCLAIMER,
  STATUS_LABEL,
  type PackSummary,
  type ReviewResult,
  type WorkCard,
  type WorkStatus,
  type WorkspaceConfig,
  type ZhihuRuntimeConfig,
} from "../lib/types";
import { getBridge, type WorkbenchBridge } from "./bridge";

const STORAGE_KEY = "plw.workspace.v2";
const ZHIHU_STORAGE_KEY = "plw.zhihu.v1";

export function App() {
  const bridge = useMemo(() => getBridge(), []);
  const [packs, setPacks] = useState<PackSummary[]>([]);
  const [review, setReview] = useState<ReviewResult | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceConfig | null>(null);
  const [zhihuConfig, setZhihuConfig] = useState<ZhihuRuntimeConfig | null>(() => readZhihuConfig());
  const [hasEnvSecret, setHasEnvSecret] = useState(false);
  const [packId, setPackId] = useState("public-materials");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<WorkStatus | "open">("open");
  const [grill, setGrill] = useState(false);
  const [connectorModal, setConnectorModal] = useState(false);
  const [customByPack, setCustomByPack] = useState<Record<string, { title: string; body: string }>>({});
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    const stored = readWorkspace();
    setWorkspace(stored);
    const initial = stored?.activePackId ?? "public-materials";
    setPackId(initial);
    if (stored?.displayPreference === "all") {
      setFilter("open");
    }
    void bridge.envStatus?.().then((res) => setHasEnvSecret(Boolean(res?.hasEnvSecret)));
    void runReview(bridge, initial, stored, null, zhihuConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge]);

  async function runReview(
    activeBridge: WorkbenchBridge,
    targetPackId: string,
    ws: WorkspaceConfig | null,
    customSample: { title?: string; body: string } | null,
    zConfig: ZhihuRuntimeConfig | null,
  ) {
    setLoading(true);
    setError(null);
    try {
      const payload = await activeBridge.review({
        packId: targetPackId,
        connectors: ws?.connectors,
        focus: ws?.riskFocus,
        jurisdiction: ws?.jurisdiction,
        reader: ws?.reader,
        customSample,
        zhihuConfig: zConfig,
        includeAutoPreview: Boolean(ws?.customPreviewIndustry),
      });
      setPacks(payload.packs);
      setReview(payload.review);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "审查包读取失败");
    } finally {
      setLoading(false);
    }
  }

  const cards = review?.cards ?? [];
  const openCards = cards.filter((card) => card.status !== "pass");
  const passed = cards.filter((card) => card.status === "pass");
  const visible = useMemo(() => {
    if (filter === "open") return openCards;
    return cards.filter((card) => card.status === filter);
  }, [cards, filter, openCards]);

  async function choosePack(nextId: string) {
    setFilter("open");
    setPackId(nextId);
    setNotice(null);
    await runReview(bridge, nextId, workspace, customByPack[nextId] ?? null, zhihuConfig);
  }

  async function applyWorkspace(config: WorkspaceConfig) {
    setWorkspace(config);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    setGrill(false);
    setFilter("open");
    setPackId(config.activePackId);
    setNotice(`工作区已按 Grill Me 生成：${config.roleLabel} · ${config.outputLabel}`);
    await runReview(
      bridge,
      config.activePackId,
      config,
      customByPack[config.activePackId] ?? null,
      zhihuConfig,
    );
  }

  async function save(format: "md" | "doc") {
    if (!review) return;
    const ext = format === "doc" ? "doc" : "md";
    const result = await bridge.saveMemo({
      review,
      reader: workspace?.reader ?? "counsel",
      format,
      filename: `审查底稿-${review.pack.id}.${ext}`,
    });
    if (result.saved) {
      setNotice(
        result.path
          ? `已保存底稿：${result.path}`
          : `已导出${format === "doc" ? " Word 文档" : " Markdown 底稿"}（审查底稿-${review.pack.id}.${ext}）`,
      );
    }
  }

  async function applyCustomSample(title: string, body: string) {
    const next = { ...customByPack, [packId]: { title, body } };
    setCustomByPack(next);
    setEditorOpen(false);
    setNotice("已对自定义文本运行本包规则审查。");
    await runReview(bridge, packId, workspace, { title, body }, zhihuConfig);
  }

  async function resetCustomSample() {
    const next = { ...customByPack };
    delete next[packId];
    setCustomByPack(next);
    setEditorOpen(false);
    setNotice("已恢复内置虚构演示样本。");
    await runReview(bridge, packId, workspace, null, zhihuConfig);
  }

  async function saveZhihuConfig(next: ZhihuRuntimeConfig | null) {
    setZhihuConfig(next);
    if (next?.accessSecret?.trim()) {
      window.localStorage.setItem(ZHIHU_STORAGE_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(ZHIHU_STORAGE_KEY);
    }
    setConnectorModal(false);
    setNotice(next?.accessSecret?.trim() ? "已更新知乎连接器配置并重新拉取依据。" : "已切换回演示夹具模式。");
    await runReview(bridge, packId, workspace, customByPack[packId] ?? null, next);
  }

  const active = packs.find((pack) => pack.id === packId);

  return (
    <div className="app">
      <header className="top">
        <span className="mark">审</span>
        <span className="name">可平移法务台</span>
        <span className="pack-name">{active?.title ?? "工作台"}</span>
        <span className="mode-pill">
          {bridge.shell === "desktop" ? "本机窗口" : "Web 在线体验"}
        </span>
        <span className="spacer" />
        <button className="btn" type="button" onClick={() => setConnectorModal(true)}>
          {review?.connector.mode === "live" ? "知乎：已实时接入" : "连接器"}
        </button>
        <button className="btn" type="button" onClick={() => setGrill(true)}>
          Grill Me
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => void save("doc")}
          disabled={!review || loading}
        >
          导出 Word
        </button>
        <button
          className="btn primary"
          type="button"
          onClick={() => void save("md")}
          disabled={!review || loading}
        >
          保存底稿
        </button>
      </header>

      <div className="frame">
        <aside className="side">
          <h2>工作流包</h2>
          {packs.map((pack) => (
            <button
              key={pack.id}
              type="button"
              className={pack.id === packId ? "pack active" : "pack"}
              onClick={() => void choosePack(pack.id)}
            >
              <strong>{pack.title}</strong>
              <small>
                {pack.engine === "preview"
                  ? "预览，不审查"
                  : customByPack[pack.id]
                    ? `${customByPack[pack.id].title || "自定义文本"} · 已修改`
                    : pack.sampleTitle}
                {workspace?.previewPackId === pack.id && pack.engine === "preview" ? " · 已挂上" : ""}
              </small>
            </button>
          ))}
          <p className="note">
            依据层：{review?.connector.label ?? "正在读取"}
            {workspace ? `。不确定项：${workspace.uncertaintyPolicy}` : ""}
          </p>
          {workspace ? (
            <p className="note">
              {workspace.audienceNote}
              <br />
              排序侧重：{workspace.taskLabel}
              <br />
              默认展开：{workspace.displayPreference === "all" ? "全量列表" : "例外优先"}
            </p>
          ) : null}
          {workspace?.materialNote ? <p className="note">{workspace.materialNote}</p> : null}
          {workspace?.jurisdictionNote ? <p className="note">{workspace.jurisdictionNote}</p> : null}
          {bridge.shell === "web" ? (
            <p className="note">
              Web 静态版在浏览器本地执行 YAML 清单规则。点击顶部「连接器」填入 ZHIHU_ACCESS_SECRET，即可在浏览器直连实时知乎搜索与直答。
            </p>
          ) : null}
        </aside>

        <main className="main">
          <p className="disclaimer">{DEMO_DISCLAIMER}</p>
          {notice ? <p className="notice">{notice}</p> : null}
          {loading ? <p>正在读取审查包并核对依据。</p> : null}
          {error ? (
            <p className="error">
              {error}{" "}
              <button
                className="btn"
                type="button"
                onClick={() =>
                  void runReview(
                    bridge,
                    packId,
                    workspace,
                    customByPack[packId] ?? null,
                    zhihuConfig,
                  )
                }
              >
                重试
              </button>
            </p>
          ) : null}
          {review && !loading ? (
            <Cockpit
              review={review}
              filter={filter}
              setFilter={setFilter}
              visible={visible}
              passed={passed}
              autoExpandPassed={workspace?.displayPreference === "all"}
              editorOpen={editorOpen}
              setEditorOpen={setEditorOpen}
              hasCustomSample={Boolean(customByPack[packId])}
              onApplyCustom={(title, body) => void applyCustomSample(title, body)}
              onResetCustom={() => void resetCustomSample()}
              onOpen={(url) => void bridge.openExternal(url)}
              onSave={() => void save("md")}
            />
          ) : null}
        </main>
      </div>

      {grill ? (
        <Grill
          onClose={() => setGrill(false)}
          onApply={(config) => void applyWorkspace(config)}
        />
      ) : null}
      {connectorModal ? (
        <ConnectorModal
          current={zhihuConfig}
          hasEnvSecret={hasEnvSecret}
          connectorInfo={review?.connector ?? null}
          onClose={() => setConnectorModal(false)}
          onSave={(next) => void saveZhihuConfig(next)}
        />
      ) : null}
    </div>
  );
}

function Cockpit({
  review,
  filter,
  setFilter,
  visible,
  passed,
  autoExpandPassed,
  editorOpen,
  setEditorOpen,
  hasCustomSample,
  onApplyCustom,
  onResetCustom,
  onOpen,
  onSave,
}: {
  review: ReviewResult;
  filter: WorkStatus | "open";
  setFilter: (value: WorkStatus | "open") => void;
  visible: WorkCard[];
  passed: WorkCard[];
  autoExpandPassed: boolean;
  editorOpen: boolean;
  setEditorOpen: (open: boolean) => void;
  hasCustomSample: boolean;
  onApplyCustom: (title: string, body: string) => void;
  onResetCustom: () => void;
  onOpen: (url: string) => void;
  onSave: () => void;
}) {
  return (
    <>
      {review.previewBanner ? <p className="banner">{review.previewBanner}</p> : null}
      {review.connector.notes.length > 0 ? (
        <p className="banner">{review.connector.notes.join("；")}</p>
      ) : null}

      {review.mode === "full" ? (
        <div className="toolbar-row">
          <div className="ledger">
            <Count
              label="阻断"
              value={review.counts.block}
              tone="block"
              on={filter === "block"}
              onClick={() => setFilter(filter === "block" ? "open" : "block")}
            />
            <Count
              label="注意"
              value={review.counts.caution}
              tone="caution"
              on={filter === "caution"}
              onClick={() => setFilter(filter === "caution" ? "open" : "caution")}
            />
            <Count
              label="未核验"
              value={review.counts.unverified}
              tone="unverified"
              on={filter === "unverified"}
              onClick={() => setFilter(filter === "unverified" ? "open" : "unverified")}
            />
            <Count
              label="通过"
              value={review.counts.pass}
              tone="pass"
              on={filter === "pass"}
              onClick={() => setFilter(filter === "pass" ? "open" : "pass")}
            />
          </div>
          <div className="sample-actions">
            <button
              className="btn"
              type="button"
              onClick={() => setEditorOpen(!editorOpen)}
            >
              {editorOpen ? "收起材料输入" : "粘贴 / 上传待审文本"}
            </button>
            {hasCustomSample ? (
              <button className="btn" type="button" onClick={onResetCustom}>
                恢复内置样本
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="ledger">
          <span className="label">未审查 {review.cards.length}</span>
        </p>
      )}

      {review.mode === "full" && editorOpen ? (
        <MaterialEditor
          initialTitle={review.sample?.title ?? ""}
          initialBody={review.sample?.body ?? ""}
          onApply={onApplyCustom}
          onCancel={() => setEditorOpen(false)}
        />
      ) : null}

      {visible.length === 0 ? (
        <p>这一档没有条目。</p>
      ) : (
        visible.map((card) => (
          <Card key={card.id} card={card} onOpen={onOpen} onSave={onSave} />
        ))
      )}

      {filter === "open" && passed.length > 0 ? (
        <details className="folded" open={autoExpandPassed}>
          <summary>通过项 {passed.length} 条，{autoExpandPassed ? "已按工作区偏好展开" : "默认折叠"}</summary>
          <div style={{ padding: "0 12px 8px" }}>
            {passed.map((card) => (
              <Card key={card.id} card={card} onOpen={onOpen} onSave={onSave} />
            ))}
          </div>
        </details>
      ) : null}

      {review.zhida ? (
        <section className="card zhida-box">
          <div className="card-head">
            <h3>知乎直答参考摘要</h3>
            <span className="badge">{review.zhida.label}</span>
          </div>
          <p className="body">{review.zhida.excerpt}</p>
          <p className="anchor">
            <button type="button" onClick={() => onOpen(review.zhida!.url)}>
              {review.zhida.title}
            </button>
            <span className="meta">社区直答仅作观点对照，不构成法律结论。</span>
          </p>
        </section>
      ) : null}

      {review.sample ? (
        <section className="sample" id="sample">
          <div className="sample-head">
            <h3>{review.sample.title}</h3>
            <span className="meta">
              {review.sample.isCustom ? "自定义测试文本 · 仅在本地规则引擎运行" : "虚构样本 · 证据摘录来自这里"}
            </span>
          </div>
          <pre>{review.sample.body}</pre>
        </section>
      ) : (
        <p id="checklist" className="meta">
          这个预览包没有审查样本，只展示检查项结构与依据入口。
        </p>
      )}
    </>
  );
}

function MaterialEditor({
  initialTitle,
  initialBody,
  onApply,
  onCancel,
}: {
  initialTitle: string;
  initialBody: string;
  onApply: (title: string, body: string) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setTitle(file.name.replace(/\.(md|txt)$/i, ""));
        setBody(reader.result);
      }
    };
    reader.readAsText(file, "utf8");
  }

  return (
    <section className="editor-card">
      <div className="editor-head">
        <strong>粘贴或上传待审文本（仅限虚构或公开演示材料）</strong>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            style={{ display: "none" }}
            onChange={handleFile}
          />
          <button
            className="btn"
            type="button"
            onClick={() => fileRef.current?.click()}
          >
            上传 .txt / .md
          </button>
        </div>
      </div>
      <input
        className="input"
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="材料标题（例如：虚构测试稿）"
      />
      <textarea
        className="textarea"
        rows={7}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="粘贴需要按当前工作流包检查的文本，例如包含「全网第一」「绝对安全」「替代律师」「第 99 条」等..."
      />
      <div className="editor-actions">
        <span className="meta">请勿输入真实公司制度、未公开数据或客户材料。</span>
        <div className="sample-actions">
          <button className="btn" type="button" onClick={onCancel}>
            取消
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={!body.trim()}
            onClick={() => onApply(title, body)}
          >
            运行本包审查
          </button>
        </div>
      </div>
    </section>
  );
}

function Count({
  label,
  value,
  tone,
  on,
  onClick,
}: {
  label: string;
  value: number;
  tone: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={on ? "on" : ""} onClick={onClick}>
      <span className={`tone-${tone}`}>{label}</span>
      <span className={`n tone-${tone}`}>{String(value).padStart(2, "0")}</span>
    </button>
  );
}

function Card({
  card,
  onOpen,
  onSave,
}: {
  card: WorkCard;
  onOpen: (url: string) => void;
  onSave: () => void;
}) {
  return (
    <article className="card">
      <div className="card-head">
        <h3>{card.title}</h3>
        <span className={`badge ${card.status}`}>{STATUS_LABEL[card.status]}</span>
      </div>
      {card.evidence.reason ? (
        <p className="reason">{card.evidence.reason}</p>
      ) : (
        <p className="body">{card.evidence.rationale}</p>
      )}
      <p className="field">证据</p>
      <p className="excerpt">{card.evidence.excerpt}</p>
      <p className="field">出处</p>
      {card.source_anchor.length === 0 ? <p className="meta">没有可点回的出处。</p> : null}
      {card.source_anchor.map((anchor) => (
        <p className="anchor" key={`${card.id}-${anchor.url}-${anchor.title}`}>
          <button type="button" onClick={() => onOpen(anchor.url)}>
            {anchor.title}
          </button>
          <span className="meta">
            {anchor.sourceClassLabel} · {anchor.label}
            {anchor.fixture ? " · 不是实时检索" : ""}
          </span>
          <span className="meta">{anchor.excerpt}</span>
        </p>
      ))}
      <p className="field">底稿与材料</p>
      {card.artifacts.map((artifact) => (
        <p className="artifact" key={artifact.href}>
          {artifact.kind === "memo" ? (
            <button type="button" onClick={onSave}>
              {artifact.title}
            </button>
          ) : artifact.href.startsWith("#") ? (
            <a className="text-link" href={artifact.href}>
              {artifact.title}
            </a>
          ) : (
            <span>{artifact.title}</span>
          )}
        </p>
      ))}
    </article>
  );
}

function Grill({
  onClose,
  onApply,
}: {
  onClose: () => void;
  onApply: (config: WorkspaceConfig) => void;
}) {
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [jurisdiction, setJurisdiction] = useState<"CN" | "other">("CN");
  const [config, setConfig] = useState<WorkspaceConfig | null>(null);
  const question = GRILL_QUESTIONS[step];
  const selected = question ? picks[question.id] : undefined;

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-labelledby="grill-title">
        <p className="field">
          {config ? "工作区配置已生成" : `Grill Me 问诊 · ${step + 1} / ${GRILL_QUESTIONS.length}`}
        </p>
        <h2 id="grill-title">{config ? "可平移工作区配置预览" : question?.prompt}</h2>
        <p className="meta">
          {config
            ? "同一套工作台将按这份配置切换包、依据层与默认展开偏好。"
            : question?.help}
        </p>

        {config ? (
          <dl className="config">
            <div>
              <dt>推荐包</dt>
              <dd>{config.activePackId}</dd>
            </div>
            <div>
              <dt>引擎状态</dt>
              <dd>{config.engine === "preview" ? "仅预览清单（不运行审查）" : "规则清单审查"}</dd>
            </div>
            <div>
              <dt>使用视角</dt>
              <dd>{config.roleLabel} · {config.outputLabel}</dd>
            </div>
            <div>
              <dt>优先检查</dt>
              <dd>{config.taskLabel}</dd>
            </div>
            <div>
              <dt>依据连接器</dt>
              <dd>{config.connectors.join(" + ")}</dd>
            </div>
            <div>
              <dt>结果展示</dt>
              <dd>{config.displayPreference === "all" ? "全量展开" : "例外优先（折叠通过项）"}</dd>
            </div>
            <div>
              <dt>不确定项</dt>
              <dd>{config.uncertaintyPolicy}</dd>
            </div>
          </dl>
        ) : (
          <>
            {question?.options.map((option) => (
              <button
                key={option.value}
                type="button"
                className={selected === option.value ? "choice on" : "choice"}
                onClick={() =>
                  setPicks((current) => ({ ...current, [question.id]: option.value }))
                }
              >
                <strong>{option.label}</strong>
                {option.detail ? <span className="meta">{option.detail}</span> : null}
              </button>
            ))}
            {question?.id === "uncertainty" ? (
              <div className="jurisdiction-row">
                <span className="meta">适用法域：</span>
                <button
                  type="button"
                  className={jurisdiction === "CN" ? "btn primary" : "btn"}
                  onClick={() => setJurisdiction("CN")}
                >
                  中国大陆
                </button>
                <button
                  type="button"
                  className={jurisdiction === "other" ? "btn primary" : "btn"}
                  onClick={() => setJurisdiction("other")}
                >
                  其他法域（命中标未核验）
                </button>
              </div>
            ) : null}
          </>
        )}

        <div className="dialog-actions">
          <button
            className="btn"
            type="button"
            onClick={() => {
              if (config) {
                setConfig(null);
                setStep(0);
                setPicks({});
                return;
              }
              if (step === 0) onClose();
              else setStep(step - 1);
            }}
          >
            {config ? "重新问诊" : step === 0 ? "关闭" : "上一题"}
          </button>
          {config ? (
            <button className="btn primary" type="button" onClick={() => onApply(config)}>
              应用到工作台
            </button>
          ) : (
            <button
              className="btn primary"
              type="button"
              disabled={!selected}
              onClick={() => {
                if (!question || !selected) return;
                if (step < GRILL_QUESTIONS.length - 1) {
                  setStep(step + 1);
                  return;
                }
                setConfig(buildWorkspace(answersFromSteps(picks, jurisdiction)));
              }}
            >
              {step === GRILL_QUESTIONS.length - 1 ? "生成工作区配置" : "下一题"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ConnectorModal({
  current,
  hasEnvSecret,
  connectorInfo,
  onClose,
  onSave,
}: {
  current: ZhihuRuntimeConfig | null;
  hasEnvSecret: boolean;
  connectorInfo: ReviewResult["connector"] | null;
  onClose: () => void;
  onSave: (next: ZhihuRuntimeConfig | null) => void;
}) {
  const [secret, setSecret] = useState(current?.accessSecret ?? "");
  const [apiBase, setApiBase] = useState(current?.apiBase ?? "https://developer.zhihu.com");
  const [model, setModel] = useState(current?.zhidaModel ?? "zhida-fast-1p5");

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-labelledby="conn-title">
        <p className="field">知乎数据开放平台连接器</p>
        <h2 id="conn-title">实时检索与直答配置</h2>
        <p className="meta">
          当前状态：{connectorInfo?.label ?? "未读取"}
          {hasEnvSecret ? "（已检测到本机 .env.local 凭证）" : ""}。
          密钥仅保存在本机浏览器/客户端会话，绝不会写入公开仓库。
        </p>

        <label className="field" htmlFor="zhihu-secret">
          ZHIHU_ACCESS_SECRET（留空则使用本机 .env.local 或演示夹具）
        </label>
        <input
          id="zhihu-secret"
          className="input"
          type="password"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          placeholder="填写知乎 Access Secret"
        />

        <label className="field" htmlFor="zhihu-base">
          ZHIHU_API_BASE（默认 https://developer.zhihu.com）
        </label>
        <input
          id="zhihu-base"
          className="input"
          type="text"
          value={apiBase}
          onChange={(e) => setApiBase(e.target.value)}
        />

        <label className="field" htmlFor="zhihu-model">
          直答模型
        </label>
        <input
          id="zhihu-model"
          className="input"
          type="text"
          value={model}
          onChange={(e) => setModel(e.target.value)}
        />

        <div className="dialog-actions">
          <button className="btn" type="button" onClick={onClose}>
            取消
          </button>
          <div className="sample-actions">
            <button className="btn" type="button" onClick={() => onSave(null)}>
              清除密钥并用夹具
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() =>
                onSave({
                  accessSecret: secret.trim(),
                  apiBase: apiBase.trim(),
                  zhidaModel: model.trim(),
                })
              }
            >
              保存并重跑审查
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function readWorkspace(): WorkspaceConfig | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceConfig;
    if (parsed?.generatedBy !== "grill-me") return null;
    return parsed;
  } catch {
    return null;
  }
}

function readZhihuConfig(): ZhihuRuntimeConfig | null {
  try {
    const raw = window.localStorage.getItem(ZHIHU_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ZhihuRuntimeConfig;
  } catch {
    return null;
  }
}
