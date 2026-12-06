import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ChevronRight, Download, FileSearch, FileText, Layers, Sprout } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Toaster, toast } from "sonner";
import { buildSeedBlueprint, renderSeedYaml } from "../lib/seed";
import type { LoadedPack, ReviewResult, WorkCard, WorkStatus, ZhihuRuntimeConfig } from "../lib/types";
import {
  parseWorkflowFile,
  renderWorkflowFile,
  workflowToPack,
  type SavedWorkflow,
} from "../lib/workflowFile";
import { getBridge } from "./bridge";
import { Button, EASE_OUT_EXPO, cn } from "./primitives";
import { CardDetailSheet, ConnectorSheet, MaterialEditorSheet } from "./sheets";
import {
  readLastLocation,
  readWorkflows,
  readZhihuConfig,
  writeLastLocation,
  writeWorkflows,
  writeZhihuConfig,
  type ViewKey,
} from "./store";
import { LandingPage } from "./views/LandingPage";

const BuilderView = lazy(() =>
  import("./views/BuilderView").then((m) => ({ default: m.BuilderView })),
);
const LibraryView = lazy(() =>
  import("./views/LibraryView").then((m) => ({ default: m.LibraryView })),
);
const ReviewView = lazy(() =>
  import("./views/ReviewView").then((m) => ({ default: m.ReviewView })),
);

type WorkView = Exclude<ViewKey, "landing">;

const NAV: Array<{
  key: WorkView;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}> = [
  { key: "builder", label: "搭建工作流", icon: Sprout },
  { key: "review", label: "审查", icon: FileSearch },
  { key: "library", label: "工作流库", icon: Layers },
];

const DEFAULT_TEMPLATE_ID = "finance-compliance";

/** 搭建页的打开方式：新建 / 编辑已有工作流 / 从模板起步 / 预载示例制度。key 变化时搭建页整体重置。 */
type BuilderSeed = {
  key: number;
  editing: SavedWorkflow | null;
  template: LoadedPack | null;
  preset?: "ecommerce" | "saas" | null;
};

export function App() {
  const bridge = useMemo(() => getBridge(), []);
  const templates = useMemo(() => bridge.inspectPacks(), [bridge]);

  const [workflows, setWorkflows] = useState<SavedWorkflow[]>(() => readWorkflows());
  const [view, setView] = useState<ViewKey>(() => readLastLocation()?.view ?? "landing");
  const [packId, setPackId] = useState<string>(() => {
    const last = readLastLocation()?.packId;
    const known = last && (readWorkflows().some((w) => w.id === last) || templates.some((t) => t.id === last));
    return known ? last! : DEFAULT_TEMPLATE_ID;
  });
  const [builderSeed, setBuilderSeed] = useState<BuilderSeed>({ key: 0, editing: null, template: null });
  const [builderDirty, setBuilderDirty] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  /** 刚保存的工作流：审查页为它盖一次「入库」印章 */
  const [justSavedId, setJustSavedId] = useState<string | null>(null);

  const [review, setReview] = useState<ReviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<WorkStatus | "open">("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** 示例模板的临时替换材料（会话内有效）；我的工作流的材料直接写回工作流 */
  const [templateMaterial, setTemplateMaterial] = useState<Record<string, { title: string; body: string }>>({});

  const [zhihuConfig, setZhihuConfig] = useState<ZhihuRuntimeConfig | null>(() => readZhihuConfig());
  const [hasEnvSecret, setHasEnvSecret] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [connectorOpen, setConnectorOpen] = useState(false);
  const [detailCard, setDetailCard] = useState<WorkCard | null>(null);

  const activeWorkflow = workflows.find((w) => w.id === packId) ?? null;
  const activeTemplate = templates.find((t) => t.id === packId) ?? null;

  useEffect(() => {
    void bridge.envStatus?.().then((res) => setHasEnvSecret(Boolean(res?.hasEnvSecret)));
  }, [bridge]);

  useEffect(() => {
    if (view !== "landing") writeLastLocation({ view, packId });
  }, [view, packId]);

  // 换页面或换工作流时回到顶部，不沿用上一页的滚动位置
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [view, packId, builderSeed.key]);

  useEffect(() => {
    const name = activeWorkflow?.name ?? activeTemplate?.manifest.title;
    const part =
      view === "landing" ? "" : view === "review" && name ? `${name} · 审查` : NAV.find((n) => n.key === view)?.label ?? "";
    document.title = part ? `${part} — 可平移法务台` : "可平移法务台";
  }, [view, activeWorkflow?.name, activeTemplate?.manifest.title]);

  useEffect(() => {
    if (!builderDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [builderDirty]);

  /** 离开搭建页前，如有未保存的规则，先确认 */
  function leaveGuard(): boolean {
    if (view === "builder" && builderDirty) {
      if (!window.confirm("当前搭建的工作流还没保存，离开后修改会丢失。确定离开吗？")) return false;
      setBuilderDirty(false);
    }
    return true;
  }

  function go(next: WorkView | "landing") {
    if (next === view) return;
    // openBuilder / openReview 自带离开确认，这里不重复询问
    if (next === "builder") return openBuilder();
    if (next === "review") return openReview(packId);
    if (!leaveGuard()) return;
    setView(next);
  }

  useEffect(() => {
    void runReview(packId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runReview(
    targetId: string,
    opts: { workflows?: SavedWorkflow[]; zhihu?: ZhihuRuntimeConfig | null; material?: Record<string, { title: string; body: string }> } = {},
  ) {
    const list = opts.workflows ?? workflows;
    const wf = list.find((w) => w.id === targetId) ?? null;
    const material = opts.material ?? templateMaterial;
    setLoading(true);
    setError(null);
    try {
      const payload = await bridge.review({
        packId: targetId,
        jurisdiction: "CN",
        reader: "counsel",
        customPack: wf ? workflowToPack(wf) : null,
        customSample: wf ? null : material[targetId] ?? null,
        zhihuConfig: opts.zhihu === undefined ? zhihuConfig : opts.zhihu,
        includeAutoPreview: targetId === "auto-compliance-preview",
      });
      setReview(payload.review);
      setSelectedId(payload.review.cards.find((c) => c.status !== "pass")?.id ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "审查失败");
    } finally {
      setLoading(false);
    }
  }

  function openReview(id: string) {
    if (!leaveGuard()) return;
    setFilter("open");
    setPackId(id);
    setView("review");
    void runReview(id);
  }

  function openBuilder(
    seed: {
      editing?: SavedWorkflow | null;
      template?: LoadedPack | null;
      preset?: "ecommerce" | "saas" | null;
    } = {},
  ) {
    if (view === "builder" && !leaveGuard()) return;
    setBuilderDirty(false);
    setBuilderSeed((prev) => ({
      key: prev.key + 1,
      editing: seed.editing ?? null,
      template: seed.template ?? null,
      preset: seed.preset ?? null,
    }));
    setView("builder");
  }

  function persistWorkflows(next: SavedWorkflow[]) {
    setWorkflows(next);
    writeWorkflows(next);
  }

  function saveWorkflow(wf: SavedWorkflow) {
    const exists = workflows.some((w) => w.id === wf.id);
    const next = exists ? workflows.map((w) => (w.id === wf.id ? wf : w)) : [wf, ...workflows];
    persistWorkflows(next);
    toast.success(exists ? `已保存「${wf.name}」` : `「${wf.name}」已加入工作流库`);
    setBuilderDirty(false);
    setJustSavedId(wf.id);
    setFilter("open");
    setPackId(wf.id);
    setView("review");
    void runReview(wf.id, { workflows: next });
  }

  function deleteWorkflow(wf: SavedWorkflow) {
    if (!window.confirm(`删除工作流「${wf.name}」？删除后无法恢复，建议先导出。`)) return;
    const next = workflows.filter((w) => w.id !== wf.id);
    persistWorkflows(next);
    toast.success(`已删除「${wf.name}」`);
    if (packId === wf.id) {
      setPackId(DEFAULT_TEMPLATE_ID);
      void runReview(DEFAULT_TEMPLATE_ID, { workflows: next });
    }
  }

  async function exportWorkflow(wf: SavedWorkflow) {
    const result = await bridge.saveText({
      title: "导出工作流",
      filename: `${wf.name.replace(/[\\/:*?"<>|]/g, "_")}.plw.yaml`,
      content: renderWorkflowFile(wf),
      mime: "text/yaml;charset=utf-8",
    });
    if (result.saved) toast.success(result.path ? `已导出至 ${result.path}` : "工作流文件已导出");
  }

  function importWorkflow(text: string) {
    try {
      const wf = parseWorkflowFile(text);
      persistWorkflows([wf, ...workflows]);
      toast.success(`已导入「${wf.name}」`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "导入失败");
    }
  }

  async function saveMemo(format: "md" | "doc") {
    if (!review) return;
    const result = await bridge.saveMemo({
      review,
      reader: "counsel",
      format,
      filename: `审查底稿-${review.pack.title}.${format}`,
    });
    if (result.saved) toast.success(result.path ? `已保存至 ${result.path}` : "审查底稿已导出");
  }

  function applyMaterial(title: string, body: string) {
    setEditorOpen(false);
    if (activeWorkflow) {
      const updated: SavedWorkflow = {
        ...activeWorkflow,
        trialMaterial: { title: title.trim() || "待审材料", body },
        updatedAt: new Date().toISOString(),
      };
      const next = workflows.map((w) => (w.id === updated.id ? updated : w));
      persistWorkflows(next);
      void runReview(packId, { workflows: next });
    } else {
      const next = { ...templateMaterial, [packId]: { title, body } };
      setTemplateMaterial(next);
      void runReview(packId, { material: next });
    }
  }

  function resetTemplateMaterial() {
    const next = { ...templateMaterial };
    delete next[packId];
    setTemplateMaterial(next);
    void runReview(packId, { material: next });
  }

  function saveZhihu(next: ZhihuRuntimeConfig | null) {
    setZhihuConfig(next);
    writeZhihuConfig(next);
    setConnectorOpen(false);
    toast.success(next?.accessSecret?.trim() ? "已连接知乎依据" : "已改用演示数据");
    void runReview(packId, { zhihu: next });
  }

  const blueprint = useMemo(
    () =>
      buildSeedBlueprint(
        null,
        packId,
        review?.connector.mode ?? "fixture",
        activeWorkflow?.name ?? activeTemplate?.manifest.title ?? "通用法务底座",
      ),
    [packId, review?.connector.mode, activeWorkflow?.name, activeTemplate?.manifest.title],
  );

  async function exportBlueprint() {
    const result = await bridge.saveText({
      title: "导出对接配置",
      filename: "企业对接配置.yaml",
      content: renderSeedYaml(blueprint),
      mime: "text/yaml;charset=utf-8",
    });
    if (result.saved) toast.success(result.path ? `已导出至 ${result.path}` : "对接配置已导出");
  }

  const openCount = review?.mode === "full" ? review.counts.block + review.counts.caution + review.counts.unverified : 0;
  const pageTitle = NAV.find((n) => n.key === view)?.label ?? "";

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {view === "landing" ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="paper-canvas min-h-screen text-[#161310]"
          >
            <LandingPage
              shell={bridge.shell}
              hasWorkflows={workflows.length > 0}
              onStartBuilding={() => openBuilder()}
              onStartPreset={(preset) => openBuilder({ preset })}
              onSeeExample={() => openReview(DEFAULT_TEMPLATE_ID)}
              onEnterWorkbench={() => (workflows.length > 0 ? setView("library") : openReview(packId))}
            />
          </motion.div>
        ) : (
          <motion.div
            key="workbench"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="flex h-screen w-screen overflow-hidden text-[#161310]"
          >
            {/* Left Study Rail (Deep Obsidian Ink) */}
            <aside className="study-rail hidden w-[244px] shrink-0 flex-col border-r border-[#2B2621] md:flex">
              <button
                type="button"
                onClick={() => go("landing")}
                title="回到首页"
                className="group flex h-15 items-center justify-between border-b border-white/[0.08] px-4 text-left transition-colors hover:bg-white/[0.04] cursor-pointer"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#9E302B] font-serif text-xs font-bold text-[#FFFDF9] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_8px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover:-rotate-6">
                    审
                  </span>
                  <span className="truncate font-serif text-[14.5px] font-semibold tracking-wide text-[#FAF7F2]">
                    可平移法务台
                  </span>
                </span>
                <span className="rounded border border-white/[0.12] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[#B8AFA3]">
                  v1.1
                </span>
              </button>

              <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
                {NAV.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => go(item.key)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] transition-colors cursor-pointer",
                        active
                          ? "font-semibold text-[#FFFDF9]"
                          : "font-medium text-[#B8AFA3] hover:bg-white/[0.05] hover:text-[#FAF7F2]",
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="nav-pill"
                          transition={{ type: "spring", stiffness: 520, damping: 40 }}
                          className="absolute inset-0 rounded-lg border border-white/[0.11] bg-[#29241F] shadow-[inset_0_1px_0_rgba(255,253,249,0.08),0_4px_12px_-4px_rgba(0,0,0,0.5)]"
                        />
                      ) : null}
                      {active ? (
                        <span
                          aria-hidden
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#D95B52]"
                        />
                      ) : null}
                      <span className="relative flex min-w-0 items-center gap-2.5">
                        <Icon
                          size={15}
                          strokeWidth={1.7}
                          className={active ? "text-[#E5736B]" : "text-[#9A9083]"}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.key === "review" && openCount > 0 ? (
                        <span className="relative rounded-full bg-[#9E302B]/30 px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular text-[#F6B3AD] ring-1 ring-[#D95B52]/35">
                          {openCount}
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                <RailSection title="我的工作流">
                  {workflows.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => go("builder")}
                      className="w-full rounded-lg border border-dashed border-white/[0.16] bg-white/[0.02] px-3 py-2 text-left text-[12px] text-[#B8AFA3] transition-colors hover:border-[#D95B52]/60 hover:bg-white/[0.05] hover:text-[#FFFDF9] cursor-pointer"
                    >
                      + 搭建第一条工作流
                    </button>
                  ) : (
                    workflows.map((wf) => (
                      <RailItem
                        key={wf.id}
                        label={wf.name}
                        active={wf.id === packId && view === "review"}
                        onClick={() => openReview(wf.id)}
                      />
                    ))
                  )}
                </RailSection>

                <RailSection title="示例模板">
                  {templates.map((t) => (
                    <RailItem
                      key={t.id}
                      label={t.manifest.title}
                      muted
                      active={t.id === packId && view === "review"}
                      onClick={() => openReview(t.id)}
                    />
                  ))}
                </RailSection>
              </nav>

              <div className="border-t border-white/[0.08] p-3">
                <button
                  type="button"
                  onClick={() => setConnectorOpen(true)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-xs transition-colors hover:border-white/[0.16] hover:bg-white/[0.06] cursor-pointer"
                >
                  <span className="font-medium text-[#D6CEC2]">知乎开放平台</span>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#FAF7F2]">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        review?.connector.mode === "live"
                          ? "bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                          : "bg-[#E2A857]",
                      )}
                    />
                    {review?.connector.mode === "live" ? "实时" : "演示"}
                  </span>
                </button>
              </div>
            </aside>

            {/* Main */}
            <div className="paper-canvas flex min-w-0 flex-1 flex-col overflow-hidden">
              <header className="relative flex h-15 shrink-0 items-center justify-between gap-3 border-b border-[#E3DACE] bg-[#FAF7F2]/85 px-4 backdrop-blur-md sm:px-8">
                {loading ? <span className="ink-progress" aria-hidden /> : null}
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => go("landing")}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#8D2F2A] font-serif text-xs font-bold text-[#FFFDF9] md:hidden"
                    aria-label="回到首页"
                  >
                    审
                  </button>
                  <span className="shrink-0 font-serif text-[15px] font-semibold text-[#161310]">{pageTitle}</span>
                  {view === "review" && review ? (
                    <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-[#766D62] max-sm:hidden">
                      <ChevronRight size={14} strokeWidth={1.6} className="shrink-0" />
                      <span className="truncate font-medium text-[#4A433A]">{review.pack.title}</span>
                    </span>
                  ) : null}
                </div>
                {view === "review" && review?.mode === "full" ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button size="sm" variant="ink" onClick={() => void saveMemo("doc")} disabled={loading}>
                      <Download size={14} strokeWidth={1.6} />
                      导出 Word 底稿
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="max-sm:hidden"
                      onClick={() => void saveMemo("md")}
                      disabled={loading}
                    >
                      <FileText size={14} strokeWidth={1.6} />
                      Markdown
                    </Button>
                  </div>
                ) : null}
              </header>

              {/* Mobile nav */}
              <div className="flex items-center gap-1 overflow-x-auto border-b border-[#2B2621] bg-[#1B1815] px-3 py-2 md:hidden">
                {NAV.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => go(item.key)}
                    className={cn(
                      "relative whitespace-nowrap rounded-md px-2.5 py-1 text-xs",
                      view === item.key ? "font-semibold text-[#FFFDF9]" : "text-[#B8AFA3]",
                    )}
                  >
                    {view === item.key ? (
                      <motion.span
                        layoutId="nav-pill-mobile"
                        transition={{ type: "spring", stiffness: 520, damping: 40 }}
                        className="absolute inset-0 rounded-md bg-[#2E2924]"
                      />
                    ) : null}
                    <span className="relative">{item.label}</span>
                  </button>
                ))}
              </div>

              <main ref={mainRef} className="flex-1 overflow-y-auto">
                <div className="mx-auto max-w-[1220px] px-4 py-6 sm:px-8 sm:py-7">
                  {error ? (
                    <div className="mb-4 rounded-lg border border-[#F5C2C2] bg-[#FDF2F2] px-4 py-3 text-[13px] text-[#9B2226]">
                      {error}
                    </div>
                  ) : null}

                  <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={view}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  >
                  <Suspense fallback={<ViewFallback />}>
                  {view === "review" ? (
                    <ReviewView
                      review={review}
                      loading={loading}
                      isMine={Boolean(activeWorkflow)}
                      hasMaterialOverride={!activeWorkflow && Boolean(templateMaterial[packId])}
                      filter={filter}
                      setFilter={setFilter}
                      selectedId={selectedId}
                      setSelectedId={setSelectedId}
                      onReplaceMaterial={() => setEditorOpen(true)}
                      onApplyRevisedMaterial={applyMaterial}
                      onResetMaterial={resetTemplateMaterial}
                      onEditRules={() => activeWorkflow && openBuilder({ editing: activeWorkflow })}
                      onUseAsTemplate={() => activeTemplate && openBuilder({ template: activeTemplate })}
                      onInspect={setDetailCard}
                      onOpenUrl={(url) => void bridge.openExternal(url)}
                      onOpenConnector={() => setConnectorOpen(true)}
                      stampFor={justSavedId === packId ? justSavedId : null}
                      onStampShown={() => setJustSavedId(null)}
                    />
                  ) : null}

                  {view === "builder" ? (
                    <BuilderView
                      key={builderSeed.key}
                      templates={templates}
                      editing={builderSeed.editing}
                      startTemplate={builderSeed.template}
                      initialPreset={builderSeed.preset ?? null}
                      onSave={saveWorkflow}
                      onDirtyChange={setBuilderDirty}
                    />
                  ) : null}

                  {view === "library" ? (
                    <LibraryView
                      workflows={workflows}
                      templates={templates}
                      blueprint={blueprint}
                      connector={review?.connector ?? null}
                      hasEnvSecret={hasEnvSecret}
                      onOpen={openReview}
                      onEdit={(wf) => openBuilder({ editing: wf })}
                      onExport={(wf) => void exportWorkflow(wf)}
                      onDelete={deleteWorkflow}
                      onImport={importWorkflow}
                      onNew={() => openBuilder()}
                      onUseTemplate={(t) => openBuilder({ template: t })}
                      onOpenConnector={() => setConnectorOpen(true)}
                      onExportBlueprint={() => void exportBlueprint()}
                    />
                  ) : null}
                  </Suspense>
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
        persistHint={activeWorkflow ? "会保存为这条工作流的试审材料。" : "示例模板的替换只在本次打开期间有效。"}
        onApply={applyMaterial}
      />
      <CardDetailSheet card={detailCard} onClose={() => setDetailCard(null)} onOpenUrl={(url) => void bridge.openExternal(url)} />
      <ConnectorSheet
        open={connectorOpen}
        onClose={() => setConnectorOpen(false)}
        current={zhihuConfig}
        hasEnvSecret={hasEnvSecret}
        connectorInfo={review?.connector ?? null}
        onSave={saveZhihu}
      />
      <Toaster
        position="bottom-right"
        visibleToasts={2}
        gap={8}
        toastOptions={{
          classNames: {
            toast:
              "!rounded-xl !border !border-[#E5DDD0] !bg-[#FFFDF9] !text-[#1C1915] !shadow-[0_12px_32px_-12px_rgba(28,25,21,0.28)] !font-sans !text-[13px] paper-grain",
            icon: "!text-[#8D2F2A]",
            error: "!border-[#F5C2C2]",
          },
        }}
      />
    </MotionConfig>
  );
}

function ViewFallback() {
  return (
    <div aria-busy aria-label="正在加载视图" className="space-y-4 py-4">
      <div className="skeleton h-7 w-56" />
      <div className="skeleton h-4 w-80" />
      <div className="skeleton mt-6 h-44 w-full rounded-xl" />
    </div>
  );
}

function RailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="pt-5">
      <div className="mb-1.5 flex items-center gap-2 px-3 text-[11px] font-medium tracking-wider text-[#8C8275]">
        <span>{title}</span>
        <span className="h-px flex-1 bg-white/[0.07]" aria-hidden />
      </div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function RailItem({
  label,
  active,
  muted,
  onClick,
}: {
  label: string;
  active: boolean;
  muted?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={cn(
        "relative flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[12.5px] transition-colors cursor-pointer",
        active
          ? "font-semibold text-[#FFFDF9]"
          : muted
            ? "text-[#A79E92] hover:bg-white/[0.05] hover:text-[#FAF7F2]"
            : "text-[#DDD5C9] hover:bg-white/[0.05] hover:text-[#FFFDF9]",
      )}
    >
      {active ? (
        <motion.span
          layoutId="rail-pill"
          transition={{ type: "spring", stiffness: 520, damping: 40 }}
          className="absolute inset-0 rounded-lg border border-white/[0.09] bg-white/[0.08]"
        />
      ) : null}
      <FileText
        size={13}
        strokeWidth={1.6}
        className={cn("relative shrink-0", active ? "text-[#E5736B]" : "text-[#7A7166]")}
      />
      <span className="relative truncate">{label}</span>
    </button>
  );
}
