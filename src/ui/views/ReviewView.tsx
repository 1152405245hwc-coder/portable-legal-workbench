import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, PencilLine, Sprout, Upload } from "lucide-react";
import { buildHighlightedSegments, guidanceForCard } from "../../lib/guidance";
import { DEMO_DISCLAIMER, STATUS_LABEL, type ReviewResult, type WorkCard, type WorkStatus } from "../../lib/types";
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
  onResetMaterial,
  onEditRules,
  onUseAsTemplate,
  onInspect,
  onOpenUrl,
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
  onResetMaterial: () => void;
  onEditRules: () => void;
  onUseAsTemplate: () => void;
  onInspect: (card: WorkCard) => void;
  onOpenUrl: (url: string) => void;
  stampFor: string | null;
  onStampShown: () => void;
}) {
  const docRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [mobileTab, setMobileTab] = useState<"findings" | "doc">("findings");
  const [showStamp, setShowStamp] = useState(false);

  const cards = review?.cards ?? [];
  const openCards = cards.filter((c) => c.status !== "pass");
  const passed = cards.filter((c) => c.status === "pass");
  const visible = filter === "open" ? openCards : cards.filter((c) => c.status === filter);

  const displayBody = useMemo(
    () => toDisplayBody(review?.sample?.body ?? "", review?.sample?.title ?? ""),
    [review?.sample?.body, review?.sample?.title],
  );
  const segments = useMemo(
    () => buildHighlightedSegments(displayBody, review?.findings ?? []),
    [displayBody, review?.findings],
  );
  const markedIds = useMemo(
    () => new Set(segments.flatMap((s) => (s.findingId ? [s.findingId] : []))),
    [segments],
  );

  useEffect(() => setMobileTab("findings"), [review?.pack.id]);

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
  let markIndex = 0;

  return (
    <>
      {/* Context bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-[22px] font-semibold tracking-[-0.01em] text-[#1C1915]">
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
              ) : null}
            </AnimatePresence>
          </div>
          {review.sample ? (
            <p className="mt-1 text-[13px] text-[#766D62]">
              待审材料：{review.sample.title}
              {hasMaterialOverride ? "（临时替换）" : ""}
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

      {review.mode === "full" ? (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {(
            [
              { key: "block", label: "阻断", count: review.counts.block, color: "#B8322C" },
              { key: "caution", label: "注意", count: review.counts.caution, color: "#C98A2B" },
              { key: "unverified", label: "需人工复核", count: review.counts.unverified, color: "#9A9083" },
              { key: "pass", label: "通过", count: review.counts.pass, color: "#3F8F66" },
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
                  active ? "border-[#8D2F2A]/60" : "border-[#E5DDD0] bg-[#FFFDF9] hover:border-[#CFC4B2]",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="filter-pill"
                    transition={{ type: "spring", stiffness: 520, damping: 40 }}
                    className="absolute inset-0 rounded-lg bg-[#F9ECEA]"
                  />
                ) : null}
                <span className="relative h-1.5 w-1.5 rounded-full" style={{ backgroundColor: stat.color }} />
                <span className="relative text-[#4A433A]">{stat.label}</span>
                <AnimatedCount value={stat.count} className="relative font-semibold text-[#1C1915]" />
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
      ) : null}

      {/* Mobile tab switch */}
      {review.sample ? (
        <div className="mt-4 inline-flex rounded-lg border border-[#E5DDD0] bg-[#F4EFE6] p-0.5 lg:hidden">
          {(
            [
              { key: "findings", label: `问题 ${openCards.length}` },
              { key: "doc", label: "原文" },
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
        {/* Findings */}
        <div
          ref={listRef}
          className={cn(review.sample && "lg:col-span-6", mobileTab === "doc" && "hidden lg:block")}
        >
          <div className={cn(ui.card, "overflow-hidden shadow-[0_1px_0_rgba(28,25,21,0.03)]")}>
            {visible.length === 0 ? (
              filter === "open" ? (
                <div className="flex flex-col items-center px-5 py-10 text-center">
                  <SealStamp text="通过" size={52} />
                  <p className="mt-4 font-serif text-[15px] text-[#1C1915]">这份材料没有待处理的问题</p>
                  <p className="mt-1 text-xs text-[#766D62]">仍建议人工通读一遍再放行。</p>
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
                    marked={markedIds.has(card.id)}
                    selected={selectedId === card.id}
                    onSelect={() => selectFromList(card.id)}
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
                    marked={false}
                    selected={selectedId === card.id}
                    onSelect={() => setSelectedId(selectedId === card.id ? null : card.id)}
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
            <span>查看详情</span>
            <Kbd>Esc</Kbd>
            <span>收起</span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#766D62]">{DEMO_DISCLAIMER}</p>
        </div>

        {/* Document reader */}
        {review.sample ? (
          <aside
            className={cn(
              "overflow-hidden rounded-xl border border-[#E5DDD0] shadow-[0_18px_40px_-28px_rgba(28,25,21,0.35)] lg:sticky lg:top-4 lg:col-span-6",
              mobileTab === "findings" && "hidden lg:block",
            )}
          >
            <div className="flex items-end justify-between gap-3 border-b border-[#E8E0D3] bg-[#F4EFE6]/80 py-3 pl-12 pr-5">
              <div className="min-w-0">
                <div className="truncate font-serif text-[14.5px] font-semibold text-[#1C1915]">
                  {review.sample.title}
                </div>
                <div className="mt-0.5 text-xs text-[#766D62]">点标色处，左侧定位到对应问题</div>
              </div>
              <div className="hidden shrink-0 items-center gap-2.5 text-[11px] text-[#766D62] sm:flex">
                <Legend tone="block" label="阻断" />
                <Legend tone="caution" label="注意" />
                <Legend tone="unverified" label="复核" />
              </div>
            </div>

            <div
              ref={docRef}
              className="manuscript max-h-[calc(100vh-300px)] min-h-[240px] overflow-y-auto whitespace-pre-wrap py-6 pl-12 pr-6 font-serif text-[15px] leading-[2] text-[#2A2520]"
            >
              {segments.map((seg, idx) => {
                if (!seg.findingId) return <span key={idx}>{seg.text}</span>;
                const tone = seg.status === "block" || seg.status === "caution" ? seg.status : "unverified";
                const i = markIndex++;
                return (
                  <mark
                    key={`${review.generatedAt}-${seg.findingId}-${idx}`}
                    data-finding-id={seg.findingId}
                    data-tone={tone}
                    data-selected={selectedId === seg.findingId ? "true" : undefined}
                    title={seg.title}
                    onClick={() => selectFromDoc(seg.findingId!, seg.status)}
                    className="ink-mark"
                    style={{ "--i": i } as CSSProperties}
                  >
                    {seg.text}
                  </mark>
                );
              })}
            </div>

            {review.zhida ? (
              <div className="border-t border-[#E8E0D3] bg-[#FAF7F2] py-3.5 pl-12 pr-5 text-xs text-[#4A433A]">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <strong className="text-[#1C1915]">知乎直答参考</strong>
                  <Badge tone={review.zhida.fixture ? "neutral" : "seal"}>
                    {review.zhida.fixture ? "演示数据" : "实时"}
                  </Badge>
                </div>
                <p className="m-0 leading-relaxed">{review.zhida.excerpt}</p>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </>
  );
}

function FindingRow({
  index,
  card,
  marked,
  selected,
  onSelect,
  onInspect,
  onOpenUrl,
}: {
  index: number;
  card: WorkCard;
  marked: boolean;
  selected: boolean;
  onSelect: () => void;
  onInspect: () => void;
  onOpenUrl: (url: string) => void;
}) {
  const guide = guidanceForCard(card);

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
        selected ? "bg-[#FDF8F5]" : "hover:bg-[#FAF6F0]",
      )}
    >
      <span
        aria-hidden
        className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full transition-all duration-300"
        style={{ backgroundColor: STATUS_STRIP[card.status], opacity: selected ? 1 : 0.35, top: selected ? 0 : undefined, bottom: selected ? 0 : undefined }}
      />
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="w-4 shrink-0 text-right text-[11px] tabular text-[#9A9083]">{index}</span>
          <span className="font-serif text-[15px] font-semibold text-[#1C1915]">{card.title}</span>
        </span>
        <Badge tone={badgeToneFor(card.status)}>{STATUS_LABEL[card.status]}</Badge>
      </div>

      <p className="mt-1.5 pl-[26px] text-[13px] leading-relaxed text-[#4A433A]">{guide.plainWhy}</p>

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
              {card.origin ? (
                <blockquote className="border-l-2 border-[#CFC4B2] pl-3 text-xs leading-relaxed text-[#4A433A]">
                  <span className="font-medium text-[#1C1915]">《{card.origin.doc}》</span>
                  <br />「{card.origin.excerpt.replace(/[。；;]+$/, "")}」
                </blockquote>
              ) : null}
              {card.status !== "pass" && card.status !== "preview" && !marked ? (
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
      className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F0D5A8] bg-[#FEF7EA] px-4 py-2.5 text-[13px] text-[#854D0E]"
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
