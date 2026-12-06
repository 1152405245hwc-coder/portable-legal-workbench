import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  PencilLine,
  PlugZap,
  RotateCcw,
  Sparkles,
  Sprout,
  Upload,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { buildHighlightedSegments, guidanceForCard } from "../../lib/guidance";
import {
  applyRevisionsToBody,
  suggestInlineRewrite,
  type InlineRevision,
} from "../../lib/redline";
import {
  DEMO_DISCLAIMER,
  STATUS_LABEL,
  type ReviewFinding,
  type ReviewResult,
  type WorkCard,
  type WorkStatus,
} from "../../lib/types";
import { AnimatedCount, Badge, Button, EASE_OUT_EXPO, SealStamp, cn } from "../primitives";
import { badgeToneFor, ui } from "../theme";

type Filter = WorkStatus | "open";

const STATUS_STRIP: Record<WorkStatus, string> = {
  block: "#B8322C",
  caution: "#C98A2B",
  unverified: "#9A9083",
  pass: "#3F8F66",
  preview: "#9A9083",
};

/** 原文阅读器：去掉 Markdown 标题符号与加粗符号；首行标题与卡片标题重复时省略 */
export function toDisplayBody(body: string, title: string): string {
  const lines = body.split(/\r?\n/);
  if (lines[0]?.startsWith("#")) {
    const heading = lines[0].replace(/^#+\s*/, "").trim();
    if (!title || heading === title.trim() || title.includes(heading) || heading.includes(title.trim())) {
      lines.shift();
      while (lines[0] !== undefined && lines[0].trim() === "") lines.shift();
    }
  }
  return lines
    .map((line) => line.replace(/^#{1,6}\s+/, "").replace(/\*\*(.+?)\*\*/g, "$1"))
    .join("\n");
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/** 渲染单行稿纸，叠加高亮与红线修订留痕 */
function renderLineContent(
  lineText: string,
  findings: ReviewFinding[],
  revisions: Record<string, InlineRevision>,
  docMode: "redline" | "clean",
  selectedId: string | null,
  reviewKey: string,
  markCounter: { current: number },
  onSelectFromDoc: (id: string, status: WorkStatus | undefined) => void,
): ReactNode {
  if (!lineText) return "\u00A0";

  // 找出这一行里已被「替换修订」命中的条款（包含同一规则的多个命中词）
  const activeReplaces = Object.values(revisions).flatMap((r) => {
    if (r.mode !== "replace") return [];
    const pairs = [
      { findingId: r.findingId, title: r.title, original: r.original, replacement: r.replacement },
      ...(r.extraReplacements ?? []).map((ex) => ({
        findingId: r.findingId,
        title: r.title,
        original: ex.original,
        replacement: ex.replacement,
      })),
    ];
    return pairs.filter((p) => p.original && lineText.includes(p.original));
  });

  // 未被修订的 findings 照常高亮
  const activeFindings = findings.filter((f) => !revisions[f.id]);

  if (activeReplaces.length === 0) {
    const segments = buildHighlightedSegments(lineText, activeFindings);
    return segments.map((seg, idx) => {
      if (!seg.findingId) return <span key={idx}>{seg.text}</span>;
      const tone = seg.status === "block" || seg.status === "caution" ? seg.status : "unverified";
      const i = markCounter.current++;
      const isSelected = selectedId === seg.findingId;
      const isDim = Boolean(selectedId && !isSelected);
      return (
        <mark
          key={`${reviewKey}-${seg.findingId}-${idx}`}
          data-finding-id={seg.findingId}
          data-tone={tone}
          data-selected={isSelected ? "true" : undefined}
          data-dim={isDim ? "true" : undefined}
          title={seg.title}
          onClick={() => onSelectFromDoc(seg.findingId!, seg.status)}
          className="ink-mark"
          style={{ "--i": i } as CSSProperties}
        >
          {seg.text}
        </mark>
      );
    });
  }

  // 同时存在红线替换与其余未修订高亮：按出现顺序切分
  interface Span {
    start: number;
    end: number;
    rev: { findingId: string; title: string; original: string; replacement: string };
  }
  const spans: Span[] = [];
  for (const rev of activeReplaces) {
    let from = 0;
    while (from < lineText.length) {
      const idx = lineText.indexOf(rev.original, from);
      if (idx === -1) break;
      spans.push({ start: idx, end: idx + rev.original.length, rev });
      from = idx + rev.original.length;
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const cleanSpans: Span[] = [];
  let cursor = 0;
  for (const sp of spans) {
    if (sp.start < cursor) continue;
    cleanSpans.push(sp);
    cursor = sp.end;
  }

  const out: ReactNode[] = [];
  let pos = 0;
  cleanSpans.forEach((sp, idx) => {
    if (sp.start > pos) {
      const chunk = lineText.slice(pos, sp.start);
      out.push(
        <span key={`pre-${idx}`}>
          {renderLineContent(
            chunk,
            activeFindings,
            {},
            docMode,
            selectedId,
            reviewKey,
            markCounter,
            onSelectFromDoc,
          )}
        </span>,
      );
    }
    out.push(
      <span
        key={`rev-${sp.rev.findingId}-${idx}`}
        data-finding-id={sp.rev.findingId}
        onClick={() => onSelectFromDoc(sp.rev.findingId, "pass")}
        className="cursor-pointer"
        title={`已试改：${sp.rev.title}`}
      >
        {docMode === "redline" ? (
          <>
            <del className="redline-del">{sp.rev.original}</del>
            <ins className="redline-ins">{sp.rev.replacement}</ins>
          </>
        ) : (
          <span className="redline-ins">{sp.rev.replacement}</span>
        )}
      </span>,
    );
    pos = sp.end;
  });

  if (pos < lineText.length) {
    out.push(
      <span key="tail">
        {renderLineContent(
          lineText.slice(pos),
          activeFindings,
          {},
          docMode,
          selectedId,
          reviewKey,
          markCounter,
          onSelectFromDoc,
        )}
      </span>,
    );
  }
  return out;
}

export function ReviewView({
  review,
  loading,
  isMine,
  hasMaterialOverride,
  filter,
  setFilter,
  selectedId,
  setSelectedId,
  onReplaceMaterial,
  onApplyRevisedMaterial,
  onResetMaterial,
  onEditRules,
  onUseAsTemplate,
  onInspect,
  onOpenUrl,
  onOpenConnector,
  stampFor,
  onStampShown,
}: {
  review: ReviewResult | null;
  loading: boolean;
  isMine: boolean;
  hasMaterialOverride: boolean;
  filter: Filter;
  setFilter: (f: Filter) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  onReplaceMaterial: () => void;
  onApplyRevisedMaterial: (title: string, body: string) => void;
  onResetMaterial: () => void;
  onEditRules: () => void;
  onUseAsTemplate: () => void;
  onInspect: (card: WorkCard) => void;
  onOpenUrl: (url: string) => void;
  onOpenConnector: () => void;
  stampFor: string | null;
  onStampShown: () => void;
}) {
  const docRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [mobileTab, setMobileTab] = useState<"findings" | "doc">("findings");
  const [showStamp, setShowStamp] = useState(false);
  const [revisions, setRevisions] = useState<Record<string, InlineRevision>>({});
  const [docMode, setDocMode] = useState<"redline" | "clean">("redline");

  // 切换工作流或重跑审查时重置当次会话的试改留痕
  useEffect(() => {
    setRevisions({});
    setDocMode("redline");
    setMobileTab("findings");
  }, [review?.pack.id, review?.generatedAt]);

  const cards = review?.cards ?? [];
  const openCards = cards.filter((c) => c.status !== "pass");
  const passed = cards.filter((c) => c.status === "pass");
  const visible = filter === "open" ? openCards : cards.filter((c) => c.status === filter);

  const revisionList = useMemo(() => Object.values(revisions), [revisions]);
  const appendRevisions = useMemo(
    () => revisionList.filter((r) => r.mode === "append"),
    [revisionList],
  );

  // 实时计算「扣除已试改项后」的动态计数
  const liveCounts = useMemo(() => {
    if (!review) return { block: 0, caution: 0, unverified: 0, pass: 0 };
    let block = 0;
    let caution = 0;
    let unverified = 0;
    let pass = 0;
    for (const c of review.cards) {
      if (revisions[c.id]) {
        pass += 1;
      } else if (c.status === "block") block += 1;
      else if (c.status === "caution") caution += 1;
      else if (c.status === "unverified") unverified += 1;
      else if (c.status === "pass") pass += 1;
    }
    return { block, caution, unverified, pass };
  }, [review, revisions]);

  const actionableTotal = useMemo(
    () => openCards.filter((c) => suggestInlineRewrite(c) !== null).length,
    [openCards],
  );
  const revisedCount = revisionList.length;
  const blocksClearedByRevision =
    Boolean(review && review.counts.block > 0 && liveCounts.block === 0 && revisedCount > 0);

  const displayBody = useMemo(
    () => toDisplayBody(review?.sample?.body ?? "", review?.sample?.title ?? ""),
    [review?.sample?.body, review?.sample?.title],
  );
  const displayLines = useMemo(() => displayBody.split(/\r?\n/), [displayBody]);

  const markedIds = useMemo(() => {
    const segs = buildHighlightedSegments(displayBody, review?.findings ?? []);
    return new Set(segs.flatMap((s) => (s.findingId ? [s.findingId] : [])));
  }, [displayBody, review?.findings]);

  // 聚合当前审查挂靠的知乎实务议题（去重，最多 4 条）
  const zhihuTopics = useMemo(() => {
    if (!review) return [];
    const seen = new Set<string>();
    const list: Array<{ query: string; url: string; title: string; fixture: boolean }> = [];
    for (const card of openCards) {
      for (const anchor of card.source_anchor) {
        if (anchor.sourceClass !== "zhihu_community") continue;
        const key = anchor.query || anchor.title;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          query: anchor.query || anchor.title,
          url: anchor.url,
          title: anchor.title,
          fixture: anchor.fixture,
        });
        if (list.length >= 4) return list;
      }
    }
    return list;
  }, [review, openCards]);

  // 保存后第一次进入：盖章 2.4 秒
  useEffect(() => {
    if (!stampFor || !review || review.pack.id !== stampFor) return;
    setShowStamp(true);
    const t = window.setTimeout(() => {
      setShowStamp(false);
      onStampShown();
    }, 2400);
    return () => window.clearTimeout(t);
  }, [stampFor, review, onStampShown]);

  function scrollDocTo(id: string) {
    window.setTimeout(() => {
      docRef.current
        ?.querySelector(`[data-finding-id="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 30);
  }

  function scrollListTo(id: string) {
    window.setTimeout(() => {
      listRef.current
        ?.querySelector(`[data-row-id="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 40);
  }

  function selectFromList(id: string) {
    setSelectedId(selectedId === id ? null : id);
    if (selectedId !== id) scrollDocTo(id);
  }

  function selectFromDoc(id: string, status: WorkStatus | undefined) {
    setSelectedId(id);
    if (status === "pass" || (filter !== "open" && filter !== status)) setFilter("open");
    setMobileTab("findings");
    scrollListTo(id);
  }

  function applyOneRevision(rev: InlineRevision) {
    setRevisions((prev) => ({ ...prev, [rev.findingId]: rev }));
    scrollDocTo(rev.findingId);
    toast.success(
      rev.mode === "replace"
        ? `已在稿纸标注红线试改：「${rev.original}」`
        : `已在文末补入合规提示条款`,
    );
  }

  function undoOneRevision(findingId: string) {
    setRevisions((prev) => {
      const next = { ...prev };
      delete next[findingId];
      return next;
    });
  }

  function commitRevisionsToEngine() {
    if (!review?.sample || revisionList.length === 0) return;
    const nextBody = applyRevisionsToBody(review.sample.body, revisionList);
    const baseTitle = review.sample.title.replace(/（已修订）$/, "");
    onApplyRevisedMaterial(`${baseTitle}（已修订）`, nextBody);
    toast.success("已将修订稿写入待审材料，并用规则引擎重新核验");
  }

  // 键盘：↑ ↓ / j k 切换问题，Enter 打开详情，Esc 取消选中
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || document.querySelector("[role='dialog']")) return;
      if (e.metaKey || e.ctrlKey || e.altKey || visible.length === 0) return;
      const idx = visible.findIndex((c) => c.id === selectedId);
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        const next = visible[Math.min(visible.length - 1, idx + 1)] ?? visible[0];
        setSelectedId(next.id);
        scrollListTo(next.id);
        scrollDocTo(next.id);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        const prev = visible[Math.max(0, idx - 1)] ?? visible[0];
        setSelectedId(prev.id);
        scrollListTo(prev.id);
        scrollDocTo(prev.id);
      } else if (e.key === "Enter" && idx >= 0) {
        e.preventDefault();
        onInspect(visible[idx]);
      } else if (e.key === "Escape" && selectedId) {
        setSelectedId(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, selectedId]);

  if (!review) {
    return loading ? <ReviewSkeleton /> : <p className="py-10 text-[13px] text-[#766D62]">还没有审查结果。</p>;
  }

  const isSmoke = Boolean(review.sample?.title.includes("冒烟测试"));
  const markCounter = { current: 0 };
  const progressPct =
    actionableTotal > 0 ? Math.min(100, Math.round((revisedCount / actionableTotal) * 100)) : 100;

  return (
    <>
      {/* Context Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-[24px] font-bold tracking-[-0.02em] text-[#14110E]">
              {review.pack.title}
            </h1>
            <Badge tone={isMine ? "seal" : "neutral"}>{isMine ? "我的工作流" : "示例模板"}</Badge>
            <AnimatePresence>
              {showStamp ? (
                <motion.span
                  key="stamp"
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.3 } }}
                  className="inline-flex"
                >
                  <SealStamp text="入库" size={40} />
                </motion.span>
              ) : blocksClearedByRevision ? (
                <motion.span key="cleared-stamp" className="inline-flex">
                  <SealStamp text="放行" size={40} />
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
          {review.sample ? (
            <p className="mt-1 text-[13px] text-[#766D62]">
              待审材料：<span className="font-medium text-[#4A433A]">{review.sample.title}</span>
              {hasMaterialOverride ? "（会话内替换）" : ""}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {review.mode === "full" ? (
            <Button size="sm" variant="secondary" onClick={onReplaceMaterial}>
              <Upload size={13} strokeWidth={1.6} />
              换一份待审材料
            </Button>
          ) : null}
          {hasMaterialOverride ? (
            <Button size="sm" variant="ghost" onClick={onResetMaterial}>
              恢复示例材料
            </Button>
          ) : null}
          {isMine ? (
            <Button size="sm" variant="ghost" onClick={onEditRules}>
              <PencilLine size={13} strokeWidth={1.6} />
              编辑规则
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={onUseAsTemplate}>
              <Sprout size={13} strokeWidth={1.6} />
              以此为模板搭建
            </Button>
          )}
        </div>
      </div>

      {review.previewBanner ? (
        <Notice>
          <span>{review.previewBanner}</span>
          <Button size="sm" variant="secondary" onClick={onUseAsTemplate}>
            用这份清单搭成可运行的工作流
          </Button>
        </Notice>
      ) : null}

      {isSmoke ? (
        <Notice>当前是系统合成的冒烟样本，只能说明规则能跑通。请点「换一份待审材料」贴入真实稿件。</Notice>
      ) : null}

      {/* Status Filter Pills + Redline Progress Meter */}
      {review.mode === "full" ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "block", label: "阻断", count: liveCounts.block, color: "#B8322C" },
                { key: "caution", label: "注意", count: liveCounts.caution, color: "#C98A2B" },
                { key: "unverified", label: "需人工复核", count: liveCounts.unverified, color: "#9A9083" },
                { key: "pass", label: "通过", count: liveCounts.pass, color: "#3F8F66" },
              ] as const
            ).map((stat) => {
              const active = filter === stat.key;
              return (
                <button
                  key={stat.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(active ? "open" : stat.key)}
                  className={cn(
                    "relative inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px] transition-colors cursor-pointer",
                    active
                      ? "border-[#8D2F2A]/60"
                      : "border-[#E3DACE] bg-[#FFFDF9] shadow-[0_1px_2px_rgba(25,22,19,0.03)] hover:border-[#C9BDA9]",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="filter-pill"
                      transition={{ type: "spring", stiffness: 520, damping: 40 }}
                      className="absolute inset-0 rounded-lg bg-[#F9ECEA]"
                    />
                  ) : null}
                  <span className="relative h-2 w-2 rounded-full" style={{ backgroundColor: stat.color }} />
                  <span className="relative text-[#4A433A]">{stat.label}</span>
                  <AnimatedCount value={stat.count} className="relative font-semibold text-[#161310]" />
                </button>
              );
            })}
            <AnimatePresence>
              {filter !== "open" ? (
                <motion.button
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  type="button"
                  onClick={() => setFilter("open")}
                  className="ml-1 text-xs text-[#766D62] underline underline-offset-2 hover:text-[#8D2F2A] cursor-pointer"
                >
                  显示全部待处理
                </motion.button>
              ) : null}
            </AnimatePresence>
          </div>

          {actionableTotal > 0 ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-[#E3DACE] bg-[#FFFDF9] px-3 py-1.5 text-xs">
              <span className="text-[#766D62]">红线试改进度</span>
              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EFE8DC]">
                <motion.span
                  className="block h-full rounded-full bg-[#1E6B47]"
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
                />
              </span>
              <span className="font-semibold tabular text-[#161310]">
                {revisedCount}/{actionableTotal}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Mobile tab switch */}
      {review.sample ? (
        <div className="mt-4 inline-flex rounded-lg border border-[#E3DACE] bg-[#F4EFE6] p-0.5 lg:hidden">
          {(
            [
              { key: "findings", label: `问题 ${openCards.length}` },
              { key: "doc", label: "合同稿纸" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMobileTab(tab.key)}
              className={cn(
                "relative rounded-md px-3.5 py-1 text-[13px] cursor-pointer",
                mobileTab === tab.key ? "font-semibold text-[#8D2F2A]" : "text-[#4A433A]",
              )}
            >
              {mobileTab === tab.key ? (
                <motion.span
                  layoutId="mobile-tab"
                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                  className="absolute inset-0 rounded-md bg-[#FFFDF9] shadow-[0_1px_2px_rgba(28,25,21,0.08)]"
                />
              ) : null}
              <span className="relative">{tab.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div
        className={cn(
          "mt-4 grid items-start gap-6 transition-opacity duration-200",
          review.sample ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1",
          loading && "opacity-55",
        )}
      >
        {/* Left: Findings & Inline Redline Actions */}
        <div
          ref={listRef}
          className={cn(review.sample && "lg:col-span-6", mobileTab === "doc" && "hidden lg:block")}
        >
          <div className={cn(ui.card, "overflow-hidden")}>
            {visible.length === 0 ? (
              filter === "open" ? (
                <div className="flex flex-col items-center px-5 py-10 text-center">
                  <SealStamp text="通过" size={56} />
                  <p className="mt-4 font-serif text-[16px] font-semibold text-[#161310]">
                    这份材料没有待处理的问题
                  </p>
                  <p className="mt-1 text-xs text-[#766D62]">仍建议法务人工通读一遍再正式放行。</p>
                </div>
              ) : (
                <p className="px-5 py-8 text-[13px] text-[#766D62]">这一档暂无条目。</p>
              )
            ) : (
              <motion.ul
                key={`${review.generatedAt}-${filter}`}
                initial="hidden"
                animate="show"
                variants={{ show: { transition: { staggerChildren: 0.035 } } }}
                className="divide-y divide-[#EDE6DA]"
              >
                {visible.map((card, i) => (
                  <FindingRow
                    key={card.id}
                    index={i + 1}
                    card={card}
                    revision={revisions[card.id] ?? null}
                    marked={markedIds.has(card.id)}
                    selected={selectedId === card.id}
                    onSelect={() => selectFromList(card.id)}
                    onApplyRevision={applyOneRevision}
                    onUndoRevision={() => undoOneRevision(card.id)}
                    onInspect={() => onInspect(card)}
                    onOpenUrl={onOpenUrl}
                  />
                ))}
              </motion.ul>
            )}
          </div>

          {filter === "open" && passed.length > 0 ? (
            <details className={cn(ui.card, "group mt-4")}>
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[13px] font-medium text-[#4A433A]">
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#3F8F66]" />
                  已通过 {passed.length} 项
                </span>
                <span className="text-xs text-[#766D62] transition-transform group-open:rotate-90">›</span>
              </summary>
              <ul className="divide-y divide-[#EDE6DA] border-t border-[#E8E0D3]">
                {passed.map((card, i) => (
                  <FindingRow
                    key={card.id}
                    index={i + 1}
                    card={card}
                    revision={null}
                    marked={false}
                    selected={selectedId === card.id}
                    onSelect={() => setSelectedId(selectedId === card.id ? null : card.id)}
                    onApplyRevision={applyOneRevision}
                    onUndoRevision={() => undoOneRevision(card.id)}
                    onInspect={() => onInspect(card)}
                    onOpenUrl={onOpenUrl}
                  />
                ))}
              </ul>
            </details>
          ) : null}

          <div className="mt-4 hidden items-center gap-3 text-[11.5px] text-[#766D62] lg:flex">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            <span>切换问题</span>
            <Kbd>Enter</Kbd>
            <span>详情依据</span>
            <Kbd>Esc</Kbd>
            <span>取消聚焦</span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#766D62]">{DEMO_DISCLAIMER}</p>
        </div>

        {/* Right: Contract-Grade Manuscript Folio + Redline Bar + Zhihu Knowledge Card */}
        {review.sample ? (
          <aside
            className={cn(
              "overflow-hidden rounded-2xl border border-[#DFD5C5] bg-[#FFFDF9] shadow-[0_2px_4px_rgba(25,22,19,0.04),0_22px_46px_-30px_rgba(25,22,19,0.34)] lg:sticky lg:top-4 lg:col-span-6",
              mobileTab === "findings" && "hidden lg:block",
            )}
          >
            {/* Manuscript Header */}
            <div className="border-b border-[#E5DDD0] bg-[#F5F0E7]/90 px-5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#1B1815] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#FAF7F2]">
                      审校稿纸
                    </span>
                    <div className="truncate font-serif text-[14.5px] font-semibold text-[#161310]">
                      {review.sample.title}
                    </div>
                  </div>
                  <div className="mt-1 text-xs text-[#766D62]">
                    点标色处定位左侧问题 · 在左侧可一键红线试改
                  </div>
                </div>
                <div className="hidden shrink-0 items-center gap-2.5 text-[11px] text-[#766D62] sm:flex">
                  <Legend tone="block" label="阻断" />
                  <Legend tone="caution" label="注意" />
                  <Legend tone="unverified" label="复核" />
                </div>
              </div>

              {/* Active Redline Action Strip */}
              <AnimatePresence>
                {revisedCount > 0 ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B2621]/15 bg-[#1B1815] px-3 py-2 text-xs text-[#FAF7F2]">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-medium text-[#86EFAC]">
                          <CheckCircle2 size={13} />
                          已试改 {revisedCount} 处
                        </span>
                        <div className="inline-flex rounded-md bg-white/[0.08] p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setDocMode("redline")}
                            className={cn(
                              "rounded px-2 py-0.5 transition-colors cursor-pointer",
                              docMode === "redline" ? "bg-[#FFFDF9] font-semibold text-[#161310]" : "text-[#CFC6B8]",
                            )}
                          >
                            红线留痕
                          </button>
                          <button
                            type="button"
                            onClick={() => setDocMode("clean")}
                            className={cn(
                              "rounded px-2 py-0.5 transition-colors cursor-pointer",
                              docMode === "clean" ? "bg-[#FFFDF9] font-semibold text-[#161310]" : "text-[#CFC6B8]",
                            )}
                          >
                            洁本预览
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRevisions({})}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[#CFC6B8] hover:bg-white/10 hover:text-white cursor-pointer"
                        >
                          <RotateCcw size={11} />
                          撤销
                        </button>
                        <button
                          type="button"
                          onClick={commitRevisionsToEngine}
                          className="inline-flex items-center gap-1 rounded-md bg-[#1E6B47] px-2.5 py-1 text-[11.5px] font-medium text-white transition-colors hover:bg-[#237B52] cursor-pointer"
                        >
                          <Check size={12} strokeWidth={2.2} />
                          写入材料并重跑核验
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Line-Numbered Contract Manuscript */}
            <div
              ref={docRef}
              className="manuscript max-h-[calc(100vh-340px)] min-h-[250px] overflow-y-auto py-5 pr-6 font-serif text-[14.5px] leading-[2.05] text-[#24201C]"
            >
              {displayLines.map((line, lineIdx) => (
                <div
                  key={lineIdx}
                  className="group/line flex items-baseline transition-colors hover:bg-[#FAF6EE]/65"
                >
                  <span
                    aria-hidden
                    className="w-[44px] shrink-0 select-none pr-2.5 text-right font-mono text-[10.5px] tabular text-[#B0A697]"
                  >
                    {line.trim() ? String(lineIdx + 1).padStart(2, "0") : ""}
                  </span>
                  <div className="min-w-0 flex-1 pl-4 break-words">
                    {renderLineContent(
                      line,
                      review.findings,
                      revisions,
                      docMode,
                      selectedId,
                      review.generatedAt,
                      markCounter,
                      selectFromDoc,
                    )}
                  </div>
                </div>
              ))}

              {/* Appended Required Disclosures from Inline Revisions */}
              {appendRevisions.length > 0 ? (
                <div className="mt-4 ml-[60px] space-y-1.5 rounded-lg border border-dashed border-[#86C7A3] bg-[#EFF8F3]/75 px-3.5 py-2.5">
                  <div className="font-sans text-[11px] font-semibold text-[#1E6B47]">
                    + 拟补全的必备合规提示（试改预览）
                  </div>
                  {appendRevisions.map((rev) => (
                    <p key={rev.findingId} className="m-0 text-[13.5px] leading-relaxed text-[#16593A]">
                      <ins className="redline-ins">{rev.replacement}</ins>
                    </p>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Upgraded Zhihu Practical Knowledge Strip */}
            <div className="border-t border-[#E5DDD0] bg-[#FAF7F2] px-5 py-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={13} className="text-[#8D2F2A]" />
                  <strong className="font-serif text-[13px] text-[#161310]">知乎实务依据脉络</strong>
                  <Badge tone={review.connector.mode === "live" ? "success" : "neutral"}>
                    {review.connector.mode === "live" ? "知乎开放平台 · 实时" : "检索直达 · 演示模式"}
                  </Badge>
                </div>
                {review.connector.mode !== "live" ? (
                  <button
                    type="button"
                    onClick={onOpenConnector}
                    className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C5] bg-[#FFFDF9] px-2 py-0.5 text-[11px] font-medium text-[#4A433A] transition-colors hover:border-[#8D2F2A]/50 hover:text-[#8D2F2A] cursor-pointer"
                  >
                    <PlugZap size={11} />
                    填入密钥启实时直答
                  </button>
                ) : null}
              </div>

              {zhihuTopics.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {zhihuTopics.map((topic) => (
                    <button
                      key={topic.query}
                      type="button"
                      onClick={() => onOpenUrl(topic.url)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DCE5EB] bg-[#F3F8FB] px-2.5 py-1 text-[11.5px] font-medium text-[#1E435A] transition-colors hover:border-[#1E435A]/50 hover:bg-[#E8F2F8] cursor-pointer"
                    >
                      <span>#{topic.query}</span>
                      <ArrowUpRight size={11} strokeWidth={1.8} />
                    </button>
                  ))}
                </div>
              ) : null}

              {review.zhida ? (
                <p className="mt-2.5 mb-0 leading-relaxed text-[#4A433A]">
                  {review.zhida.fixture
                    ? "点击上方任意议题标签可直达知乎站内实务讨论；在「知乎开放平台」填入访问密钥后，这里将实时拉取知乎直答摘要与回答原文（自动隐去条号，绝不发送待审正文）。"
                    : review.zhida.excerpt}
                </p>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>
    </>
  );
}

function FindingRow({
  index,
  card,
  revision,
  marked,
  selected,
  onSelect,
  onApplyRevision,
  onUndoRevision,
  onInspect,
  onOpenUrl,
}: {
  index: number;
  card: WorkCard;
  revision: InlineRevision | null;
  marked: boolean;
  selected: boolean;
  onSelect: () => void;
  onApplyRevision: (rev: InlineRevision) => void;
  onUndoRevision: () => void;
  onInspect: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const guide = guidanceForCard(card);
  const suggestion = useMemo(() => suggestInlineRewrite(card), [card]);
  const [editingRewrite, setEditingRewrite] = useState(false);
  const [draftReplacement, setDraftReplacement] = useState(suggestion?.replacement ?? "");

  useEffect(() => {
    setDraftReplacement(revision?.replacement ?? suggestion?.replacement ?? "");
    setEditingRewrite(false);
  }, [card.id, revision?.replacement, suggestion?.replacement]);

  const effectiveStatus: WorkStatus = revision ? "pass" : card.status;

  function applyCustom() {
    if (!suggestion) return;
    const text = draftReplacement.trim();
    if (!text) return;
    onApplyRevision({ ...suggestion, replacement: text });
    setEditingRewrite(false);
  }

  return (
    <motion.li
      variants={{
        hidden: { opacity: 0, y: 8 },
        show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE_OUT_EXPO } },
      }}
      data-row-id={card.id}
      onClick={onSelect}
      className={cn(
        "relative cursor-pointer scroll-mt-4 py-4 pl-6 pr-5 transition-colors duration-200",
        revision
          ? "bg-[#F4FBF7]/85"
          : selected
            ? "bg-[#FDF7F4]"
            : "hover:bg-[#FAF6F0]",
      )}
    >
      <span
        aria-hidden
        className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full transition-all duration-300"
        style={{
          backgroundColor: STATUS_STRIP[effectiveStatus],
          opacity: selected || revision ? 1 : 0.4,
          top: selected ? 0 : undefined,
          bottom: selected ? 0 : undefined,
        }}
      />
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="w-4 shrink-0 text-right font-mono text-[11px] tabular text-[#9A9083]">
            {String(index).padStart(2, "0")}
          </span>
          <span
            className={cn(
              "font-serif text-[15px] font-semibold",
              revision ? "text-[#1E6B47] line-through decoration-[#1E6B47]/45" : "text-[#161310]",
            )}
          >
            {card.title}
          </span>
        </span>
        {revision ? (
          <Badge tone="success">已试改</Badge>
        ) : (
          <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
        )}
      </div>

      <p className="mt-1.5 pl-[26px] text-[13px] leading-relaxed text-[#4A433A]">
        {revision ? `已模拟改为：「${revision.replacement}」` : guide.plainWhy}
      </p>

      <AnimatePresence initial={false}>
        {selected ? (
          <motion.div
            key="detail"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="overflow-hidden pl-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mt-3 space-y-2.5 border-t border-dashed border-[#E0D6C6] pt-3">
              {card.status !== "pass" ? (
                <p className="flex gap-2 text-[13px] font-medium leading-relaxed text-[#8D2F2A]">
                  <span className="mt-[3px] shrink-0 self-start rounded-sm bg-[#8D2F2A] px-1 text-[10.5px] leading-[16px] text-[#FFFDF9]">
                    改
                  </span>
                  {guide.suggestion}
                </p>
              ) : null}

              {/* Interactive Redline Quick-Rewrite Box */}
              {suggestion ? (
                <div className="rounded-lg border border-[#E3DACE] bg-[#FAF7F2] p-2.5">
                  {revision ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#1E6B47]">
                        <CheckCircle2 size={13} />
                        已在右侧稿纸标出红线修订
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingRewrite((v) => !v)}
                          className="text-[#4A433A] underline underline-offset-2 hover:text-[#161310] cursor-pointer"
                        >
                          调整措辞
                        </button>
                        <button
                          type="button"
                          onClick={onUndoRevision}
                          className="text-[#9B2226] underline underline-offset-2 hover:text-[#7A191C] cursor-pointer"
                        >
                          撤销试改
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11.5px] text-[#4A433A]">
                        {suggestion.mode === "replace"
                          ? `试改建议：将「${suggestion.original}」替换为合规表述`
                          : "试改建议：在文末补全必备声明条款"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApplyRevision(suggestion)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#1B1815] px-2.5 py-1 text-[11.5px] font-medium text-[#FAF7F2] transition-colors hover:bg-[#8D2F2A] cursor-pointer"
                        >
                          <Wand2 size={11} />
                          一键红线试改
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRewrite((v) => !v)}
                          className="rounded-md border border-[#D4C9B8] bg-[#FFFDF9] px-2 py-1 text-[11.5px] text-[#4A433A] hover:border-[#B5A792] cursor-pointer"
                        >
                          自拟措辞
                        </button>
                      </div>
                    </div>
                  )}

                  {editingRewrite ? (
                    <div className="mt-2 flex gap-1.5">
                      <input
                        value={draftReplacement}
                        onChange={(e) => setDraftReplacement(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            applyCustom();
                          }
                        }}
                        className="h-8 min-w-0 flex-1 rounded-md border border-[#D4C9B8] bg-[#FFFDF9] px-2.5 text-xs text-[#161310] focus:border-[#8D2F2A] focus:outline-none"
                        placeholder="输入你拟改写的合规表述…"
                      />
                      <Button size="sm" variant="primary" onClick={applyCustom}>
                        应用
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {card.origin ? (
                <blockquote className="border-l-2 border-[#CFC4B2] pl-3 text-xs leading-relaxed text-[#4A433A]">
                  <span className="font-medium text-[#161310]">《{card.origin.doc}》</span>
                  <br />「{card.origin.excerpt.replace(/[。；;]+$/, "")}」
                </blockquote>
              ) : null}
              {card.status !== "pass" && card.status !== "preview" && !marked && !revision ? (
                <p className="text-xs text-[#766D62]">这一项在原文里没有可定位的词句（例如缺少某句声明）。</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {card.source_anchor.slice(0, 2).map((anchor) => (
                  <button
                    key={`${card.id}-${anchor.url}-${anchor.title}`}
                    type="button"
                    onClick={() => onOpenUrl(anchor.url)}
                    className="inline-flex items-center gap-1 text-xs text-[#1E435A] underline decoration-[#1E435A]/30 underline-offset-2 transition-colors hover:decoration-[#1E435A] cursor-pointer"
                  >
                    {anchor.title}
                    <ArrowUpRight size={12} strokeWidth={1.6} />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onInspect}
                  className="text-xs font-medium text-[#8D2F2A] underline decoration-[#8D2F2A]/40 underline-offset-2 hover:decoration-[#8D2F2A] cursor-pointer"
                >
                  详情与全部 {card.source_anchor.length} 条依据
                </button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F0D5A8] bg-[#FEF7EA] px-4 py-2.5 text-[13px] text-[#854D0E]"
    >
      {children}
    </motion.div>
  );
}

function Legend({ tone, label }: { tone: "block" | "caution" | "unverified"; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <mark className="ink-mark !animate-none !cursor-default !px-1 text-[10px]" data-tone={tone}>
        字
      </mark>
      {label}
    </span>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-[#D9CFBF] border-b-2 bg-[#FFFDF9] px-1.5 py-px font-sans text-[10.5px] text-[#4A433A]">
      {children}
    </kbd>
  );
}

function ReviewSkeleton() {
  return (
    <div aria-busy aria-label="正在审查">
      <div className="skeleton h-7 w-64" />
      <div className="skeleton mt-2 h-4 w-48" />
      <div className="mt-5 flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-8 w-20" />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-px overflow-hidden rounded-xl border border-[#E5DDD0] bg-[#FFFDF9]">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 px-5 py-4">
              <div className="skeleton h-4 w-1/2" />
              <div className="skeleton h-3 w-11/12" />
              <div className="skeleton h-3 w-3/4" />
            </div>
          ))}
        </div>
        <div className="skeleton h-[320px] rounded-xl" />
      </div>
    </div>
  );
}
