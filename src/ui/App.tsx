import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentType } from "react";
import { autoUpdate, flip, offset, shift, useFloating } from "@floating-ui/react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSearch,
  FileText,
  Layers,
  PlugZap,
  RefreshCw,
  Sprout,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Toaster, toast } from "sonner";
import heroSeedImg from "../assets/hero-seed.webp";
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

const STORAGE_KEY = "plw.workspace.v7";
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

  const [editorOpen, setEditorOpen] = useState(false);
  const [connectorOpen, setConnectorOpen] = useState(false);
  const [detailCard, setDetailCard] = useState<WorkCard | null>(null);
  const [soilName, setSoilName] = useState("默认演示工作台");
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
    toast.success(`已切换至「${companyLabel || config.roleLabel}」专属配置`);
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
          ? `已保存至 ${result.path}`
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
    toast.success("已运行自定义文本审查");
    await runReview(bridge, packId, workspace, { title, body }, zhihuConfig);
  }

  async function resetCustomSample() {
    const next = { ...customByPack };
    delete next[packId];
    setCustomByPack(next);
    setEditorOpen(false);
    toast.success("已恢复内置示例");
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
    toast.success(next?.accessSecret?.trim() ? "已启用知乎实时依据" : "已切回演示夹具");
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
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="min-h-screen bg-[#FAF7F2] text-[#1C1915]"
          >
            <LandingPage
              shell={bridge.shell}
              packs={packs}
              onPickScenario={(id) => void choosePack(id, true)}
              onStartOnboarding={() => setView("onboarding")}
              onEnterWorkbench={() => setView("review")}
            />
          </motion.div>
        ) : (
          <motion.div
            key="workbench"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="flex h-screen w-screen overflow-hidden bg-[#FAF7F2] text-[#1C1915]"
          >
            {/* Quiet Left Rail */}
            <aside className="hidden md:flex w-[216px] shrink-0 flex-col border-r border-[#E8E0D3] bg-[#F4EFE6]/80">
              <button
                type="button"
                onClick={() => setView("landing")}
                title="返回引导首页"
                className="flex h-14 items-center gap-2.5 border-b border-[#E8E0D3] px-4 text-left hover:bg-[#ECE5D9] transition-colors cursor-pointer"
              >
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#8D2F2A] font-serif text-xs font-bold text-[#FFFDF9]">
                  审
                </div>
                <span className="truncate font-serif text-[14px] font-semibold text-[#1C1915]">
                  可平移法务台
                </span>
              </button>

              <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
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
                          ? "bg-[#FFFDF9] font-semibold text-[#8D2F2A] border border-[#E5DDD0]"
                          : "font-medium text-[#4A433A] hover:bg-[#EAE3D7] hover:text-[#1C1915]",
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon size={15} strokeWidth={1.6} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge !== null ? (
                        <span className="rounded-full bg-[#F9ECEA] px-1.5 py-0.5 text-[11px] font-semibold tabular leading-none text-[#8D2F2A]">
                          {badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                <div className="px-2.5 pt-5 pb-1 text-[11px] font-medium text-[#8C8275]">
                  行业规则包
                </div>
                {packs.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => void choosePack(pack.id, true)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors cursor-pointer text-left",
                      pack.id === packId && view === "review"
                        ? "bg-[#ECE4D7] font-semibold text-[#1C1915]"
                        : "text-[#4A433A] hover:bg-[#EAE3D7]",
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText size={13} strokeWidth={1.6} className="shrink-0" />
                      <span className="truncate">{pack.title}</span>
                    </span>
                  </button>
                ))}
              </nav>

              <div className="border-t border-[#E8E0D3] px-4 py-3 text-xs text-[#766D62]">
                <button
                  type="button"
                  onClick={() => setConnectorOpen(true)}
                  className="flex w-full items-center justify-between font-medium text-[#4A433A] hover:text-[#8D2F2A] cursor-pointer"
                >
                  <span>知乎依据</span>
                  <span className="inline-flex items-center gap-1.5 text-[#1C1915]">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        review?.connector.mode === "live" ? "bg-[#1E6B47]" : "bg-[#9CA3AF]",
                      )}
                    />
                    {review?.connector.mode === "live" ? "实时" : "夹具"}
                  </span>
                </button>
              </div>
            </aside>

            {/* Main Content */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FAF7F2]">
              <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E8E0D3] bg-[#FAF7F2] px-4 sm:px-7">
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
                      <span className="hidden sm:inline">接入公司</span>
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
                    variant="ghost"
                    className="hidden sm:inline-flex"
                    onClick={() => void saveMemo("md")}
                    disabled={!review || loading}
                  >
                    文本底稿
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    title="刷新"
                    disabled={loading}
                    onClick={() =>
                      void runReview(bridge, packId, workspace, customByPack[packId] ?? null, zhihuConfig)
                    }
                  >
                    <RefreshCw size={14} strokeWidth={1.6} className={loading ? "animate-spin" : ""} />
                  </Button>
                </div>
              </header>

              {/* Mobile Nav */}
              <div className="flex md:hidden items-center gap-1 border-b border-[#E8E0D3] bg-[#F4EFE6] px-3 py-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setView("landing")}
                  className="rounded-md px-2.5 py-1 text-xs text-[#4A433A] whitespace-nowrap"
                >
                  首页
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
                <div className="mx-auto max-w-[1140px] px-4 py-6 sm:px-8 sm:py-7">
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
                          onSelectPack={(id) => void choosePack(id, false)}
                          onOpenEditor={() => setEditorOpen(true)}
                          onResetCustom={() => void resetCustomSample()}
                          onInspectCard={setDetailCard}
                          onOpenUrl={(url) => void bridge.openExternal(url)}
                        />
                      ) : null}

                      {view === "onboarding" ? (
                        <ProgressiveOnboardingView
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
  onPickScenario,
  onStartOnboarding,
  onEnterWorkbench,
}: {
  shell: "desktop" | "web";
  packs: PackSummary[];
  onPickScenario: (id: string) => void;
  onStartOnboarding: () => void;
  onEnterWorkbench: () => void;
}) {
  const quickDoors = [
    {
      id: "public-materials",
      title: "对外宣传排雷",
      hint: "看看「星河示意」哪里写得太满",
    },
    {
      id: "ai-product-compliance",
      title: "产品上线自查",
      hint: "看看「岚镜助手」漏了哪些边界",
    },
    {
      id: "medicine-claims",
      title: "换个行业试试",
      hint: "切换医药清单，看如何只改规则不重搭",
    },
  ];

  return (
    <div className="mx-auto flex min-h-screen max-w-[1040px] flex-col px-6 py-7 sm:px-10 sm:py-9">
      {/* Minimal Header */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="grid h-7 w-7 place-items-center rounded-md bg-[#8D2F2A] font-serif text-xs font-bold text-[#FFFDF9]">
            审
          </div>
          <span className="font-serif text-[16px] font-semibold tracking-wide text-[#1C1915]">
            可平移法务台
          </span>
          {shell === "desktop" ? (
            <span className="hidden sm:inline text-xs text-[#8C8275]">· 桌面版</span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onEnterWorkbench}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4A433A] hover:text-[#8D2F2A] transition-colors cursor-pointer"
        >
          进入工作台
          <ArrowRight size={14} strokeWidth={1.6} />
        </button>
      </header>

      {/* Airy Claude-Style Hero: Generous Space + Bespoke Editorial Art */}
      <main className="flex flex-1 flex-col justify-center py-10 sm:py-14">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
            className="lg:col-span-6"
          >
            <h1 className="font-serif text-[32px] sm:text-[42px] font-semibold leading-[1.22] tracking-[-0.02em] text-[#1C1915]">
              一粒种子，
              <br />
              长出每家公司的法务台
            </h1>

            <p className="mt-5 max-w-[440px] text-[15.5px] leading-[1.75] text-[#574F45]">
              换个行业或客户，不必把工作台推倒重搭。挑一个样例点进来看，或者花半分钟配一套适合你们团队的规则。
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="md"
                className="h-11 px-5 text-[14px]"
                onClick={() => onPickScenario("public-materials")}
              >
                挑个样例看看
                <ArrowRight size={15} strokeWidth={1.7} />
              </Button>
              <Button
                variant="secondary"
                size="md"
                className="h-11 px-5 text-[14px]"
                onClick={onStartOnboarding}
              >
                <Sprout size={15} strokeWidth={1.6} />
                为公司配一套
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
            className="lg:col-span-6 flex justify-center"
          >
            <img
              src={heroSeedImg}
              alt="可平移法务台种子生长插画"
              className="w-full max-w-[460px] select-none mix-blend-multiply"
            />
          </motion.div>
        </div>

        {/* Quiet 3-Door Curiosity Row */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: EASE_OUT_EXPO }}
          className="mt-14 sm:mt-16"
        >
          <div className="mb-3.5 text-xs font-medium text-[#8C8275]">
            点进一个场景，慢慢看它如何工作
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {quickDoors.map((door) => {
              const exists = packs.some((p) => p.id === door.id) || door.id === "public-materials";
              return (
                <button
                  key={door.id}
                  type="button"
                  disabled={!exists}
                  onClick={() => onPickScenario(door.id)}
                  className="group flex flex-col justify-between rounded-xl border border-[#E6DFD3] bg-[#FFFDF9]/85 p-5 text-left transition-all duration-150 hover:border-[#8D2F2A]/50 hover:bg-[#FFFDF9] hover:-translate-y-0.5 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif text-[16px] font-semibold text-[#1C1915] group-hover:text-[#8D2F2A]">
                        {door.title}
                      </span>
                      <ArrowRight
                        size={15}
                        strokeWidth={1.6}
                        className="text-[#8C8275] transition-transform group-hover:translate-x-0.5 group-hover:text-[#8D2F2A]"
                      />
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#6E655A]">{door.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </motion.section>
      </main>

      <footer className="pt-4 text-center text-xs text-[#8C8275]">
        规则筛选 · 知乎实务依据对照 · 条号留给人工核对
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
  selectedFindingId: string | null;
  setSelectedFindingId: (id: string | null) => void;
  workspace: WorkspaceConfig | null;
  hasCustomSample: boolean;
  onSelectPack: (id: string) => void;
  onOpenEditor: () => void;
  onResetCustom: () => void;
  onInspectCard: (card: WorkCard) => void;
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
      {/* Clean Pack Pills + Paste Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {packs.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => onSelectPack(pack.id)}
              className={cn(
                "rounded-lg border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer",
                pack.id === packId
                  ? "border-[#8D2F2A] bg-[#F9ECEA] text-[#8D2F2A] font-semibold"
                  : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A] hover:border-[#CFC4B2]",
              )}
            >
              {pack.title}
            </button>
          ))}
        </div>
        {review?.mode === "full" ? (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={onOpenEditor}>
              <Upload size={13} strokeWidth={1.6} />
              贴入自己的文本
            </Button>
            {hasCustomSample ? (
              <Button size="sm" variant="ghost" onClick={onResetCustom}>
                恢复示例
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {review?.previewBanner ? (
        <p className="mt-4 rounded-lg border border-[#F0D5A8] bg-[#FEF7EA] px-4 py-2.5 text-[13px] text-[#9A5B13]">
          {review.previewBanner}
        </p>
      ) : null}

      {loading ? (
        <p className="py-10 text-xs text-[#766D62]">正在梳理规则与依据...</p>
      ) : null}

      {review && !loading ? (
        <>
          {review.mode === "full" ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {[
                { key: "block" as const, label: "阻断", count: review.counts.block, cls: "text-[#9B2226]" },
                { key: "caution" as const, label: "注意", count: review.counts.caution, cls: "text-[#9A5B13]" },
                { key: "unverified" as const, label: "未核验", count: review.counts.unverified, cls: "text-[#57534E]" },
                { key: "pass" as const, label: "通过", count: review.counts.pass, cls: "text-[#1E6B47]" },
              ].map((stat) => (
                <button
                  key={stat.key}
                  type="button"
                  onClick={() => setFilter(filter === stat.key ? "open" : stat.key)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    filter === stat.key
                      ? "border-[#8D2F2A] bg-[#F9ECEA]"
                      : "border-[#E5DDD0] bg-[#FFFDF9] hover:bg-[#F4EFE6]",
                  )}
                >
                  <span className="text-[#4A433A]">{stat.label}</span>
                  <span className={cn("font-semibold tabular", stat.cls)}>
                    {String(stat.count).padStart(2, "0")}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-4">
              <Badge tone="unverified">预览清单 {review.cards.length} 项（不运行判定）</Badge>
            </div>
          )}

          <div
            className={cn(
              "mt-5 grid gap-6 items-start",
              review.sample ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1",
            )}
          >
            {/* Left Findings Stream: Calm & Progressive */}
            <div className={review.sample ? "lg:col-span-6" : ""}>
              <div className="divide-y divide-[#E8E0D3] rounded-xl border border-[#E5DDD0] bg-[#FFFDF9]">
                {visible.length === 0 ? (
                  <p className="px-5 py-8 text-xs text-[#766D62]">这一档暂无条目。</p>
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
                  <summary className="px-4 py-3 text-[13px] font-medium text-[#6E655A] cursor-pointer">
                    已通过 {passed.length} 项（点击展开）
                  </summary>
                  <div className="divide-y divide-[#E8E0D3] border-t border-[#E8E0D3]">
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

              <p className="mt-4 text-[11.5px] text-[#8C8275]">{DEMO_DISCLAIMER}</p>
            </div>

            {/* Right Document Highlight Reader */}
            {review.sample ? (
              <aside
                ref={docRef}
                className="lg:col-span-6 lg:sticky lg:top-4 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#E8E0D3] bg-[#F4EFE6]/70 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-serif text-[14px] font-semibold text-[#1C1915]">
                      {review.sample.title}
                    </div>
                    <div className="text-[11px] text-[#8C8275]">点击原文标色处，查看修改建议</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={onOpenEditor}>
                    替换文本
                  </Button>
                </div>

                <div className="max-h-[calc(100vh-280px)] overflow-y-auto px-5 py-5 whitespace-pre-wrap text-[14px] leading-[1.85] text-[#1C1915]">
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
                  <div className="border-t border-[#E8E0D3] bg-[#FAF7F2] px-5 py-3.5 text-xs text-[#4A433A]">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <strong className="text-[#1C1915]">知乎直答参考</strong>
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
        "px-5 py-4 transition-colors cursor-pointer",
        selected ? "bg-[#FDF8F6]" : "hover:bg-[#FAF7F2]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="font-serif text-[15px] font-semibold text-[#1C1915]">{card.title}</span>
        <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
      </div>

      <p className="mt-1.5 text-[13px] leading-relaxed text-[#574F45]">{guide.plainWhy}</p>

      {selected ? (
        <div className="mt-3 space-y-2.5 pt-2.5 border-t border-[#E8E0D3]/80">
          {card.status !== "pass" ? (
            <p className="text-[12.5px] font-medium text-[#8D2F2A]">{guide.suggestion}</p>
          ) : null}
          <div
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {card.source_anchor.slice(0, 2).map((anchor) => (
              <button
                key={`${card.id}-${anchor.url}-${anchor.title}`}
                type="button"
                onClick={() => onOpenUrl(anchor.url)}
                className="inline-flex items-center gap-1 text-xs text-[#1E435A] underline decoration-[#1E435A]/35 underline-offset-2 hover:decoration-[#1E435A] cursor-pointer"
              >
                {anchor.title}
                <ArrowUpRight size={12} strokeWidth={1.6} />
              </button>
            ))}
            <button
              type="button"
              onClick={onInspect}
              className="text-xs font-medium text-[#8D2F2A] underline underline-offset-2 cursor-pointer"
            >
              全部 {card.source_anchor.length} 条依据 →
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2 text-xs text-[#8C8275]" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onInspect}
            className="hover:text-[#8D2F2A] cursor-pointer"
          >
            点击查看改法与依据 →
          </button>
        </div>
      )}
    </article>
  );
}

function ProgressiveOnboardingView({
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
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [companyLabel, setCompanyLabel] = useState(
    initialSoil === "默认演示工作台" ? "" : initialSoil,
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
        companyLabel.trim() || "我的法务团队",
      ),
    [previewWorkspace, connectorMode, companyLabel],
  );

  return (
    <div className="mx-auto max-w-[680px] py-4 sm:py-8">
      {/* Calm Step Indicator */}
      <div className="mb-8 flex items-center justify-between text-xs text-[#8C8275]">
        <span>{step <= 3 ? `第 ${step} 步 · 共 3 步` : "专属工作台已就绪"}</span>
        <div className="flex gap-1.5">
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={cn(
                "h-1.5 w-8 rounded-full transition-colors",
                step >= n ? "bg-[#8D2F2A]" : "bg-[#E5DDD0]",
              )}
            />
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {step === 1 ? (
          <motion.div
            key="ob-1"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
          >
            <h1 className="font-serif text-[26px] font-semibold text-[#1C1915]">
              你们平时主要审查哪类材料？
            </h1>
            <p className="mt-2 text-[14px] text-[#6E655A]">
              先选一个最贴近的业务场景，工作台会自动配好对应规则。
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { value: "public", title: "对外宣传与发布稿", sub: "检查夸大宣传、推荐语与隐私承诺" },
                { value: "ai-product", title: "人工智能产品说明", sub: "检查能力边界、授权与生成标识" },
                { value: "medicine", title: "医药与健康宣称", sub: "生成医疗广告与宣称预览清单" },
                { value: "automotive", title: "智能汽车宣传", sub: "生成智驾边界与数据安全预览清单" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setIndustry(opt.value as GrillAnswers["industry"])}
                  className={cn(
                    "rounded-xl border p-4 text-left transition-all cursor-pointer",
                    industry === opt.value
                      ? "border-[#8D2F2A] bg-[#FDF8F6]"
                      : "border-[#E5DDD0] bg-[#FFFDF9] hover:border-[#CFC4B2]",
                  )}
                >
                  <div className="font-serif text-[15px] font-semibold text-[#1C1915]">{opt.title}</div>
                  <div className="mt-1 text-xs text-[#766D62]">{opt.sub}</div>
                </button>
              ))}
            </div>

            <div className="mt-6">
              <label className="block text-xs text-[#766D62]" htmlFor="ob-co">
                公司或团队名称（选填）
              </label>
              <input
                id="ob-co"
                className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FFFDF9] px-3.5 py-2.5 text-[14px] text-[#1C1915]"
                value={companyLabel}
                onChange={(e) => setCompanyLabel(e.target.value)}
                placeholder="例如：星河科技法务部"
              />
            </div>

            <div className="mt-8 flex justify-end">
              <Button variant="primary" size="md" onClick={() => setStep(2)}>
                下一步
                <ArrowRight size={15} strokeWidth={1.7} />
              </Button>
            </div>
          </motion.div>
        ) : null}

        {step === 2 ? (
          <motion.div
            key="ob-2"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
          >
            <h1 className="font-serif text-[26px] font-semibold text-[#1C1915]">
              团队最怕漏掉什么？依据从哪来？
            </h1>
            <p className="mt-2 text-[14px] text-[#6E655A]">
              这会决定工作台默认把哪类风险排在最上面。
            </p>

            <div className="mt-6">
              <div className="text-xs font-medium text-[#766D62]">最关注的一类风险</div>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {[
                  { value: "absolute-claims", label: "绝对化宣传用语" },
                  { value: "personal-info", label: "隐私与数据越界" },
                  { value: "ai-label", label: "人工智能能力与标识" },
                  { value: "medical-claims", label: "医疗与特殊行业红线" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTask(opt.value as RiskFocus)}
                    className={cn(
                      "rounded-lg border px-3.5 py-2 text-[13.5px] transition-colors cursor-pointer",
                      task === opt.value
                        ? "border-[#8D2F2A] bg-[#F9ECEA] font-semibold text-[#8D2F2A]"
                        : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A] hover:border-[#CFC4B2]",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <div className="text-xs font-medium text-[#766D62]">核对依据来源</div>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {[
                  { value: "both", label: "官方法源 + 知乎实务讨论（推荐）" },
                  { value: "official", label: "只看官方法源入口" },
                  { value: "zhihu", label: "只看知乎讨论与直答" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSources(opt.value as GrillAnswers["sources"])}
                    className={cn(
                      "rounded-lg border px-3.5 py-2 text-[13.5px] transition-colors cursor-pointer",
                      sources === opt.value
                        ? "border-[#8D2F2A] bg-[#F9ECEA] font-semibold text-[#8D2F2A]"
                        : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A] hover:border-[#CFC4B2]",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between">
              <Button variant="ghost" size="md" onClick={() => setStep(1)}>
                <ArrowLeft size={15} strokeWidth={1.6} />
                上一步
              </Button>
              <Button variant="primary" size="md" onClick={() => setStep(3)}>
                下一步
                <ArrowRight size={15} strokeWidth={1.7} />
              </Button>
            </div>
          </motion.div>
        ) : null}

        {step === 3 ? (
          <motion.div
            key="ob-3"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
          >
            <h1 className="font-serif text-[26px] font-semibold text-[#1C1915]">
              谁来用这份审查底稿？
            </h1>
            <p className="mt-2 text-[14px] text-[#6E655A]">
              系统已锁定「{MANUAL_REVIEW}」，绝不编造条号。
            </p>

            <div className="mt-6">
              <div className="text-xs font-medium text-[#766D62]">使用者角色</div>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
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
                      "rounded-lg border px-3.5 py-2 text-[13.5px] transition-colors cursor-pointer",
                      role === opt.value
                        ? "border-[#8D2F2A] bg-[#F9ECEA] font-semibold text-[#8D2F2A]"
                        : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A] hover:border-[#CFC4B2]",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <div className="text-xs font-medium text-[#766D62]">结果展示习惯</div>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {[
                  { value: "open", label: "先看风险，折叠通过项（推荐）" },
                  { value: "all", label: "全量展开所有检查项" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDisplay(opt.value as GrillAnswers["display"])}
                    className={cn(
                      "rounded-lg border px-3.5 py-2 text-[13.5px] transition-colors cursor-pointer",
                      display === opt.value
                        ? "border-[#8D2F2A] bg-[#F9ECEA] font-semibold text-[#8D2F2A]"
                        : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A] hover:border-[#CFC4B2]",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
                {[
                  { value: "memo", label: "导出风险意见底稿" },
                  { value: "summary", label: "导出业务易读版" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setOutput(opt.value as GrillAnswers["output"])}
                    className={cn(
                      "rounded-lg border px-3.5 py-2 text-[13.5px] transition-colors cursor-pointer",
                      output === opt.value
                        ? "border-[#8D2F2A] bg-[#F9ECEA] font-semibold text-[#8D2F2A]"
                        : "border-[#E5DDD0] bg-[#FFFDF9] text-[#4A433A] hover:border-[#CFC4B2]",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between">
              <Button variant="ghost" size="md" onClick={() => setStep(2)}>
                <ArrowLeft size={15} strokeWidth={1.6} />
                上一步
              </Button>
              <Button variant="primary" size="md" onClick={() => setStep(4)}>
                生成专属工作台
                <ArrowRight size={15} strokeWidth={1.7} />
              </Button>
            </div>
          </motion.div>
        ) : null}

        {step === 4 ? (
          <motion.div
            key="ob-4"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="rounded-2xl border border-[#E5DDD0] bg-[#FFFDF9] p-6 sm:p-8"
          >
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-serif text-[22px] font-semibold text-[#1C1915]">
                已为「{companyLabel.trim() || "你的团队"}」配好工作台
              </h1>
              <Badge tone={previewWorkspace.engine === "preview" ? "unverified" : "seal"}>
                {previewWorkspace.engine === "preview" ? "预览清单" : "完整规则"}
              </Badge>
            </div>

            <dl className="mt-5 divide-y divide-[#E8E0D3] text-[13.5px]">
              <div className="grid grid-cols-[100px_1fr] gap-3 py-3">
                <dt className="text-[#766D62]">启用规则包</dt>
                <dd className="font-medium text-[#1C1915]">
                  {PACK_TITLE_ZH[previewBlueprint.activePackId] ?? previewBlueprint.activePackId}
                </dd>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-3 py-3">
                <dt className="text-[#766D62]">视角与产出</dt>
                <dd className="font-medium text-[#1C1915]">
                  {previewWorkspace.roleLabel} · {previewWorkspace.outputLabel}
                </dd>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-3 py-3">
                <dt className="text-[#766D62]">置顶关注</dt>
                <dd className="font-medium text-[#1C1915]">{previewWorkspace.taskLabel}</dd>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-3 py-3">
                <dt className="text-[#766D62]">依据来源</dt>
                <dd className="font-medium text-[#1C1915]">
                  {sources === "both"
                    ? "官方法源 + 知乎讨论与直答"
                    : sources === "official"
                      ? "仅官方法源入口"
                      : "仅知乎讨论与直答"}
                </dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
              <Button variant="ghost" size="md" onClick={() => setStep(1)}>
                重新选择
              </Button>
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" size="md" onClick={() => onExportSeed(previewBlueprint)}>
                  <Download size={15} strokeWidth={1.6} />
                  导出配置文件
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => onApply(previewWorkspace, companyLabel)}
                >
                  <CheckCircle2 size={15} strokeWidth={1.7} />
                  立即进入工作台
                </Button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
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
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E8E0D3] pb-4">
        <div>
          <h1 className="font-serif text-[20px] font-semibold text-[#1C1915]">
            规则包结构与企业对接接口
          </h1>
          <p className="mt-1 text-[13px] text-[#766D62]">
            供研发与实施团队查看：工作台的五大扩展槽位、行业规则清单与知乎连接设置。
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
              : "未配置凭证时诚实标注为演示夹具；填入密钥后直连知乎搜索与直答，自动脱敏法条条号。"}
          </p>
        </section>

        <section className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-5">
          <h3 className="font-serif text-[15px] font-semibold text-[#1C1915]">当前适配配置</h3>
          <p className="mt-2 text-[13px] text-[#4A433A]">
            当前工作区：<strong className="text-[#1C1915]">{blueprint.soilName}</strong>
          </p>
          <p className="mt-1 text-xs text-[#766D62]">
            所有业务工作流包统一按轻契约渲染，替换行业包即可适配新业务。
          </p>
        </section>
      </div>

      <h3 className="mt-7 mb-2.5 font-serif text-[15px] font-semibold text-[#1C1915]">
        企业落地五大接口
      </h3>
      <div className="overflow-x-auto rounded-xl border border-[#E5DDD0] bg-[#FFFDF9]">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#E5DDD0] bg-[#F4EFE6] text-left text-xs text-[#4A433A]">
              <th className="px-4 py-2.5">层级</th>
              <th className="px-4 py-2.5">接口名称</th>
              <th className="px-4 py-2.5">状态</th>
              <th className="px-4 py-2.5">当前绑定</th>
              <th className="px-4 py-2.5">对接企业时替换目标</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E0D3]">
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

      <h3 className="mt-7 mb-2.5 font-serif text-[15px] font-semibold text-[#1C1915]">
        行业规则包清单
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
              在工作台打开
            </Button>
          </div>
          <div className="mt-4 divide-y divide-[#E8E0D3] border-t border-[#E8E0D3]">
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
              运行审查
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
        placeholder="输入待检查文本..."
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
          <div className="mt-2 divide-y divide-[#E8E0D3] border-t border-[#E8E0D3]">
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
