import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentType } from "react";
import { autoUpdate, flip, offset, shift, useFloating } from "@floating-ui/react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Download,
  FileSearch,
  FileText,
  Layers,
  PlugZap,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Sprout,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Toaster, toast } from "sonner";
import { answersFromSteps, buildWorkspace, type GrillAnswers } from "../lib/grill";
import { buildHighlightedSegments, guidanceFor } from "../lib/guidance";
import { buildSeedBlueprint, renderSeedYaml, type SeedBlueprint } from "../lib/seed";
import {
  DEMO_DISCLAIMER,
  MANUAL_REVIEW,
  STATUS_LABEL,
  type LoadedPack,
  type PackSummary,
  type ReviewResult,
  type RiskFocus,
  type WorkCard,
  type WorkStatus,
  type WorkspaceConfig,
  type ZhihuRuntimeConfig,
} from "../lib/types";
import { getBridge, type WorkbenchBridge } from "./bridge";
import { Badge, Button, EASE_OUT_EXPO, SlideOverSheet, cn, type BadgeTone } from "./primitives";

type ViewKey = "landing" | "review" | "onboarding" | "blueprint";

const STORAGE_KEY = "plw.workspace.v6";
const ZHIHU_STORAGE_KEY = "plw.zhihu.v1";

const WORKBENCH_NAV: Array<{
  key: Exclude<ViewKey, "landing">;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}> = [
  { key: "review", label: "审查工作台", icon: FileSearch },
  { key: "onboarding", label: "30 秒公司接入", icon: Sprout },
  { key: "blueprint", label: "规则包与连接器", icon: Layers },
];

const SCENARIO_HINTS: Record<string, string> = {
  "public-materials": "演示场景：检查对外宣传稿里的顶格用语、个人推荐与自填条号，无需法律背景即可看懂。",
  "ai-product-compliance": "演示场景：检查人工智能产品说明里的能力边界、隐私授权与生成标识要求。",
  "medicine-claims": "跨行业预览：切换医药健康场景时，同一工作台自动挂载预览清单，不越界运行审查。",
  "auto-compliance-preview": "跨行业预览：根据公司接入问诊动态生成的智能汽车宣传合规预览清单。",
};

const PACK_TITLE_ZH: Record<string, string> = {
  "public-materials": "对外材料合规审查",
  "ai-product-compliance": "AI 产品合规审查",
  "medicine-claims": "医药宣称清单预览",
  "auto-compliance-preview": "智能汽车合规清单预览",
};

const SEVERITY_ZH: Record<WorkCard["severity"], string> = {
  high: "高风险",
  medium: "中风险",
  none: "提示",
};

const DETECT_ZH: Record<string, string> = {
  problem: "风险词排查",
  require: "必备项核验",
  citation: "自填条号核对",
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

  const [view, setView] = useState<ViewKey>("landing");
  const [packs, setPacks] = useState<PackSummary[]>([]);
  const [review, setReview] = useState<ReviewResult | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceConfig | null>(null);
  const [zhihuConfig, setZhihuConfig] = useState<ZhihuRuntimeConfig | null>(() => readZhihuConfig());
  const [hasEnvSecret, setHasEnvSecret] = useState(false);
  const [packId, setPackId] = useState("public-materials");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<WorkStatus | "open">("open");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [connectorOpen, setConnectorOpen] = useState(false);
  const [detailCard, setDetailCard] = useState<WorkCard | null>(null);
  const [soilName, setSoilName] = useState("通用演示企业（可适配不同团队）");
  const [customByPack, setCustomByPack] = useState<Record<string, { title: string; body: string }>>({});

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
        jurisdiction: "CN",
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
      setError(cause instanceof Error ? cause.message : "规则包读取失败");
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
    toast.success(`已为「${companyLabel || config.roleLabel}」生成专属工作台`);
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
      filename: `审查底稿-${review.pack.title}.${ext}`,
    });
    if (result.saved) {
      toast.success(
        result.path
          ? `已保存底稿至 ${result.path}`
          : `已导出审查底稿-${review.pack.title}.${ext}`,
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
      title: "导出公司接入配置",
      filename: "企业适配配置.yaml",
      content,
      mime: "text/yaml;charset=utf-8",
    });
    if (result.saved) {
      toast.success(result.path ? `已导出至 ${result.path}` : "已导出企业适配配置.yaml");
    }
  }

  async function applyCustomSample(title: string, body: string) {
    const next = { ...customByPack, [packId]: { title, body } };
    setCustomByPack(next);
    setEditorOpen(false);
    setView("review");
    toast.success("已对您输入的材料运行当前规则检查");
    await runReview(bridge, packId, workspace, { title, body }, zhihuConfig);
  }

  async function resetCustomSample() {
    const next = { ...customByPack };
    delete next[packId];
    setCustomByPack(next);
    setEditorOpen(false);
    toast.success("已恢复内置虚构演示样本");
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
    toast.success(next?.accessSecret?.trim() ? "已启用知乎实时检索与直答" : "已切回演示夹具模式");
    await runReview(bridge, packId, workspace, customByPack[packId] ?? null, next);
  }

  const activePack = packs.find((p) => p.id === packId);
  const exceptionCount = review
    ? review.counts.block + review.counts.caution + review.counts.unverified
    : 0;

  return (
    <>
      <AnimatePresence mode="wait">
        {view === "landing" ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="min-h-screen bg-[#FAF7F2] text-[#1C1915]"
          >
            <LandingPage
              shell={bridge.shell}
              packs={packs}
              connectorMode={review?.connector.mode ?? "fixture"}
              onPickScenario={(id) => void choosePack(id, true)}
              onStartOnboarding={() => setView("onboarding")}
              onEnterWorkbench={() => setView("review")}
            />
          </motion.div>
        ) : (
          <motion.div
            key="workbench"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="flex h-screen w-screen overflow-hidden bg-[#FAF7F2] text-[#1C1915]"
          >
            {/* Warm Parchment Rail */}
            <aside className="hidden md:flex w-[228px] shrink-0 flex-col border-r border-[#E5DDD0] bg-[#F4EFE6]">
              <button
                type="button"
                onClick={() => setView("landing")}
                title="返回首页引导"
                className="flex h-14 items-center gap-2.5 border-b border-[#E5DDD0] px-4 text-left hover:bg-[#ECE5D9] transition-colors cursor-pointer"
              >
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#8D2F2A] font-serif text-xs font-bold text-[#FFFDF9]">
                  审
                </div>
                <div className="min-w-0">
                  <div className="truncate font-serif text-[14px] font-semibold text-[#1C1915]">
                    可平移法务台
                  </div>
                  <div className="text-[11px] text-[#766D62]">点击返回引导首页</div>
                </div>
              </button>

              <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
                {WORKBENCH_NAV.map((item) => {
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
                      onClick={() => setView(item.key)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] transition-colors cursor-pointer",
                        active
                          ? "bg-[#FFFDF9] font-semibold text-[#8D2F2A] shadow-2xs border border-[#E5DDD0]"
                          : "font-medium text-[#4A433A] hover:bg-[#EAE3D7] hover:text-[#1C1915]",
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon size={16} strokeWidth={1.6} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge !== null ? (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular leading-none",
                            (review?.counts.block ?? 0) > 0
                              ? "bg-[#F9ECEA] text-[#9B2226]"
                              : "bg-[#E5DDD0] text-[#4A433A]",
                          )}
                        >
                          {badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                <div className="px-2.5 pt-4 pb-1 text-[11px] font-semibold text-[#766D62]">
                  行业工作流包
                </div>
                {packs.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => void choosePack(pack.id, true)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors cursor-pointer text-left",
                      pack.id === packId && view === "review"
                        ? "bg-[#EFE7DA] font-semibold text-[#1C1915]"
                        : "text-[#4A433A] hover:bg-[#EAE3D7]",
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText size={13.5} strokeWidth={1.6} className="shrink-0" />
                      <span className="truncate">{pack.title}</span>
                    </span>
                    {pack.engine === "preview" ? (
                      <span className="rounded px-1.5 py-0.5 text-[10.5px] bg-[#E5DDD0] text-[#4A433A]">
                        预览
                      </span>
                    ) : null}
                  </button>
                ))}
              </nav>

              <div className="border-t border-[#E5DDD0] px-4 py-3 text-xs text-[#766D62]">
                <div className="flex items-center justify-between">
                  <span>知乎依据连接</span>
                  <button
                    type="button"
                    onClick={() => setConnectorOpen(true)}
                    className="inline-flex items-center gap-1.5 font-medium text-[#1C1915] hover:text-[#8D2F2A] cursor-pointer"
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        review?.connector.mode === "live" ? "bg-[#1E6B47]" : "bg-[#9CA3AF]",
                      )}
                    />
                    {review?.connector.mode === "live" ? "实时检索" : "演示夹具"}
                  </button>
                </div>
                <div className="mt-1 truncate text-[11px] text-[#766D62]">
                  {bridge.shell === "desktop" ? "本机桌面窗口" : "网页在线体验"} · {soilName}
                </div>
              </div>
            </aside>

            {/* Main Content */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FAF7F2]">
              <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E5DDD0] bg-[#FFFDF9] px-4 sm:px-6">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setView("landing")}
                    className="md:hidden grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#8D2F2A] font-serif text-xs font-bold text-[#FFFDF9]"
                    aria-label="返回引导首页"
                  >
                    审
                  </button>
                  <span className="font-serif text-[15px] font-semibold text-[#1C1915] truncate">
                    {WORKBENCH_NAV.find((n) => n.key === view)?.label}
                  </span>
                  {activePack && view === "review" ? (
                    <span className="hidden sm:inline text-xs text-[#766D62] truncate">
                      · {activePack.title}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {view !== "onboarding" ? (
                    <Button size="sm" variant="primary" onClick={() => setView("onboarding")}>
                      <Sprout size={14} strokeWidth={1.7} />
                      <span className="hidden sm:inline">为公司定制</span>
                      <span className="sm:hidden">接入</span>
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void saveMemo("doc")}
                    disabled={!review || loading}
                  >
                    <Download size={14} strokeWidth={1.6} />
                    导出文档
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="hidden sm:inline-flex"
                    onClick={() => void saveMemo("md")}
                    disabled={!review || loading}
                  >
                    保存文本底稿
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    title="重新检查"
                    disabled={loading}
                    onClick={() =>
                      void runReview(bridge, packId, workspace, customByPack[packId] ?? null, zhihuConfig)
                    }
                  >
                    <RefreshCw size={14} strokeWidth={1.6} className={loading ? "animate-spin" : ""} />
                  </Button>
                </div>
              </header>

              {/* Mobile quick nav */}
              <div className="flex md:hidden items-center gap-1 border-b border-[#E5DDD0] bg-[#F4EFE6] px-3 py-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setView("landing")}
                  className="rounded-md px-2.5 py-1 text-xs text-[#4A433A] whitespace-nowrap"
                >
                  首页引导
                </button>
                {WORKBENCH_NAV.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setView(item.key)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs whitespace-nowrap",
                      view === item.key
                        ? "bg-[#FFFDF9] font-semibold text-[#8D2F2A]"
                        : "text-[#4A433A]",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <main className="flex-1 overflow-y-auto">
                <div className="mx-auto max-w-[1180px] px-4 py-5 sm:px-7 sm:py-6">
                  {error ? (
                    <div className="mb-4 rounded-lg border border-[#F5C2C2] bg-[#FDF2F2] px-4 py-3 text-xs text-[#9B2226]">
                      {error}
                    </div>
                  ) : null}

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={view}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                    >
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
                    </motion.div>
                  </AnimatePresence>
                </div>
              </main>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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

      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#1C1915",
            color: "#FFFDF9",
            border: "1px solid #4A433A",
          },
        }}
      />
    </>
  );
}

function LandingPage({
  shell,
  packs,
  connectorMode,
  onPickScenario,
  onStartOnboarding,
  onEnterWorkbench,
}: {
  shell: "desktop" | "web";
  packs: PackSummary[];
  connectorMode: "live" | "fixture";
  onPickScenario: (id: string) => void;
  onStartOnboarding: () => void;
  onEnterWorkbench: () => void;
}) {
  const quickScenarios = [
    {
      id: "public-materials",
      tag: "对外宣传",
      title: "对外宣传与发布稿排雷",
      desc: "用虚构「星河示意」发布稿，直观看出绝对化宣传、隐私承诺与自填条号如何被标出。",
    },
    {
      id: "ai-product-compliance",
      tag: "人工智能",
      title: "人工智能产品说明自查",
      desc: "用虚构「岚镜助手」产品说明，核对能力边界、权限读取与生成合成内容标识。",
    },
    {
      id: "medicine-claims",
      tag: "跨行业预览",
      title: "医药健康宣称清单预览",
      desc: "演示换到新行业时，同一工作台直接加载预览清单，并诚实标注不越界出结论。",
    },
  ];

  return (
    <div className="mx-auto flex min-h-screen max-w-[1060px] flex-col px-5 py-6 sm:px-8 sm:py-8">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-[#E5DDD0] pb-4">
        <div className="flex items-center gap-3">
          <div className="grid h-8 w-8 place-items-center rounded-md bg-[#8D2F2A] font-serif text-sm font-bold text-[#FFFDF9]">
            审
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-serif text-[16px] font-semibold tracking-wide text-[#1C1915] whitespace-nowrap">
              可平移法务台
            </span>
            <span className="hidden sm:inline-block rounded border border-[#E5DDD0] bg-[#FFFDF9] px-2 py-0.5 text-[11px] text-[#766D62] whitespace-nowrap">
              {shell === "desktop" ? "本机桌面版" : "网页在线体验"}
            </span>
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={onEnterWorkbench}>
          跳过引导，直接进工作台
          <ArrowRight size={14} strokeWidth={1.6} />
        </Button>
      </header>

      {/* Editorial Paper & Ink Hero */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        className="mt-8 sm:mt-12 rounded-2xl border border-[#E5DDD0] bg-[#FFFDF9] px-6 py-8 sm:px-10 sm:py-11 shadow-[0_10px_30px_-20px_rgba(28,25,21,0.18)]"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#E8C9C5] bg-[#F9ECEA] px-3 py-1 text-xs font-medium text-[#8D2F2A]">
          <BookOpen size={13} strokeWidth={1.7} />
          面向中国本土业务 · 可对接任意公司的合规工作台种子
        </div>

        <h1 className="mt-5 font-serif text-[26px] sm:text-[34px] font-semibold leading-[1.3] tracking-[-0.015em] text-[#1C1915]">
          换一家公司，法务工作台不用推倒重做
        </h1>
        <p className="mt-3 max-w-[700px] text-[15px] leading-[1.7] text-[#4A433A]">
          这不是一个冷冰冰的法律问答机器人，而是一套「共用审查工作台 + 可插拔行业规则包 + 知乎实务依据连接器」。不管你是第一次点进来的评审，还是希望把本团队规范快速接进来的企业法务，都可以从下面两条路径直接开始。
        </p>

        {/* Two Distinct Path Cards */}
        <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Path A: For Judges / Quick Try */}
          <div className="lg:col-span-7 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass size={16} strokeWidth={1.7} className="text-[#8D2F2A]" />
                <h2 className="font-serif text-[16px] font-semibold text-[#1C1915]">
                  一分钟体验：选一个行业场景直接试审
                </h2>
              </div>
              <Badge tone="neutral">适合初次体验</Badge>
            </div>
            <p className="mt-1.5 text-xs text-[#766D62]">
              不需要懂法条，点开任意场景即可看到原文标色定位、白话改法建议与可点回的知乎依据。
            </p>

            <div className="mt-4 divide-y divide-[#E5DDD0] rounded-lg border border-[#E5DDD0] bg-[#FFFDF9]">
              {quickScenarios.map((item) => {
                const exists = packs.some((p) => p.id === item.id) || item.id === "public-materials";
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!exists}
                    onClick={() => onPickScenario(item.id)}
                    className="group flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F9ECEA]/45 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#F4EFE6] px-1.5 py-0.5 text-[11px] font-medium text-[#4A433A]">
                          {item.tag}
                        </span>
                        <span className="font-semibold text-[13.5px] text-[#1C1915] group-hover:text-[#8D2F2A]">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#766D62]">{item.desc}</p>
                    </div>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.7}
                      className="mt-1 shrink-0 text-[#766D62] transition-transform group-hover:translate-x-0.5 group-hover:text-[#8D2F2A]"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Path B: For Company Legal Teams */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-[#E8C9C5] bg-[#FDF8F6] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sprout size={16} strokeWidth={1.7} className="text-[#8D2F2A]" />
                  <h2 className="font-serif text-[16px] font-semibold text-[#1C1915]">
                    企业对接：30 秒配出专属工作台
                  </h2>
                </div>
                <Badge tone="seal">适合公司法务</Badge>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-[#4A433A]">
                每家公司的业务场景、审核口径与汇报对象都不同。只需三步点选日常习惯，系统立刻生成匹配你们公司土壤的工作台与适配配置：
              </p>
              <ol className="mt-4 space-y-2.5 text-[13px] text-[#4A433A] pl-0 list-none">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#8D2F2A] text-[11px] font-semibold text-[#FFFDF9]">
                    1
                  </span>
                  <span>选择团队角色（企业法务 / 律所 / 合规）与业务场景</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#8D2F2A] text-[11px] font-semibold text-[#FFFDF9]">
                    2
                  </span>
                  <span>勾选最关注的风险类型与知乎实务依据偏好</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#8D2F2A] text-[11px] font-semibold text-[#FFFDF9]">
                    3
                  </span>
                  <span>直接贴入公司文本试审，或导出标准对接配置文件</span>
                </li>
              </ol>
            </div>

            <div className="mt-6 pt-4 border-t border-[#E8C9C5]/70">
              <Button variant="primary" size="md" className="w-full" onClick={onStartOnboarding}>
                <Sprout size={15} strokeWidth={1.7} />
                开始 30 秒公司接入
              </Button>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Bottom 3-Pillar Trust Strip */}
      <footer className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs text-[#4A433A]">
        <div className="flex items-start gap-2.5 rounded-lg border border-[#E5DDD0] bg-[#FFFDF9] px-4 py-3">
          <Scale size={15} strokeWidth={1.6} className="mt-0.5 shrink-0 text-[#8D2F2A]" />
          <div>
            <div className="font-semibold text-[#1C1915]">先标例外，绝不越俎代庖</div>
            <div className="mt-0.5 text-[#766D62]">系统无法确认的条目一律灰标「{MANUAL_REVIEW}」，不替代专业拍板。</div>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-lg border border-[#E5DDD0] bg-[#FFFDF9] px-4 py-3">
          <PlugZap size={15} strokeWidth={1.6} className="mt-0.5 shrink-0 text-[#8D2F2A]" />
          <div>
            <div className="font-semibold text-[#1C1915]">
              知乎实务讨论对照（当前：{connectorMode === "live" ? "实时接入" : "演示夹具"}）
            </div>
            <div className="mt-0.5 text-[#766D62]">每条提示附官方法源入口与知乎讨论链接，点击即可回到原文核验。</div>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-lg border border-[#E5DDD0] bg-[#FFFDF9] px-4 py-3">
          <ShieldCheck size={15} strokeWidth={1.6} className="mt-0.5 shrink-0 text-[#8D2F2A]" />
          <div>
            <div className="font-semibold text-[#1C1915]">中国语境与条号安全隔离</div>
            <div className="mt-0.5 text-[#766D62]">自动识别并隔离未核验的条号数字，全流程可导出文本与文档底稿。</div>
          </div>
        </div>
      </footer>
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
  const [popoverFindingId, setPopoverFindingId] = useState<string | null>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const { refs, floatingStyles } = useFloating({
    open: Boolean(popoverFindingId && anchorEl),
    placement: "top-start",
    middleware: [offset(8), flip(), shift({ padding: 12 })],
    whileElementsMounted: autoUpdate,
  });

  useEffect(() => {
    refs.setReference(anchorEl);
  }, [anchorEl, refs]);

  useEffect(() => {
    setPopoverFindingId(null);
    setAnchorEl(null);
  }, [packId, review?.sample?.body]);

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

  const popoverCard = popoverFindingId
    ? cards.find((c) => c.id === popoverFindingId) ?? null
    : null;

  function focusFinding(id: string) {
    setSelectedFindingId(id);
    setPopoverFindingId(null);
    window.setTimeout(() => {
      const el = docRef.current?.querySelector(`[data-finding-id="${id}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 30);
  }

  return (
    <>
      {showGuide ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8C9C5] bg-[#FDF8F6] px-4 py-2.5 text-xs text-[#4A433A]">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="grid h-4.5 w-4.5 place-items-center rounded-full bg-[#8D2F2A] text-[10px] font-semibold text-[#FFFDF9]">
                1
              </span>
              选行业场景或右侧贴入文本
            </span>
            <span className="text-[#CFC4B2]">→</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="grid h-4.5 w-4.5 place-items-center rounded-full bg-[#8D2F2A] text-[10px] font-semibold text-[#FFFDF9]">
                2
              </span>
              点左侧风险或右侧标色词句看通俗改法
            </span>
            <span className="text-[#CFC4B2]">→</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="grid h-4.5 w-4.5 place-items-center rounded-full bg-[#8D2F2A] text-[10px] font-semibold text-[#FFFDF9]">
                3
              </span>
              点「30 秒公司接入」生成专属工作台
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={onOpenOnboarding}>
              去配公司接入 →
            </Button>
            <button
              type="button"
              className="rounded p-1 text-[#766D62] hover:bg-[#EFE9DF] cursor-pointer"
              aria-label="收起引导"
              onClick={onHideGuide}
            >
              <X size={14} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      ) : null}

      {/* Scenario Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DDD0] pb-3.5">
        <div className="flex flex-wrap gap-2">
          {packs.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => onSelectPack(pack.id)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
                pack.id === packId
                  ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                  : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A] hover:border-[#CFC4B2] hover:text-[#1C1915]",
              )}
            >
              {pack.title}
              {pack.engine === "preview" ? "（仅预览）" : ""}
            </button>
          ))}
        </div>
        {review?.mode === "full" ? (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={onOpenEditor}>
              <Upload size={13} strokeWidth={1.6} />
              粘贴或上传待审文本
            </Button>
            {hasCustomSample ? (
              <Button size="sm" variant="ghost" onClick={onResetCustom}>
                恢复内置样本
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="mt-2.5 text-xs text-[#766D62]">
        {SCENARIO_HINTS[packId] ?? "已挂载自定义行业工作流包。"}
      </p>

      {review?.previewBanner ? (
        <p className="mt-3 rounded-lg border border-[#F0D5A8] bg-[#FEF7EA] px-3.5 py-2.5 text-[13px] text-[#9A5B13]">
          {review.previewBanner}
        </p>
      ) : null}
      {review?.connector.notes.length ? (
        <p className="mt-3 rounded-lg border border-[#F0D5A8] bg-[#FEF7EA] px-3.5 py-2.5 text-[13px] text-[#9A5B13]">
          {review.connector.notes.join("；")}
        </p>
      ) : null}

      {loading ? (
        <p className="py-8 text-xs text-[#766D62]">正在读取规则清单并检索知乎实务依据...</p>
      ) : null}

      {review && !loading ? (
        <>
          {review.mode === "full" ? (
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 border-y border-[#E5DDD0] bg-[#FFFDF9] rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setFilter(filter === "block" ? "open" : "block")}
                className={cn(
                  "flex flex-col gap-0.5 px-4 py-3 text-left transition-colors cursor-pointer",
                  filter === "block" ? "bg-[#F9ECEA]" : "hover:bg-[#FAF7F2]",
                )}
              >
                <span className="text-xs text-[#766D62]">阻断（优先调整）</span>
                <span className="text-[22px] font-semibold tabular text-[#9B2226]">
                  {String(review.counts.block).padStart(2, "0")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFilter(filter === "caution" ? "open" : "caution")}
                className={cn(
                  "flex flex-col gap-0.5 border-l border-[#E5DDD0] px-4 py-3 text-left transition-colors cursor-pointer",
                  filter === "caution" ? "bg-[#F9ECEA]" : "hover:bg-[#FAF7F2]",
                )}
              >
                <span className="text-xs text-[#766D62]">注意（人工复核）</span>
                <span className="text-[22px] font-semibold tabular text-[#9A5B13]">
                  {String(review.counts.caution).padStart(2, "0")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFilter(filter === "unverified" ? "open" : "unverified")}
                className={cn(
                  "flex flex-col gap-0.5 border-t sm:border-t-0 sm:border-l border-[#E5DDD0] px-4 py-3 text-left transition-colors cursor-pointer",
                  filter === "unverified" ? "bg-[#F9ECEA]" : "hover:bg-[#FAF7F2]",
                )}
              >
                <span className="text-xs text-[#766D62]">未核验（不猜条号）</span>
                <span className="text-[22px] font-semibold tabular text-[#57534E]">
                  {String(review.counts.unverified).padStart(2, "0")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFilter(filter === "pass" ? "open" : "pass")}
                className={cn(
                  "flex flex-col gap-0.5 border-t border-l sm:border-t-0 border-[#E5DDD0] px-4 py-3 text-left transition-colors cursor-pointer",
                  filter === "pass" ? "bg-[#F9ECEA]" : "hover:bg-[#FAF7F2]",
                )}
              >
                <span className="text-xs text-[#766D62]">通过（默认折叠）</span>
                <span className="text-[22px] font-semibold tabular text-[#1E6B47]">
                  {String(review.counts.pass).padStart(2, "0")}
                </span>
              </button>
            </div>
          ) : (
            <div className="mt-3 border-b border-[#E5DDD0] pb-3">
              <Badge tone="unverified">未审查 · 预览清单 {review.cards.length} 项（不运行判定引擎）</Badge>
            </div>
          )}

          <p className="mt-2.5 text-xs text-[#766D62]">{DEMO_DISCLAIMER}</p>

          <div
            className={cn(
              "mt-4 grid gap-6 items-start",
              review.sample ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1",
            )}
          >
            {/* Left Findings Stream */}
            <div className={review.sample ? "lg:col-span-7" : ""}>
              <div className="divide-y divide-[#E5DDD0] rounded-xl border border-[#E5DDD0] bg-[#FFFDF9]">
                {visible.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-[#766D62]">当前筛选档位下没有条目。</p>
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
                <details
                  className="mt-4 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9]"
                  open={workspace?.displayPreference === "all"}
                >
                  <summary className="px-4 py-3 text-[13px] font-medium text-[#4A433A] cursor-pointer">
                    通过项 {passed.length} 条（{workspace?.displayPreference === "all" ? "已按公司偏好展开" : "默认折叠，点击展开"}）
                  </summary>
                  <div className="divide-y divide-[#E5DDD0] border-t border-[#E5DDD0]">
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

            {/* Right Sticky Highlighted Reader with Floating UI Popover */}
            {review.sample ? (
              <aside
                ref={docRef}
                className="lg:col-span-5 lg:sticky lg:top-4 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#E5DDD0] bg-[#F4EFE6] px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-serif text-[13.5px] font-semibold text-[#1C1915]">
                      {review.sample.title}
                    </div>
                    <div className="text-[11px] text-[#766D62]">
                      {review.sample.isCustom ? "自定义文本 · 点击标色处弹出改法气泡" : "虚构演示文本 · 点击标色词句弹出改法"}
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={onOpenEditor}>
                    替换文本
                  </Button>
                </div>

                <div className="max-h-[calc(100vh-300px)] overflow-y-auto px-4 py-4 whitespace-pre-wrap text-[13.5px] leading-[1.8] text-[#1C1915]">
                  {segments.map((seg, idx) =>
                    seg.findingId ? (
                      <span
                        key={`${seg.findingId}-${idx}`}
                        data-finding-id={seg.findingId}
                        title={seg.title}
                        onClick={(e) => {
                          setSelectedFindingId(seg.findingId!);
                          setPopoverFindingId(seg.findingId!);
                          setAnchorEl(e.currentTarget);
                        }}
                        className={cn(
                          "rounded px-1 py-0.5 cursor-pointer transition-shadow",
                          seg.status === "block" && "bg-[#FDE2E1] text-[#8D1B1F]",
                          seg.status === "caution" && "bg-[#FDECC8] text-[#854D0E]",
                          seg.status !== "block" &&
                            seg.status !== "caution" &&
                            "bg-[#EAE6DE] text-[#3F3A34] border-b border-dashed border-[#857D71]",
                          selectedFindingId === seg.findingId && "ring-2 ring-[#8D2F2A]",
                        )}
                      >
                        {seg.text}
                      </span>
                    ) : (
                      <span key={idx}>{seg.text}</span>
                    ),
                  )}
                </div>

                {popoverCard ? (
                  <div
                    ref={refs.setFloating}
                    style={floatingStyles}
                    className="z-40 w-[290px] rounded-xl border border-[#CFC4B2] bg-[#FFFDF9] p-3.5 shadow-xl"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone={badgeToneFor(popoverCard.status)}>
                        {STATUS_LABEL[popoverCard.status]}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => setPopoverFindingId(null)}
                        className="text-[#766D62] hover:text-[#1C1915] cursor-pointer"
                        aria-label="关闭气泡"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="mt-1.5 text-[13px] font-semibold text-[#1C1915]">
                      {popoverCard.title}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#4A433A]">
                      {guidanceFor(popoverCard.id, popoverCard.status).suggestion}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPopoverFindingId(null);
                        onInspectCard(popoverCard);
                      }}
                      className="mt-2 text-xs font-medium text-[#8D2F2A] underline underline-offset-2 cursor-pointer"
                    >
                      查看完整依据 →
                    </button>
                  </div>
                ) : null}

                {review.zhida ? (
                  <div className="border-t border-[#E5DDD0] bg-[#F4EFE6]/70 px-4 py-3 text-xs text-[#4A433A]">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <strong className="text-[#1C1915]">知乎直答实务参考</strong>
                      <Badge tone={review.zhida.fixture ? "neutral" : "seal"}>
                        {review.zhida.label}
                      </Badge>
                    </div>
                    <p className="m-0 leading-relaxed">{review.zhida.excerpt}</p>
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
      onClick={onFocus}
      className={cn(
        "px-4 py-4 transition-colors cursor-pointer",
        selected ? "bg-[#FDF8F6]" : "hover:bg-[#FAF7F2]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="font-serif text-[15px] font-semibold text-[#1C1915]">{card.title}</span>
        <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
      </div>

      <p className="mt-1.5 text-[13px] text-[#4A433A]">{guide.plainWhy}</p>
      {card.status !== "pass" ? (
        <p className="mt-1 text-[12.5px] font-medium text-[#8D2F2A]">
          调整建议：{guide.suggestion}
        </p>
      ) : null}

      <div className="mt-2 rounded-md bg-[#F4EFE6]/75 px-3 py-2 text-[12.5px] text-[#4A433A]">
        <span className="mr-2 text-[#766D62]">材料原句</span>
        {card.evidence.excerpt}
      </div>

      <div
        className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {card.source_anchor.slice(0, 2).map((anchor) => (
          <button
            key={`${card.id}-${anchor.url}-${anchor.title}`}
            type="button"
            onClick={() => onOpenUrl(anchor.url)}
            className="inline-flex items-center gap-1 text-xs text-[#1E435A] underline decoration-[#1E435A]/35 underline-offset-2 hover:decoration-[#1E435A] cursor-pointer"
          >
            [{anchor.sourceClassLabel}] {anchor.title}
            <ArrowUpRight size={12} strokeWidth={1.6} />
          </button>
        ))}
        <button
          type="button"
          onClick={onInspect}
          className="text-xs font-medium text-[#8D2F2A] underline underline-offset-2 cursor-pointer"
        >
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
    initialSoil === "通用演示企业（可适配不同团队）" ? "示例科技公司法务部" : initialSoil,
  );
  const [role, setRole] = useState<GrillAnswers["role"]>("inhouse-legal");
  const [industry, setIndustry] = useState<GrillAnswers["industry"]>("public");
  const [task, setTask] = useState<RiskFocus>("absolute-claims");
  const [output, setOutput] = useState<GrillAnswers["output"]>("memo");
  const [sources, setSources] = useState<GrillAnswers["sources"]>("both");
  const [display, setDisplay] = useState<GrillAnswers["display"]>("open");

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
          "CN",
        ),
      ),
    [role, industry, task, output, sources, display],
  );

  const previewBlueprint = useMemo(
    () =>
      buildSeedBlueprint(
        previewWorkspace,
        previewWorkspace.activePackId,
        connectorMode,
        companyLabel || "自定义公司团队",
      ),
    [previewWorkspace, connectorMode, companyLabel],
  );

  return (
    <>
      <div className="border-b border-[#E5DDD0] pb-4">
        <h1 className="font-serif text-[20px] font-semibold text-[#1C1915]">
          30 秒把工作台接入你们公司
        </h1>
        <p className="mt-1 text-[13px] text-[#766D62]">
          不用写配置文件或懂技术细节：左侧三步点选团队日常习惯，右侧实时长出专属方案，点一下就能开始试用。
        </p>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Step 1 */}
          <section className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-5">
            <h3 className="font-serif text-[15px] font-semibold text-[#1C1915]">
              第 1 步 · 你们是什么团队？主要审查哪类材料？
            </h3>
            <label className="mt-3 block text-xs font-medium text-[#4A433A]" htmlFor="ob-company">
              公司或团队名称（演示可填虚构名称）
            </label>
            <input
              id="ob-company"
              className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FAF7F2] px-3 py-2 text-[13px] text-[#1C1915]"
              value={companyLabel}
              onChange={(e) => setCompanyLabel(e.target.value)}
              placeholder="例如：星河科技有限公司合规部"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { value: "inhouse-legal", label: "企业法务" },
                { value: "law-firm", label: "律所律师" },
                { value: "compliance", label: "合规团队" },
                { value: "business", label: "业务与产品自查" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRole(opt.value as GrillAnswers["role"])}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    role === opt.value
                      ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                      : "border-[#E5DDD0] bg-[#FAF7F2] text-[#4A433A] hover:border-[#CFC4B2]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { value: "public", label: "对外宣传与发布稿（完整规则）" },
                { value: "ai-product", label: "人工智能产品说明（完整规则）" },
                { value: "medicine", label: "医药健康宣称（生成预览包）" },
                { value: "automotive", label: "智能汽车宣传（生成预览包）" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setIndustry(opt.value as GrillAnswers["industry"])}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    industry === opt.value
                      ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                      : "border-[#E5DDD0] bg-[#FAF7F2] text-[#4A433A] hover:border-[#CFC4B2]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Step 2 */}
          <section className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-5">
            <h3 className="font-serif text-[15px] font-semibold text-[#1C1915]">
              第 2 步 · 最怕漏掉什么风险？想要哪类依据？
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { value: "absolute-claims", label: "最怕：绝对化宣传用语" },
                { value: "personal-info", label: "最怕：隐私与数据越界" },
                { value: "ai-label", label: "最怕：能力夸大与漏标识" },
                { value: "medical-claims", label: "最怕：医疗与特殊红线" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTask(opt.value as RiskFocus)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    task === opt.value
                      ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                      : "border-[#E5DDD0] bg-[#FAF7F2] text-[#4A433A] hover:border-[#CFC4B2]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { value: "both", label: "官方法源 + 知乎实务讨论（推荐）" },
                { value: "official", label: "仅官方法源入口" },
                { value: "zhihu", label: "仅知乎讨论与直答" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSources(opt.value as GrillAnswers["sources"])}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    sources === opt.value
                      ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                      : "border-[#E5DDD0] bg-[#FAF7F2] text-[#4A433A] hover:border-[#CFC4B2]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Step 3 */}
          <section className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-5">
            <h3 className="font-serif text-[15px] font-semibold text-[#1C1915]">
              第 3 步 · 偏好怎么看结果？最终底稿给谁用？
            </h3>
            <p className="mt-1 text-xs text-[#766D62]">
              安全底线已锁定：{MANUAL_REVIEW}，不自动生成生效法律结论。
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { value: "open", label: "先看风险，折叠通过项（推荐）" },
                { value: "all", label: "全量展开所有检查项" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDisplay(opt.value as GrillAnswers["display"])}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    display === opt.value
                      ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                      : "border-[#E5DDD0] bg-[#FAF7F2] text-[#4A433A] hover:border-[#CFC4B2]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
              {[
                { value: "memo", label: "输出完整风险底稿" },
                { value: "checklist", label: "输出逐项检查清单" },
                { value: "summary", label: "输出业务易读精简版" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setOutput(opt.value as GrillAnswers["output"])}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    output === opt.value
                      ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                      : "border-[#E5DDD0] bg-[#FAF7F2] text-[#4A433A] hover:border-[#CFC4B2]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right Live Preview Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-4 rounded-xl border border-[#E8C9C5] bg-[#FDF8F6] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-serif text-[15px] font-semibold text-[#8D2F2A]">
              <Sparkles size={15} strokeWidth={1.7} />
              已为你实时配好专属工作台
            </span>
            <Badge tone={previewWorkspace.engine === "preview" ? "unverified" : "seal"}>
              {previewWorkspace.engine === "preview" ? "预览清单" : "完整规则"}
            </Badge>
          </div>

          <dl className="mt-4 divide-y divide-[#E8C9C5]/70 text-[13px]">
            <div className="grid grid-cols-[92px_1fr] gap-2 py-2.5">
              <dt className="text-[#766D62]">适配对象</dt>
              <dd className="font-medium text-[#1C1915]">{companyLabel || "自定义团队"}</dd>
            </div>
            <div className="grid grid-cols-[92px_1fr] gap-2 py-2.5">
              <dt className="text-[#766D62]">启用规则包</dt>
              <dd className="font-medium text-[#1C1915]">
                {PACK_TITLE_ZH[previewBlueprint.activePackId] ?? previewBlueprint.activePackId}
              </dd>
            </div>
            <div className="grid grid-cols-[92px_1fr] gap-2 py-2.5">
              <dt className="text-[#766D62]">默认视角</dt>
              <dd className="font-medium text-[#1C1915]">
                {previewWorkspace.roleLabel} · {previewWorkspace.outputLabel}
              </dd>
            </div>
            <div className="grid grid-cols-[92px_1fr] gap-2 py-2.5">
              <dt className="text-[#766D62]">置顶关注</dt>
              <dd className="font-medium text-[#1C1915]">{previewWorkspace.taskLabel}</dd>
            </div>
            <div className="grid grid-cols-[92px_1fr] gap-2 py-2.5">
              <dt className="text-[#766D62]">依据来源</dt>
              <dd className="font-medium text-[#1C1915]">
                {sources === "both"
                  ? "官方法源 + 知乎讨论与直答"
                  : sources === "official"
                    ? "仅官方法源入口"
                    : "仅知乎讨论与直答"}
              </dd>
            </div>
            <div className="grid grid-cols-[92px_1fr] gap-2 py-2.5">
              <dt className="text-[#766D62]">复核底线</dt>
              <dd className="font-medium text-[#1C1915]">{MANUAL_REVIEW}</dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-col gap-2.5">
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
              导出公司接入配置文件
            </Button>
          </div>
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
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E5DDD0] pb-4">
        <div>
          <h1 className="font-serif text-[20px] font-semibold text-[#1C1915]">
            行业规则包与企业对接接口
          </h1>
          <p className="mt-1 text-[13px] text-[#766D62]">
            面向技术与实施同学：查看「万能种子」的五大对接接口、声明式规则清单与知乎开放平台连接状态。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={onOpenConfig}>
            <PlugZap size={14} strokeWidth={1.6} />
            配置知乎密钥
          </Button>
          <Button size="sm" variant="primary" onClick={onExportSeed}>
            <Download size={14} strokeWidth={1.6} />
            导出企业配置文件
          </Button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-[15px] font-semibold text-[#1C1915]">知乎数据开放平台连接</h3>
            <Badge tone={review?.connector.mode === "live" ? "success" : "unverified"}>
              {review?.connector.mode === "live" ? "实时检索中" : "演示夹具"}
            </Badge>
          </div>
          <p className="mt-2 text-[13px] text-[#4A433A]">
            {hasEnvSecret
              ? "已加载本机环境凭证，也可点击「配置知乎密钥」切换或覆盖。"
              : "未配置凭证时诚实标注「演示夹具，非实时检索」；填入密钥后直连知乎搜索与直答，自动脱敏法条条号。"}
          </p>
        </section>

        <section className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-5">
          <h3 className="font-serif text-[15px] font-semibold text-[#1C1915]">当前适配企业画像</h3>
          <p className="mt-2 text-[13px] text-[#4A433A]">
            当前适配：<strong className="text-[#1C1915]">{blueprint.soilName}</strong>
          </p>
          <p className="mt-1 text-xs text-[#766D62]">
            所有业务工作流包统一通过「状态、风险等级、材料证据、出处链接、底稿产物」五项轻标准输出，换行业不改工作台界面。
          </p>
        </section>
      </div>

      <h3 className="mt-7 mb-2 font-serif text-[15px] font-semibold text-[#1C1915]">
        企业落地五大接口
      </h3>
      <div className="overflow-x-auto rounded-xl border border-[#E5DDD0] bg-[#FFFDF9]">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#E5DDD0] bg-[#F4EFE6] text-left text-xs text-[#4A433A]">
              <th className="px-4 py-2.5">层级</th>
              <th className="px-4 py-2.5">接口名称</th>
              <th className="px-4 py-2.5">状态</th>
              <th className="px-4 py-2.5">当前演示绑定</th>
              <th className="px-4 py-2.5">对接真实企业时替换目标</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5DDD0]">
            {blueprint.slots.map((slot) => (
              <tr key={slot.id}>
                <td className="px-4 py-3 font-medium text-[#8D2F2A]">{slot.layer}</td>
                <td className="px-4 py-3 font-semibold text-[#1C1915]">{slot.name}</td>
                <td className="px-4 py-3">
                  <Badge
                    tone={
                      slot.currentState === "live"
                        ? "success"
                        : slot.currentState === "preview"
                          ? "unverified"
                          : "seal"
                    }
                  >
                    {slot.currentState === "live" ? "实时" : slot.currentState === "preview" ? "预览" : "就绪"}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-[#4A433A]">{slot.currentBinding}</td>
                <td className="px-4 py-3 text-xs text-[#766D62]">{slot.enterpriseTarget}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="mt-7 mb-2 font-serif text-[15px] font-semibold text-[#1C1915]">
        行业规则包清单预览
      </h3>
      <div className="mb-3 flex flex-wrap gap-2">
        {packDetails.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-[13px] cursor-pointer",
              p.id === current?.id
                ? "border-[#8D2F2A] bg-[#F9ECEA] font-semibold text-[#8D2F2A]"
                : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A]",
            )}
          >
            {p.manifest.title}
          </button>
        ))}
      </div>

      {current ? (
        <section className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-serif text-[15px] font-semibold text-[#1C1915]">
                {current.manifest.title}
              </h4>
              <p className="mt-1 text-xs text-[#766D62]">{current.manifest.description}</p>
            </div>
            <Button size="sm" variant="primary" onClick={() => onActivatePack(current.id)}>
              在工作台打开此包
            </Button>
          </div>
          <div className="mt-4 divide-y divide-[#E5DDD0] border-t border-[#E5DDD0]">
            {current.checklist.items.map((item) => (
              <div key={item.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-[13px] text-[#1C1915]">{item.title}</strong>
                  <Badge tone={item.severity === "block" ? "danger" : item.severity === "caution" ? "warning" : "neutral"}>
                    {DETECT_ZH[item.detect] ?? item.detect}
                  </Badge>
                </div>
                <div className="mt-1 text-xs text-[#766D62]">{item.prompt}</div>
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
              上传本地文档
            </Button>
          </div>
          <div className="flex gap-2">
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
      <label className="block text-xs font-medium text-[#4A433A]" htmlFor="mat-title">
        材料标题
      </label>
      <input
        id="mat-title"
        className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FAF7F2] px-3 py-2 text-[13px] text-[#1C1915]"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="例如：虚构测试发布稿"
      />
      <label className="mt-4 block text-xs font-medium text-[#4A433A]" htmlFor="mat-body">
        材料正文
      </label>
      <textarea
        id="mat-body"
        rows={14}
        className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FAF7F2] px-3 py-2 text-[13px] leading-relaxed text-[#1C1915]"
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
            保存审查底稿
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            完成查看
          </Button>
        </>
      }
    >
      {card && guide ? (
        <>
          <div className="flex items-center gap-2">
            <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
            <span className="text-xs text-[#766D62]">风险等级：{SEVERITY_ZH[card.severity]}</span>
          </div>

          <div className="mt-4 text-xs font-medium text-[#766D62]">通俗风险解释</div>
          <p className="mt-1 text-[13.5px] text-[#1C1915]">{guide.plainWhy}</p>

          <div className="mt-4 text-xs font-medium text-[#766D62]">调整建议</div>
          <p className="mt-1 text-[13.5px] text-[#8D2F2A]">{guide.suggestion}</p>

          <div className="mt-4 text-xs font-medium text-[#766D62]">材料原句摘录</div>
          <div className="mt-1 rounded-lg bg-[#F4EFE6] px-3.5 py-2.5 text-[13px] text-[#1C1915]">
            {card.evidence.excerpt}
          </div>

          <div className="mt-5 text-xs font-medium text-[#766D62]">可追溯依据（点击打开原文核对）</div>
          <div className="mt-2 divide-y divide-[#E5DDD0] border-t border-[#E5DDD0]">
            {card.source_anchor.map((anchor) => (
              <div key={`${card.id}-${anchor.url}-${anchor.title}`} className="py-3">
                <button
                  type="button"
                  onClick={() => onOpenUrl(anchor.url)}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-[#1E435A] underline decoration-[#1E435A]/35 underline-offset-2 hover:decoration-[#1E435A] cursor-pointer text-left"
                >
                  {anchor.title}
                  <ArrowUpRight size={13} strokeWidth={1.6} />
                </button>
                <div className="mt-1 text-xs text-[#766D62]">
                  {anchor.sourceClassLabel} · {anchor.label}
                  {anchor.fixture ? " · 不是实时检索" : ""}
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
      title="知乎数据开放平台连接设置"
      description="凭证仅保留在本机浏览器或本地环境文件中，绝不写入公开仓库。"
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
      <p className="text-xs text-[#766D62]">
        当前状态：{connectorInfo?.label ?? "未读取"}
        {hasEnvSecret ? "（已加载本机环境凭证）" : ""}
      </p>

      <label className="mt-4 block text-xs font-medium text-[#4A433A]" htmlFor="zh-secret">
        知乎开放平台密钥
      </label>
      <input
        id="zh-secret"
        className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FAF7F2] px-3 py-2 text-[13px] text-[#1C1915]"
        type="password"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        placeholder="输入你的知乎平台访问密钥"
      />

      <label className="mt-4 block text-xs font-medium text-[#4A433A]" htmlFor="zh-base">
        接口服务地址
      </label>
      <input
        id="zh-base"
        className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FAF7F2] px-3 py-2 text-[13px] text-[#1C1915]"
        value={apiBase}
        onChange={(e) => setApiBase(e.target.value)}
      />

      <label className="mt-4 block text-xs font-medium text-[#4A433A]" htmlFor="zh-model">
        知乎直答模型档位
      </label>
      <input
        id="zh-model"
        className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FAF7F2] px-3 py-2 text-[13px] text-[#1C1915]"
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
