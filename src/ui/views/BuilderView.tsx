import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CheckCircle2, ChevronDown, FileText, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { redactArticleNumbers } from "../../lib/article";
import {
  readSupportedDocumentFile,
  SUPPORTED_DOC_ACCEPT,
  SUPPORTED_DOC_RE,
} from "../../lib/docx";
import {
  compilePolicyDocuments,
  DEMO_POLICY_LIVE_ECOMMERCE,
  DEMO_POLICY_SAAS_NDA,
  draftFromPack,
  draftToTreeSelection,
  newBlankRule,
  type CompiledPlaybookDraft,
  type CompiledRuleCard,
  type DemoPolicyPreset,
  type PolicyDocumentInput,
  type TrialMaterial,
} from "../../lib/docCompiler";
import type { TreeSelection } from "../../lib/treeBuilder";
import type { LoadedPack } from "../../lib/types";
import { newWorkflowId, type SavedWorkflow } from "../../lib/workflowFile";
import { LivingSeedTree } from "../LivingSeedTree";
import { AnimatedCount, Badge, Button, EASE_OUT_EXPO, cn } from "../primitives";
import { DETECT_HINT, DETECT_LABEL, ui } from "../theme";

const PASTED_DOC_NAME = "粘贴的制度条文";
/** 拆解动画时长：足够让人看见「系统在读制度」，又不拖沓 */
const COMPILE_BEAT_MS = 720;

const EMPTY_TREE: TreeSelection = {
  companyName: "",
  regBranch: "general",
  judicialBranches: ["external-comm"],
  crossBorder: "domestic",
  customForbidden: [],
  customRequired: [],
};

const DETECT_DOT: Record<CompiledRuleCard["detect"], string> = {
  problem: "#B8322C",
  require: "#C98A2B",
  citation: "#9A9083",
};

/** 保存前统一整理：按法务最终确定的检查词重写规则说明，并脱敏任何条号 */
function normalizeRules(rules: CompiledRuleCard[]): CompiledRuleCard[] {
  return rules.map((rule) => {
    const doc = redactArticleNumbers(
      (rule.sourceDocName || "企业制度").replace(/\.(md|markdown|txt|docx)$/i, ""),
    ).text;
    const words = rule.patterns.join("、");
    const prompt =
      rule.detect === "problem"
        ? `依据《${doc}》排查是否出现：${words}。`
        : rule.detect === "require"
          ? `依据《${doc}》核验材料是否写明：${words}。`
          : `依据《${doc}》保留人工复核节点${words ? `（涉及${words}时触发）` : ""}，系统不自动放行。`;
    const fallbackQuery = rule.patterns[0] ? `${rule.patterns[0]} 合规 风险` : `${rule.title || "合规"} 审查`;
    return {
      ...rule,
      title: redactArticleNumbers(rule.title.trim() || "未命名规则").text,
      prompt: redactArticleNumbers(prompt).text,
      excludePatterns: (rule.excludePatterns ?? []).map((p) => p.trim()).filter(Boolean),
      zhihuQuery: redactArticleNumbers((rule.zhihuQuery || fallbackQuery).trim()).text,
    };
  });
}

function docsSig(docs: PolicyDocumentInput[]): string {
  return docs.map((d) => `${d.name}:${d.content.length}:${d.content.slice(0, 40)}`).join("|");
}

async function readDroppedFiles(list: FileList | File[]): Promise<{
  docs: PolicyDocumentInput[];
  errors: string[];
}> {
  const files = Array.from(list).slice(0, 8);
  const docs: PolicyDocumentInput[] = [];
  const errors: string[] = [];
  for (const file of files) {
    if (!SUPPORTED_DOC_RE.test(file.name)) {
      errors.push(`${file.name}（仅支持 .docx / .txt / .md）`);
      continue;
    }
    try {
      const parsed = await readSupportedDocumentFile(file);
      if (parsed) docs.push(parsed);
      else errors.push(`${file.name}（未读取到正文文字）`);
    } catch (err) {
      errors.push(`${file.name}（${err instanceof Error ? err.message : "解析失败"}）`);
    }
  }
  return { docs, errors };
}

export function BuilderView({
  templates,
  editing,
  startTemplate,
  onSave,
  onDirtyChange,
}: {
  templates: LoadedPack[];
  /** 正在编辑的已有工作流（为空表示新建） */
  editing: SavedWorkflow | null;
  /** 从示例模板起步 */
  startTemplate: LoadedPack | null;
  onSave: (wf: SavedWorkflow) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const initialDraft = editing?.draft ?? (startTemplate ? draftFromPack(startTemplate) : null);
  const [name, setName] = useState(editing?.name ?? initialDraft?.companyName ?? "");
  const [docs, setDocs] = useState<PolicyDocumentInput[]>(
    (editing?.draft.sourceDocs ?? []).filter((d) => d.name !== PASTED_DOC_NAME),
  );
  const [pasted, setPasted] = useState(
    editing?.draft.sourceDocs?.find((d) => d.name === PASTED_DOC_NAME)?.content ?? "",
  );
  const [draft, setDraft] = useState<CompiledPlaybookDraft | null>(initialDraft);
  const [edited, setEdited] = useState(false);
  const [touched, setTouched] = useState(Boolean(startTemplate));
  const [compiling, setCompiling] = useState(false);
  const [compiledSig, setCompiledSig] = useState<string | null>(null);
  const [trial, setTrial] = useState<TrialMaterial>(
    editing?.trialMaterial ??
      (startTemplate?.sample ? { title: startTemplate.sample.title, body: startTemplate.sample.body } : { title: "", body: "" }),
  );
  const [basedOn, setBasedOn] = useState<string | null>(editing?.basedOn ?? startTemplate?.id ?? null);
  const [dragOver, setDragOver] = useState<"docs" | "trial" | null>(null);
  const [focusRuleId, setFocusRuleId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const trialFileRef = useRef<HTMLInputElement>(null);
  const step2Ref = useRef<HTMLElement>(null);

  useEffect(() => onDirtyChange(touched), [touched, onDirtyChange]);

  const allDocs = useMemo(
    () => (pasted.trim() ? [...docs, { name: PASTED_DOC_NAME, content: pasted }] : docs),
    [docs, pasted],
  );
  const inputSig = docsSig(allDocs);
  const stale = Boolean(draft && compiledSig !== null && compiledSig !== inputSig);

  const enabledRules = draft?.rules.filter((r) => r.enabled) ?? [];
  const counts = {
    problem: enabledRules.filter((r) => r.detect === "problem").length,
    require: enabledRules.filter((r) => r.detect === "require").length,
    citation: enabledRules.filter((r) => r.detect === "citation").length,
  };
  const incomplete = enabledRules.filter((r) => r.detect !== "citation" && r.patterns.length === 0);

  const stepDone = {
    1: Boolean(draft),
    2: Boolean(draft) && enabledRules.length > 0 && incomplete.length === 0,
    3: trial.body.trim().length > 0,
  };

  function touch() {
    setTouched(true);
  }

  /** 拆解：先让墨线扫过一遍，再把规则卡依次放出来，并滚到第 2 步 */
  function runCompile(sourceDocs: PolicyDocumentInput[], companyHint: string, after?: (d: CompiledPlaybookDraft) => void) {
    setCompiling(true);
    touch();
    window.setTimeout(() => {
      try {
        const next = compilePolicyDocuments(sourceDocs, companyHint);
        setDraft(next);
        setEdited(false);
        setBasedOn(null);
        setCompiledSig(docsSig(sourceDocs));
        if (!name.trim() || after) setName((n) => (after ? companyHint || next.companyName : n || next.companyName));
        after?.(next);
        window.setTimeout(() => step2Ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "拆解失败");
      } finally {
        setCompiling(false);
      }
    }, COMPILE_BEAT_MS);
  }

  function confirmOverwrite(what: string): boolean {
    return !(draft && edited) || window.confirm(`${what}会覆盖你对规则卡做的修改，继续吗？`);
  }

  function handleCompile() {
    if (allDocs.length === 0) {
      toast.error("先上传或粘贴至少一份制度文本");
      return;
    }
    if (!confirmOverwrite("重新拆解")) return;
    runCompile(allDocs, name, undefined);
    window.setTimeout(() => toast.success("规则已拆好，请在第 2 步逐条校对"), COMPILE_BEAT_MS + 60);
  }

  function loadPreset(preset: DemoPolicyPreset) {
    if (!confirmOverwrite("载入示例")) return;
    setDocs(preset.docs);
    setPasted("");
    setName(preset.companyName);
    setTrial(preset.trialMaterial);
    runCompile(preset.docs, preset.companyName, (next) =>
      toast.success(`已载入示例制度，拆出 ${next.rules.length} 条规则`),
    );
  }

  function startFromTemplate(id: string) {
    const pack = templates.find((t) => t.id === id);
    if (!pack || !confirmOverwrite("从模板起步")) return;
    const next = draftFromPack(pack);
    touch();
    setDraft(next);
    setEdited(false);
    setBasedOn(pack.id);
    setCompiledSig(null);
    setName(next.companyName);
    if (pack.sample) setTrial({ title: pack.sample.title, body: pack.sample.body });
    toast.success(`已载入模板「${pack.manifest.title}」的 ${next.rules.length} 条规则`);
    window.setTimeout(() => step2Ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }

  async function addDocs(list: FileList | File[]) {
    const { docs: read, errors } = await readDroppedFiles(list);
    if (read.length === 0) {
      toast.error(errors[0] || "只支持含文字的 .docx / .txt / .md 文件");
      return;
    }
    touch();
    setDocs((prev) => [...prev.filter((d) => !read.some((r) => r.name === d.name)), ...read]);
    toast.success(`已加入 ${read.length} 份制度，点「拆出规则」开始`);
    if (errors.length > 0) toast.error(`部分文件未导入：${errors[0]}`);
  }

  async function setTrialFromFiles(list: FileList | File[]) {
    const { docs: read, errors } = await readDroppedFiles(list);
    const [first] = read;
    if (!first) {
      toast.error(errors[0] || "只支持含文字的 .docx / .txt / .md 文件");
      return;
    }
    touch();
    setTrial({ title: first.name.replace(SUPPORTED_DOC_RE, ""), body: first.content });
    toast.success(`已载入待审材料「${first.name}」`);
  }

  function dropHandlers(zone: "docs" | "trial") {
    return {
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragOver(zone);
      },
      onDragLeave: (e: DragEvent) => {
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDragOver(null);
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        setDragOver(null);
        if (zone === "docs") void addDocs(e.dataTransfer.files);
        else void setTrialFromFiles(e.dataTransfer.files);
      },
    };
  }

  function updateRule(id: string, patch: Partial<CompiledRuleCard>) {
    setEdited(true);
    touch();
    setDraft((prev) =>
      prev ? { ...prev, rules: prev.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) } : prev,
    );
  }

  function removeRule(id: string) {
    setEdited(true);
    touch();
    setDraft((prev) => (prev ? { ...prev, rules: prev.rules.filter((r) => r.id !== id) } : prev));
  }

  function addRule(detect: CompiledRuleCard["detect"]) {
    setEdited(true);
    touch();
    const rule = newBlankRule(detect, (draft?.rules.length ?? 0) + 1);
    setFocusRuleId(rule.id);
    setDraft((prev) => {
      const base: CompiledPlaybookDraft = prev ?? {
        companyName: name || "我的工作流",
        docNames: [],
        compiledAt: new Date().toISOString(),
        summaryLine: "手动搭建",
        rules: [],
        synthesizedSampleTitle: "",
        synthesizedSampleBody: "",
        sourceDocs: [],
      };
      return { ...base, rules: [...base.rules, rule] };
    });
  }

  function save() {
    if (!draft) return;
    if (enabledRules.length === 0) {
      toast.error("至少保留一条启用的规则");
      return;
    }
    if (incomplete.length > 0) {
      toast.error(`还有 ${incomplete.length} 条规则没有填检查词：${incomplete.map((r) => r.title).join("、")}`);
      document.querySelector("[data-incomplete='true']")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!trial.body.trim()) {
      toast.error("请在第 3 步放入一份待审材料");
      return;
    }
    const finalName = name.trim() || draft.companyName || "我的工作流";
    const now = new Date().toISOString();
    onSave({
      id: editing?.id ?? newWorkflowId(),
      name: finalName,
      draft: {
        ...draft,
        companyName: finalName,
        rules: normalizeRules(draft.rules),
        sourceDocs: allDocs.length > 0 ? allDocs : draft.sourceDocs ?? [],
        docNames: allDocs.length > 0 ? allDocs.map((d) => d.name) : draft.docNames,
      },
      trialMaterial: { title: trial.title.trim() || "待审材料", body: trial.body },
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
      basedOn,
    });
  }

  const treeSelection = draft ? draftToTreeSelection({ ...draft, companyName: name || draft.companyName }) : EMPTY_TREE;

  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="border-b border-[#E8E0D3] pb-5">
        <h1 className="font-serif text-[25px] font-semibold tracking-[-0.01em] text-[#1C1915]">
          {editing ? `编辑「${editing.name}」` : "搭建你们自己的审查工作流"}
        </h1>
        <p className="mt-1.5 max-w-[720px] text-[13.5px] leading-relaxed text-[#4A433A]">
          规则来自你们自己的制度，不是我们预设的。投入制度 → 校对系统拆出的规则 → 放一份待审材料试审，保存后就是一条可以反复使用、可以导出交给同事的工作流。
        </p>
        <Stepper done={stepDone} />
      </div>

      <div className="mt-7 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-10">
          {/* Step 1 */}
          <section
            {...dropHandlers("docs")}
            className={cn("relative -m-3 rounded-2xl p-3 transition-colors", dragOver === "docs" && "drop-active bg-[#FDF6F3]")}
          >
            <StepHeading n={1} title="投入你们的制度" sub="广告红线、合同审阅要点、外发审批要求……支持多份 .docx（Word）/ .txt / .md，直接把文件拖进来，纯本地解析不上传。" />

            <label className={`${ui.label} mt-4`} htmlFor="wf-name">
              工作流名称
            </label>
            <input
              id="wf-name"
              className={ui.input}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                touch();
              }}
              placeholder="例如：直播电商宣传审查（市场部用）"
            />

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={SUPPORTED_DOC_ACCEPT}
                className="hidden"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const files = e.target.files;
                  if (files) void addDocs(Array.from(files));
                  e.target.value = "";
                }}
              />
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                <Upload size={13} strokeWidth={1.6} />
                上传制度文件
              </Button>
              <AnimatePresence initial={false}>
                {docs.map((d) => (
                  <motion.span
                    key={d.name}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E5DDD0] bg-[#FFFDF9] py-1 pl-2 pr-1.5 text-xs text-[#4A433A] shadow-[0_1px_0_rgba(28,25,21,0.04)]"
                  >
                    <FileText size={12} strokeWidth={1.6} className="text-[#8D2F2A]" />
                    {d.name}
                    <button
                      type="button"
                      aria-label={`移除 ${d.name}`}
                      onClick={() => {
                        setDocs((prev) => prev.filter((x) => x.name !== d.name));
                        touch();
                      }}
                      className="rounded p-0.5 text-[#766D62] hover:bg-[#F4EFE6] hover:text-[#8D2F2A] cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>

            <div className="relative mt-3 overflow-hidden rounded-lg">
              <textarea
                rows={5}
                aria-label="粘贴制度条文"
                className={`${ui.input} !mt-0 leading-relaxed`}
                value={pasted}
                onChange={(e) => {
                  setPasted(e.target.value);
                  touch();
                }}
                placeholder={"也可以直接粘贴制度条文，例如：\n1. 严禁宣传「保本保收益」「稳赚不赔」。\n2. 对外推介材料必须写明「不构成投资建议」。\n3. 涉及代言人背书的，须提交法务人工复核。"}
              />
              {compiling ? <span className="scan-line" aria-hidden /> : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="primary" size="md" onClick={handleCompile} disabled={allDocs.length === 0 || compiling}>
                {compiling ? <Loader2 size={14} className="animate-spin" /> : null}
                {compiling ? "正在拆解…" : draft ? "重新拆出规则" : "拆出规则"}
              </Button>
              <AnimatePresence>
                {stale && !compiling ? (
                  <motion.span
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    className="inline-flex items-center gap-1.5 text-xs text-[#9A5B13]"
                  >
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#C98A2B]" />
                    制度内容有改动，点「重新拆出规则」更新
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="mt-5 rounded-xl border border-dashed border-[#D9CFBF] bg-[#FFFDF9]/50 p-4">
              <div className="text-xs font-medium text-[#4A433A]">手头没有制度？先用这些体验一下</div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={compiling} onClick={() => loadPreset(DEMO_POLICY_LIVE_ECOMMERCE)}>
                  示例制度：直播电商宣传红线
                </Button>
                <Button size="sm" variant="secondary" disabled={compiling} onClick={() => loadPreset(DEMO_POLICY_SAAS_NDA)}>
                  示例制度：SaaS 采购与保密协议
                </Button>
                <select
                  aria-label="从示例模板起步"
                  className="h-8 rounded-lg border border-[#D9CFBF] bg-[#FFFDF9] px-2 text-xs text-[#1C1915] transition-colors hover:border-[#B5A792] cursor-pointer"
                  value=""
                  onChange={(e) => startFromTemplate(e.target.value)}
                >
                  <option value="">从示例模板起步…</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.manifest.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <AnimatePresence>
              {dragOver === "docs" ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-0 grid place-items-center rounded-2xl bg-[#FDF6F3]/85"
                >
                  <div className="text-center">
                    <Upload size={22} strokeWidth={1.5} className="mx-auto text-[#8D2F2A]" />
                    <p className="mt-2 font-serif text-[15px] text-[#8D2F2A]">松开，把制度放进来</p>
                    <p className="mt-0.5 text-xs text-[#766D62]">支持 .docx / .txt / .md，可一次多份</p>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </section>

          {/* Step 2 */}
          <section ref={step2Ref} className={cn("scroll-mt-4 transition-opacity", !draft && "pointer-events-none select-none opacity-45")}>
            <StepHeading
              n={2}
              title="逐条校对规则"
              sub="系统按字面拆出规则，一定会有拆错、漏拆的地方。你可以改名、改类型、增删检查词，或手动加规则。"
            />
            {draft ? (
              <>
                <motion.div
                  key={draft.compiledAt}
                  initial="hidden"
                  animate="show"
                  variants={{ show: { transition: { staggerChildren: 0.05 } } }}
                  className="mt-4 space-y-3"
                >
                  <AnimatePresence initial={false}>
                    {draft.rules.map((rule) => (
                      <RuleEditor
                        key={rule.id}
                        rule={rule}
                        autoFocus={focusRuleId === rule.id}
                        onChange={(patch) => updateRule(rule.id, patch)}
                        onRemove={() => removeRule(rule.id)}
                      />
                    ))}
                  </AnimatePresence>
                </motion.div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-[#D9CFBF] px-3 py-2">
                  <span className="text-xs text-[#766D62]">再加一条：</span>
                  {(["problem", "require", "citation"] as const).map((d) => (
                    <Button key={d} size="sm" variant="ghost" onClick={() => addRule(d)}>
                      <Plus size={13} strokeWidth={1.7} />
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: DETECT_DOT[d] }} />
                      {DETECT_LABEL[d]}
                    </Button>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-4 space-y-3" aria-hidden>
                {[0, 1].map((i) => (
                  <div key={i} className="rounded-xl border border-dashed border-[#E0D6C6] px-4 py-4">
                    <div className="h-3.5 w-40 rounded bg-[#EFE8DC]" />
                    <div className="mt-3 flex gap-1.5">
                      <div className="h-5 w-16 rounded bg-[#F2ECE2]" />
                      <div className="h-5 w-20 rounded bg-[#F2ECE2]" />
                    </div>
                  </div>
                ))}
                <p className="text-[13px] text-[#766D62]">完成第 1 步后，这里会出现拆好的规则卡。</p>
              </div>
            )}
          </section>

          {/* Step 3 */}
          <section
            {...dropHandlers("trial")}
            className={cn(
              "relative -m-3 rounded-2xl p-3 transition-[opacity,background-color]",
              !draft && "pointer-events-none select-none opacity-45",
              dragOver === "trial" && "drop-active bg-[#FDF6F3]",
            )}
          >
            <StepHeading
              n={3}
              title="放一份待审材料试审"
              sub="用业务部门真实交来的一份稿件试审，才能看出规则拆得准不准。材料只在本机处理，也可以把文件拖进来。"
            />
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <label className={ui.label} htmlFor="trial-title">
                  材料标题
                </label>
                <input
                  id="trial-title"
                  className={ui.input}
                  value={trial.title}
                  onChange={(e) => {
                    setTrial((t) => ({ ...t, title: e.target.value }));
                    touch();
                  }}
                  placeholder="例如：双十二直播脚本"
                />
              </div>
              <input
                ref={trialFileRef}
                type="file"
                accept={SUPPORTED_DOC_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files) void setTrialFromFiles(Array.from(files));
                  e.target.value = "";
                }}
              />
              <Button size="md" variant="secondary" onClick={() => trialFileRef.current?.click()}>
                <Upload size={13} strokeWidth={1.6} />
                上传材料（Word / TXT / MD）
              </Button>
            </div>
            <textarea
              rows={7}
              aria-label="待审材料正文"
              className={`${ui.input} mt-3 font-serif text-[14px] leading-[1.9]`}
              value={trial.body}
              onChange={(e) => {
                setTrial((t) => ({ ...t, body: e.target.value }));
                touch();
              }}
              placeholder="粘贴一份待审的宣传稿、合同条款或对外函件……"
            />
            {trial.body.trim() ? (
              <p className="mt-1.5 text-right text-[11.5px] tabular text-[#766D62]">{trial.body.length} 字</p>
            ) : null}
          </section>
        </div>

        {/* Summary column */}
        <aside className="space-y-4 lg:sticky lg:top-4">
          <div className={cn(ui.card, "p-4 shadow-[0_18px_40px_-30px_rgba(28,25,21,0.35)]")}>
            <div className="text-[11.5px] text-[#766D62]">{editing ? "正在编辑" : "新工作流"}</div>
            <div className="mt-0.5 truncate font-serif text-[16px] font-semibold text-[#1C1915]">
              {name.trim() || "未命名工作流"}
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {(["problem", "require", "citation"] as const).map((d) => (
                <div key={d} className="rounded-lg bg-[#F4EFE6] px-2 py-2">
                  <dt className="flex items-center justify-center gap-1 text-[11px] text-[#766D62]">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: DETECT_DOT[d] }} />
                    {DETECT_LABEL[d]}
                  </dt>
                  <dd className="mt-0.5 text-[17px] font-semibold text-[#1C1915]">
                    <AnimatedCount value={counts[d]} />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 text-xs leading-relaxed text-[#766D62]">
              {allDocs.length > 0
                ? `来源：${allDocs.map((d) => d.name).join("、")}`
                : basedOn
                  ? "来源：示例模板"
                  : "还没有投入制度"}
            </div>
            <AnimatePresence>
              {incomplete.length > 0 ? (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2 text-xs text-[#9A5B13]"
                >
                  {incomplete.length} 条规则还没有检查词
                </motion.p>
              ) : null}
            </AnimatePresence>
            <Button variant="primary" size="md" className="mt-4 h-10 w-full" disabled={!draft || compiling} onClick={save}>
              <CheckCircle2 size={15} strokeWidth={1.7} />
              {editing ? "保存修改并试审" : "保存工作流并试审"}
            </Button>
            <p className="mt-2 text-center text-[11.5px] text-[#766D62]">保存在本机，可在「工作流库」导出</p>
          </div>

          <div className="hidden lg:block">
            <LivingSeedTree step={draft ? 4 : 1} selection={treeSelection} ruleCount={enabledRules.length} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stepper({ done }: { done: Record<1 | 2 | 3, boolean> }) {
  const steps = [
    [1, "投入制度"],
    [2, "校对规则"],
    [3, "试审材料"],
  ] as const;
  return (
    <ol className="mt-5 flex flex-wrap items-center gap-y-2 text-[13px]">
      {steps.map(([n, label], i) => (
        <li key={n} className="flex items-center">
          <span className="flex items-center gap-2">
            <span
              className={cn(
                "relative grid h-[22px] w-[22px] place-items-center rounded-full text-[11px] font-semibold transition-colors duration-300",
                done[n] ? "bg-[#1E6B47] text-white" : "border border-[#CFC4B2] bg-[#FFFDF9] text-[#766D62]",
              )}
            >
              <AnimatePresence mode="wait" initial={false}>
                {done[n] ? (
                  <motion.span
                    key="check"
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    exit={{ scale: 0 }}
                    transition={{ type: "spring", stiffness: 600, damping: 20 }}
                  >
                    <Check size={12} strokeWidth={2.6} />
                  </motion.span>
                ) : (
                  <motion.span key="n" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {n}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span className={cn("transition-colors", done[n] ? "text-[#1C1915]" : "text-[#766D62]")}>{label}</span>
          </span>
          {i < steps.length - 1 ? (
            <span className="relative mx-3 h-px w-10 overflow-hidden bg-[#E0D6C6] sm:w-14">
              <motion.span
                className="absolute inset-0 origin-left bg-[#1E6B47]"
                initial={false}
                animate={{ scaleX: done[n] ? 1 : 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              />
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function StepHeading({ n, title, sub }: { n: number; title: string; sub: ReactNode }) {
  return (
    <div>
      <h2 className="flex items-baseline gap-2.5 font-serif text-[18px] font-semibold text-[#1C1915]">
        <span className="font-serif text-[22px] font-normal italic leading-none text-[#8D2F2A] tabular">{n}</span>
        {title}
      </h2>
      <p className="mt-1 text-[13px] leading-relaxed text-[#766D62]">{sub}</p>
    </div>
  );
}

function RuleEditor({
  rule,
  autoFocus,
  onChange,
  onRemove,
}: {
  rule: CompiledRuleCard;
  autoFocus: boolean;
  onChange: (patch: Partial<CompiledRuleCard>) => void;
  onRemove: () => void;
}) {
  const [term, setTerm] = useState("");
  const [excludeTerm, setExcludeTerm] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const missingTerms = rule.enabled && rule.detect !== "citation" && rule.patterns.length === 0;
  const excludePatterns = rule.excludePatterns ?? [];

  useEffect(() => {
    if (autoFocus) {
      titleRef.current?.focus();
      titleRef.current?.select();
      titleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [autoFocus]);

  function addTerm() {
    const parts = term
      .split(/[,，、;；\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onChange({ patterns: Array.from(new Set([...rule.patterns, ...parts])) });
    setTerm("");
  }

  function addExcludeTerm() {
    const parts = excludeTerm
      .split(/[,，、;；\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onChange({ excludePatterns: Array.from(new Set([...excludePatterns, ...parts])) });
    setExcludeTerm("");
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addTerm();
    } else if (e.key === "Backspace" && !term && rule.patterns.length > 0) {
      onChange({ patterns: rule.patterns.slice(0, -1) });
    }
  }

  function onExcludeKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addExcludeTerm();
    } else if (e.key === "Backspace" && !excludeTerm && excludePatterns.length > 0) {
      onChange({ excludePatterns: excludePatterns.slice(0, -1) });
    }
  }

  return (
    <motion.div
      layout
      variants={{
        hidden: { opacity: 0, y: 10 },
        show: { opacity: 1, y: 0, transition: { duration: 0.34, ease: EASE_OUT_EXPO } },
      }}
      initial="hidden"
      animate="show"
      exit={{ opacity: 0, x: -16, height: 0, marginTop: 0, transition: { duration: 0.22 } }}
      data-incomplete={missingTerms ? "true" : undefined}
      className={cn(
        "group relative overflow-hidden rounded-xl border py-3 pl-5 pr-4 transition-[border-color,background-color,box-shadow,opacity] duration-200",
        rule.enabled
          ? "border-[#E5DDD0] bg-[#FFFDF9] hover:border-[#D3C7B4] hover:shadow-[0_6px_18px_-14px_rgba(28,25,21,0.4)]"
          : "border-[#EDE6DA] bg-[#FAF7F2] opacity-55",
        missingTerms && "border-[#EBC98E] bg-[#FFFBF2]",
      )}
    >
      <span
        aria-hidden
        className="absolute bottom-0 left-0 top-0 w-[3px]"
        style={{ backgroundColor: DETECT_DOT[rule.detect], opacity: rule.enabled ? 0.8 : 0.3 }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          checked={rule.enabled}
          onChange={() => onChange({ enabled: !rule.enabled })}
          aria-label="启用这条规则"
          className="h-4 w-4 accent-[#8D2F2A] cursor-pointer"
        />
        <input
          ref={titleRef}
          aria-label="规则名称"
          value={rule.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="min-w-[160px] flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-serif text-[14.5px] font-semibold text-[#1C1915] transition-colors hover:border-[#E5DDD0] focus:border-[#CFC4B2] focus:bg-[#FFFDF9] focus:outline-none"
        />
        <select
          aria-label="规则类型"
          value={rule.detect}
          onChange={(e) => onChange({ detect: e.target.value as CompiledRuleCard["detect"] })}
          className="h-7 rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-1.5 text-xs text-[#4A433A] transition-colors hover:border-[#CFC4B2] cursor-pointer"
        >
          {(["problem", "require", "citation"] as const).map((d) => (
            <option key={d} value={d}>
              {DETECT_LABEL[d]}
            </option>
          ))}
        </select>
        {rule.detect === "problem" ? (
          <button
            type="button"
            title="点击切换：阻断 / 注意"
            onClick={() => onChange({ severity: rule.severity === "block" ? "caution" : "block" })}
            className="cursor-pointer transition-transform active:scale-95"
          >
            <Badge tone={rule.severity === "block" ? "danger" : "warning"}>
              {rule.severity === "block" ? "阻断" : "注意"}
            </Badge>
          </button>
        ) : null}
        <button
          type="button"
          aria-label="删除这条规则"
          onClick={onRemove}
          className="rounded-md p-1 text-[#9A9083] opacity-60 transition-[opacity,color,background-color] group-hover:opacity-100 hover:bg-[#F4EFE6] hover:text-[#8D2F2A] focus-visible:opacity-100 cursor-pointer"
        >
          <Trash2 size={14} strokeWidth={1.6} />
        </button>
      </div>

      <div className="mt-2 pl-6">
        <div className="text-[11.5px] text-[#766D62]">{DETECT_HINT[rule.detect]}</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <AnimatePresence initial={false}>
            {rule.patterns.map((p) => (
              <motion.span
                key={p}
                layout
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.12 } }}
                transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                className="inline-flex items-center gap-1 rounded-md bg-[#EFE7DA] py-0.5 pl-2 pr-1 text-xs text-[#1C1915]"
              >
                {p}
                <button
                  type="button"
                  aria-label={`删除检查词 ${p}`}
                  onClick={() => onChange({ patterns: rule.patterns.filter((x) => x !== p) })}
                  className="rounded p-0.5 text-[#766D62] hover:bg-[#E2D8C7] hover:text-[#8D2F2A] cursor-pointer"
                >
                  <X size={11} />
                </button>
              </motion.span>
            ))}
          </AnimatePresence>
          <input
            aria-label="添加检查词"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={onKey}
            onBlur={addTerm}
            placeholder={rule.patterns.length ? "+ 再加一个" : "输入检查词，回车添加"}
            className="h-6 min-w-[120px] flex-1 rounded-md border border-dashed border-[#D9CFBF] bg-transparent px-2 text-xs text-[#1C1915] placeholder:text-[#9A9083] transition-colors focus:border-solid focus:border-[#8D2F2A] focus:bg-[#FFFDF9] focus:outline-none"
          />
        </div>
        {missingTerms ? <p className="mt-1.5 text-xs text-[#9A5B13]">还没有检查词，这条规则不会生效</p> : null}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 line-clamp-1 text-xs leading-relaxed text-[#766D62]" title={rule.sourceExcerpt}>
            <span className="text-[#4A433A]">出自《{rule.sourceDocName}》</span>：{rule.sourceExcerpt}
          </p>
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-[#766D62] transition-colors hover:text-[#8D2F2A] cursor-pointer"
          >
            <span>
              {rule.detect === "require" ? "知乎检索词" : "例外词与知乎检索"}
              {excludePatterns.length > 0 ? `（${excludePatterns.length} 项例外）` : ""}
            </span>
            <ChevronDown
              size={12}
              strokeWidth={1.7}
              className={cn("transition-transform duration-200", advancedOpen && "rotate-180")}
            />
          </button>
        </div>

        <AnimatePresence initial={false}>
          {advancedOpen ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 space-y-2.5 rounded-lg border border-[#EAE2D5] bg-[#FAF7F2]/80 p-3">
                {rule.detect !== "require" ? (
                  <div>
                    <div className="text-[11.5px] font-medium text-[#4A433A]">
                      例外排除词（可选）
                      <span className="ml-1.5 font-normal text-[#766D62]">
                        同一句出现这些词时不拦截，例如「不承诺保本」「非保本」
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {excludePatterns.map((ex) => (
                        <span
                          key={ex}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DCE8E0] bg-[#EFF8F3] py-0.5 pl-2 pr-1 text-xs text-[#1E6B47]"
                        >
                          {ex}
                          <button
                            type="button"
                            aria-label={`删除例外词 ${ex}`}
                            onClick={() => onChange({ excludePatterns: excludePatterns.filter((x) => x !== ex) })}
                            className="rounded p-0.5 text-[#1E6B47]/70 hover:bg-[#DCE8E0] hover:text-[#1E6B47] cursor-pointer"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                      <input
                        aria-label="添加例外排除词"
                        value={excludeTerm}
                        onChange={(e) => setExcludeTerm(e.target.value)}
                        onKeyDown={onExcludeKey}
                        onBlur={addExcludeTerm}
                        placeholder="+ 输入例外语境，回车添加"
                        className="h-6 min-w-[140px] flex-1 rounded-md border border-dashed border-[#D9CFBF] bg-[#FFFDF9] px-2 text-xs text-[#1C1915] placeholder:text-[#9A9083] focus:border-solid focus:border-[#1E6B47] focus:outline-none"
                      />
                    </div>
                  </div>
                ) : null}

                <div>
                  <label className="block text-[11.5px] font-medium text-[#4A433A]">
                    知乎实务检索词
                    <span className="ml-1.5 font-normal text-[#766D62]">审查命中时挂靠的知乎讨论查询词</span>
                  </label>
                  <input
                    aria-label="知乎实务检索词"
                    value={rule.zhihuQuery}
                    onChange={(e) => onChange({ zhihuQuery: e.target.value })}
                    placeholder="例如：保本承诺 宣传 合规边界"
                    className="mt-1 h-7 w-full rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2 text-xs text-[#1C1915] placeholder:text-[#9A9083] focus:border-[#8D2F2A] focus:outline-none"
                  />
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
