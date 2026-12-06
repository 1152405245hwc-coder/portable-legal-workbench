import { useState } from "react";
import { ArrowRight, ArrowUpRight, CheckCircle2, RotateCcw, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { HeroBloomingFlower } from "../HeroBloomingFlower";
import { Button, EASE_OUT_EXPO, cn } from "../primitives";

interface StageScenario {
  key: "ecommerce" | "saas" | "finance";
  tab: string;
  badge: string;
  docTitle: string;
  policyText: string;
  highlightInPolicy: string;
  ruleTitle: string;
  ruleTone: "block" | "caution";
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
    badge: "市场与主播口播",
    docTitle: "《直播间违禁词与价格红线.docx》",
    policyText: "1. 严禁主播口播或贴片出现「全网最低价」「限时秒杀永不返场」。",
    highlightInPolicy: "全网最低价",
    ruleTitle: "价格与比较宣传红线排查",
    ruleTone: "block",
    triggerWord: "全网最低价",
    excludeWord: "不承诺最低价",
    zhihuQuery: "全网最低价 广告合规 风险",
    draftBefore: "这款精华谈了三个月才拿到的价，",
    draftHit: "全网最低价",
    draftAfter: "，错过今天就没有了。",
    rewriteText: "本次专场限时活动价（以结算页为准）",
    ctaLabel: "用此制度搭建工作流",
  },
  {
    key: "saas",
    tab: "SaaS 采购合同",
    badge: "法务与供应商法审",
    docTitle: "《SaaS 标准采购与 NDA 政策.docx》",
    policyText: "3. 禁止供应商将我方业务数据「用于供应商通用大模型训练」。",
    highlightInPolicy: "用于供应商通用大模型训练",
    ruleTitle: "客户数据隔离红线排查",
    ruleTone: "block",
    triggerWord: "用于供应商通用大模型训练",
    excludeWord: "不得用于大模型训练",
    zhihuQuery: "企业数据 禁止用于大模型训练 合同条款",
    draftBefore: "甲方同意供应商可将脱敏标注数据",
    draftHit: "用于供应商通用大模型训练",
    draftAfter: "，以提升服务质量。",
    rewriteText: "仅限于履行本协议服务，不得用于第三方模型训练",
    ctaLabel: "用此制度搭建工作流",
  },
  {
    key: "finance",
    tab: "金融资管推介",
    badge: "强监管样板模板",
    docTitle: "《资管产品宣传推介审查模板》",
    policyText: "严禁推介函出现「保本收益」「稳赚不赔」「保底回报」等刚兑暗示。",
    highlightInPolicy: "保本收益",
    ruleTitle: "保本收益与刚性兑付暗示排查",
    ruleTone: "block",
    triggerWord: "保本收益",
    excludeWord: "不承诺保本",
    zhihuQuery: "私募基金 保本承诺 宣传边界",
    draftBefore: "渠道沟通口径写明本方案享有",
    draftHit: "保本收益",
    draftAfter: "机制，确保取得确定性回报。",
    rewriteText: "非保本浮动收益口径（过往表现不预示未来）",
    ctaLabel: "进入金融样板修订台",
  },
];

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
  const [redlined, setRedlined] = useState(false);

  const scenario = SCENARIOS.find((s) => s.key === activeKey) ?? SCENARIOS[0];

  function switchScenario(key: StageScenario["key"]) {
    setActiveKey(key);
    setRedlined(false);
  }

  function launchScenario() {
    if (scenario.key === "finance") onSeeExample();
    else onStartPreset(scenario.key);
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-[1140px] flex-col px-6 py-6 sm:px-10 sm:py-8">
      {/* Editorial Top Bar */}
      <header className="flex items-center justify-between gap-4 border-b border-[#E5DDD0]/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="grid h-8 w-8 place-items-center rounded-md bg-[#8D2F2A] font-serif text-[13px] font-bold text-[#FFFDF9] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_8px_rgba(141,47,42,0.3)]">
            审
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif text-[17px] font-semibold tracking-wide text-[#161310]">
              可平移法务台
            </span>
            <span className="hidden rounded-full border border-[#DFD5C5] bg-[#FFFDF9] px-2.5 py-0.5 text-[11px] font-medium text-[#766D62] sm:inline-flex">
              {shell === "desktop" ? "桌面独立版 · v1.1" : "知乎黑客松 S3 · AI × 知识与探索"}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onEnterWorkbench}
          className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-[13px] font-medium text-[#4A433A] transition-colors hover:border-[#DFD5C5] hover:bg-[#FFFDF9] hover:text-[#161310] cursor-pointer"
        >
          {hasWorkflows ? "回到我的工作流" : "直接进入工作台"}
          <ArrowRight size={14} strokeWidth={1.7} />
        </button>
      </header>

      {/* Hero Section */}
      <main className="flex flex-1 flex-col justify-center py-7 sm:py-9">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              className="inline-flex items-center gap-2 rounded-full border border-[#E3D8C8] bg-[#FFFDF9]/90 px-3 py-1 text-[12px] font-medium text-[#4A433A] shadow-[0_1px_2px_rgba(25,22,19,0.04)]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#8D2F2A]" />
              企业对接（FDE）法务审查底座 · 纯本地 Word 解析 · 知乎实务挂靠
            </motion.div>

            <h1 className="mt-5 font-serif text-[34px] font-bold leading-[1.24] tracking-[-0.025em] text-[#14110E] sm:text-[46px]">
              {["让每家公司的法务，", "搭出自己的审查工作流"].map((line, i) => (
                <motion.span
                  key={line}
                  className="block"
                  initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.55, delay: 0.06 + i * 0.12, ease: EASE_OUT_EXPO }}
                >
                  {i === 1 ? (
                    <>
                      搭出
                      <span className="relative inline-block text-[#8D2F2A]">
                        自己的
                        <motion.svg
                          aria-hidden
                          viewBox="0 0 120 10"
                          preserveAspectRatio="none"
                          className="absolute -bottom-1.5 left-0 h-[9px] w-full"
                        >
                          <motion.path
                            d="M2 6 C 30 2, 64 9, 118 4"
                            fill="none"
                            stroke="#8D2F2A"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            initial={{ pathLength: 0, opacity: 0 }}
                            animate={{ pathLength: 1, opacity: 0.9 }}
                            transition={{ duration: 0.75, delay: 0.6, ease: EASE_OUT_EXPO }}
                          />
                        </motion.svg>
                      </span>
                      审查工作流
                    </>
                  ) : (
                    line
                  )}
                </motion.span>
              ))}
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28, ease: EASE_OUT_EXPO }}
              className="mt-5 max-w-[520px] text-[15px] leading-[1.82] text-[#4A433A]"
            >
              拖入你们的 Word / Markdown 制度原文，系统拆出可校对规则卡；在合同级稿纸上红线试改、溯源企业原句并挂靠知乎实务讨论。规则是你们的，导出 <code className="rounded bg-[#EFE8DC] px-1.5 py-0.5 font-mono text-[12.5px] text-[#161310]">.plw.yaml</code> 即可在团队内原样流转。
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.36, ease: EASE_OUT_EXPO }}
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              <Button variant="primary" size="md" className="h-11 px-5 text-[14px]" onClick={onStartBuilding}>
                开始搭建我的工作流
                <ArrowRight
                  size={15}
                  strokeWidth={1.8}
                  className="transition-transform duration-200 group-hover/btn:translate-x-0.5"
                />
              </Button>
              <Button variant="ink" size="md" className="h-11 px-5 text-[14px]" onClick={onSeeExample}>
                直接体验金融样板修订台
              </Button>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            className="flex justify-center lg:col-span-5"
          >
            <HeroBloomingFlower />
          </motion.div>
        </div>

        {/* Interactive 10-Second Live Studio Stage */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.42, ease: EASE_OUT_EXPO }}
          className="mt-10 overflow-hidden rounded-2xl border border-[#2C2621]/15 bg-[#FFFDF9] shadow-[0_2px_4px_rgba(25,22,19,0.04),0_26px_54px_-34px_rgba(25,22,19,0.38)]"
        >
          {/* Dark Obsidian Stage Header */}
          <div className="study-rail flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1.5 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#B8AFA3]">
                <Sparkles size={13} className="text-[#E5736B]" />
                10 秒交互微舞台
              </span>
              {SCENARIOS.map((item) => {
                const active = item.key === scenario.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => switchScenario(item.key)}
                    className={cn(
                      "relative rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer",
                      active ? "font-semibold text-[#FFFDF9]" : "text-[#B8AFA3] hover:text-[#FAF7F2]",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="landing-stage-tab"
                        transition={{ type: "spring", stiffness: 520, damping: 38 }}
                        className="absolute inset-0 rounded-lg border border-white/[0.14] bg-[#2D2722]"
                      />
                    ) : null}
                    <span className="relative">{item.tab}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={launchScenario}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#9E302B] px-3 py-1.5 text-xs font-medium text-[#FFFDF9] transition-colors hover:bg-[#B23832] cursor-pointer"
            >
              {scenario.ctaLabel}
              <ArrowUpRight size={13} strokeWidth={1.8} />
            </button>
          </div>

          {/* 3-Step Live Interactive Pipeline */}
          <AnimatePresence mode="wait">
            <motion.div
              key={scenario.key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className="grid grid-cols-1 divide-y divide-[#EAE2D6] lg:grid-cols-3 lg:divide-x lg:divide-y-0"
            >
              {/* Col 1: Enterprise Policy */}
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span className="font-serif text-[20px] italic leading-none text-[#8D2F2A]">1</span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161310]">投入企业制度</span>
                  </span>
                  <span className="rounded bg-[#F4EFE6] px-2 py-0.5 text-[11px] text-[#766D62]">
                    {scenario.badge}
                  </span>
                </div>
                <div className="relative mt-3 overflow-hidden rounded-lg border border-[#E8E0D3] bg-[#FAF7F2] p-3.5">
                  <div className="text-[11px] font-medium text-[#766D62]">{scenario.docTitle}</div>
                  <p className="mt-1.5 font-serif text-[13px] leading-[1.8] text-[#2A2520]">
                    {scenario.policyText.split(scenario.highlightInPolicy).map((part, idx, arr) =>
                      idx < arr.length - 1 ? (
                        <span key={idx}>
                          {part}
                          <strong className="rounded bg-[#F8E2DF] px-1 text-[#8D2F2A]">
                            {scenario.highlightInPolicy}
                          </strong>
                        </span>
                      ) : (
                        <span key={idx}>{part}</span>
                      ),
                    )}
                  </p>
                  <span className="demo-scan" aria-hidden />
                </div>
              </div>

              {/* Col 2: Compiled Rule Card */}
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span className="font-serif text-[20px] italic leading-none text-[#8D2F2A]">2</span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161310]">法务校对规则卡</span>
                  </span>
                  <span className="rounded bg-[#FDF2F2] px-2 py-0.5 text-[11px] font-medium text-[#9B2226]">
                    阻断红线
                  </span>
                </div>
                <div className="mt-3 rounded-lg border border-[#E5DDD0] bg-[#FFFDF9] p-3.5 shadow-[0_2px_8px_-6px_rgba(25,22,19,0.2)]">
                  <div className="font-serif text-[13.5px] font-semibold text-[#161310]">
                    {scenario.ruleTitle}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px]">
                    <span className="rounded-md bg-[#F9ECEA] px-2 py-0.5 font-medium text-[#8D2F2A]">
                      禁用：{scenario.triggerWord}
                    </span>
                    <span className="rounded-md bg-[#EFF8F3] px-2 py-0.5 text-[#1E6B47]">
                      例外：{scenario.excludeWord}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-dashed border-[#E8E0D3] pt-2 text-[11px] text-[#1E435A]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#1E435A]" />
                    挂靠知乎检索：{scenario.zhihuQuery}
                  </div>
                </div>
              </div>

              {/* Col 3: Interactive Redline Manuscript Preview */}
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span className="font-serif text-[20px] italic leading-none text-[#8D2F2A]">3</span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161310]">稿纸红线试改</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setRedlined((v) => !v)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                      redlined
                        ? "bg-[#EFF8F3] text-[#1E6B47] hover:bg-[#E0F2E8]"
                        : "bg-[#1B1815] text-[#FAF7F2] hover:bg-[#8D2F2A]",
                    )}
                  >
                    {redlined ? (
                      <>
                        <RotateCcw size={11} />
                        还原待审原句
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={11} />
                        试看合规改写
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3.5 font-serif text-[13px] leading-[1.9] text-[#2A2520]">
                  {scenario.draftBefore}
                  {redlined ? (
                    <>
                      <del className="redline-del">{scenario.draftHit}</del>
                      <ins className="redline-ins">{scenario.rewriteText}</ins>
                    </>
                  ) : (
                    <mark className="ink-mark" data-tone="block">
                      {scenario.draftHit}
                    </mark>
                  )}
                  {scenario.draftAfter}
                  <div className="mt-2 flex items-center justify-between text-[11px] font-sans">
                    <span className="text-[#766D62]">溯源：{scenario.docTitle}</span>
                    {redlined ? (
                      <span className="font-medium text-[#1E6B47]">✓ 阻断已消除</span>
                    ) : (
                      <span className="font-medium text-[#9B2226]">命中 1 处阻断</span>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.section>
      </main>

      <footer className="pt-4 text-center text-xs text-[#766D62]">
        规则由企业自定 · Word/Markdown 纯本地处理 · 知乎实务讨论挂靠核对 · 条号一律留给人工确认
      </footer>
    </div>
  );
}
