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
import {
  buildPackFromCompiledDraft,
  compilePolicyDocuments,
  DEMO_POLICY_LIVE_ECOMMERCE,
  DEMO_POLICY_SAAS_NDA,
  draftToTreeSelection,
  PILLAR_LABEL_ZH,
  type CompiledPlaybookDraft,
  type PolicyDocumentInput,
} from "../lib/docCompiler";
import { buildHighlightedSegments, guidanceFor } from "../lib/guidance";
import { buildSeedBlueprint, renderSeedYaml, type SeedBlueprint } from "../lib/seed";
import {
  composeCompanyPack,
  type CrossBorderBranch,
  type JudicialBranch,
  type RegBranch,
  type TreeSelection,
} from "../lib/treeBuilder";
import {
  DEMO_DISCLAIMER,
  MANUAL_REVIEW,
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
import { HeroBloomingFlower } from "./HeroBloomingFlower";
import { LivingSeedTree } from "./LivingSeedTree";
import { Badge, Button, EASE_OUT_EXPO, SlideOverSheet, cn, type BadgeTone } from "./primitives";

type ViewKey = "landing" | "review" | "onboarding" | "blueprint";

const STORAGE_KEY = "plw.workspace.v9";
const CUSTOM_PACK_STORAGE_KEY = "plw.customPack.v9";
const ZHIHU_STORAGE_KEY = "plw.zhihu.v1";

const WORKBENCH_NAV: Array<{
  key: Exclude<ViewKey, "landing">;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}> = [
  { key: "review", label: "审查工作台", icon: FileSearch },
  { key: "onboarding", label: "投入文档配新台", icon: Sprout },
  { key: "blueprint", label: "规则包与连接器", icon: Layers },
];

const PACK_TITLE_ZH: Record<string, string> = {
  "finance-compliance": "金融资管宣传与推介审查",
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
  const [customPack, setCustomPack] = useState<LoadedPack | null>(() => readCustomPack());
  const [zhihuConfig, setZhihuConfig] = useState<ZhihuRuntimeConfig | null>(() => readZhihuConfig());
  const [hasEnvSecret, setHasEnvSecret] = useState(false);
  const [packId, setPackId] = useState("finance-compliance");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<WorkStatus | "open">("open");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [connectorOpen, setConnectorOpen] = useState(false);
  const [detailCard, setDetailCard] = useState<WorkCard | null>(null);
  const [soilName, setSoilName] = useState("默认演示工作台");
  const [customByPack, setCustomByPack] = useState<Record<string, { title: string; body: string }>>({});

  const effectivePackDetails = useMemo(
    () => (customPack ? [...allPackDetails, customPack] : allPackDetails),
    [allPackDetails, customPack],
  );

  useEffect(() => {
    const stored = readWorkspace();
    setWorkspace(stored);
    const initial = stored?.activePackId ?? "finance-compliance";
    setPackId(initial);
    void bridge.envStatus?.().then((res) => setHasEnvSecret(Boolean(res?.hasEnvSecret)));
    void runReview(bridge, initial, stored, null, zhihuConfig, customPack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge]);

  async function runReview(
    activeBridge: WorkbenchBridge,
    targetPackId: string,
    ws: WorkspaceConfig | null,
    customSample: { title?: string; body: string } | null,
    zConfig: ZhihuRuntimeConfig | null,
    cPack: LoadedPack | null = customPack,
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
        customPack: cPack,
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
    await runReview(bridge, nextId, workspace, customByPack[nextId] ?? null, zhihuConfig, customPack);
  }

  async function applyTreePack(nextPack: LoadedPack, selection: TreeSelection) {
    const companyLabel = selection.companyName.trim() || "我的公司";
    const nextWs: WorkspaceConfig = {
      version: "0.9.0",
      activePackId: nextPack.id,
      engine: "full",
      enabledPackIds: [
        "finance-compliance",
        "public-materials",
        "ai-product-compliance",
        "medicine-claims",
        nextPack.id,
      ],
      previewPackId: "medicine-claims",
      jurisdiction: "CN",
      jurisdictionNote: null,
      audience: "public",
      audienceNote: `${companyLabel} · 定制工作流`,
      materialNote: null,
      roleLabel: companyLabel,
      taskLabel: nextPack.summary.practice,
      outputLabel: "风险意见底稿",
      displayPreference: "open",
      riskFocus: "absolute-claims",
      connectors: ["official-law", "zhihu-search", "zhihu-zhida"],
      reader: "counsel",
      uncertaintyPolicy: MANUAL_REVIEW,
      acceptsInternalMaterials: false,
      fictionalSamplesOnly: true,
      generatedBy: "grill-me",
    };
    setCustomPack(nextPack);
    setWorkspace(nextWs);
    setSoilName(companyLabel);
    window.localStorage.setItem(CUSTOM_PACK_STORAGE_KEY, JSON.stringify(nextPack));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextWs));
    setFilter("open");
    setPackId(nextPack.id);
    setView("review");
    toast.success(`「${nextPack.manifest.title}」已长成并开始试审`);
    await runReview(bridge, nextPack.id, nextWs, customByPack[nextPack.id] ?? null, zhihuConfig, nextPack);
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
                        <TreeBuilderOnboardingView
                          initialCompany={soilName === "默认演示工作台" ? "" : soilName}
                          onBuild={(pack, sel) => void applyTreePack(pack, sel)}
                          onExportSeed={(bp) => void exportSeedYaml(bp)}
                        />
                      ) : null}

                      {view === "blueprint" ? (
                        <BlueprintAndConnectorsView
                          packDetails={effectivePackDetails}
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
      id: "finance-compliance",
      title: "金融资管强监管（1 号样板）",
      hint: "看看「清源资管示例」保本、返费与代持等深水红线",
    },
    {
      id: "public-materials",
      title: "对外宣传排雷",
      hint: "看看「星河示意」哪里写得太满",
    },
    {
      id: "__onboarding__",
      title: "投入企业文档 · 自动编译",
      hint: "拖入电商直播或 SaaS 采购制度，20 秒长出专属台",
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

      {/* Airy Hero: Generous Space + Living Blooming Flower Animation */}
      <main className="flex flex-1 flex-col justify-center py-8 sm:py-12">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
            className="lg:col-span-6"
          >
            <h1 className="font-serif text-[32px] sm:text-[42px] font-semibold leading-[1.22] tracking-[-0.02em] text-[#1C1915]">
              一份旧制度，
              <br />
              长出每家公司的法务台
            </h1>

            <p className="mt-5 max-w-[440px] text-[15.5px] leading-[1.75] text-[#574F45]">
              通用审查底座扛得住金融强监管，换新公司也不必推倒重搭。投入几份内部制度或红线范本，工作台自己长出专属规则。
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="md"
                className="h-11 px-5 text-[14px]"
                onClick={() => onPickScenario("finance-compliance")}
              >
                看 1 号金融样板
                <ArrowRight size={15} strokeWidth={1.7} />
              </Button>
              <Button
                variant="secondary"
                size="md"
                className="h-11 px-5 text-[14px]"
                onClick={onStartOnboarding}
              >
                <Sprout size={15} strokeWidth={1.6} />
                投入文档配新台
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="lg:col-span-6 flex justify-center"
          >
            <HeroBloomingFlower />
          </motion.div>
        </div>

        {/* Quiet 3-Door Curiosity Row */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: EASE_OUT_EXPO }}
          className="mt-12 sm:mt-14"
        >
          <div className="mb-3.5 text-xs font-medium text-[#8C8275]">
            点进一个场景，看底座如何平移适配
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {quickDoors.map((door) => {
              const isOnboardingDoor = door.id === "__onboarding__";
              const exists =
                isOnboardingDoor ||
                packs.some((p) => p.id === door.id) ||
                door.id === "finance-compliance";
              return (
                <button
                  key={door.id}
                  type="button"
                  disabled={!exists}
                  onClick={() => (isOnboardingDoor ? onStartOnboarding() : onPickScenario(door.id))}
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

const REG_OPTION_META: Array<{ value: RegBranch; title: string; sub: string }> = [
  { value: "finance", title: "金融与资管强监管", sub: "排查保本收益、稳赚、无牌照暗示与合格投资者声明" },
  { value: "medicine", title: "医药与健康宣称", sub: "排查根治疗效承诺、安全无副作用与禁忌提示缺失" },
  { value: "ai-tech", title: "人工智能与平台科技", sub: "排查算法完全自主、隐私越界与生成内容标识" },
  { value: "general", title: "一般商业经营", sub: "排查绝对化最词、商业诋毁与促销资质模糊" },
];

const JUDICIAL_OPTION_META: Array<{ value: JudicialBranch; title: string; sub: string }> = [
  { value: "external-comm", title: "对外商务沟通", sub: "口头答应、全权代表签约与事后可被追责的兜底承诺" },
  { value: "contract-risk", title: "合同与履约风控", sub: "单方无限责任、违约金失衡与事实违约风险点" },
  { value: "dispute-letter", title: "争议与发函核对", sub: "函件定性过激、缺少证据前置核对与单方断定违法" },
];

const CROSS_BORDER_META: Array<{ value: CrossBorderBranch; title: string; sub: string }> = [
  { value: "domestic", title: "仅中国境内业务", sub: "聚焦境内个人信息最小必要收集与对外披露告知" },
  { value: "overseas", title: "涉外及海外出海业务", sub: "叠加数据跨境传输评估告知与海外客户隐私同步要求" },
];

function parseKeywordList(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\n,，、;；]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

function TreeBuilderOnboardingView({
  initialCompany,
  onBuild,
  onExportSeed,
}: {
  initialCompany: string;
  onBuild: (pack: LoadedPack, selection: TreeSelection) => void;
  onExportSeed: (bp: SeedBlueprint) => void;
}) {
  const [builderTab, setBuilderTab] = useState<"doc-compile" | "tree-manual">("doc-compile");
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [companyName, setCompanyName] = useState(initialCompany);

  // Document reverse-engineering compiler state
  const [docInputText, setDocInputText] = useState("");
  const [uploadedDocs, setUploadedDocs] = useState<PolicyDocumentInput[]>([]);
  const [compiledDraft, setCompiledDraft] = useState<CompiledPlaybookDraft | null>(null);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);

  // Manual 3-pillar state
  const [regBranch, setRegBranch] = useState<RegBranch>("finance");
  const [judicialBranches, setJudicialBranches] = useState<JudicialBranch[]>([
    "external-comm",
    "contract-risk",
  ]);
  const [crossBorder, setCrossBorder] = useState<CrossBorderBranch>("domestic");
  const [forbiddenText, setForbiddenText] = useState("");
  const [requiredText, setRequiredText] = useState("");

  const selection: TreeSelection = useMemo(
    () => ({
      companyName,
      regBranch,
      judicialBranches,
      crossBorder,
      customForbidden: parseKeywordList(forbiddenText),
      customRequired: parseKeywordList(requiredText),
    }),
    [companyName, regBranch, judicialBranches, crossBorder, forbiddenText, requiredText],
  );

  const composedPack = useMemo(() => composeCompanyPack(selection), [selection]);

  const compiledTreeSelection = useMemo(() => {
    if (!compiledDraft) {
      return {
        companyName: companyName || "待接入公司",
        regBranch: "general" as RegBranch,
        judicialBranches: ["external-comm" as JudicialBranch],
        crossBorder: "domestic" as CrossBorderBranch,
        customForbidden: [],
        customRequired: [],
      };
    }
    return draftToTreeSelection(compiledDraft);
  }, [compiledDraft, companyName]);

  const activeTreeSelection =
    builderTab === "doc-compile" ? compiledTreeSelection : selection;
  const activeRuleCount =
    builderTab === "doc-compile"
      ? compiledDraft
        ? compiledDraft.rules.filter((r) => r.enabled).length
        : 0
      : composedPack.checklist.items.length;

  const previewBlueprint = useMemo(
    () =>
      buildSeedBlueprint(
        {
          version: "0.9.0",
          activePackId: composedPack.id,
          engine: "full",
          enabledPackIds: [
            "finance-compliance",
            "public-materials",
            "ai-product-compliance",
            "medicine-claims",
            composedPack.id,
          ],
          previewPackId: "medicine-claims",
          jurisdiction: "CN",
          jurisdictionNote: null,
          audience: "public",
          audienceNote: `${(builderTab === "doc-compile" ? compiledDraft?.companyName : companyName) || "我的公司"} · 定制工作流`,
          materialNote: null,
          roleLabel: (builderTab === "doc-compile" ? compiledDraft?.companyName : companyName) || "我的公司",
          taskLabel: compiledDraft?.summaryLine ?? composedPack.summary.practice,
          outputLabel: "风险意见底稿",
          displayPreference: "open",
          riskFocus: "absolute-claims",
          connectors: ["official-law", "zhihu-search", "zhihu-zhida"],
          reader: "counsel",
          uncertaintyPolicy: MANUAL_REVIEW,
          acceptsInternalMaterials: false,
          fictionalSamplesOnly: true,
          generatedBy: "grill-me",
        },
        composedPack.id,
        "fixture",
        (builderTab === "doc-compile" ? compiledDraft?.companyName : companyName) || "我的公司",
      ),
    [composedPack, companyName, compiledDraft, builderTab],
  );

  function loadDemoPolicy(preset: typeof DEMO_POLICY_LIVE_ECOMMERCE) {
    setCompanyName(preset.companyName);
    setUploadedDocs(preset.docs);
    setDocInputText(preset.docs.map((d) => d.content).join("\n\n"));
    const draft = compilePolicyDocuments(preset.docs, preset.companyName);
    setCompiledDraft(draft);
    toast.success(`已从「${preset.companyName}」逆向抽取 ${draft.rules.length} 条规则卡`);
  }

  async function handlePolicyFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;
    const nextDocs: PolicyDocumentInput[] = [];
    for (const file of fileList.slice(0, 5)) {
      const content = await file.text();
      if (content.trim()) {
        nextDocs.push({ name: file.name, content });
      }
    }
    e.target.value = "";
    if (nextDocs.length === 0) {
      toast.error("所选文件为空，请上传包含文本的 .txt 或 .md 文件");
      return;
    }
    setUploadedDocs(nextDocs);
    setDocInputText(nextDocs.map((d) => d.content).join("\n\n"));
    const draft = compilePolicyDocuments(nextDocs, companyName);
    setCompanyName(draft.companyName);
    setCompiledDraft(draft);
    toast.success(`已读取 ${nextDocs.length} 份文件并拆出 ${draft.rules.length} 条规则卡`);
  }

  function handleCompilePastedDoc() {
    const trimmed = docInputText.trim();
    if (!trimmed) {
      toast.error("请先粘贴制度片段、上传文件，或直接点击上方示例文档");
      return;
    }
    const docsToCompile =
      uploadedDocs.length > 0 && uploadedDocs.map((d) => d.content).join("\n\n") === trimmed
        ? uploadedDocs
        : [{ name: "粘贴导入的企业制度文本.txt", content: trimmed }];
    const draft = compilePolicyDocuments(docsToCompile, companyName);
    setCompiledDraft(draft);
    toast.success(`已编译 ${draft.rules.length} 条可执行规则卡`);
  }

  function toggleCompiledRule(ruleId: string) {
    setCompiledDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
      };
    });
  }

  function toggleCompiledSeverity(ruleId: string) {
    setCompiledDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rules: prev.rules.map((r) =>
          r.id === ruleId && r.detect === "problem"
            ? { ...r, severity: r.severity === "block" ? "caution" : "block" }
            : r,
        ),
      };
    });
  }

  function hotLoadCompiledDraft() {
    if (!compiledDraft) return;
    try {
      const pack = buildPackFromCompiledDraft(compiledDraft);
      onBuild(pack, draftToTreeSelection(compiledDraft));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "热加载失败");
    }
  }

  function toggleJudicial(branch: JudicialBranch) {
    setJudicialBranches((prev) => {
      if (prev.includes(branch)) {
        if (prev.length === 1) {
          toast.info("司法与沟通防线至少保留一项");
          return prev;
        }
        return prev.filter((item) => item !== branch);
      }
      return [...prev, branch];
    });
  }

  return (
    <div className="mx-auto max-w-[1060px] py-3 sm:py-5">
      {/* Mode Switcher */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E0D3] pb-4">
        <div className="inline-flex rounded-xl border border-[#E5DDD0] bg-[#F4EFE6] p-1">
          <button
            type="button"
            onClick={() => setBuilderTab("doc-compile")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              builderTab === "doc-compile"
                ? "bg-[#FFFDF9] text-[#8D2F2A] shadow-xs"
                : "text-[#6E655A] hover:text-[#1C1915]",
            )}
          >
            投入公司文档 · 自动逆向编译（推荐）
          </button>
          <button
            type="button"
            onClick={() => setBuilderTab("tree-manual")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              builderTab === "tree-manual"
                ? "bg-[#FFFDF9] text-[#8D2F2A] shadow-xs"
                : "text-[#6E655A] hover:text-[#1C1915]",
            )}
          >
            按三支柱手动组装
          </button>
        </div>

        <span className="text-xs text-[#8C8275]">
          {builderTab === "doc-compile"
            ? "引擎与规则解耦 · 零代码热加载成新工作台"
            : `第 ${step} 步 · 共 4 步`}
        </span>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.12fr_0.88fr]">
        <div>
          {builderTab === "doc-compile" ? (
            <div className="space-y-5">
              <div>
                <h1 className="font-serif text-[25px] font-semibold text-[#1C1915]">
                  投入内部制度或范本，自动长出规则卡
                </h1>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#6E655A]">
                  不用手绘连线，也不用写代码：丢进过往合规清单、合同批注或违禁词表，系统立即拆成可勾选规则卡并热加载。
                </p>
              </div>

              {/* Zero-friction live pitch presets */}
              <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4">
                <div className="text-xs font-medium text-[#766D62]">
                  没有现成文档？点击一套跨行业企业资料现场试试：
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => loadDemoPolicy(DEMO_POLICY_LIVE_ECOMMERCE)}
                    className="rounded-lg border border-[#8D2F2A]/35 bg-[#FDF8F6] px-3.5 py-2 text-xs font-semibold text-[#8D2F2A] hover:bg-[#F9ECEA] transition-colors cursor-pointer"
                  >
                    + 电商直播带货违禁词红线
                  </button>
                  <button
                    type="button"
                    onClick={() => loadDemoPolicy(DEMO_POLICY_SAAS_NDA)}
                    className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2 text-xs font-medium text-[#4A433A] hover:border-[#8D2F2A]/45 hover:text-[#1C1915] transition-colors cursor-pointer"
                  >
                    + SaaS 标准采购与 NDA 政策
                  </button>
                  <input
                    ref={docFileInputRef}
                    type="file"
                    multiple
                    accept=".txt,.md,.markdown"
                    className="hidden"
                    onChange={(e) => void handlePolicyFileUpload(e)}
                  />
                  <button
                    type="button"
                    onClick={() => docFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#CFC4B2] bg-[#FFFDF9] px-3.5 py-2 text-xs font-medium text-[#4A433A] hover:border-[#8D2F2A] hover:text-[#8D2F2A] transition-colors cursor-pointer"
                  >
                    <Upload size={13} strokeWidth={1.6} />
                    上传 .txt / .md（最多 5 份）
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <label className="block text-xs font-medium text-[#766D62]" htmlFor="doc-co">
                    新企业或团队名称（选填，也可从文档标题自动识别）
                  </label>
                  <input
                    id="doc-co"
                    className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FFFDF9] px-3.5 py-2 text-[13.5px] text-[#1C1915]"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="例如：星云严选直播电商"
                  />
                </div>
                <div className="flex items-end">
                  <Button variant="secondary" size="md" onClick={handleCompilePastedDoc}>
                    <Sprout size={14} strokeWidth={1.6} />
                    解析下方文本
                  </Button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#766D62]" htmlFor="doc-paste">
                  文档内容预览（支持直接修改或粘贴公司规则原文）
                </label>
                <textarea
                  id="doc-paste"
                  rows={5}
                  className="mt-1.5 w-full rounded-xl border border-[#CFC4B2] bg-[#FFFDF9] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#1C1915]"
                  value={docInputText}
                  onChange={(e) => setDocInputText(e.target.value)}
                  placeholder="直接粘贴公司内部《广告红线规范》《合同审阅要点》或《外发审批要求》，支持多条规则并点击「解析下方文本」..."
                />
              </div>

              {/* Extracted Editable Rule Cards */}
              {compiledDraft ? (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className="rounded-2xl border border-[#E5DDD0] bg-[#FFFDF9] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E0D3] pb-3">
                    <div>
                      <div className="font-serif text-[16px] font-semibold text-[#1C1915]">
                        已编译「{compiledDraft.companyName}」规则卡片
                      </div>
                      <div className="mt-0.5 text-xs text-[#766D62]">
                        {compiledDraft.summaryLine} · 可随时勾选启用或调整拦截级别
                      </div>
                    </div>
                    <Badge tone="seal">
                      启用 {compiledDraft.rules.filter((r) => r.enabled).length} / {compiledDraft.rules.length}
                    </Badge>
                  </div>

                  <div className="mt-3 max-h-[300px] space-y-2.5 overflow-y-auto pr-1">
                    {compiledDraft.rules.map((rule) => (
                      <div
                        key={rule.id}
                        className={cn(
                          "rounded-xl border px-3.5 py-2.5 transition-colors",
                          rule.enabled
                            ? "border-[#E5DDD0] bg-[#FAF7F2]/65"
                            : "border-[#EDE6DA] bg-[#FAF7F2]/25 opacity-55",
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[13.5px] font-semibold text-[#1C1915] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={() => toggleCompiledRule(rule.id)}
                              className="accent-[#8D2F2A]"
                            />
                            {rule.title}
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Badge tone="neutral">{PILLAR_LABEL_ZH[rule.pillar]}</Badge>
                            {rule.detect === "problem" ? (
                              <button
                                type="button"
                                onClick={() => toggleCompiledSeverity(rule.id)}
                                className="cursor-pointer"
                                title="点击切换阻断 / 注意级别"
                              >
                                <Badge tone={rule.severity === "block" ? "danger" : "warning"}>
                                  {rule.severity === "block" ? "阻断" : "注意"}
                                </Badge>
                              </button>
                            ) : (
                              <Badge tone={rule.detect === "require" ? "warning" : "unverified"}>
                                {rule.detect === "require" ? "必备项" : "人工闸门"}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[#6E655A]">{rule.prompt}</p>
                        {rule.patterns.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {rule.patterns.map((pat) => (
                              <span
                                key={pat}
                                className="rounded bg-[#EAE2D3] px-1.5 py-0.5 text-[11px] text-[#4A433A]"
                              >
                                {pat}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E0D3] pt-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setCompiledDraft(null);
                        setUploadedDocs([]);
                        setDocInputText("");
                      }}
                    >
                      清空重来
                    </Button>
                    <div className="flex flex-wrap gap-2.5">
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => onExportSeed(previewBlueprint)}
                      >
                        <Download size={15} strokeWidth={1.6} />
                        导出配置
                      </Button>
                      <Button variant="primary" size="md" onClick={hotLoadCompiledDraft}>
                        <CheckCircle2 size={15} strokeWidth={1.7} />
                        热加载并立即试审
                      </Button>
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </div>
          ) : (
            <>
              <div className="mb-5 flex gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={cn(
                      "h-1.5 w-10 rounded-full transition-colors",
                      step >= n ? "bg-[#8D2F2A]" : "bg-[#E5DDD0]",
                    )}
                  />
                ))}
              </div>
              <AnimatePresence mode="wait">
                {step === 1 ? (
              <motion.div
                key="tree-step-1"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              >
                <h1 className="font-serif text-[26px] font-semibold text-[#1C1915]">
                  先定监管土壤：公司面对哪类行业监管？
                </h1>
                <p className="mt-2 text-[14px] text-[#6E655A]">
                  不同行业的行政监管口径完全不同；选定后，工作台会自动种下左主枝。
                </p>

                <div className="mt-6">
                  <label className="block text-xs font-medium text-[#766D62]" htmlFor="tree-co">
                    公司或法务团队名称（选填）
                  </label>
                  <input
                    id="tree-co"
                    className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FFFDF9] px-3.5 py-2.5 text-[14px] text-[#1C1915]"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="例如：明远私募合规部"
                  />
                </div>

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {REG_OPTION_META.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRegBranch(opt.value)}
                      className={cn(
                        "rounded-xl border p-4 text-left transition-all cursor-pointer",
                        regBranch === opt.value
                          ? "border-[#8D2F2A] bg-[#FDF8F6]"
                          : "border-[#E5DDD0] bg-[#FFFDF9] hover:border-[#CFC4B2]",
                      )}
                    >
                      <div className="font-serif text-[15px] font-semibold text-[#1C1915]">
                        {opt.title}
                      </div>
                      <div className="mt-1 text-xs leading-relaxed text-[#766D62]">{opt.sub}</div>
                    </button>
                  ))}
                </div>

                <div className="mt-8 flex justify-end">
                  <Button variant="primary" size="md" onClick={() => setStep(2)}>
                    下一步：司法与沟通
                    <ArrowRight size={15} strokeWidth={1.7} />
                  </Button>
                </div>
              </motion.div>
            ) : null}

            {step === 2 ? (
              <motion.div
                key="tree-step-2"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              >
                <h1 className="font-serif text-[26px] font-semibold text-[#1C1915]">
                  再定司法防线：法务常审查哪些对外表达？
                </h1>
                <p className="mt-2 text-[14px] text-[#6E655A]">
                  可多选你们实际会承担诉讼与违约责任的场景，中央主枝会按勾选长出分叉。
                </p>

                <div className="mt-6 space-y-3">
                  {JUDICIAL_OPTION_META.map((opt) => {
                    const active = judicialBranches.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleJudicial(opt.value)}
                        className={cn(
                          "w-full rounded-xl border p-4 text-left transition-all cursor-pointer",
                          active
                            ? "border-[#8D2F2A] bg-[#FDF8F6]"
                            : "border-[#E5DDD0] bg-[#FFFDF9] hover:border-[#CFC4B2]",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif text-[15px] font-semibold text-[#1C1915]">
                            {opt.title}
                          </span>
                          <Badge tone={active ? "seal" : "neutral"}>
                            {active ? "已选" : "点击勾选"}
                          </Badge>
                        </div>
                        <div className="mt-1 text-xs leading-relaxed text-[#766D62]">{opt.sub}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-8 flex items-center justify-between">
                  <Button variant="ghost" size="md" onClick={() => setStep(1)}>
                    <ArrowLeft size={15} strokeWidth={1.6} />
                    上一步
                  </Button>
                  <Button variant="primary" size="md" onClick={() => setStep(3)}>
                    下一步：涉外与数据
                    <ArrowRight size={15} strokeWidth={1.7} />
                  </Button>
                </div>
              </motion.div>
            ) : null}

            {step === 3 ? (
              <motion.div
                key="tree-step-3"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              >
                <h1 className="font-serif text-[26px] font-semibold text-[#1C1915]">
                  再看业务边界：数据与客户是否涉外？
                </h1>
                <p className="mt-2 text-[14px] text-[#6E655A]">
                  决定右主枝仅覆盖境内个人信息保护，还是同步叠加海外及跨境传输审查。
                </p>

                <div className="mt-6 space-y-3">
                  {CROSS_BORDER_META.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCrossBorder(opt.value)}
                      className={cn(
                        "w-full rounded-xl border p-4 text-left transition-all cursor-pointer",
                        crossBorder === opt.value
                          ? "border-[#8D2F2A] bg-[#FDF8F6]"
                          : "border-[#E5DDD0] bg-[#FFFDF9] hover:border-[#CFC4B2]",
                      )}
                    >
                      <div className="font-serif text-[15px] font-semibold text-[#1C1915]">
                        {opt.title}
                      </div>
                      <div className="mt-1 text-xs leading-relaxed text-[#766D62]">{opt.sub}</div>
                    </button>
                  ))}
                </div>

                <div className="mt-8 flex items-center justify-between">
                  <Button variant="ghost" size="md" onClick={() => setStep(2)}>
                    <ArrowLeft size={15} strokeWidth={1.6} />
                    上一步
                  </Button>
                  <Button variant="primary" size="md" onClick={() => setStep(4)}>
                    下一步：自定红线词
                    <ArrowRight size={15} strokeWidth={1.7} />
                  </Button>
                </div>
              </motion.div>
            ) : null}

            {step === 4 ? (
              <motion.div
                key="tree-step-4"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              >
                <h1 className="font-serif text-[26px] font-semibold text-[#1C1915]">
                  最后一步：种下你们公司独有的红线词
                </h1>
                <p className="mt-2 text-[14px] text-[#6E655A]">
                  不填也能直接生成；填完会立即编译进专属规则树，并自动造好一条试审文本。
                </p>

                <div className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#766D62]" htmlFor="tree-forbid">
                      公司禁用表达（用逗号或换行分隔，选填）
                    </label>
                    <input
                      id="tree-forbid"
                      className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FFFDF9] px-3.5 py-2.5 text-[14px] text-[#1C1915]"
                      value={forbiddenText}
                      onChange={(e) => setForbiddenText(e.target.value)}
                      placeholder="例如：绝对安全，官方认证，内部消息"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#766D62]" htmlFor="tree-req">
                      材料中必须出现的声明（用逗号或换行分隔，选填）
                    </label>
                    <input
                      id="tree-req"
                      className="mt-1.5 w-full rounded-lg border border-[#CFC4B2] bg-[#FFFDF9] px-3.5 py-2.5 text-[14px] text-[#1C1915]"
                      value={requiredText}
                      onChange={(e) => setRequiredText(e.target.value)}
                      placeholder="例如：仅供合格投资者参考，不构成投资建议"
                    />
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-[15px] font-semibold text-[#1C1915]">
                      {composedPack.manifest.title}
                    </span>
                    <Badge tone="seal">共 {composedPack.checklist.items.length} 条规则</Badge>
                  </div>
                  <p className="mt-1.5 text-xs text-[#6E655A]">
                    系统已锁定「{MANUAL_REVIEW}」，所有规则均保留人工复核入口，绝不编造条号。
                  </p>
                </div>

                <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                  <Button variant="ghost" size="md" onClick={() => setStep(3)}>
                    <ArrowLeft size={15} strokeWidth={1.6} />
                    上一步
                  </Button>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="secondary" size="md" onClick={() => onExportSeed(previewBlueprint)}>
                      <Download size={15} strokeWidth={1.6} />
                      导出配置文件
                    </Button>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => onBuild(composedPack, selection)}
                    >
                      <CheckCircle2 size={15} strokeWidth={1.7} />
                      生成并试审
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
            </>
          )}
        </div>

        <div className="lg:sticky lg:top-6">
          <LivingSeedTree
            step={builderTab === "doc-compile" ? (compiledDraft ? 4 : 1) : step}
            selection={activeTreeSelection}
            ruleCount={activeRuleCount}
          />
        </div>
      </div>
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

function readCustomPack(): LoadedPack | null {
  try {
    const raw = window.localStorage.getItem(CUSTOM_PACK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LoadedPack;
    if (!parsed?.id || !Array.isArray(parsed?.checklist?.items)) return null;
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
