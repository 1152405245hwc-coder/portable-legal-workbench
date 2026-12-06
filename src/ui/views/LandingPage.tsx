import { useState } from "react";
import { ArrowRight, ArrowUpRight, CheckCircle2, RotateCcw } from "lucide-react";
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
    <div className="mx-auto flex min-h-screen max-w-[1120px] flex-col px-6 py-7 sm:px-10 sm:py-9">
      {/* Minimal Editorial Top Bar — No awkward box logo or cluttered pills */}
      <header className="flex items-center justify-between gap-4 border-b border-[#E6DFD3] pb-4">
        <div className="flex items-center gap-2.5">
          <BrandMark tone="light" size={26} />
          <span className="font-serif text-[16.5px] font-semibold tracking-wide text-[#161310]">
            可平移法务台
          </span>
          {shell === "desktop" ? (
            <span className="hidden text-xs text-[#766D62] sm:inline">· 桌面版</span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onEnterWorkbench}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4A433A] transition-colors hover:text-[#1D4459] cursor-pointer"
        >
          {hasWorkflows ? "回到我的工作流" : "进入工作台"}
          <ArrowRight size={14} strokeWidth={1.6} />
        </button>
      </header>

      {/* Airy Editorial Hero */}
      <main className="flex flex-1 flex-col justify-center py-9 sm:py-12">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="text-[12px] font-medium tracking-[0.14em] text-[#1D4459]"
            >
              企业法务工作流底座 · 规则自定 · 知乎实务挂靠
            </motion.p>

            <h1 className="mt-4 font-serif text-[36px] font-bold leading-[1.24] tracking-[-0.025em] text-[#14110E] sm:text-[48px]">
              {["让每家公司的法务，", "搭出自己的审查工作流"].map((line, i) => (
                <motion.span
                  key={line}
                  className="block"
                  initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.65, delay: 0.08 + i * 0.14, ease: EASE_OUT_EXPO }}
                >
                  {i === 1 ? (
                    <>
                      搭出
                      <span className="relative inline-block text-[#1D4459]">
                        自己的
                        <motion.svg
                          aria-hidden
                          viewBox="0 0 120 10"
                          preserveAspectRatio="none"
                          className="absolute -bottom-1.5 left-0 h-[9px] w-full"
                        >
                          <motion.path
                            d="M2 6 C 32 2, 68 9, 118 4"
                            fill="none"
                            stroke="#1D4459"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            initial={{ pathLength: 0, opacity: 0 }}
                            animate={{ pathLength: 1, opacity: 0.85 }}
                            transition={{ duration: 0.85, delay: 0.65, ease: EASE_OUT_EXPO }}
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
              transition={{ duration: 0.55, delay: 0.3, ease: EASE_OUT_EXPO }}
              className="mt-6 max-w-[490px] text-[15px] leading-[1.88] text-[#4A433A]"
            >
              投入你们的 Word 或 Markdown 制度，拆出可逐条校对的规则卡；在合同级稿纸上红线试改、溯源企业原句并挂靠知乎实务讨论，导出工作流文件即可在团队流转。
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.4, ease: EASE_OUT_EXPO }}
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
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
            className="flex justify-center lg:col-span-5"
          >
            <HeroBloomingFlower />
          </motion.div>
        </div>

        {/* Architectural Interactive 3-Scenario Stage */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.48, ease: EASE_OUT_EXPO }}
          className="mt-14 overflow-hidden rounded-xl border border-[#DDD4C6] bg-[#FFFDF9]"
        >
          {/* Quiet Obsidian Header Bar */}
          <div className="study-rail flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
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
                      active ? "font-semibold text-[#FFFDF9]" : "text-[#A79E92] hover:text-[#FAF7F2]",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="landing-stage-tab"
                        transition={{ type: "spring", stiffness: 460, damping: 38 }}
                        className="absolute inset-0 rounded-md border border-white/[0.12] bg-[#262320]"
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
              className="inline-flex items-center gap-1 rounded-md border border-[#68A4BF]/40 bg-[#1D4459] px-3 py-1.5 text-xs font-medium text-[#FFFDF9] transition-colors hover:bg-[#25546D] cursor-pointer"
            >
              {scenario.ctaLabel}
              <ArrowUpRight size={13} strokeWidth={1.7} />
            </button>
          </div>

          {/* 3 Architectural Columns */}
          <AnimatePresence mode="wait">
            <motion.div
              key={scenario.key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
              className="grid grid-cols-1 divide-y divide-[#EAE2D6] lg:grid-cols-3 lg:divide-x lg:divide-y-0"
            >
              {/* Col 1: Enterprise Policy */}
              <div className="p-5">
                <div className="flex items-baseline gap-2">
                  <span className="font-serif text-[19px] italic leading-none text-[#1D4459]">1</span>
                  <span className="font-serif text-[14.5px] font-semibold text-[#161310]">投入制度原文</span>
                </div>
                <div className="relative mt-3 overflow-hidden rounded-lg border border-[#EAE2D6] bg-[#FAF7F2] p-3.5">
                  <div className="text-[11px] text-[#766D62]">{scenario.docTitle}</div>
                  <p className="mt-1.5 font-serif text-[13px] leading-[1.85] text-[#2A2520]">
                    {scenario.policyText.split(scenario.highlightInPolicy).map((part, idx, arr) =>
                      idx < arr.length - 1 ? (
                        <span key={idx}>
                          {part}
                          <strong className="rounded bg-[#FCE8E6] px-1 font-semibold text-[#9E2A2B]">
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
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span className="font-serif text-[19px] italic leading-none text-[#1D4459]">2</span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161310]">校对规则卡</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#9E2A2B]">阻断红线</span>
                </div>
                <div className="mt-3 rounded-lg border border-[#E6DFD3] bg-[#FFFDF9] p-3.5">
                  <div className="font-serif text-[13.5px] font-semibold text-[#161310]">
                    {scenario.ruleTitle}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px]">
                    <span className="rounded bg-[#FDF2F2] px-2 py-0.5 font-medium text-[#9E2A2B]">
                      禁用：{scenario.triggerWord}
                    </span>
                    <span className="rounded bg-[#EFF8F3] px-2 py-0.5 text-[#1E6B47]">
                      例外：{scenario.excludeWord}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-dashed border-[#EAE2D6] pt-2 text-[11px] text-[#1D4459]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#1D4459]" />
                    知乎实务：{scenario.zhihuQuery}
                  </div>
                </div>
              </div>

              {/* Col 3: Interactive Redline Preview */}
              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    <span className="font-serif text-[19px] italic leading-none text-[#1D4459]">3</span>
                    <span className="font-serif text-[14.5px] font-semibold text-[#161310]">稿纸红线试改</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setRedlined((v) => !v)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                      redlined
                        ? "bg-[#EFF8F3] text-[#1E6B47] hover:bg-[#E0F2E8]"
                        : "bg-[#1D4459] text-[#FFFDF9] hover:bg-[#163648]",
                    )}
                  >
                    {redlined ? (
                      <>
                        <RotateCcw size={11} />
                        还原原句
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={11} />
                        试看合规改写
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 rounded-lg border border-[#EAE2D6] bg-[#FAF7F2] p-3.5 font-serif text-[13px] leading-[1.9] text-[#2A2520]">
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
                  <div className="mt-2 flex items-center justify-between font-sans text-[11px]">
                    <span className="text-[#766D62]">溯源：{scenario.docTitle}</span>
                    {redlined ? (
                      <span className="font-medium text-[#1E6B47]">✓ 已修正</span>
                    ) : (
                      <span className="font-medium text-[#9E2A2B]">命中阻断</span>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.section>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-4 text-xs text-[#766D62]">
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
