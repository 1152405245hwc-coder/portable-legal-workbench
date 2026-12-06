import { useRef, type ChangeEvent } from "react";
import { ArrowUpRight, Download, FileSearch, FileUp, PencilLine, PlugZap, Sprout, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { SeedBlueprint } from "../../lib/seed";
import type { LoadedPack, ReviewResult } from "../../lib/types";
import type { SavedWorkflow } from "../../lib/workflowFile";
import { Badge, Button, EASE_OUT_EXPO, InkSprout, cn } from "../primitives";
import { ui } from "../theme";

const TEMPLATE_ACCENT: Record<string, { color: string; tag: string }> = {
  "finance-compliance": { color: "#8D2F2A", tag: "金融强监管样板" },
  "public-materials": { color: "#C98A2B", tag: "品牌与市场宣传" },
  "ai-product-compliance": { color: "#1E435A", tag: "AI 与数据合规" },
  "medicine-claims": { color: "#7D7468", tag: "医药清单预览" },
  "auto-compliance-preview": { color: "#7D7468", tag: "智能汽车预览" },
};

export function LibraryView({
  workflows,
  templates,
  blueprint,
  connector,
  hasEnvSecret,
  onOpen,
  onEdit,
  onExport,
  onDelete,
  onImport,
  onNew,
  onUseTemplate,
  onOpenConnector,
  onExportBlueprint,
}: {
  workflows: SavedWorkflow[];
  templates: LoadedPack[];
  blueprint: SeedBlueprint;
  connector: ReviewResult["connector"] | null;
  hasEnvSecret: boolean;
  onOpen: (id: string) => void;
  onEdit: (wf: SavedWorkflow) => void;
  onExport: (wf: SavedWorkflow) => void;
  onDelete: (wf: SavedWorkflow) => void;
  onImport: (text: string) => void;
  onNew: () => void;
  onUseTemplate: (pack: LoadedPack) => void;
  onOpenConnector: () => void;
  onExportBlueprint: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onImport(await file.text());
  }

  return (
    <div className="space-y-9">
      {/* My workflows */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E3DACE] pb-4">
          <div>
            <h1 className="font-serif text-[24px] font-bold tracking-[-0.02em] text-[#14110E]">我的工作流</h1>
            <p className="mt-1 text-[13px] text-[#766D62]">
              你们自己搭的审查工作流。导出的 <code className="rounded bg-[#EFE8DC] px-1 font-mono text-[11.5px] text-[#161310]">.plw.yaml</code> 文件可交给同事原样导入。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".yaml,.yml"
              className="hidden"
              onChange={(e) => void handleImport(e)}
            />
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              <FileUp size={14} strokeWidth={1.6} />
              导入工作流文件
            </Button>
            <Button size="sm" variant="primary" onClick={onNew}>
              <Sprout size={14} strokeWidth={1.7} />
              新建工作流
            </Button>
          </div>
        </div>

        {workflows.length === 0 ? (
          <div className={cn(ui.card, "mt-4 flex flex-col items-center px-6 py-10 text-center")}>
            <InkSprout className="h-[84px] w-[112px]" />
            <p className="mt-3 font-serif text-[16px] font-semibold text-[#161310]">还没有自己的工作流</p>
            <p className="mt-1 text-[13px] text-[#766D62]">
              拖入一份你们的 Word / Markdown 制度，1 分钟就能搭出第一条。
            </p>
            <Button size="md" variant="primary" className="mt-4" onClick={onNew}>
              开始搭建
            </Button>
          </div>
        ) : (
          <motion.div
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.06 } } }}
            className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2"
          >
            <AnimatePresence initial={false}>
              {workflows.map((wf) => {
                const enabled = wf.draft.rules.filter((r) => r.enabled).length;
                const counts = (["problem", "require", "citation"] as const).map(
                  (d) => wf.draft.rules.filter((r) => r.enabled && r.detect === d).length,
                );
                return (
                  <motion.article
                    key={wf.id}
                    layout
                    variants={{
                      hidden: { opacity: 0, y: 10 },
                      show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT_EXPO } },
                    }}
                    exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.18 } }}
                    className={cn(
                      ui.card,
                      "group p-4 transition-[border-color,box-shadow] duration-300 hover:border-[#CFC3B0] hover:shadow-[0_18px_36px_-26px_rgba(25,22,19,0.45)]",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-md border-2 border-[#A3362F] bg-[#A3362F]/[0.05] font-serif text-[17px] font-bold text-[#A3362F] transition-transform duration-300 group-hover:-rotate-6"
                      >
                        {Array.from(wf.name.trim())[0] ?? "审"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpen(wf.id)}
                            className="text-left font-serif text-[16px] font-semibold text-[#161310] transition-colors hover:text-[#8D2F2A] cursor-pointer"
                          >
                            {wf.name}
                          </button>
                          <Badge tone="seal">{enabled} 条规则</Badge>
                        </div>
                        <div
                          className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[#F0EAE0]"
                          title="禁用表达 / 必备表述 / 人工复核"
                        >
                          {counts.map((c, i) =>
                            c > 0 ? (
                              <span
                                key={i}
                                style={{
                                  flexGrow: c,
                                  backgroundColor: ["#B8322C", "#C98A2B", "#9A9083"][i],
                                  opacity: 0.82,
                                }}
                              />
                            ) : null,
                          )}
                        </div>
                      </div>
                    </div>
                    <p className="mt-2.5 pl-[52px] text-xs leading-relaxed text-[#766D62]">
                      {wf.draft.docNames.length > 0 ? `来源：${wf.draft.docNames.join("、")}` : "手动搭建"}
                      <br />
                      更新于 {new Date(wf.updatedAt).toLocaleString("zh-CN", { hour12: false })}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5 pl-[52px]">
                      <Button size="sm" variant="ink" onClick={() => onOpen(wf.id)}>
                        <FileSearch size={13} strokeWidth={1.6} />
                        进入修订台
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => onEdit(wf)}>
                        <PencilLine size={13} strokeWidth={1.6} />
                        编辑
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => onExport(wf)}>
                        <Download size={13} strokeWidth={1.6} />
                        导出
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => onDelete(wf)}>
                        <Trash2 size={13} strokeWidth={1.6} />
                        删除
                      </Button>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </section>

      {/* Templates Showcase Gallery */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-[19px] font-bold text-[#14110E]">行业样板展廊</h2>
            <p className="mt-1 text-[13px] text-[#766D62]">
              五个公开参考模板，用来演示底座跨行业平移能力，也可一键复刻改成你们公司的版本。
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {templates.map((t) => {
            const accent = TEMPLATE_ACCENT[t.id] ?? { color: "#8D2F2A", tag: "参考模板" };
            const counts = (["problem", "require", "citation"] as const).map(
              (d) => t.checklist.items.filter((i) => i.detect === d).length,
            );
            return (
              <article
                key={t.id}
                className={cn(
                  ui.card,
                  "group relative flex flex-col justify-between overflow-hidden p-4 pl-5 transition-all duration-200 hover:border-[#CFC3B0] hover:shadow-[0_16px_32px_-24px_rgba(25,22,19,0.4)]",
                )}
              >
                <span
                  aria-hidden
                  className="absolute bottom-0 left-0 top-0 w-[3.5px]"
                  style={{ backgroundColor: accent.color }}
                />
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium" style={{ color: accent.color }}>
                      {accent.tag}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-[#766D62]">
                        {t.checklist.items.length} 条规则
                      </span>
                      {t.engine === "preview" ? <Badge tone="unverified">仅清单</Badge> : null}
                    </div>
                  </div>
                  <h3 className="mt-1.5 font-serif text-[15.5px] font-semibold text-[#161310] group-hover:text-[#8D2F2A]">
                    {t.manifest.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#766D62]">{t.manifest.description}</p>
                  <div
                    className="mt-3 flex h-1 w-full overflow-hidden rounded-full bg-[#F0EAE0]"
                    title="禁用表达 / 必备表述 / 人工复核比例"
                  >
                    {counts.map((c, i) =>
                      c > 0 ? (
                        <span
                          key={i}
                          style={{
                            flexGrow: c,
                            backgroundColor: ["#B8322C", "#C98A2B", "#9A9083"][i],
                            opacity: 0.78,
                          }}
                        />
                      ) : null,
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0EAE0] pt-3">
                  <button
                    type="button"
                    onClick={() => onOpen(t.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#161310] transition-colors hover:text-[#8D2F2A] cursor-pointer"
                  >
                    {t.engine === "preview" ? "查看清单" : "进入修订台"}
                    <ArrowUpRight size={13} strokeWidth={1.7} />
                  </button>
                  <Button size="sm" variant="secondary" onClick={() => onUseTemplate(t)}>
                    以此为模板搭建
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Connector */}
      <section className={cn(ui.card, "flex flex-wrap items-center justify-between gap-3 p-5")}>
        <div>
          <div className="flex items-center gap-2">
            <h2 className={ui.sectionTitle}>知乎依据连接</h2>
            <Badge tone={connector?.mode === "live" ? "success" : "unverified"}>
              {connector?.mode === "live" ? "已连接 · 实时" : "演示数据"}
            </Badge>
          </div>
          <p className="mt-1 text-[13px] text-[#4A433A]">
            {hasEnvSecret
              ? "已读取本机环境配置，也可以在这里覆盖。"
              : "未连接时，依据区明确标注为演示数据；连接后用知乎搜索与直答补充实务讨论，并自动隐去条号。"}
          </p>
        </div>
        <Button size="sm" variant="ink" onClick={onOpenConnector}>
          <PlugZap size={14} strokeWidth={1.6} />
          配置连接器
        </Button>
      </section>

      {/* Implementer notes */}
      <details className={cn(ui.card, "group")}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4">
          <span className="text-[#766D62] transition-transform duration-200 group-open:rotate-90">›</span>
          <span className={ui.sectionTitle}>给实施工程师：企业对接说明</span>
          <span className="ml-2 text-xs text-[#766D62]">五个可替换接口与部署方式</span>
        </summary>
        <div className="border-t border-[#E8E0D3] px-5 py-5">
          <p className="text-[13px] leading-relaxed text-[#4A433A]">
            每条工作流导出的 <code className="rounded bg-[#F4EFE6] px-1">.plw.yaml</code> 里，
            <code className="rounded bg-[#F4EFE6] px-1">deploy</code> 段就是标准的工作流包（pack + checklist），可直接落到
            <code className="rounded bg-[#F4EFE6] px-1">packs/&lt;id&gt;/</code> 随桌面版分发；
            <code className="rounded bg-[#F4EFE6] px-1">editable</code> 段保留规则卡与源制度，方便法务继续修改。下表是对接企业时需要替换的五个接口。
          </p>
          <div className="mt-4 overflow-x-auto rounded-lg border border-[#E5DDD0]">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#E5DDD0] bg-[#F4EFE6] text-left text-xs text-[#4A433A]">
                  <th className="px-3 py-2">层</th>
                  <th className="px-3 py-2">接口</th>
                  <th className="px-3 py-2">当前</th>
                  <th className="px-3 py-2">对接企业时替换为</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E0D3]">
                {blueprint.slots.map((slot) => (
                  <tr key={slot.id}>
                    <td className="px-3 py-2.5 font-medium text-[#8D2F2A]">{slot.layer}</td>
                    <td className="px-3 py-2.5 font-semibold text-[#161310]">{slot.name}</td>
                    <td className="px-3 py-2.5 text-[#4A433A]">{slot.currentBinding}</td>
                    <td className="px-3 py-2.5 text-xs text-[#766D62]">{slot.enterpriseTarget}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button size="sm" variant="secondary" className="mt-4" onClick={onExportBlueprint}>
            <Download size={14} strokeWidth={1.6} />
            导出对接配置（.yaml）
          </Button>
        </div>
      </details>
    </div>
  );
}
