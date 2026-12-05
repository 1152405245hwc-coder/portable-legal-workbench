import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentType } from "react";
import {
  ArrowUpRight,
  Download,
  FileSearch,
  FileText,
  Layers,
  LayoutDashboard,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Upload,
} from "lucide-react";
import { answersFromSteps, buildWorkspace, GRILL_QUESTIONS } from "../lib/grill";
import { buildSeedBlueprint, renderSeedYaml, type SeedBlueprint } from "../lib/seed";
import {
  DEMO_DISCLAIMER,
  STATUS_LABEL,
  type LoadedPack,
  type PackSummary,
  type ReviewResult,
  type WorkCard,
  type WorkStatus,
  type WorkspaceConfig,
  type ZhihuRuntimeConfig,
} from "../lib/types";
import { getBridge, type WorkbenchBridge } from "./bridge";
import { Badge, Button, SlideOverSheet, type BadgeTone } from "./primitives";

type ViewKey = "overview" | "review" | "packs" | "connectors";

const STORAGE_KEY = "plw.workspace.v3";
const ZHIHU_STORAGE_KEY = "plw.zhihu.v1";

const NAV_ITEMS: Array<{
  key: ViewKey;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { key: "overview", label: "总览与种子矩阵", icon: LayoutDashboard },
  { key: "review", label: "合规审查驾驶舱", icon: FileSearch },
  { key: "packs", label: "工作流包结构", icon: Layers },
  { key: "connectors", label: "依据连接器与契约", icon: PlugZap },
];

function badgeToneFor(status: WorkStatus): BadgeTone {
  if (status === "block") return "danger";
  if (status === "caution") return "warning";
  if (status === "pass") return "success";
  return "unverified";
}

export function App() {
  const bridge = useMemo(() => getBridge(), []);
  const allPackDetails = useMemo(() => bridge.inspectPacks(), [bridge]);

  const [view, setView] = useState<ViewKey>("overview");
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

  const [grillOpen, setGrillOpen] = useState(false);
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
    setGrillOpen(false);
    setFilter("open");
    setPackId(config.activePackId);
    setView("review");
    showToast(`种子已按「${companyLabel || config.roleLabel}」适配并挂载工作区`);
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

  async function exportSeedYaml() {
    const content = renderSeedYaml(blueprint);
    const result = await bridge.saveText({
      title: "导出 FDE 土壤适配种子配置",
      filename: "fde-seed.yaml",
      content,
      mime: "text/yaml;charset=utf-8",
    });
    if (result.saved) {
      showToast(result.path ? `已导出 ${result.path}` : "已导出 fde-seed.yaml");
    }
  }

  async function applyCustomSample(title: string, body: string) {
    const next = { ...customByPack, [packId]: { title, body } };
    setCustomByPack(next);
    setEditorOpen(false);
    setView("review");
    showToast("已对自定义输入文本运行规则引擎");
    await runReview(bridge, packId, workspace, { title, body }, zhihuConfig);
  }

  async function resetCustomSample() {
    const next = { ...customByPack };
    delete next[packId];
    setCustomByPack(next);
    setEditorOpen(false);
    showToast("已恢复内置虚构样本");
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
    showToast(next?.accessSecret?.trim() ? "已更新知乎连接器并重新拉取依据" : "已切回演示夹具模式");
    await runReview(bridge, packId, workspace, customByPack[packId] ?? null, next);
  }

  const activePack = packs.find((p) => p.id === packId);
  const exceptionCount = review
    ? review.counts.block + review.counts.caution + review.counts.unverified
    : 0;

  return (
    <div className="plw-shell">
      {/* Linear-Style Light Rail */}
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
                : item.key === "packs" && packs.length > 0
                  ? packs.length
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
                  <span
                    className={
                      item.key === "review" && (review?.counts.block ?? 0) > 0
                        ? "plw-nav-pill danger"
                        : "plw-nav-pill"
                    }
                  >
                    {badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          <div className="plw-nav-section-title">当前土壤挂载包</div>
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
            <span>依据连接器</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#111827", fontWeight: 500 }}>
              <span className={review?.connector.mode === "live" ? "plw-status-dot live" : "plw-status-dot"} />
              {review?.connector.mode === "live" ? "知乎实时" : "演示夹具"}
            </span>
          </div>
          <div className="plw-rail-sub">
            {bridge.shell === "desktop" ? "Electron 本机窗口" : "Web 静态体验模式"}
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
            <Button size="sm" variant="primary" onClick={() => setGrillOpen(true)}>
              <Sprout size={14} strokeWidth={1.7} />
              播种问诊 (Grill Me)
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setEditorOpen(true)} disabled={review?.mode === "preview"}>
              <Upload size={14} strokeWidth={1.6} />
              粘贴材料
            </Button>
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

            {view === "overview" ? (
              <OverviewView
                blueprint={blueprint}
                packs={packs}
                packId={packId}
                review={review}
                onSelectPack={(id) => void choosePack(id, true)}
                onOpenGrill={() => setGrillOpen(true)}
                onExportSeed={() => void exportSeedYaml()}
                onOpenConnectors={() => setView("connectors")}
              />
            ) : null}

            {view === "review" ? (
              <ReviewView
                packs={packs}
                packId={packId}
                review={review}
                loading={loading}
                filter={filter}
                setFilter={setFilter}
                workspace={workspace}
                hasCustomSample={Boolean(customByPack[packId])}
                onSelectPack={(id) => void choosePack(id, false)}
                onOpenEditor={() => setEditorOpen(true)}
                onResetCustom={() => void resetCustomSample()}
                onInspectCard={setDetailCard}
                onOpenUrl={(url) => void bridge.openExternal(url)}
              />
            ) : null}

            {view === "packs" ? (
              <PacksView
                packDetails={allPackDetails}
                activePackId={packId}
                onActivatePack={(id) => void choosePack(id, true)}
              />
            ) : null}

            {view === "connectors" ? (
              <ConnectorsView
                blueprint={blueprint}
                review={review}
                hasEnvSecret={hasEnvSecret}
                onOpenConfig={() => setConnectorOpen(true)}
                onExportSeed={() => void exportSeedYaml()}
              />
            ) : null}
          </div>
        </main>
      </div>

      {/* Right Slide-Over Drawers */}
      <GrillSheet
        open={grillOpen}
        onClose={() => setGrillOpen(false)}
        initialSoil={soilName}
        onApply={(config, companyLabel) => void applyWorkspace(config, companyLabel)}
      />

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

function OverviewView({
  blueprint,
  packs,
  packId,
  review,
  onSelectPack,
  onOpenGrill,
  onExportSeed,
  onOpenConnectors,
}: {
  blueprint: SeedBlueprint;
  packs: PackSummary[];
  packId: string;
  review: ReviewResult | null;
  onSelectPack: (id: string) => void;
  onOpenGrill: () => void;
  onExportSeed: () => void;
  onOpenConnectors: () => void;
}) {
  return (
    <>
      <div className="plw-section-head">
        <div>
          <h1>万能种子 · FDE 可平移法务底座</h1>
          <p>
            面向真实企业落地的元产品：同一套核心工作台通过「土壤问诊 → 工作流包挂载 → 外部知识连接器 → 人工复核闸门」适配不同公司场景。
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button size="sm" variant="secondary" onClick={onExportSeed}>
            <Download size={14} strokeWidth={1.6} />
            导出 fde-seed.yaml
          </Button>
          <Button size="sm" variant="primary" onClick={onOpenGrill}>
            <Sprout size={14} strokeWidth={1.6} />
            新建公司土壤适配
          </Button>
        </div>
      </div>

      <div className="plw-grid-2">
        <section className="plw-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 className="plw-panel-title">当前土壤画像</h3>
            <Badge tone={blueprint.engineMode === "preview" ? "unverified" : "brand"}>
              {blueprint.engineMode === "preview" ? "预览清单模式" : "完整规则引擎"}
            </Badge>
          </div>
          <p className="plw-panel-sub">由 Grill Me 问诊或快速切换产生，决定挂载包、依据层与交付格式。</p>
          <dl className="plw-dl">
            <div className="plw-dl-row">
              <dt>适配土壤</dt>
              <dd>{blueprint.soilName}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>当前工作流包</dt>
              <dd>{blueprint.activePackId}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>默认产出</dt>
              <dd>{blueprint.workspace?.outputLabel ?? "风险意见底稿（Markdown / Word）"}</dd>
            </div>
            <div className="plw-dl-row">
              <dt>不确定项闸门</dt>
              <dd>{blueprint.workspace?.uncertaintyPolicy ?? "未完成自动核验，需人工复核"}</dd>
            </div>
          </dl>
        </section>

        <section className="plw-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 className="plw-panel-title">当前审查健康度</h3>
            <Badge tone={review?.connector.mode === "live" ? "success" : "neutral"}>
              {review?.connector.mode === "live" ? "知乎开放平台已接入" : "演示夹具"}
            </Badge>
          </div>
          <p className="plw-panel-sub">点击任一工作流包即可在同一个驾驶舱中运行检查并查看例外。</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
            {packs.map((p) => (
              <button
                key={p.id}
                type="button"
                className={p.id === packId ? "plw-tab active" : "plw-tab"}
                onClick={() => onSelectPack(p.id)}
              >
                {p.title} {p.engine === "preview" ? "· 预览" : ""}
              </button>
            ))}
          </div>
          {review?.mode === "full" ? (
            <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
              <Badge tone="danger">阻断 {review.counts.block}</Badge>
              <Badge tone="warning">注意 {review.counts.caution}</Badge>
              <Badge tone="unverified">未核验 {review.counts.unverified}</Badge>
              <Badge tone="success">通过 {review.counts.pass}</Badge>
            </div>
          ) : null}
        </section>
      </div>

      <h3 style={{ margin: "24px 0 4px", fontSize: 15, fontWeight: 600 }}>
        FDE 工程五槽位（Seed → Company Soil Adapter）
      </h3>
      <p className="plw-meta">
        每家公司的业务流、制度与审批渠道不同；核心工作台只定义下面五个稳定契约槽位，对接时替换对应适配器即可生长出专属系统。
      </p>

      <table className="plw-slot-table">
        <thead>
          <tr>
            <th style={{ width: 72 }}>层级</th>
            <th style={{ width: 168 }}>槽位名称</th>
            <th style={{ width: 92 }}>当前状态</th>
            <th>演示绑定（当前可运行）</th>
            <th>企业落地对接目标</th>
          </tr>
        </thead>
        <tbody>
          {blueprint.slots.map((slot) => (
            <tr key={slot.id}>
              <td>
                <span className="plw-code">{slot.layer}</span>
              </td>
              <td>
                <strong>{slot.name}</strong>
              </td>
              <td>
                <Badge
                  tone={
                    slot.currentState === "live"
                      ? "success"
                      : slot.currentState === "preview"
                        ? "unverified"
                        : "brand"
                  }
                >
                  {slot.currentState === "live"
                    ? "实时接入"
                    : slot.currentState === "preview"
                      ? "预览态"
                      : "已就绪"}
                </Badge>
              </td>
              <td>{slot.currentBinding}</td>
              <td className="plw-meta" style={{ fontSize: 12.5 }}>{slot.enterpriseTarget}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
        <Button size="sm" variant="ghost" onClick={onOpenConnectors}>
          查看连接器与接口契约 →
        </Button>
      </div>
    </>
  );
}

function ReviewView({
  packs,
  packId,
  review,
  loading,
  filter,
  setFilter,
  workspace,
  hasCustomSample,
  onSelectPack,
  onOpenEditor,
  onResetCustom,
  onInspectCard,
  onOpenUrl,
}: {
  packs: PackSummary[];
  packId: string;
  review: ReviewResult | null;
  loading: boolean;
  filter: WorkStatus | "open";
  setFilter: (v: WorkStatus | "open") => void;
  workspace: WorkspaceConfig | null;
  hasCustomSample: boolean;
  onSelectPack: (id: string) => void;
  onOpenEditor: () => void;
  onResetCustom: () => void;
  onInspectCard: (card: WorkCard) => void;
  onOpenUrl: (url: string) => void;
}) {
  const cards = review?.cards ?? [];
  const openCards = cards.filter((c) => c.status !== "pass");
  const passed = cards.filter((c) => c.status === "pass");
  const visible =
    filter === "open" ? openCards : cards.filter((c) => c.status === filter);

  return (
    <>
      <div className="plw-toolbar">
        <div className="plw-pack-tabs">
          {packs.map((pack) => (
            <button
              key={pack.id}
              type="button"
              className={pack.id === packId ? "plw-tab active" : "plw-tab"}
              onClick={() => onSelectPack(pack.id)}
            >
              {pack.title}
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

      {review?.previewBanner ? <p className="plw-banner">{review.previewBanner}</p> : null}
      {review?.connector.notes.length ? (
        <p className="plw-banner">{review.connector.notes.join("；")}</p>
      ) : null}

      {loading ? <p className="plw-meta" style={{ padding: "24px 0" }}>正在加载规则清单与依据...</p> : null}

      {review && !loading ? (
        <>
          {review.mode === "full" ? (
            <div className="plw-kpi-strip">
              <button
                type="button"
                className={filter === "block" ? "plw-kpi-cell active" : "plw-kpi-cell"}
                onClick={() => setFilter(filter === "block" ? "open" : "block")}
              >
                <span className="plw-kpi-label">阻断（优先处理）</span>
                <span className="plw-kpi-value danger">{String(review.counts.block).padStart(2, "0")}</span>
              </button>
              <button
                type="button"
                className={filter === "caution" ? "plw-kpi-cell active" : "plw-kpi-cell"}
                onClick={() => setFilter(filter === "caution" ? "open" : "caution")}
              >
                <span className="plw-kpi-label">注意（复核确认）</span>
                <span className="plw-kpi-value warning">{String(review.counts.caution).padStart(2, "0")}</span>
              </button>
              <button
                type="button"
                className={filter === "unverified" ? "plw-kpi-cell active" : "plw-kpi-cell"}
                onClick={() => setFilter(filter === "unverified" ? "open" : "unverified")}
              >
                <span className="plw-kpi-label">未核验（人工复核）</span>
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
              <Badge tone="unverified">未审查 · 预览清单 {review.cards.length} 项</Badge>
            </div>
          )}

          <p className="plw-disclaimer">{DEMO_DISCLAIMER}</p>

          <div className="plw-list">
            {visible.length === 0 ? (
              <p className="plw-meta" style={{ padding: "20px 0" }}>当前筛选档位下没有条目。</p>
            ) : (
              visible.map((card) => (
                <ExceptionRow
                  key={card.id}
                  card={card}
                  onInspect={() => onInspectCard(card)}
                  onOpenUrl={onOpenUrl}
                />
              ))
            )}
          </div>

          {filter === "open" && passed.length > 0 ? (
            <details className="plw-folded" open={workspace?.displayPreference === "all"}>
              <summary>
                通过项 {passed.length} 条（{workspace?.displayPreference === "all" ? "已按工作区偏好展开" : "默认折叠"}）
              </summary>
              <div className="plw-list">
                {passed.map((card) => (
                  <ExceptionRow
                    key={card.id}
                    card={card}
                    onInspect={() => onInspectCard(card)}
                    onOpenUrl={onOpenUrl}
                  />
                ))}
              </div>
            </details>
          ) : null}

          {review.zhida ? (
            <section className="plw-panel" style={{ marginTop: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <h3 className="plw-panel-title">知乎直答背景对照</h3>
                <Badge tone={review.zhida.fixture ? "neutral" : "brand"}>{review.zhida.label}</Badge>
              </div>
              <p style={{ margin: "8px 0 6px", fontSize: 13.5, color: "var(--ink-2)" }}>
                {review.zhida.excerpt}
              </p>
              <button type="button" className="plw-anchor-link" onClick={() => onOpenUrl(review.zhida!.url)}>
                打开知乎开放平台入口
                <ArrowUpRight size={13} strokeWidth={1.6} />
              </button>
            </section>
          ) : null}

          {review.sample ? (
            <section className="plw-sample-block" id="sample">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <h3 className="plw-panel-title">{review.sample.title}</h3>
                <span className="plw-meta">
                  {review.sample.isCustom ? "自定义测试输入" : "内置虚构样本"}
                </span>
              </div>
              <pre>{review.sample.body}</pre>
            </section>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function ExceptionRow({
  card,
  onInspect,
  onOpenUrl,
}: {
  card: WorkCard;
  onInspect: () => void;
  onOpenUrl: (url: string) => void;
}) {
  return (
    <article className="plw-row">
      <div className="plw-row-head">
        <button type="button" className="plw-row-title-btn" onClick={onInspect}>
          {card.title}
        </button>
        <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
      </div>
      <p className="plw-row-rationale">{card.evidence.reason ?? card.evidence.rationale}</p>
      <div className="plw-row-excerpt">
        <span className="plw-meta" style={{ marginRight: 6 }}>摘录</span>
        {card.evidence.excerpt}
      </div>
      <div className="plw-row-anchors">
        {card.source_anchor.slice(0, 3).map((anchor) => (
          <button
            key={`${card.id}-${anchor.url}-${anchor.title}`}
            type="button"
            className="plw-anchor-link"
            onClick={() => onOpenUrl(anchor.url)}
          >
            {anchor.title}
            <ArrowUpRight size={12} strokeWidth={1.6} />
          </button>
        ))}
        {card.source_anchor.length > 3 ? (
          <button type="button" className="plw-anchor-link" onClick={onInspect}>
            查看全部 {card.source_anchor.length} 条依据
          </button>
        ) : null}
      </div>
    </article>
  );
}

function PacksView({
  packDetails,
  activePackId,
  onActivatePack,
}: {
  packDetails: LoadedPack[];
  activePackId: string;
  onActivatePack: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(activePackId);
  const current = packDetails.find((p) => p.id === selectedId) ?? packDetails[0];

  return (
    <>
      <div className="plw-section-head">
        <div>
          <h1>工作流包结构（Declarative YAML Packs）</h1>
          <p>每个垂直行业只需一个声明式目录（pack.yaml + SKILL.md + checklist.yaml），不改前端壳即可接入。</p>
        </div>
        {current ? (
          <Button size="sm" variant="primary" onClick={() => onActivatePack(current.id)}>
            在驾驶舱中打开此包
          </Button>
        ) : null}
      </div>

      <div className="plw-toolbar">
        <div className="plw-pack-tabs">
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
      </div>

      {current ? (
        <div className="plw-grid-2">
          <section className="plw-panel">
            <h3 className="plw-panel-title">{current.manifest.title}</h3>
            <p className="plw-panel-sub">{current.manifest.description}</p>
            <dl className="plw-dl">
              <div className="plw-dl-row">
                <dt>包标识</dt>
                <dd><span className="plw-code">{current.id}</span></dd>
              </div>
              <div className="plw-dl-row">
                <dt>引擎模式</dt>
                <dd>{current.engine === "preview" ? "preview（仅预览清单）" : "full（规则扫描）"}</dd>
              </div>
              <div className="plw-dl-row">
                <dt>覆盖法域</dt>
                <dd>{current.summary.jurisdiction}</dd>
              </div>
              <div className="plw-dl-row">
                <dt>检查项数量</dt>
                <dd className="tabular">{current.checklist.items.length} 条</dd>
              </div>
            </dl>
          </section>

          <section className="plw-panel">
            <h3 className="plw-panel-title">清单条目预览</h3>
            <p className="plw-panel-sub">统一渲染字段：status / severity / evidence / source_anchor / artifacts</p>
            <div className="plw-list" style={{ marginTop: 10 }}>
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
        </div>
      ) : null}
    </>
  );
}

function ConnectorsView({
  blueprint,
  review,
  hasEnvSecret,
  onOpenConfig,
  onExportSeed,
}: {
  blueprint: SeedBlueprint;
  review: ReviewResult | null;
  hasEnvSecret: boolean;
  onOpenConfig: () => void;
  onExportSeed: () => void;
}) {
  return (
    <>
      <div className="plw-section-head">
        <div>
          <h1>依据连接器与 FDE 企业契约</h1>
          <p>知乎开放平台作为社区依据连接器；未来对接真实企业时，可沿标准契约接入内部制度库与审批流。</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button size="sm" variant="secondary" onClick={onExportSeed}>
            导出 fde-seed.yaml
          </Button>
          <Button size="sm" variant="primary" onClick={onOpenConfig}>
            配置知乎密钥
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
              ? "已检测到桌面端 .env.local 凭证；亦可在右上角切换或覆盖会话密钥。"
              : "未配置凭证时诚实标注「演示夹具，非实时检索」，点击「配置知乎密钥」可随时直连测试。"}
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
            <div className="plw-dl-row">
              <dt>条号安全网</dt>
              <dd>自动正则拦截阿拉伯与中文数字条号（如「第九条」）</dd>
            </div>
          </dl>
        </section>

        <section className="plw-panel">
          <h3 className="plw-panel-title">标准风险卡片契约（WorkCard Schema）</h3>
          <p className="plw-panel-sub">不同行业包与未来企业规则脚本，统一输出以下轻字段结构：</p>
          <pre className="plw-code-block">{`{
  "id": "absolute-claims",
  "status": "block | caution | unverified | pass | preview",
  "severity": "high | medium | none",
  "evidence": { "excerpt": "...", "rationale": "...", "reason": null },
  "source_anchor": [{ "sourceClass": "official_law | zhihu_community", "url": "..." }],
  "artifacts": [{ "kind": "sample | memo | checklist", "href": "..." }]
}`}</pre>
        </section>
      </div>
    </>
  );
}

function GrillSheet({
  open,
  onClose,
  initialSoil,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  initialSoil: string;
  onApply: (config: WorkspaceConfig, companyLabel: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [companyLabel, setCompanyLabel] = useState(initialSoil);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [jurisdiction, setJurisdiction] = useState<"CN" | "other">("CN");
  const [config, setConfig] = useState<WorkspaceConfig | null>(null);

  const question = GRILL_QUESTIONS[step];
  const selected = question ? picks[question.id] : undefined;

  return (
    <SlideOverSheet
      open={open}
      onClose={onClose}
      title={config ? "工作区种子配置已生成" : `播种问诊 (Grill Me) · ${step + 1} / ${GRILL_QUESTIONS.length}`}
      description={
        config
          ? "万能种子已根据你回答的土壤条件生成配置，应用后立即在当前工作台生效。"
          : question?.help
      }
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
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
            {config ? "重新问诊" : step === 0 ? "取消" : "上一题"}
          </Button>
          {config ? (
            <Button variant="primary" size="sm" onClick={() => onApply(config, companyLabel)}>
              应用到工作台
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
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
            </Button>
          )}
        </>
      }
    >
      {step === 0 && !config ? (
        <div style={{ marginBottom: 14 }}>
          <label className="plw-field-label" style={{ marginTop: 0 }} htmlFor="soil-name">
            目标公司 / 土壤标签（虚构演示名即可）
          </label>
          <input
            id="soil-name"
            className="plw-input"
            value={companyLabel}
            onChange={(e) => setCompanyLabel(e.target.value)}
            placeholder="例如：某虚构科技公司合规部"
          />
        </div>
      ) : null}

      {config ? (
        <dl className="plw-dl">
          <div className="plw-dl-row">
            <dt>土壤名称</dt>
            <dd>{companyLabel || "通用公司土壤"}</dd>
          </div>
          <div className="plw-dl-row">
            <dt>推荐包</dt>
            <dd><span className="plw-code">{config.activePackId}</span></dd>
          </div>
          <div className="plw-dl-row">
            <dt>引擎状态</dt>
            <dd>{config.engine === "preview" ? "仅预览清单（不运行审查）" : "规则清单审查"}</dd>
          </div>
          <div className="plw-dl-row">
            <dt>使用视角</dt>
            <dd>{config.roleLabel} · {config.outputLabel}</dd>
          </div>
          <div className="plw-dl-row">
            <dt>优先检查</dt>
            <dd>{config.taskLabel}</dd>
          </div>
          <div className="plw-dl-row">
            <dt>依据连接器</dt>
            <dd>{config.connectors.join(" + ")}</dd>
          </div>
          <div className="plw-dl-row">
            <dt>展示偏好</dt>
            <dd>{config.displayPreference === "all" ? "全量展开" : "例外优先（折叠通过项）"}</dd>
          </div>
          <div className="plw-dl-row">
            <dt>不确定项</dt>
            <dd>{config.uncertaintyPolicy}</dd>
          </div>
        </dl>
      ) : (
        <>
          <h3 style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 600 }}>{question?.prompt}</h3>
          {question?.options.map((option) => (
            <button
              key={option.value}
              type="button"
              className={selected === option.value ? "plw-choice on" : "plw-choice"}
              onClick={() => setPicks((prev) => ({ ...prev, [question.id]: option.value }))}
            >
              <strong>{option.label}</strong>
              {option.detail ? <span>{option.detail}</span> : null}
            </button>
          ))}
          {question?.id === "uncertainty" ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14 }}>
              <span className="plw-meta">适用法域：</span>
              <Button size="sm" variant={jurisdiction === "CN" ? "primary" : "secondary"} onClick={() => setJurisdiction("CN")}>
                中国大陆
              </Button>
              <Button size="sm" variant={jurisdiction === "other" ? "primary" : "secondary"} onClick={() => setJurisdiction("other")}>
                其他法域（命中标未核验）
              </Button>
            </div>
          ) : null}
        </>
      )}
    </SlideOverSheet>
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
      {card ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
            <span className="plw-meta">严重度：{card.severity}</span>
          </div>

          <p style={{ margin: "12px 0 0", fontSize: 13.5, color: "var(--ink)" }}>
            {card.evidence.reason ?? card.evidence.rationale}
          </p>

          <label className="plw-field-label">样本证据摘录</label>
          <div className="plw-row-excerpt">{card.evidence.excerpt}</div>

          <label className="plw-field-label">可追溯依据（点击在外部浏览器核验）</label>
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
