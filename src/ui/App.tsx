import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentType } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSearch,
  FileText,
  Layers,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sprout,
  Upload,
  X,
} from "lucide-react";
import { answersFromSteps, buildWorkspace, type GrillAnswers } from "../lib/grill";
import { buildHighlightedSegments, guidanceFor } from "../lib/guidance";
import { buildSeedBlueprint, renderSeedYaml, type SeedBlueprint } from "../lib/seed";
import {
  DEMO_DISCLAIMER,
  MANUAL_REVIEW,
  STATUS_LABEL,
  type LoadedPack,
  type PackSummary,
  type ReviewFinding,
  type ReviewResult,
  type RiskFocus,
  type WorkCard,
  type WorkStatus,
  type WorkspaceConfig,
  type ZhihuRuntimeConfig,
} from "../lib/types";
import { getBridge, type WorkbenchBridge } from "./bridge";
import { Badge, Button, SlideOverSheet, type BadgeTone } from "./primitives";

type ViewKey = "review" | "onboarding" | "blueprint";

const STORAGE_KEY = "plw.workspace.v4";
const ZHIHU_STORAGE_KEY = "plw.zhihu.v1";

const NAV_ITEMS: Array<{
  key: ViewKey;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { key: "review", label: "审查工作台", icon: FileSearch },
  { key: "onboarding", label: "30 秒公司接入", icon: Sprout },
  { key: "blueprint", label: "接入包与连接器", icon: Layers },
];

const SCENARIO_HINTS: Record<string, string> = {
  "public-materials": "演示场景：检查对外宣传稿里的「全网第一」「绝对安全」「自填条号」等常见坑，零法律基础也能看懂。",
  "ai-product-compliance": "演示场景：检查 AI 产品说明里的「替代律师」「默认读剪贴板」「不做生成标识」等红线。",
  "medicine-claims": "跨行业预览：展示切换医药行业时同一工作台如何只挂载预览清单，明确不越界跑引擎。",
  "auto-compliance-preview": "跨行业预览：根据接入问诊动态生成的智能汽车宣传合规预览清单。",
};

function badgeToneFor(status: WorkStatus): BadgeTone {
  if (status === "block") return "danger";
  if (status === "caution") return "warning";
  if (status === "pass") return "success";
  return "unverified";
}

export function App() {
  const bridge = useMemo(() => getBridge(), []);
  const allPackDetails = useMemo(() => bridge.inspectPacks(), [bridge]);

  const [view, setView] = useState<ViewKey>("review");
  const [packs, setPacks] = useState<PackSummary[]>([]);
  const [review, setReview] = useState<ReviewResult | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceConfig | null>(null);
  const [zhihuConfig, setZhihuConfig] = useState<ZhihuRuntimeConfig | null>(() => readZhihuConfig());
  const [hasEnvSecret, setHasEnvSecret] = useState(false);
  const [packId, setPackId] = useState("public-materials");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<WorkStatus | "open">("open");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [connectorOpen, setConnectorOpen] = useState(false);
  const [detailCard, setDetailCard] = useState<WorkCard | null>(null);
  const [soilName, setSoilName] = useState("通用演示土壤（可适配不同公司）");
  const [customByPack, setCustomByPack] = useState<Record<string, { title: string; body: string }>>({});

  function showToast(msg: string) {
    setToastMsg(msg);
  }

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const stored = readWorkspace();
    setWorkspace(stored);
    const initial = stored?.activePackId ?? "public-materials";
    setPackId(initial);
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
      const firstOpen = payload.review.cards.find((c) => c.status !== "pass")?.id ?? null;
      setSelectedFindingId(firstOpen);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "审查包读取失败");
    } finally {
      setLoading(false);
    }
  }

  async function choosePack(nextId: string, goReview = false) {
    setFilter("open");
    setPackId(nextId);
    if (goReview) setView("review");
    await runReview(bridge, nextId, workspace, customByPack[nextId] ?? null, zhihuConfig);
  }

  async function applyWorkspace(config: WorkspaceConfig, companyLabel: string) {
    setWorkspace(config);
    if (companyLabel.trim()) setSoilName(companyLabel.trim());
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    setFilter("open");
    setPackId(config.activePackId);
    setView("review");
    showToast(`已为你生成「${companyLabel || config.roleLabel}」专属工作台`);
    await runReview(
      bridge,
      config.activePackId,
      config,
      customByPack[config.activePackId] ?? null,
      zhihuConfig,
    );
  }

  async function saveMemo(format: "md" | "doc") {
    if (!review) return;
    const ext = format === "doc" ? "doc" : "md";
    const result = await bridge.saveMemo({
      review,
      reader: workspace?.reader ?? "counsel",
      format,
      filename: `审查底稿-${review.pack.id}.${ext}`,
    });
    if (result.saved) {
      showToast(
        result.path
          ? `已保存至 ${result.path}`
          : `已导出审查底稿-${review.pack.id}.${ext}`,
      );
    }
  }

  const blueprint = useMemo(
    () =>
      buildSeedBlueprint(
        workspace,
        packId,
        review?.connector.mode ?? "fixture",
        soilName,
      ),
    [workspace, packId, review?.connector.mode, soilName],
  );

  async function exportSeedYaml(targetBlueprint: SeedBlueprint = blueprint) {
    const content = renderSeedYaml(targetBlueprint);
    const result = await bridge.saveText({
      title: "导出公司接入种子包 (fde-seed.yaml)",
      filename: "fde-seed.yaml",
      content,
      mime: "text/yaml;charset=utf-8",
    });
    if (result.saved) {
      showToast(result.path ? `已导出 ${result.path}` : "已导出公司接入包 fde-seed.yaml");
    }
  }

  async function applyCustomSample(title: string, body: string) {
    const next = { ...customByPack, [packId]: { title, body } };
    setCustomByPack(next);
    setEditorOpen(false);
    setView("review");
    showToast("已对粘贴/上传文本运行当前工作流包审查");
    await runReview(bridge, packId, workspace, { title, body }, zhihuConfig);
  }

  async function resetCustomSample() {
    const next = { ...customByPack };
    delete next[packId];
    setCustomByPack(next);
    setEditorOpen(false);
    showToast("已恢复内置演示样本");
    await runReview(bridge, packId, workspace, null, zhihuConfig);
  }

  async function saveZhihuConfig(next: ZhihuRuntimeConfig | null) {
    setZhihuConfig(next);
    if (next?.accessSecret?.trim()) {
      window.localStorage.setItem(ZHIHU_STORAGE_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(ZHIHU_STORAGE_KEY);
    }
    setConnectorOpen(false);
    showToast(next?.accessSecret?.trim() ? "已启用实时知乎检索与直答" : "已切回演示夹具模式");
    await runReview(bridge, packId, workspace, customByPack[packId] ?? null, next);
  }

  const activePack = packs.find((p) => p.id === packId);
  const exceptionCount = review
    ? review.counts.block + review.counts.caution + review.counts.unverified
    : 0;

  return (
    <div className="plw-shell">
      {/* T3-Inspired Minimal Light Rail */}
      <aside className="plw-rail">
        <div className="plw-rail-brand">
          <div className="plw-brand-mark">
            <ShieldCheck size={16} strokeWidth={1.8} />
          </div>
          <div className="plw-brand-name">可平移法务台</div>
        </div>

        <nav className="plw-rail-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.key;
            const badge =
              item.key === "review" && review?.mode === "full" && exceptionCount > 0
                ? exceptionCount
                : null;
            return (
              <button
                key={item.key}
                type="button"
                className={active ? "plw-nav-item active" : "plw-nav-item"}
                onClick={() => setView(item.key)}
              >
                <span className="plw-nav-label">
                  <Icon size={16} strokeWidth={1.6} />
                  <span>{item.label}</span>
                </span>
                {badge !== null ? (
                  <span className={(review?.counts.block ?? 0) > 0 ? "plw-nav-pill danger" : "plw-nav-pill"}>
                    {badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          <div className="plw-nav-section-title">快速切换行业包</div>
          {packs.map((pack) => (
            <button
              key={pack.id}
              type="button"
              className={pack.id === packId && view === "review" ? "plw-nav-item active" : "plw-nav-item"}
              onClick={() => void choosePack(pack.id, true)}
            >
              <span className="plw-nav-label">
                <FileText size={14} strokeWidth={1.6} />
                <span>{pack.title}</span>
              </span>
              {pack.engine === "preview" ? <span className="plw-nav-pill">预览</span> : null}
            </button>
          ))}
        </nav>

        <div className="plw-rail-foot">
          <div className="plw-rail-foot-row">
            <span>知乎依据连接器</span>
            <button
              type="button"
              onClick={() => setConnectorOpen(true)}
              style={{
                border: 0,
                background: "none",
                padding: 0,
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                color: "#111827",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              <span className={review?.connector.mode === "live" ? "plw-status-dot live" : "plw-status-dot"} />
              {review?.connector.mode === "live" ? "实时接入" : "演示夹具"}
            </button>
          </div>
          <div className="plw-rail-sub">
            {bridge.shell === "desktop" ? "本机桌面窗口" : "Web 在线体验"} · {soilName.slice(0, 12)}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="plw-main-col">
        <header className="plw-topbar">
          <div className="plw-topbar-left">
            <span className="plw-topbar-title">
              {NAV_ITEMS.find((n) => n.key === view)?.label}
            </span>
            <span className="plw-topbar-sub">
              {activePack ? `· ${activePack.title}` : ""}
            </span>
          </div>
          <div className="plw-topbar-actions">
            {view !== "onboarding" ? (
              <Button size="sm" variant="primary" onClick={() => setView("onboarding")}>
                <Sprout size={14} strokeWidth={1.7} />
                为公司定制工作台
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" onClick={() => void saveMemo("doc")} disabled={!review || loading}>
              <Download size={14} strokeWidth={1.6} />
              导出 Word
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void saveMemo("md")} disabled={!review || loading}>
              保存 .md
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="刷新"
              disabled={loading}
              onClick={() => void runReview(bridge, packId, workspace, customByPack[packId] ?? null, zhihuConfig)}
            >
              <RefreshCw size={14} strokeWidth={1.6} />
            </Button>
          </div>
        </header>

        <main className="plw-main">
          <div className="plw-container">
            {error ? <p className="plw-banner">{error}</p> : null}

            {view === "review" ? (
              <SplitReviewView
                packs={packs}
                packId={packId}
                review={review}
                loading={loading}
                filter={filter}
                setFilter={setFilter}
                selectedFindingId={selectedFindingId}
                setSelectedFindingId={setSelectedFindingId}
                workspace={workspace}
                hasCustomSample={Boolean(customByPack[packId])}
                showGuide={showGuide}
                onHideGuide={() => setShowGuide(false)}
                onSelectPack={(id) => void choosePack(id, false)}
                onOpenEditor={() => setEditorOpen(true)}
                onResetCustom={() => void resetCustomSample()}
                onInspectCard={setDetailCard}
                onOpenOnboarding={() => setView("onboarding")}
                onOpenUrl={(url) => void bridge.openExternal(url)}
              />
            ) : null}

            {view === "onboarding" ? (
              <GuidedOnboardingView
                initialSoil={soilName}
                connectorMode={review?.connector.mode ?? "fixture"}
                onApply={(cfg, label) => void applyWorkspace(cfg, label)}
                onExportSeed={(bp) => void exportSeedYaml(bp)}
              />
            ) : null}

            {view === "blueprint" ? (
              <BlueprintAndConnectorsView
                packDetails={allPackDetails}
                activePackId={packId}
                blueprint={blueprint}
                review={review}
                hasEnvSecret={hasEnvSecret}
                onActivatePack={(id) => void choosePack(id, true)}
                onOpenConfig={() => setConnectorOpen(true)}
                onExportSeed={() => void exportSeedYaml()}
              />
            ) : null}
          </div>
        </main>
      </div>

      <MaterialEditorSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        initialTitle={review?.sample?.title ?? ""}
        initialBody={review?.sample?.body ?? ""}
        onApply={(title, body) => void applyCustomSample(title, body)}
      />

      <CardDetailSheet
        card={detailCard}
        onClose={() => setDetailCard(null)}
        onOpenUrl={(url) => void bridge.openExternal(url)}
        onSaveMemo={() => void saveMemo("md")}
      />

      <ConnectorSheet
        open={connectorOpen}
        onClose={() => setConnectorOpen(false)}
        current={zhihuConfig}
        hasEnvSecret={hasEnvSecret}
        connectorInfo={review?.connector ?? null}
        onSave={(next) => void saveZhihuConfig(next)}
      />

      {toastMsg ? <div className="plw-toast">{toastMsg}</div> : null}
    </div>
  );
}

function SplitReviewView({
  packs,
  packId,
  review,
  loading,
  filter,
  setFilter,
  selectedFindingId,
  setSelectedFindingId,
  workspace,
  hasCustomSample,
  showGuide,
  onHideGuide,
  onSelectPack,
  onOpenEditor,
  onResetCustom,
  onInspectCard,
  onOpenOnboarding,
  onOpenUrl,
}: {
  packs: PackSummary[];
  packId: string;
  review: ReviewResult | null;
  loading: boolean;
  filter: WorkStatus | "open";
  setFilter: (v: WorkStatus | "open") => void;
  selectedFindingId: string | null;
  setSelectedFindingId: (id: string | null) => void;
  workspace: WorkspaceConfig | null;
  hasCustomSample: boolean;
  showGuide: boolean;
  onHideGuide: () => void;
  onSelectPack: (id: string) => void;
  onOpenEditor: () => void;
  onResetCustom: () => void;
  onInspectCard: (card: WorkCard) => void;
  onOpenOnboarding: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const docRef = useRef<HTMLDivElement>(null);

  const cards = review?.cards ?? [];
  const findings = review?.findings ?? [];
  const openCards = cards.filter((c) => c.status !== "pass");
  const passed = cards.filter((c) => c.status === "pass");
  const visible =
    filter === "open" ? openCards : cards.filter((c) => c.status === filter);

  const segments = useMemo(
    () => buildHighlightedSegments(review?.sample?.body ?? "", findings),
    [review?.sample?.body, findings],
  );

  function focusFinding(id: string) {
    setSelectedFindingId(id);
    window.setTimeout(() => {
      const el = docRef.current?.querySelector(`[data-finding-id="${id}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 30);
  }

  return (
    <>
      {showGuide ? (
        <div className="plw-guide-strip">
          <div className="plw-guide-steps">
            <span className="plw-guide-step">
              <span className="plw-step-num">1</span>
              <span>选行业场景（或右侧贴入你们的文本）</span>
            </span>
            <span className="plw-meta">→</span>
            <span className="plw-guide-step">
              <span className="plw-step-num">2</span>
              <span>点左侧风险，右侧原文自动高亮并附知乎依据</span>
            </span>
            <span className="plw-meta">→</span>
            <span className="plw-guide-step">
              <span className="plw-step-num">3</span>
              <span>点「30 秒公司接入」生成公司专属配置</span>
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Button size="sm" variant="secondary" onClick={onOpenOnboarding}>
              去配公司土壤 →
            </Button>
            <button
              type="button"
              className="plw-icon-btn"
              aria-label="收起引导"
              onClick={onHideGuide}
            >
              <X size={14} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      ) : null}

      <div className="plw-scenario-bar">
        <div className="plw-pack-tabs">
          {packs.map((pack) => (
            <button
              key={pack.id}
              type="button"
              className={pack.id === packId ? "plw-tab active" : "plw-tab"}
              onClick={() => onSelectPack(pack.id)}
            >
              {pack.title}
              {pack.engine === "preview" ? "（仅预览）" : ""}
            </button>
          ))}
        </div>
        {review?.mode === "full" ? (
          <div style={{ display: "flex", gap: 8 }}>
            <Button size="sm" variant="secondary" onClick={onOpenEditor}>
              <Upload size={13} strokeWidth={1.6} />
              粘贴 / 上传待审文本
            </Button>
            {hasCustomSample ? (
              <Button size="sm" variant="ghost" onClick={onResetCustom}>
                恢复内置样本
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="plw-meta" style={{ margin: "8px 0 0" }}>
        {SCENARIO_HINTS[packId] ?? "已挂载自定义行业工作流包。"}
      </p>

      {review?.previewBanner ? <p className="plw-banner">{review.previewBanner}</p> : null}
      {review?.connector.notes.length ? (
        <p className="plw-banner">{review.connector.notes.join("；")}</p>
      ) : null}

      {loading ? (
        <p className="plw-meta" style={{ padding: "28px 0" }}>
          正在读取检查清单并检索知乎依据...
        </p>
      ) : null}

      {review && !loading ? (
        <>
          {review.mode === "full" ? (
            <div className="plw-kpi-strip" style={{ marginTop: 8 }}>
              <button
                type="button"
                className={filter === "block" ? "plw-kpi-cell active" : "plw-kpi-cell"}
                onClick={() => setFilter(filter === "block" ? "open" : "block")}
              >
                <span className="plw-kpi-label">阻断（建议立即改）</span>
                <span className="plw-kpi-value danger">{String(review.counts.block).padStart(2, "0")}</span>
              </button>
              <button
                type="button"
                className={filter === "caution" ? "plw-kpi-cell active" : "plw-kpi-cell"}
                onClick={() => setFilter(filter === "caution" ? "open" : "caution")}
              >
                <span className="plw-kpi-label">注意（人工复核）</span>
                <span className="plw-kpi-value warning">{String(review.counts.caution).padStart(2, "0")}</span>
              </button>
              <button
                type="button"
                className={filter === "unverified" ? "plw-kpi-cell active" : "plw-kpi-cell"}
                onClick={() => setFilter(filter === "unverified" ? "open" : "unverified")}
              >
                <span className="plw-kpi-label">未核验（不猜条号）</span>
                <span className="plw-kpi-value unverified">{String(review.counts.unverified).padStart(2, "0")}</span>
              </button>
              <button
                type="button"
                className={filter === "pass" ? "plw-kpi-cell active" : "plw-kpi-cell"}
                onClick={() => setFilter(filter === "pass" ? "open" : "pass")}
              >
                <span className="plw-kpi-label">通过（默认折叠）</span>
                <span className="plw-kpi-value success">{String(review.counts.pass).padStart(2, "0")}</span>
              </button>
            </div>
          ) : (
            <div style={{ padding: "14px 0", borderBottom: "1px solid var(--line)" }}>
              <Badge tone="unverified">未审查 · 预览清单 {review.cards.length} 项（不运行判定引擎）</Badge>
            </div>
          )}

          <p className="plw-disclaimer">{DEMO_DISCLAIMER}</p>

          <div className={review.sample ? "plw-split" : ""}>
            {/* Left: Plain-Language Findings Stream */}
            <div>
              <div className="plw-list">
                {visible.length === 0 ? (
                  <p className="plw-meta" style={{ padding: "20px 0" }}>当前筛选档位下没有条目。</p>
                ) : (
                  visible.map((card) => (
                    <FindingRow
                      key={card.id}
                      card={card}
                      selected={selectedFindingId === card.id}
                      onFocus={() => focusFinding(card.id)}
                      onInspect={() => onInspectCard(card)}
                      onOpenUrl={onOpenUrl}
                    />
                  ))
                )}
              </div>

              {filter === "open" && passed.length > 0 ? (
                <details className="plw-folded" open={workspace?.displayPreference === "all"}>
                  <summary>
                    通过项 {passed.length} 条（{workspace?.displayPreference === "all" ? "已按工作区偏好展开" : "默认折叠，点击展开"}）
                  </summary>
                  <div className="plw-list">
                    {passed.map((card) => (
                      <FindingRow
                        key={card.id}
                        card={card}
                        selected={selectedFindingId === card.id}
                        onFocus={() => focusFinding(card.id)}
                        onInspect={() => onInspectCard(card)}
                        onOpenUrl={onOpenUrl}
                      />
                    ))}
                  </div>
                </details>
              ) : null}
            </div>

            {/* Right: Live Highlighted Sample Reader */}
            {review.sample ? (
              <aside className="plw-doc-pane" ref={docRef}>
                <div className="plw-doc-head">
                  <div>
                    <strong style={{ fontSize: 13 }}>{review.sample.title}</strong>
                    <div className="plw-meta">
                      {review.sample.isCustom ? "自定义文本 · 点击高亮可定位左侧风险" : "虚构演示文本 · 点击标色处定位风险"}
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={onOpenEditor}>
                    替换文本
                  </Button>
                </div>

                <div className="plw-doc-body">
                  {segments.map((seg, idx) =>
                    seg.findingId ? (
                      <span
                        key={`${seg.findingId}-${idx}`}
                        data-finding-id={seg.findingId}
                        title={seg.title}
                        onClick={() => setSelectedFindingId(seg.findingId!)}
                        className={[
                          "plw-hl",
                          seg.status === "block"
                            ? "plw-hl-block"
                            : seg.status === "caution"
                              ? "plw-hl-caution"
                              : "plw-hl-unverified",
                          selectedFindingId === seg.findingId ? "active" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {seg.text}
                      </span>
                    ) : (
                      <span key={idx}>{seg.text}</span>
                    ),
                  )}
                </div>

                {review.zhida ? (
                  <div className="plw-doc-foot">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                      <strong style={{ color: "#111827" }}>知乎直答参考</strong>
                      <Badge tone={review.zhida.fixture ? "neutral" : "brand"}>{review.zhida.label}</Badge>
                    </div>
                    <div>{review.zhida.excerpt}</div>
                  </div>
                ) : null}
              </aside>
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}

function FindingRow({
  card,
  selected,
  onFocus,
  onInspect,
  onOpenUrl,
}: {
  card: WorkCard;
  selected: boolean;
  onFocus: () => void;
  onInspect: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const guide = guidanceFor(card.id, card.status);

  return (
    <article
      className={selected ? "plw-row selected" : "plw-row"}
      onClick={onFocus}
    >
      <div className="plw-row-head">
        <span className="plw-row-title">{card.title}</span>
        <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
      </div>

      <p className="plw-plain-why">{guide.plainWhy}</p>
      {card.status !== "pass" ? (
        <p className="plw-suggestion">
          建议改法：{guide.suggestion}
        </p>
      ) : null}

      <div className="plw-row-excerpt">
        <span className="plw-meta" style={{ marginRight: 6 }}>命中依据</span>
        {card.evidence.excerpt}
      </div>

      <div className="plw-row-anchors" onClick={(e) => e.stopPropagation()}>
        {card.source_anchor.slice(0, 2).map((anchor) => (
          <button
            key={`${card.id}-${anchor.url}-${anchor.title}`}
            type="button"
            className="plw-anchor-link"
            onClick={() => onOpenUrl(anchor.url)}
          >
            [{anchor.sourceClassLabel}] {anchor.title}
            <ArrowUpRight size={12} strokeWidth={1.6} />
          </button>
        ))}
        <button type="button" className="plw-anchor-link" onClick={onInspect}>
          查看全部 {card.source_anchor.length} 条依据 →
        </button>
      </div>
    </article>
  );
}

function GuidedOnboardingView({
  initialSoil,
  connectorMode,
  onApply,
  onExportSeed,
}: {
  initialSoil: string;
  connectorMode: "live" | "fixture";
  onApply: (config: WorkspaceConfig, companyLabel: string) => void;
  onExportSeed: (bp: SeedBlueprint) => void;
}) {
  const [companyLabel, setCompanyLabel] = useState(
    initialSoil === "通用演示土壤（可适配不同公司）" ? "示例科技公司法务部" : initialSoil,
  );
  const [role, setRole] = useState<GrillAnswers["role"]>("inhouse-legal");
  const [industry, setIndustry] = useState<GrillAnswers["industry"]>("public");
  const [task, setTask] = useState<RiskFocus>("absolute-claims");
  const [output, setOutput] = useState<GrillAnswers["output"]>("memo");
  const [sources, setSources] = useState<GrillAnswers["sources"]>("both");
  const [display, setDisplay] = useState<GrillAnswers["display"]>("open");
  const [jurisdiction, setJurisdiction] = useState<"CN" | "other">("CN");

  const previewWorkspace = useMemo(
    () =>
      buildWorkspace(
        answersFromSteps(
          {
            role,
            industry,
            task,
            output,
            sources,
            display,
            uncertainty: "manual",
          },
          jurisdiction,
        ),
      ),
    [role, industry, task, output, sources, display, jurisdiction],
  );

  const previewBlueprint = useMemo(
    () =>
      buildSeedBlueprint(
        previewWorkspace,
        previewWorkspace.activePackId,
        connectorMode,
        companyLabel || "自定义公司土壤",
      ),
    [previewWorkspace, connectorMode, companyLabel],
  );

  return (
    <>
      <div className="plw-section-head">
        <div>
          <h1>30 秒把工作台接入你们公司（Grill Me 引导）</h1>
          <p>
            不用自己写配置或懂工程代码：点选左侧三步日常习惯，右侧会实时生长出适合你们公司的工作台，点一下就能开始用。
          </p>
        </div>
      </div>

      <div className="plw-onboard-grid">
        {/* Left: Conversational Chip Flow */}
        <div>
          <section className="plw-onboard-step" style={{ paddingTop: 4 }}>
            <h3>第 1 步 · 你们是谁？平时主要审哪类材料？</h3>
            <p className="plw-meta">决定工作台的默认检查清单与结果语气。</p>
            <label className="plw-field-label" htmlFor="onboard-company">
              公司 / 团队名称（演示可填虚构名称）
            </label>
            <input
              id="onboard-company"
              className="plw-input"
              value={companyLabel}
              onChange={(e) => setCompanyLabel(e.target.value)}
              placeholder="例如：星河科技有限公司合规部"
            />
            <div className="plw-chip-group">
              {[
                { value: "inhouse-legal", label: "企业法务" },
                { value: "law-firm", label: "律所律师" },
                { value: "compliance", label: "合规团队" },
                { value: "business", label: "业务 / 产品自查" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={role === opt.value ? "plw-chip on" : "plw-chip"}
                  onClick={() => setRole(opt.value as GrillAnswers["role"])}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="plw-chip-group">
              {[
                { value: "public", label: "对外宣传与发布稿（完整引擎）" },
                { value: "ai-product", label: "AI 与科技产品说明（完整引擎）" },
                { value: "medicine", label: "医药健康宣称（生成预览包）" },
                { value: "automotive", label: "智能汽车宣传（动态生成预览包）" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={industry === opt.value ? "plw-chip on" : "plw-chip"}
                  onClick={() => setIndustry(opt.value as GrillAnswers["industry"])}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          <section className="plw-onboard-step">
            <h3>第 2 步 · 最怕漏掉什么风险？想要什么知识依据？</h3>
            <p className="plw-meta">会把最关心的风险排到最前面，并挂载对应依据来源。</p>
            <div className="plw-chip-group">
              {[
                { value: "absolute-claims", label: "最怕：绝对化宣传词" },
                { value: "personal-info", label: "最怕：隐私与数据越界" },
                { value: "ai-label", label: "最怕：AI 能力夸大与漏标识" },
                { value: "medical-claims", label: "最怕：医疗/特殊红线" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={task === opt.value ? "plw-chip on" : "plw-chip"}
                  onClick={() => setTask(opt.value as RiskFocus)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="plw-chip-group">
              {[
                { value: "both", label: "官方法源 + 知乎实务讨论（推荐）" },
                { value: "official", label: "只看官方法源入口" },
                { value: "zhihu", label: "只看知乎讨论与直答" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={sources === opt.value ? "plw-chip on" : "plw-chip"}
                  onClick={() => setSources(opt.value as GrillAnswers["sources"])}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          <section className="plw-onboard-step" style={{ borderBottom: 0 }}>
            <h3>第 3 步 · 偏好怎么看结果？底稿发给谁？</h3>
            <p className="plw-meta">确定性底线已锁定：{MANUAL_REVIEW}。</p>
            <div className="plw-chip-group">
              {[
                { value: "open", label: "先看风险，折叠通过项（推荐）" },
                { value: "all", label: "全量展开所有检查项" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={display === opt.value ? "plw-chip on" : "plw-chip"}
                  onClick={() => setDisplay(opt.value as GrillAnswers["display"])}
                >
                  {opt.label}
                </button>
              ))}
              {[
                { value: "memo", label: "导出风险意见底稿" },
                { value: "checklist", label: "逐项检查清单" },
                { value: "summary", label: "业务易读精简版" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={output === opt.value ? "plw-chip on" : "plw-chip"}
                  onClick={() => setOutput(opt.value as GrillAnswers["output"])}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="plw-chip-group">
              <button
                type="button"
                className={jurisdiction === "CN" ? "plw-chip on" : "plw-chip"}
                onClick={() => setJurisdiction("CN")}
              >
                适用法域：中国大陆
              </button>
              <button
                type="button"
                className={jurisdiction === "other" ? "plw-chip on" : "plw-chip"}
                onClick={() => setJurisdiction("other")}
              >
                其他法域（命中全部降为未核验）
              </button>
            </div>
          </section>
        </div>

        {/* Right: Live Preview Card */}
        <aside className="plw-preview-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, color: "#0F3A5D" }}>
              <Sparkles size={15} strokeWidth={1.7} />
              已为你实时生成工作台方案
            </span>
            <Badge tone={previewWorkspace.engine === "preview" ? "unverified" : "brand"}>
              {previewWorkspace.engine === "preview" ? "预览模式" : "完整引擎"}
            </Badge>
          </div>

          <dl className="plw-dl" style={{ marginTop: 14 }}>
            <div className="plw-dl-row">
              <dt>对接公司</dt>
              <dd>{companyLabel || "自定义公司"}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>挂载工作流</dt>
              <dd>{previewWorkspace.activePackId}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>默认视角</dt>
              <dd>{previewWorkspace.roleLabel} · {previewWorkspace.outputLabel}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>置顶风险</dt>
              <dd>{previewWorkspace.taskLabel}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>依据来源</dt>
              <dd>{previewWorkspace.connectors.join(" + ")}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>安全闸门</dt>
              <dd>{MANUAL_REVIEW}</dd>
            </div>
          </dl>

          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 18 }}>
            <Button
              variant="primary"
              size="md"
              onClick={() => onApply(previewWorkspace, companyLabel)}
            >
              <CheckCircle2 size={15} strokeWidth={1.7} />
              立即进入这个专属工作台
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => onExportSeed(previewBlueprint)}
            >
              <Download size={15} strokeWidth={1.6} />
              导出公司接入包 (fde-seed.yaml)
            </Button>
          </div>
          <p className="plw-meta" style={{ marginTop: 10 }}>
            小提示：不需要写代码，点「立即进入」就能直接贴入公司文本试审；工程师也可以下载 YAML 配置直接二开对接。
          </p>
        </aside>
      </div>
    </>
  );
}

function BlueprintAndConnectorsView({
  packDetails,
  activePackId,
  blueprint,
  review,
  hasEnvSecret,
  onActivatePack,
  onOpenConfig,
  onExportSeed,
}: {
  packDetails: LoadedPack[];
  activePackId: string;
  blueprint: SeedBlueprint;
  review: ReviewResult | null;
  hasEnvSecret: boolean;
  onActivatePack: (id: string) => void;
  onOpenConfig: () => void;
  onExportSeed: () => void;
}) {
  const [selectedId, setSelectedId] = useState(activePackId);
  const current = packDetails.find((p) => p.id === selectedId) ?? packDetails[0];

  return (
    <>
      <div className="plw-section-head">
        <div>
          <h1>接入包结构与 FDE 工程契约</h1>
          <p>面向研发与技术评审：展示「万能种子」的 5 个标准接口槽位、声明式 YAML 包结构及知乎开放平台连接器。</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button size="sm" variant="secondary" onClick={onOpenConfig}>
            <PlugZap size={14} strokeWidth={1.6} />
            配置知乎密钥
          </Button>
          <Button size="sm" variant="primary" onClick={onExportSeed}>
            <Download size={14} strokeWidth={1.6} />
            导出 fde-seed.yaml
          </Button>
        </div>
      </div>

      <div className="plw-grid-2">
        <section className="plw-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 className="plw-panel-title">知乎数据开放平台连接器</h3>
            <Badge tone={review?.connector.mode === "live" ? "success" : "unverified"}>
              {review?.connector.mode === "live" ? "实时检索中" : "演示夹具"}
            </Badge>
          </div>
          <p className="plw-panel-sub">
            {hasEnvSecret
              ? "已加载本机 .env.local 凭证，亦可在右上角切换或清空。"
              : "未填密钥时诚实标注「演示夹具，非实时检索」；填入后直连知乎搜索与直答，自动脱敏法条条号。"}
          </p>
          <dl className="plw-dl">
            <div className="plw-dl-row">
              <dt>站内搜索</dt>
              <dd><span className="plw-code">GET /api/v1/content/zhihu_search</span></dd>
            </div>
            <div className="plw-dl-row">
              <dt>知乎直答</dt>
              <dd><span className="plw-code">POST /v1/chat/completions</span></dd>
            </div>
          </dl>
        </section>

        <section className="plw-panel">
          <h3 className="plw-panel-title">当前土壤挂载状态</h3>
          <p className="plw-panel-sub">所有业务工作流均通过同一套轻契约字段渲染，不改壳即可扩行业。</p>
          <dl className="plw-dl">
            <div className="plw-dl-row">
              <dt>当前土壤</dt>
              <dd>{blueprint.soilName}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>统一输出</dt>
              <dd><span className="plw-code">status / severity / evidence / source_anchor / artifacts</span></dd>
            </div>
          </dl>
        </section>
      </div>

      <h3 style={{ margin: "24px 0 6px", fontSize: 15, fontWeight: 600 }}>FDE 企业落地五槽位</h3>
      <table className="plw-slot-table">
        <thead>
          <tr>
            <th style={{ width: 72 }}>层级</th>
            <th style={{ width: 168 }}>槽位名称</th>
            <th style={{ width: 92 }}>状态</th>
            <th>当前演示绑定</th>
            <th>对接企业时替换目标</th>
          </tr>
        </thead>
        <tbody>
          {blueprint.slots.map((slot) => (
            <tr key={slot.id}>
              <td><span className="plw-code">{slot.layer}</span></td>
              <td><strong>{slot.name}</strong></td>
              <td>
                <Badge tone={slot.currentState === "live" ? "success" : slot.currentState === "preview" ? "unverified" : "brand"}>
                  {slot.currentState === "live" ? "实时" : slot.currentState === "preview" ? "预览" : "就绪"}
                </Badge>
              </td>
              <td>{slot.currentBinding}</td>
              <td className="plw-meta" style={{ fontSize: 12.5 }}>{slot.enterpriseTarget}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 style={{ margin: "24px 0 8px", fontSize: 15, fontWeight: 600 }}>声明式工作流包（YAML Packs）</h3>
      <div className="plw-pack-tabs" style={{ marginBottom: 12 }}>
        {packDetails.map((p) => (
          <button
            key={p.id}
            type="button"
            className={p.id === current?.id ? "plw-tab active" : "plw-tab"}
            onClick={() => setSelectedId(p.id)}
          >
            {p.manifest.title}
          </button>
        ))}
      </div>

      {current ? (
        <section className="plw-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <h3 className="plw-panel-title">{current.manifest.title}（{current.id}）</h3>
              <p className="plw-panel-sub">{current.manifest.description}</p>
            </div>
            <Button size="sm" variant="primary" onClick={() => onActivatePack(current.id)}>
              在工作台打开此包
            </Button>
          </div>
          <div className="plw-list" style={{ marginTop: 12 }}>
            {current.checklist.items.map((item) => (
              <div key={item.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{item.title}</strong>
                  <Badge tone={item.severity === "block" ? "danger" : item.severity === "caution" ? "warning" : "neutral"}>
                    {item.detect}
                  </Badge>
                </div>
                <div className="plw-meta" style={{ marginTop: 2 }}>{item.prompt}</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

function MaterialEditorSheet({
  open,
  onClose,
  initialTitle,
  initialBody,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  initialTitle: string;
  initialBody: string;
  onApply: (title: string, body: string) => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setBody(initialBody);
    }
  }, [open, initialTitle, initialBody]);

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
    <SlideOverSheet
      open={open}
      onClose={onClose}
      title="粘贴或上传待审材料"
      description="仅用于演示虚构或公开文本，请勿粘贴真实公司内部制度或涉密客户文件。"
      footer={
        <>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              style={{ display: "none" }}
              onChange={handleFile}
            />
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload size={13} strokeWidth={1.6} />
              上传 .txt / .md
            </Button>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button size="sm" variant="secondary" onClick={onClose}>
              取消
            </Button>
            <Button size="sm" variant="primary" disabled={!body.trim()} onClick={() => onApply(title, body)}>
              运行本包审查
            </Button>
          </div>
        </>
      }
    >
      <label className="plw-field-label" style={{ marginTop: 0 }} htmlFor="mat-title">
        材料标题
      </label>
      <input
        id="mat-title"
        className="plw-input"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="例如：虚构测试发布稿"
      />
      <label className="plw-field-label" htmlFor="mat-body">
        材料正文
      </label>
      <textarea
        id="mat-body"
        className="plw-textarea"
        rows={14}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="输入待检查文本，如「全网第一」「绝对安全」「替代律师」「第 99 条」..."
      />
    </SlideOverSheet>
  );
}

function CardDetailSheet({
  card,
  onClose,
  onOpenUrl,
  onSaveMemo,
}: {
  card: WorkCard | null;
  onClose: () => void;
  onOpenUrl: (url: string) => void;
  onSaveMemo: () => void;
}) {
  const guide = card ? guidanceFor(card.id, card.status) : null;

  return (
    <SlideOverSheet
      open={Boolean(card)}
      onClose={onClose}
      title={card?.title ?? ""}
      description={card?.prompt}
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={onSaveMemo}>
            保存审查底稿 (.md)
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            完成查看
          </Button>
        </>
      }
    >
      {card && guide ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
            <span className="plw-meta">严重度：{card.severity}</span>
          </div>

          <label className="plw-field-label">通俗风险解释</label>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink)" }}>{guide.plainWhy}</p>

          <label className="plw-field-label">建议修改方向</label>
          <p style={{ margin: 0, fontSize: 13.5, color: "#0F3A5D" }}>{guide.suggestion}</p>

          <label className="plw-field-label">样本证据摘录</label>
          <div className="plw-row-excerpt">{card.evidence.excerpt}</div>

          <label className="plw-field-label">可追溯依据（点击打开原文核对）</label>
          <div className="plw-list">
            {card.source_anchor.map((anchor) => (
              <div key={`${card.id}-${anchor.url}-${anchor.title}`} style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}>
                <button type="button" className="plw-anchor-link" onClick={() => onOpenUrl(anchor.url)}>
                  {anchor.title}
                  <ArrowUpRight size={13} strokeWidth={1.6} />
                </button>
                <div className="plw-meta" style={{ marginTop: 4 }}>
                  {anchor.sourceClassLabel} · {anchor.label}
                  {anchor.fixture ? " · 不是实时检索" : ""}
                </div>
                <div style={{ marginTop: 4, fontSize: 12.5, color: "var(--ink-2)" }}>{anchor.excerpt}</div>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </SlideOverSheet>
  );
}

function ConnectorSheet({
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

  return (
    <SlideOverSheet
      open={open}
      onClose={onClose}
      title="知乎数据开放平台连接器"
      description="凭证仅保留在本机浏览器或本地 .env.local，绝不写入公开仓库。"
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={() => onSave(null)}>
            清除并切回演示夹具
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              onSave({
                accessSecret: secret.trim(),
                apiBase: apiBase.trim(),
                zhidaModel: model.trim(),
              })
            }
          >
            保存并重跑审查
          </Button>
        </>
      }
    >
      <p className="plw-meta" style={{ marginTop: 0 }}>
        当前状态：{connectorInfo?.label ?? "未读取"}
        {hasEnvSecret ? "（已加载本机 .env.local 凭证）" : ""}
      </p>

      <label className="plw-field-label" htmlFor="zh-secret">
        ZHIHU_ACCESS_SECRET
      </label>
      <input
        id="zh-secret"
        className="plw-input"
        type="password"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        placeholder="输入你的知乎 Access Secret"
      />

      <label className="plw-field-label" htmlFor="zh-base">
        ZHIHU_API_BASE
      </label>
      <input
        id="zh-base"
        className="plw-input"
        value={apiBase}
        onChange={(e) => setApiBase(e.target.value)}
      />

      <label className="plw-field-label" htmlFor="zh-model">
        知乎直答模型
      </label>
      <input
        id="zh-model"
        className="plw-input"
        value={model}
        onChange={(e) => setModel(e.target.value)}
      />
    </SlideOverSheet>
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
