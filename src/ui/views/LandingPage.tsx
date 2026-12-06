import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, Pause, Play, RotateCcw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { HeroBloomingFlower } from "../HeroBloomingFlower";
import { BrandMark, Button, EASE_OUT_EXPO, cn } from "../primitives";

interface StageScenario {
  key: "ecommerce" | "saas" | "finance";
  tab: string;
  docTitle: string;
  policyText: string;
  highlightInPolicy: string;
  ruleTitle: string;
  triggerWord: string;
  excludeWord: string;
  zhihuQuery: string;
  draftBefore: string;
  draftHit: string;
  draftAfter: string;
  rewriteText: string;
  ctaLabel: string;
}

const SCENARIOS: StageScenario[] = [
  {
    key: "ecommerce",
    tab: "直播电商宣传",
    docTitle: "《直播间违禁词与价格红线.docx》",
    policyText: "1. 严禁主播口播或贴片出现「全网最低价」「限时秒杀永不返场」。",
    highlightInPolicy: "全网最低价",
    ruleTitle: "价格与比较宣传红线排查",
    triggerWord: "全网最低价",
    excludeWord: "不承诺最低价",
    zhihuQuery: "全网最低价 广告合规 风险",
    draftBefore: "这款精华谈了三个月才拿到的价，",
    draftHit: "全网最低价",
    draftAfter: "，错过今天就没有了。",
    rewriteText: "本次专场限时活动价（以结算页为准）",
    ctaLabel: "用此制度搭建",
  },
  {
    key: "saas",
    tab: "SaaS 采购合同",
    docTitle: "《SaaS 标准采购与 NDA 政策.docx》",
    policyText: "3. 禁止供应商将我方业务数据「用于供应商通用大模型训练」。",
    highlightInPolicy: "用于供应商通用大模型训练",
    ruleTitle: "客户数据隔离红线排查",
    triggerWord: "用于供应商通用大模型训练",
    excludeWord: "不得用于大模型训练",
    zhihuQuery: "企业数据 禁止用于大模型训练 合同条款",
    draftBefore: "甲方同意供应商可将脱敏标注数据",
    draftHit: "用于供应商通用大模型训练",
    draftAfter: "，以提升服务质量。",
    rewriteText: "仅限于履行本协议服务，不得用于第三方模型训练",
    ctaLabel: "用此制度搭建",
  },
  {
    key: "finance",
    tab: "金融资管推介",
    docTitle: "《资管产品宣传推介审查模板》",
    policyText: "严禁推介函出现「保本收益」「稳赚不赔」「保底回报」等刚兑暗示。",
    highlightInPolicy: "保本收益",
    ruleTitle: "保本收益与刚性兑付暗示排查",
    triggerWord: "保本收益",
    excludeWord: "不承诺保本",
    zhihuQuery: "私募基金 保本承诺 宣传边界",
    draftBefore: "渠道沟通口径写明本方案享有",
    draftHit: "保本收益",
    draftAfter: "机制，确保取得确定性回报。",
    rewriteText: "非保本浮动收益口径（过往表现不预示未来）",
    ctaLabel: "进入金融样板",
  },
];

/**
 * 叙事四拍：
 * 0 = 扫描企业制度原文
 * 1 = 拆解为可校对规则卡
 * 2 = 稿纸划出朱砂红线
 * 3 = 红线试改完成并消解风险
 */
const BEAT_LABELS = ["读入制度", "拆解规则", "划出红线", "试改放行"] as const;

export function LandingPage({
  shell,
  hasWorkflows,
  onStartBuilding,
  onStartPreset,
  onSeeExample,
  onEnterWorkbench,
}: {
  shell: "desktop" | "web";
  hasWorkflows: boolean;
  onStartBuilding: () => void;
  onStartPreset: (preset: "ecommerce" | "saas") => void;
  onSeeExample: () => void;
  onEnterWorkbench: () => void;
}) {
  const [activeKey, setActiveKey] = useState<StageScenario["key"]>("ecommerce");
  const [beat, setBeat] = useState<0 | 1 | 2 | 3>(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [hovered, setHovered] = useState(false);

  const scenario = SCENARIOS.find((s) => s.key === activeKey) ?? SCENARIOS[0];
  const redlined = beat === 3;

  // 自动编排四拍叙事动效（鼠标悬停或手动暂停时停止，绝不抢操作）
  useEffect(() => {
    if (!autoPlay || hovered) return;
    const delay = beat === 3 ? 2800 : 1900;
    const timer = window.setTimeout(() => {
      setBeat((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [beat, autoPlay, hovered, activeKey]);

  function switchScenario(key: StageScenario["key"]) {
    setActiveKey(key);
    setBeat(0);
    setAutoPlay(true);
  }

  function toggleManualRedline() {
    setAutoPlay(false);
    setBeat((prev) => (prev === 3 ? 2 : 3));
  }

  function launchScenario() {
    if (scenario.key === "finance") onSeeExample();
    else onStartPreset(scenario.key);
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-[1120px] flex-col px-6 py-7 sm:px-10 sm:py-9">
      {/* 极简出版物顶栏 */}
      <motion.header
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
        className="flex items-center justify-between gap-4 border-b border-[#E6E1D8] pb-4"
      >
        <div className="flex items-center gap-2.5">
          <BrandMark tone="light" size={25} />
          <span className="font-serif text-[16.5px] font-semibold tracking-wide text-[#161412]">
            可平移法务台
          </span>
          {shell === "desktop" ? (
            <span className="hidden text-xs text-[#78716C] sm:inline">· 桌面版</span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onEnterWorkbench}
          className="group/nav inline-flex items-center gap-1.5 text-[13px] font-medium text-[#57534E] transition-colors hover:text-[#161412] cursor-pointer"
        >
          <span className="relative">
            {hasWorkflows ? "回到我的工作流" : "进入工作台"}
            <span className="absolute bottom-0 left-0 h-px w-full origin-left scale-x-0 bg-[#161412] transition-transform duration-300 group-hover/nav:scale-x-100" />
          </span>
          <ArrowRight
            size={14}
            strokeWidth={1.6}
            className="transition-transform duration-200 group-hover/nav:translate-x-0.5"
          />
        </button>
      </motion.header>

      {/* 主视觉：遮罩字效 + 视差书卷插画 */}
      <main className="flex flex-1 flex-col justify-center py-9 sm:py-12">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.05, ease: EASE_OUT_EXPO }}
              className="text-[12px] font-medium tracking-[0.16em] text-[#78716C]"
            >
              企业法务工作流底座 · 规则自定 · 知乎实务挂靠
            </motion.p>

            {/* 苹果/出版物级遮罩基线升起字效 */}
            <h1 className="mt-4 font-serif text-[36px] font-bold leading-[1.24] tracking-[-0.025em] text-[#161412] sm:text-[48px]">
              <span className="block overflow-hidden pb-1">
                <motion.span
                  className="block"
                  initial={{ y: "105%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 0.78, delay: 0.12, ease: EASE_OUT_EXPO }}
                >
                  让每家公司的法务，
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-2">
                <motion.span
                  className="block"
                  initial={{ y: "105%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 0.78, delay: 0.24, ease: EASE_OUT_EXPO }}
                >
                  搭出
                  <span className="relative inline-block">
                    自己的
                    <motion.svg
                      aria-hidden
                      viewBox="0 0 120 10"
                      preserveAspectRatio="none"
                      className="absolute -bottom-1.5 left-0 h-[9px] w-full"
                    >
                      <motion.path
                        d="M2 6 C 34 2, 68 9, 118 4"
                        fill="none"
                        stroke="#B43B2E"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 1, opacity: 0.9 }}
                        transition={{ duration: 0.85, delay: 0.72, ease: EASE_OUT_EXPO }}
                      />
                    </motion.svg>
                  </span>
                  审查工作流
                </motion.span>
              </span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.42, ease: EASE_OUT_EXPO }}
              className="mt-5 max-w-[490px] text-[15px] leading-[1.9] text-[#57534E]"
            >
              投入你们的 Word 或 Markdown 制度，拆出可逐条校对的规则卡；在合同稿纸上红线试改、溯源企业原句并挂靠知乎实务讨论，导出工作流文件即可在团队流转。
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.54, ease: EASE_OUT_EXPO }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <Button variant="primary" size="md" className="h-11 px-5 text-[14px]" onClick={onStartBuilding}>
                开始搭建我的工作流
                <ArrowRight
                  size={15}
                  strokeWidth={1.7}
                  className="transition-transform duration-200 group-hover/btn:translate-x-0.5"
                />
              </Button>
              <Button variant="secondary" size="md" className="h-11 px-5 text-[14px]" onClick={onSeeExample}>
                体验金融样板修订台
              </Button>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.75, delay: 0.18, ease: EASE_OUT_EXPO }}
            className="flex justify-center lg:col-span-5"
          >
            <HeroBloomingFlower />
          </motion.div>
        </div>

        {/* 叙事四拍自动演绎 + 可手动交互的三段微舞台 */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.62, ease: EASE_OUT_EXPO }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="mt-14 overflow-hidden rounded-xl border border-[#DFD9CE] bg-[#FFFFFF]"
        >
          {/* 深墨极简顶条 */}
          <div className="study-rail relative flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-1">
              {SCENARIOS.map((item) => {
                const active = item.key === scenario.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => switchScenario(item.key)}
                    className={cn(
                      "relative rounded-md px-3 py-1.5 text-xs transition-colors cursor-pointer",
                      active ? "font-semibold text-[#FAF8F5]" : "text-[#9A948C] hover:text-[#FAF8F5]",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="landing-stage-tab"
                        transition={{ type: "spring", stiffness: 460, damping: 38 }}
                        className="absolute inset-0 rounded-md border border-white/[0.14] bg-white/[0.08]"
                      />
                    ) : null}
                    <span className="relative">{item.tab}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              {/* 叙事四拍进度指示 */}
              <div className="hidden items-center gap-1.5 sm:flex" aria-label="演示节奏">
                {BEAT_LABELS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setBeat(idx as 0 | 1 | 2 | 3);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition-colors cursor-pointer",
                      beat === idx ? "font-medium text-[#FAF8F5]" : "text-[#8E877E] hover:text-[#D6D0C6]",
                    )}
                  >
                    <span
                      className={cn(
                        "h-1 w-1 rounded-full transition-colors",
                        beat === idx
                          ? idx === 2
                            ? "bg-[#B43B2E]"
                            : "bg-[#FAF8F5]"
                          : "bg-white/25",
                      )}
                    />
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={autoPlay ? "暂停自动演示" : "播放自动演示"}
                  onClick={() => setAutoPlay((v) => !v)}
                  className="ml-0.5 rounded p-1 text-[#9A948C] hover:bg-white/10 hover:text-[#FAF8F5] cursor-pointer"
                >
                  {autoPlay ? <Pause size={11} /> : <Play size={11} />}
                </button>
              </div>

              <button
                type="button"
                onClick={launchScenario}
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.2] bg-[#FAF8F5] px-3 py-1 text-xs font-medium text-[#161412] transition-colors hover:bg-[#ECE7DF] cursor-pointer"
              >
                {scenario.ctaLabel}
                <ArrowUpRight size={13} strokeWidth={1.7} />
              </button>
            </div>

            {/* 极细底部叙事进度线 */}
            <motion.span
              aria-hidden
              className="absolute bottom-0 left-0 h-[1.5px] bg-[#FAF8F5]/45"
              initial={false}
              animate={{ width: `${((beat + 1) / 4) * 100}%` }}
              transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
            />
          </div>

          {/* 三段联动叙事舞台（带脉冲流转） */}
          <AnimatePresence mode="wait">
            <motion.div
              key={scenario.key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
              className="grid grid-cols-1 divide-y divide-[#ECE7DF] lg:grid-cols-3 lg:divide-x lg:divide-y-0"
            >
              {/* Col 1: 投入制度原文 */}
              <div
                onClick={() => {
                  setAutoPlay(false);
                  setBeat(0);
                }}
                className={cn(
                  "relative p-5 transition-colors duration-500 cursor-pointer",
                  beat === 0 ? "bg-[#FAF8F5]" : "bg-[#FFFFFF]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span
                      className={cn(
                        "font-serif text-[19px] italic leading-none transition-colors duration-300",
                        beat === 0 ? "text-[#161412]" : "text-[#A39D95]",
                      )}
                    >
                      1
                    </span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161412]">投入制度原文</span>
                  </span>
                  {beat === 0 ? (
                    <motion.span
                      layoutId="stage-active-dot"
                      className="h-1.5 w-1.5 rounded-full bg-[#161412]"
                    />
                  ) : null}
                </div>
                <div
                  className={cn(
                    "relative mt-3 overflow-hidden rounded-lg border p-3.5 transition-colors duration-400",
                    beat === 0 ? "border-[#161412]/30 bg-[#FFFFFF]" : "border-[#ECE7DF] bg-[#FAF8F5]",
                  )}
                >
                  <div className="text-[11px] text-[#78716C]">{scenario.docTitle}</div>
                  <p className="mt-1.5 font-serif text-[13px] leading-[1.85] text-[#292524]">
                    {scenario.policyText.split(scenario.highlightInPolicy).map((part, idx, arr) =>
                      idx < arr.length - 1 ? (
                        <span key={idx}>
                          {part}
                          <span
                            className={cn(
                              "rounded px-1 font-semibold transition-colors duration-500",
                              beat >= 0
                                ? "bg-[#FBEAE8] text-[#B43B2E]"
                                : "text-[#161412]",
                            )}
                          >
                            {scenario.highlightInPolicy}
                          </span>
                        </span>
                      ) : (
                        <span key={idx}>{part}</span>
                      ),
                    )}
                  </p>
                  {beat === 0 ? <span className="demo-scan" aria-hidden /> : null}
                </div>
              </div>

              {/* Col 2: 校对规则卡 */}
              <div
                onClick={() => {
                  setAutoPlay(false);
                  setBeat(1);
                }}
                className={cn(
                  "relative p-5 transition-colors duration-500 cursor-pointer",
                  beat === 1 ? "bg-[#FAF8F5]" : "bg-[#FFFFFF]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span
                      className={cn(
                        "font-serif text-[19px] italic leading-none transition-colors duration-300",
                        beat === 1 ? "text-[#161412]" : "text-[#A39D95]",
                      )}
                    >
                      2
                    </span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161412]">校对规则卡</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-[#B43B2E]">阻断</span>
                    {beat === 1 ? (
                      <motion.span
                        layoutId="stage-active-dot"
                        className="h-1.5 w-1.5 rounded-full bg-[#161412]"
                      />
                    ) : null}
                  </div>
                </div>
                <motion.div
                  animate={{
                    y: beat === 1 ? -2 : 0,
                    opacity: beat >= 1 ? 1 : 0.72,
                  }}
                  transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                  className={cn(
                    "mt-3 rounded-lg border p-3.5 transition-colors duration-400",
                    beat === 1 ? "border-[#161412]/30 bg-[#FFFFFF]" : "border-[#ECE7DF] bg-[#FAF8F5]/70",
                  )}
                >
                  <div className="font-serif text-[13.5px] font-semibold text-[#161412]">
                    {scenario.ruleTitle}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px]">
                    <span className="rounded border border-[#E9C8C4] bg-[#FFFFFF] px-2 py-0.5 font-medium text-[#B43B2E]">
                      禁用：{scenario.triggerWord}
                    </span>
                    <span className="rounded border border-[#E5E0D8] bg-[#FFFFFF] px-2 py-0.5 text-[#57534E]">
                      例外：{scenario.excludeWord}
                    </span>
                  </div>
                  <div className="mt-2.5 border-t border-dashed border-[#E6E1D8] pt-2 text-[11px] text-[#78716C]">
                    知乎检索：{scenario.zhihuQuery}
                  </div>
                </motion.div>
              </div>

              {/* Col 3: 稿纸红线试改 */}
              <div
                onClick={() => {
                  setAutoPlay(false);
                  setBeat(beat === 3 ? 2 : 3);
                }}
                className={cn(
                  "relative p-5 transition-colors duration-500 cursor-pointer",
                  beat >= 2 ? "bg-[#FAF8F5]" : "bg-[#FFFFFF]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span
                      className={cn(
                        "font-serif text-[19px] italic leading-none transition-colors duration-300",
                        beat >= 2 ? "text-[#161412]" : "text-[#A39D95]",
                      )}
                    >
                      3
                    </span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161412]">稿纸红线试改</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleManualRedline();
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                      redlined
                        ? "border-[#DDD7CD] bg-[#FFFFFF] text-[#161412] hover:bg-[#F3F0EA]"
                        : "border-[#161412] bg-[#161412] text-[#FAF8F5] hover:bg-[#2C2824]",
                    )}
                  >
                    {redlined ? (
                      <>
                        <RotateCcw size={11} />
                        还原原句
                      </>
                    ) : (
                      <>
                        <Check size={11} />
                        试看改写
                      </>
                    )}
                  </button>
                </div>

                <div
                  className={cn(
                    "mt-3 rounded-lg border p-3.5 font-serif text-[13px] leading-[1.9] text-[#292524] transition-colors duration-400",
                    beat >= 2 ? "border-[#161412]/30 bg-[#FFFFFF]" : "border-[#ECE7DF] bg-[#FAF8F5]",
                  )}
                >
                  {scenario.draftBefore}
                  {redlined ? (
                    <>
                      <del className="redline-del">{scenario.draftHit}</del>
                      <ins className="redline-ins">{scenario.rewriteText}</ins>
                    </>
                  ) : (
                    <mark
                      key={`${scenario.key}-${beat === 2 ? "sweep" : "idle"}`}
                      className="ink-mark"
                      data-tone="block"
                    >
                      {scenario.draftHit}
                    </mark>
                  )}
                  {scenario.draftAfter}
                  <div className="mt-2 flex items-center justify-between font-sans text-[11px]">
                    <span className="text-[#78716C]">溯源：{scenario.docTitle}</span>
                    {redlined ? (
                      <span className="font-medium text-[#2D6A4F]">✓ 已修正</span>
                    ) : (
                      <span className="font-medium text-[#B43B2E]">命中阻断</span>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.section>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-4 text-xs text-[#78716C]">
        <span>知乎黑客松 S3 · AI × 知识与探索</span>
        <span aria-hidden>·</span>
        <span>规则由企业自定</span>
        <span aria-hidden>·</span>
        <span>材料纯本地处理</span>
        <span aria-hidden>·</span>
        <span>条号留给人工确认</span>
      </footer>
    </div>
  );
}
