import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  PencilLine,
  PlugZap,
  RotateCcw,
  Sprout,
  Upload,
  Wand2,
  X,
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
  block: "#B43B2E",
  caution: "#B87D28",
  unverified: "#9A948C",
  pass: "#2D6A4F",
  preview: "#9A948C",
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

/** 找出每个 findingId 首次出现的行号，用于把「句旁微审校卡」精确锚定在该行下方 */
function findFirstLineByFinding(
  lines: string[],
  findings: ReviewFinding[],
  revisions: Record<string, InlineRevision>,
): Map<string, number> {
  const map = new Map<string, number>();
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    // 先查已替换修订
    for (const rev of Object.values(revisions)) {
      if (rev.mode !== "replace" || map.has(rev.findingId)) continue;
      if (
        (rev.original && line.includes(rev.original)) ||
        (rev.extraReplacements ?? []).some((e) => e.original && line.includes(e.original))
      ) {
        map.set(rev.findingId, idx);
      }
    }
    // 再查未修订高亮
    const segs = buildHighlightedSegments(line, findings);
    for (const seg of segs) {
      if (seg.findingId && !map.has(seg.findingId)) {
        map.set(seg.findingId, idx);
      }
    }
  });
  return map;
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
  stampFor?: string | null;
  onStampShown?: () => void;
}) {
  const docRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [mobileTab, setMobileTab] = useState<"findings" | "doc">("doc");
  const [revisions, setRevisions] = useState<Record<string, InlineRevision>>({});
  const [docMode, setDocMode] = useState<"redline" | "clean">("redline");

  useEffect(() => {
    setRevisions({});
    setDocMode("redline");
  }, [review?.pack.id, review?.generatedAt]);

  const cards = review?.cards ?? [];
  const openCards = cards.filter((c) => c.status !== "pass");
  const passed = cards.filter((c) => c.status === "pass");
  const visible = filter === "open" ? openCards : cards.filter((c) => c.status === filter);
  const selectedCard = cards.find((c) => c.id === selectedId) ?? null;

  const revisionList = useMemo(() => Object.values(revisions), [revisions]);
  const appendRevisions = useMemo(
    () => revisionList.filter((r) => r.mode === "append"),
    [revisionList],
  );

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

  const lineByFinding = useMemo(
    () => findFirstLineByFinding(displayLines, review?.findings ?? [], revisions),
    [displayLines, review?.findings, revisions],
  );

  const selectedLineIdx = selectedId ? lineByFinding.get(selectedId) ?? null : null;

  const zhihuTopics = useMemo(() => {
    if (!review) return [];
    const seen = new Set<string>();
    const list: Array<{ query: string; url: string }> = [];
    for (const card of openCards) {
      for (const anchor of card.source_anchor) {
        if (anchor.sourceClass !== "zhihu_community") continue;
        const key = anchor.query || anchor.title;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ query: anchor.query || anchor.title, url: anchor.url });
        if (list.length >= 4) return list;
      }
    }
    return list;
  }, [review, openCards]);

  function scrollDocTo(id: string) {
    window.setTimeout(() => {
      docRef.current
        ?.querySelector(`[data-finding-id="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 35);
  }

  function scrollListTo(id: string) {
    window.setTimeout(() => {
      listRef.current
        ?.querySelector(`[data-row-id="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 40);
  }

  function selectFromList(id: string) {
    const next = selectedId === id ? null : id;
    setSelectedId(next);
    if (next) scrollDocTo(next);
  }

  function selectFromDoc(id: string, status: WorkStatus | undefined) {
    setSelectedId(id);
    if (status === "pass" || (filter !== "open" && filter !== status)) setFilter("open");
    scrollListTo(id);
  }

  function applyOneRevision(rev: InlineRevision) {
    setRevisions((prev) => ({ ...prev, [rev.findingId]: rev }));
    scrollDocTo(rev.findingId);
    toast.success(
      rev.mode === "replace"
        ? `已在稿纸标注红线试改：「${rev.original}」`
        : "已在文末补入必备合规提示",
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
    toast.success("已写回待审材料并用规则引擎重新核验");
  }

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
      {/* Clean Compact Context Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-[22px] font-bold tracking-[-0.02em] text-[#14110E]">
              {review.pack.title}
            </h1>
            <span className="text-xs text-[#766D62]">{isMine ? "自建工作流" : "示例模板"}</span>
            <AnimatePresence>
              {blocksClearedByRevision ? (
                <motion.span key="cleared-emblem" className="inline-flex">
                  <SealStamp text="审校放行" size={42} />
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
          {review.sample ? (
            <p className="mt-0.5 text-[12.5px] text-[#766D62]">
              {review.sample.title}
              {hasMaterialOverride ? "（临时替换）" : ""}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {review.mode === "full" ? (
            <Button size="sm" variant="secondary" onClick={onReplaceMaterial}>
              <Upload size={13} strokeWidth={1.6} />
              换待审材料
            </Button>
          ) : null}
          {hasMaterialOverride ? (
            <Button size="sm" variant="ghost" onClick={onResetMaterial}>
              恢复示例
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
              复刻为我的工作流
            </Button>
          )}
        </div>
      </div>

      {review.previewBanner ? (
        <Notice>
          <span>{review.previewBanner}</span>
          <Button size="sm" variant="secondary" onClick={onUseAsTemplate}>
            用这份清单搭成可运行工作流
          </Button>
        </Notice>
      ) : null}

      {isSmoke ? (
        <Notice>当前为系统冒烟样本，请点「换待审材料」投入真实稿件。</Notice>
      ) : null}

      {/* Architectural Filter Bar + Compact Redline Meter */}
      {review.mode === "full" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DFD3] pb-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "block", label: "阻断", count: liveCounts.block, color: "#B43B2E" },
                { key: "caution", label: "注意", count: liveCounts.caution, color: "#B87D28" },
                { key: "unverified", label: "需人工复核", count: liveCounts.unverified, color: "#9A948C" },
                { key: "pass", label: "通过", count: liveCounts.pass, color: "#2D6A4F" },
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
                    "relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors cursor-pointer",
                    active
                      ? "border-[#161412]/55"
                      : "border-[#E6E1D8] bg-[#FFFFFF] hover:border-[#C5BEB4]",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="filter-pill"
                      transition={{ type: "spring", stiffness: 460, damping: 38 }}
                      className="absolute inset-0 rounded-lg bg-[#F3F0EA]"
                    />
                  ) : null}
                  <span className="relative h-1.5 w-1.5 rounded-full" style={{ backgroundColor: stat.color }} />
                  <span className="relative text-[#57534E]">{stat.label}</span>
                  <AnimatedCount value={stat.count} className="relative font-semibold text-[#161412]" />
                </button>
              );
            })}
            {filter !== "open" ? (
              <button
                type="button"
                onClick={() => setFilter("open")}
                className="ml-1 text-xs text-[#161412] underline underline-offset-2 cursor-pointer"
              >
                全部待处理
              </button>
            ) : null}
          </div>

          {actionableTotal > 0 ? (
            <div className="flex items-center gap-2 text-xs text-[#78716C]">
              <span>试改进度</span>
              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#ECE7DF]">
                <motion.span
                  className="block h-full rounded-full bg-[#161412]"
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                />
              </span>
              <span className="font-mono text-[11.5px] font-semibold tabular text-[#161412]">
                {revisedCount}/{actionableTotal}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Mobile tab switch */}
      {review.sample ? (
        <div className="mt-3.5 inline-flex rounded-lg border border-[#E4DCD0] bg-[#F4EFE6] p-0.5 lg:hidden">
          {(
            [
              { key: "doc", label: "审校稿纸" },
              { key: "findings", label: `目录 ${openCards.length}` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMobileTab(tab.key)}
              className={cn(
                "relative rounded-md px-3.5 py-1 text-[13px] cursor-pointer",
                mobileTab === tab.key ? "font-semibold text-[#161412]" : "text-[#57534E]",
              )}
            >
              {mobileTab === tab.key ? (
                <motion.span
                  layoutId="mobile-tab"
                  transition={{ type: "spring", stiffness: 460, damping: 38 }}
                  className="absolute inset-0 rounded-md bg-[#FFFDF9]"
                />
              ) : null}
              <span className="relative">{tab.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      {/* Manuscript-First Asymmetric Layout: Left 5 cols Directory / Right 7 cols (58%) Manuscript */}
      <div
        className={cn(
          "mt-4 grid items-start gap-6 transition-opacity duration-200",
          review.sample ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1",
          loading && "opacity-55",
        )}
      >
        {/* Left 5 cols: Crisp Compact Directory */}
        <div
          ref={listRef}
          className={cn(review.sample && "lg:col-span-5", mobileTab === "doc" && "hidden lg:block")}
        >
          <div className={cn(ui.card, "overflow-hidden")}>
            {visible.length === 0 ? (
              filter === "open" ? (
                <div className="flex flex-col items-center px-5 py-10 text-center">
                  <SealStamp text="审校通过" size={50} />
                  <p className="mt-4 font-serif text-[15px] font-semibold text-[#161310]">
                    当前材料无待处理风险项
                  </p>
                  <p className="mt-1 text-xs text-[#766D62]">仍建议法务通读全文后再放行。</p>
                </div>
              ) : (
                <p className="px-5 py-8 text-[13px] text-[#766D62]">这一档暂无条目。</p>
              )
            ) : (
              <motion.ul
                key={`${review.generatedAt}-${filter}`}
                initial="hidden"
                animate="show"
                variants={{ show: { transition: { staggerChildren: 0.04 } } }}
                className="divide-y divide-[#EFE9DF]"
              >
                {visible.map((card, i) => (
                  <DirectoryRow
                    key={card.id}
                    index={i + 1}
                    card={card}
                    revision={revisions[card.id] ?? null}
                    inManuscript={lineByFinding.has(card.id)}
                    selected={selectedId === card.id}
                    onSelect={() => selectFromList(card.id)}
                    onApplyRevision={applyOneRevision}
                    onUndoRevision={() => undoOneRevision(card.id)}
                    onInspect={() => onInspect(card)}
                  />
                ))}
              </motion.ul>
            )}
          </div>

          {filter === "open" && passed.length > 0 ? (
            <details className={cn(ui.card, "group mt-3.5")}>
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-[12.5px] font-medium text-[#4A433A]">
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1E6B47]" />
                  已通过 {passed.length} 项
                </span>
                <span className="text-xs text-[#766D62] transition-transform group-open:rotate-90">›</span>
              </summary>
              <ul className="divide-y divide-[#EFE9DF] border-t border-[#EAE2D6]">
                {passed.map((card, i) => (
                  <DirectoryRow
                    key={card.id}
                    index={i + 1}
                    card={card}
                    revision={null}
                    inManuscript={false}
                    selected={selectedId === card.id}
                    onSelect={() => setSelectedId(selectedId === card.id ? null : card.id)}
                    onApplyRevision={applyOneRevision}
                    onUndoRevision={() => undoOneRevision(card.id)}
                    onInspect={() => onInspect(card)}
                  />
                ))}
              </ul>
            </details>
          ) : null}

          <div className="mt-3.5 hidden items-center gap-2.5 text-[11px] text-[#766D62] lg:flex">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            <span>切换</span>
            <Kbd>Enter</Kbd>
            <span>依据抽屉</span>
            <Kbd>Esc</Kbd>
            <span>收起</span>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#766D62]">{DEMO_DISCLAIMER}</p>
        </div>

        {/* Right 7 cols (~58%): Manuscript Protagonist + Floating Inline Micro-Review Card */}
        {review.sample ? (
          <aside
            className={cn(
              "overflow-hidden rounded-xl border border-[#DFD6C7] bg-[#FFFDF9] shadow-[0_1px_3px_rgba(25,22,19,0.04),0_20px_44px_-32px_rgba(25,22,19,0.26)] lg:sticky lg:top-4 lg:col-span-7",
              mobileTab === "findings" && "hidden lg:block",
            )}
          >
            {/* Manuscript Folio Header */}
            <div className="border-b border-[#E6DFD3] bg-[#F6F2EA]/90 px-5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="font-mono text-[10.5px] font-semibold tracking-wider text-[#78716C]">
                    FOLIO
                  </span>
                  <span className="h-3.5 w-px bg-[#D8CEC0]" aria-hidden />
                  <div className="truncate font-serif text-[14.5px] font-semibold text-[#161310]">
                    {review.sample.title}
                  </div>
                </div>
                <div className="hidden shrink-0 items-center gap-2.5 text-[11px] text-[#766D62] sm:flex">
                  <Legend tone="block" label="阻断" />
                  <Legend tone="caution" label="注意" />
                  <Legend tone="unverified" label="复核" />
                </div>
              </div>

              {/* Active Redline Bar */}
              <AnimatePresence>
                {revisedCount > 0 ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DDD5C8] bg-[#FFFFFF] px-3 py-2 text-xs text-[#2D2926]">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1 font-medium text-[#2D6A4F]">
                          <CheckCircle2 size={13} />
                          已红线试改 {revisedCount} 处
                        </span>
                        <div className="inline-flex rounded bg-[#F2EDE4] p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setDocMode("redline")}
                            className={cn(
                              "rounded px-2 py-0.5 transition-colors cursor-pointer",
                              docMode === "redline" ? "bg-[#FFFFFF] font-semibold text-[#2D2926] shadow-[0_1px_2px_rgba(45,41,38,0.06)]" : "text-[#6B645C]",
                            )}
                          >
                            红线留痕
                          </button>
                          <button
                            type="button"
                            onClick={() => setDocMode("clean")}
                            className={cn(
                              "rounded px-2 py-0.5 transition-colors cursor-pointer",
                              docMode === "clean" ? "bg-[#FFFFFF] font-semibold text-[#2D2926] shadow-[0_1px_2px_rgba(45,41,38,0.06)]" : "text-[#6B645C]",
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
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#6B645C] hover:bg-[#F2EDE4] hover:text-[#2D2926] cursor-pointer"
                        >
                          <RotateCcw size={11} />
                          撤销
                        </button>
                        <button
                          type="button"
                          onClick={commitRevisionsToEngine}
                          className="inline-flex items-center gap-1 rounded bg-[#332E29] px-2.5 py-1 text-[11.5px] font-medium text-[#FAF8F4] transition-colors hover:bg-[#24201C] cursor-pointer"
                        >
                          <Check size={12} strokeWidth={2.2} />
                          写入并重跑核验
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Line-Numbered Contract Manuscript + Anchored Inline Micro-Review Popover */}
            <div
              ref={docRef}
              className="manuscript max-h-[calc(100vh-310px)] min-h-[300px] overflow-y-auto py-5 pr-6 font-serif text-[15px] leading-[2.1] text-[#221E1A]"
            >
              {displayLines.map((line, lineIdx) => {
                const showInlinePopover =
                  selectedCard !== null && selectedLineIdx === lineIdx;
                return (
                  <div key={lineIdx}>
                    <div className="group/line flex items-baseline transition-colors hover:bg-[#FAF6EE]/65">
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

                    {/* Floating Contextual Micro-Review Card anchored cleanly below the active clause */}
                    <AnimatePresence initial={false}>
                      {showInlinePopover && selectedCard ? (
                        <InlineMicroReviewCard
                          key={selectedCard.id}
                          card={selectedCard}
                          revision={revisions[selectedCard.id] ?? null}
                          onClose={() => setSelectedId(null)}
                          onApplyRevision={applyOneRevision}
                          onUndoRevision={() => undoOneRevision(selectedCard.id)}
                          onInspect={() => onInspect(selectedCard)}
                          onOpenUrl={onOpenUrl}
                        />
                      ) : null}
                    </AnimatePresence>
                  </div>
                );
              })}

              {appendRevisions.length > 0 ? (
                <div className="mt-4 ml-[60px] space-y-1.5 rounded-lg border border-dashed border-[#CBE0D5] bg-[#FAF8F5] px-3.5 py-2.5 font-sans">
                  <div className="text-[11px] font-semibold text-[#2D6A4F]">
                    + 拟补全的必备合规提示
                  </div>
                  {appendRevisions.map((rev) => (
                    <p key={rev.findingId} className="m-0 font-serif text-[13.5px] leading-relaxed text-[#161412]">
                      <ins className="redline-ins">{rev.replacement}</ins>
                    </p>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Quiet Editorial Zhihu Knowledge Footer */}
            <div className="border-t border-[#E6E1D8] bg-[#FAF8F5] px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#161412]" />
                  <span className="font-serif text-[13px] font-semibold text-[#161412]">知乎实务依据</span>
                  <span className="text-[11px] text-[#78716C]">
                    {review.connector.mode === "live" ? "开放平台实时检索" : "站内检索直达"}
                  </span>
                </div>
                {review.connector.mode !== "live" ? (
                  <button
                    type="button"
                    onClick={onOpenConnector}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#57534E] underline decoration-[#C5BEB4] underline-offset-2 hover:text-[#161412] cursor-pointer"
                  >
                    <PlugZap size={11} />
                    配置密钥启实时直答
                  </button>
                ) : null}
              </div>

              {zhihuTopics.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {zhihuTopics.map((topic) => (
                    <button
                      key={topic.query}
                      type="button"
                      onClick={() => onOpenUrl(topic.url)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E2DDD4] bg-[#FFFFFF] px-2.5 py-1 text-[11.5px] font-medium text-[#161412] transition-colors hover:border-[#161412]/45 hover:bg-[#F3F0EA] cursor-pointer"
                    >
                      <span>{topic.query}</span>
                      <ArrowUpRight size={11} strokeWidth={1.7} className="text-[#78716C]" />
                    </button>
                  ))}
                </div>
              ) : null}

              {review.zhida && !review.zhida.fixture ? (
                <p className="mt-2 mb-0 leading-relaxed text-[#4A433A]">{review.zhida.excerpt}</p>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>
    </>
  );
}

/** 句旁微型悬浮审校卡：锚定在被点击的条款正下方，实现一键改写 / 看制度原句 / 搜知乎 */
function InlineMicroReviewCard({
  card,
  revision,
  onClose,
  onApplyRevision,
  onUndoRevision,
  onInspect,
  onOpenUrl,
}: {
  card: WorkCard;
  revision: InlineRevision | null;
  onClose: () => void;
  onApplyRevision: (rev: InlineRevision) => void;
  onUndoRevision: () => void;
  onInspect: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const guide = guidanceForCard(card);
  const suggestion = useMemo(() => suggestInlineRewrite(card), [card]);
  const zhihuAnchor = card.source_anchor.find((a) => a.sourceClass === "zhihu_community") ?? null;
  const [customOpen, setCustomOpen] = useState(false);
  const [draftReplacement, setDraftReplacement] = useState(
    revision?.replacement ?? suggestion?.replacement ?? "",
  );

  useEffect(() => {
    setDraftReplacement(revision?.replacement ?? suggestion?.replacement ?? "");
    setCustomOpen(false);
  }, [card.id, revision?.replacement, suggestion?.replacement]);

  function applyCustom() {
    if (!suggestion || !draftReplacement.trim()) return;
    onApplyRevision({ ...suggestion, replacement: draftReplacement.trim() });
    setCustomOpen(false);
  }

  return (
    <motion.div
      initial={{ opacity: 0, height: 0, y: -4 }}
      animate={{ opacity: 1, height: "auto", y: 0 }}
      exit={{ opacity: 0, height: 0, y: -4 }}
      transition={{ duration: 0.32, ease: EASE_OUT_EXPO }}
      className="overflow-hidden font-sans"
    >
      <div className="my-2.5 ml-[56px] mr-1 rounded-xl border border-[#DDD7CD] bg-[#FFFFFF] p-3.5 shadow-[0_10px_28px_-18px_rgba(22,20,18,0.22)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {revision ? (
              <Badge tone="success">已红线试改</Badge>
            ) : (
              <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
            )}
            <span className="font-serif text-[14px] font-semibold text-[#161412]">{card.title}</span>
          </div>
          <button
            type="button"
            aria-label="收起句旁审校卡"
            onClick={onClose}
            className="rounded p-0.5 text-[#78716C] hover:bg-[#F3F0EA] hover:text-[#161412] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#57534E]">
          {revision ? `已模拟改为：「${revision.replacement}」` : guide.plainWhy}
        </p>

        {card.origin ? (
          <div className="mt-2 border-l-2 border-[#D6D0C6] pl-2.5 text-[11.5px] leading-relaxed text-[#57534E]">
            <span className="font-medium text-[#161412]">《{card.origin.doc}》</span>：
            「{card.origin.excerpt.replace(/[。；;]+$/, "")}」
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE6] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {suggestion ? (
              revision ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCustomOpen((v) => !v)}
                    className="rounded-md border border-[#DDD7CD] bg-[#FFFFFF] px-2.5 py-1 text-[11.5px] font-medium text-[#57534E] hover:border-[#161412]/45 cursor-pointer"
                  >
                    调整措辞
                  </button>
                  <button
                    type="button"
                    onClick={onUndoRevision}
                    className="rounded-md px-2 py-1 text-[11.5px] font-medium text-[#B43B2E] hover:bg-[#FAF0EE] cursor-pointer"
                  >
                    撤销试改
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onApplyRevision(suggestion)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#161412] px-2.5 py-1 text-[11.5px] font-medium text-[#FAF8F5] transition-colors hover:bg-[#2C2824] cursor-pointer"
                  >
                    <Wand2 size={11} />
                    一键红线试改
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomOpen((v) => !v)}
                    className="rounded-md border border-[#DDD7CD] bg-[#FFFFFF] px-2 py-1 text-[11.5px] text-[#57534E] hover:border-[#161412]/45 cursor-pointer"
                  >
                    自拟措辞
                  </button>
                </>
              )
            ) : null}
          </div>

          <div className="flex items-center gap-3 text-[11.5px]">
            {zhihuAnchor ? (
              <button
                type="button"
                onClick={() => onOpenUrl(zhihuAnchor.url)}
                className="inline-flex items-center gap-0.5 font-medium text-[#161412] underline decoration-[#C5BEB4] underline-offset-2 hover:decoration-[#161412] cursor-pointer"
              >
                知乎实务
                <ArrowUpRight size={11} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onInspect}
              className="font-medium text-[#57534E] underline decoration-[#D6D0C6] underline-offset-2 hover:text-[#161412] cursor-pointer"
            >
              全部 {card.source_anchor.length} 条依据
            </button>
          </div>
        </div>

        {customOpen ? (
          <div className="mt-2.5 flex gap-1.5">
            <input
              value={draftReplacement}
              onChange={(e) => setDraftReplacement(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyCustom();
                }
              }}
              className="h-8 min-w-0 flex-1 rounded-md border border-[#DDD7CD] bg-[#FAF8F5] px-2.5 text-xs text-[#161412] focus:border-[#161412] focus:bg-[#FFFFFF] focus:outline-none"
              placeholder="输入拟改写的合规表述…"
            />
            <Button size="sm" variant="primary" onClick={applyCustom}>
              应用
            </Button>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}

/** 左侧清爽目录行：稿纸中已有定位的项保持极简，缺失声明等非文内项就地提供一键补全 */
function DirectoryRow({
  index,
  card,
  revision,
  inManuscript,
  selected,
  onSelect,
  onApplyRevision,
  onUndoRevision,
  onInspect,
}: {
  index: number;
  card: WorkCard;
  revision: InlineRevision | null;
  inManuscript: boolean;
  selected: boolean;
  onSelect: () => void;
  onApplyRevision: (rev: InlineRevision) => void;
  onUndoRevision: () => void;
  onInspect: () => void;
}) {
  const guide = guidanceForCard(card);
  const suggestion = useMemo(() => suggestInlineRewrite(card), [card]);
  const effectiveStatus: WorkStatus = revision ? "pass" : card.status;

  return (
    <motion.li
      variants={{
        hidden: { opacity: 0, y: 6 },
        show: { opacity: 1, y: 0, transition: { duration: 0.34, ease: EASE_OUT_EXPO } },
      }}
      data-row-id={card.id}
      onClick={onSelect}
      className={cn(
        "relative cursor-pointer scroll-mt-4 py-3.5 pl-5 pr-4 transition-colors duration-200",
        revision
          ? "bg-[#FAF8F5]"
          : selected
            ? "bg-[#F5F2EC]"
            : "hover:bg-[#FAF8F5]",
      )}
    >
      <span
        aria-hidden
        className="absolute bottom-2.5 left-0 top-2.5 w-[2.5px] rounded-r-full transition-all duration-300"
        style={{
          backgroundColor: selected && !revision ? "#161412" : STATUS_STRIP[effectiveStatus],
          opacity: selected || revision ? 1 : 0.45,
          top: selected ? 0 : undefined,
          bottom: selected ? 0 : undefined,
        }}
      />
      <div className="flex items-start justify-between gap-2.5">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="w-4 shrink-0 text-right font-mono text-[10.5px] tabular text-[#9A9083]">
            {String(index).padStart(2, "0")}
          </span>
          <span
            className={cn(
              "font-serif text-[14.5px] font-semibold leading-snug",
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

      <p className="mt-1 line-clamp-2 pl-[24px] text-[12.5px] leading-relaxed text-[#5C544B]">
        {revision ? `已改写：「${revision.replacement}」` : guide.plainWhy}
      </p>

      {/* 非文内定位项（例如缺失声明、全局人工复核）或选中时给出简洁操作条 */}
      <AnimatePresence initial={false}>
        {selected ? (
          <motion.div
            key="dir-actions"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
            className="overflow-hidden pl-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#E4DCD0] pt-2">
              {inManuscript ? (
                <span className="text-[11.5px] text-[#57534E]">已在右侧稿纸展开句旁审校卡 →</span>
              ) : suggestion ? (
                revision ? (
                  <button
                    type="button"
                    onClick={onUndoRevision}
                    className="text-[11.5px] font-medium text-[#B43B2E] underline underline-offset-2 cursor-pointer"
                  >
                    撤销补全声明
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onApplyRevision(suggestion)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#161412] px-2.5 py-1 text-[11.5px] font-medium text-[#FAF8F5] hover:bg-[#2C2824] cursor-pointer"
                  >
                    <Wand2 size={11} />
                    文末补全必备声明
                  </button>
                )
              ) : (
                <span className="text-[11.5px] text-[#78716C]">需人工复核节点</span>
              )}
              <button
                type="button"
                onClick={onInspect}
                className="text-[11.5px] font-medium text-[#161412] underline decoration-[#C5BEB4] underline-offset-2 hover:decoration-[#161412] cursor-pointer"
              >
                详情与依据
              </button>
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
    <kbd className="rounded border border-[#D9CFBF] border-b-2 bg-[#FFFDF9] px-1.5 py-px font-sans text-[10px] text-[#4A433A]">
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
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-px overflow-hidden rounded-xl border border-[#E4DCD0] bg-[#FFFDF9] lg:col-span-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 px-5 py-4">
              <div className="skeleton h-4 w-1/2" />
              <div className="skeleton h-3 w-11/12" />
            </div>
          ))}
        </div>
        <div className="skeleton h-[340px] rounded-xl lg:col-span-7" />
      </div>
    </div>
  );
}
