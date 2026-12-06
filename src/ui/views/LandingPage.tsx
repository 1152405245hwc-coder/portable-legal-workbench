import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { HeroBloomingFlower } from "../HeroBloomingFlower";
import { Button, EASE_OUT_EXPO } from "../primitives";

export function LandingPage({
  shell,
  hasWorkflows,
  onStartBuilding,
  onSeeExample,
  onEnterWorkbench,
}: {
  shell: "desktop" | "web";
  hasWorkflows: boolean;
  onStartBuilding: () => void;
  onSeeExample: () => void;
  onEnterWorkbench: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-screen max-w-[1080px] flex-col px-6 py-7 sm:px-10 sm:py-9">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="grid h-7 w-7 place-items-center rounded-md bg-[#8D2F2A] font-serif text-xs font-bold text-[#FFFDF9]">
            审
          </div>
          <span className="font-serif text-[16px] font-semibold tracking-wide text-[#1C1915]">可平移法务台</span>
          {shell === "desktop" ? <span className="hidden text-xs text-[#766D62] sm:inline">· 桌面版</span> : null}
        </div>
        <button
          type="button"
          onClick={onEnterWorkbench}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4A433A] transition-colors hover:text-[#8D2F2A] cursor-pointer"
        >
          {hasWorkflows ? "回到我的工作流" : "直接进入"}
          <ArrowRight size={14} strokeWidth={1.6} />
        </button>
      </header>

      <main className="flex flex-1 flex-col justify-center py-8 sm:py-10">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <h1 className="font-serif text-[32px] font-semibold leading-[1.28] tracking-[-0.02em] text-[#1C1915] sm:text-[42px]">
              {["让每家公司的法务，", "搭出自己的审查工作流"].map((line, i) => (
                <motion.span
                  key={line}
                  className="block"
                  initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.6, delay: 0.05 + i * 0.12, ease: EASE_OUT_EXPO }}
                >
                  {i === 1 ? (
                    <>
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
                            d="M2 6 C 30 2, 60 9, 118 4"
                            fill="none"
                            stroke="#8D2F2A"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            initial={{ pathLength: 0, opacity: 0 }}
                            animate={{ pathLength: 1, opacity: 0.85 }}
                            transition={{ duration: 0.8, delay: 0.7, ease: EASE_OUT_EXPO }}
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
              transition={{ duration: 0.5, delay: 0.3, ease: EASE_OUT_EXPO }}
              className="mt-6 max-w-[460px] text-[15px] leading-[1.85] text-[#4A433A]"
            >
              投入你们已有的制度、红线清单或合同审阅要点，系统拆成规则卡；法务逐条校对后，就是一条能反复使用、能导出交给同事的审查工作流。规则是你们的，我们只提供底座。
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.4, ease: EASE_OUT_EXPO }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <Button variant="primary" size="md" className="h-11 px-5 text-[14px]" onClick={onStartBuilding}>
                开始搭建
                <ArrowRight size={15} strokeWidth={1.7} className="transition-transform duration-200 group-hover/btn:translate-x-0.5" />
              </Button>
              <Button variant="secondary" size="md" className="h-11 px-5 text-[14px]" onClick={onSeeExample}>
                先看一个审查示例
              </Button>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="flex justify-center lg:col-span-6"
          >
            <HeroBloomingFlower />
          </motion.div>
        </div>

        <motion.section
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.09, delayChildren: 0.45 } } }}
          className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <StepCard n={1} title="投入制度" text="上传或粘贴你们的制度原文。">
            <div className="relative overflow-hidden rounded-md bg-[#F4EFE6] px-3 py-2 font-serif text-[12px] leading-relaxed text-[#4A433A]">
              1. 严禁宣传「<span className="font-semibold text-[#1C1915]">保本保收益</span>」……
              <br />
              2. 推介材料必须写明「<span className="font-semibold text-[#1C1915]">不构成投资建议</span>」。
              <span className="demo-scan" aria-hidden />
            </div>
          </StepCard>
          <StepCard n={2} title="校对规则" text="系统拆出规则卡，法务逐条确认、增删检查词。">
            <div className="space-y-1.5 text-[12px]">
              <MiniRule label="禁用表达" word="保本保收益" tone="danger" delay={0} />
              <MiniRule label="必备表述" word="不构成投资建议" tone="warning" delay={1} />
            </div>
          </StepCard>
          <StepCard n={3} title="试审与导出" text="标出问题并追溯到你们制度的原句，可导出底稿与工作流文件。">
            <div className="rounded-md bg-[#F4EFE6] px-3 py-2 font-serif text-[12px] leading-relaxed text-[#4A433A]">
              本方案享有<span className="demo-sweep">保本保收益</span>机制……
              <div className="mt-1 text-[11px] text-[#766D62]">出自《宣传推介管理办法》第 1 项</div>
            </div>
          </StepCard>
        </motion.section>
      </main>

      <footer className="pt-4 text-center text-xs text-[#766D62]">
        规则由企业自定 · 材料只在本机处理 · 知乎实务讨论作参考 · 条号一律留给人工核对
      </footer>
    </div>
  );
}

function StepCard({
  n,
  title,
  text,
  children,
}: {
  n: number;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT_EXPO } },
      }}
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 400, damping: 28 }}
      className="rounded-xl border border-[#E6DFD3] bg-[#FFFDF9]/85 p-5 shadow-[0_1px_0_rgba(28,25,21,0.03)] transition-[border-color,box-shadow] duration-300 hover:border-[#D3C7B4] hover:shadow-[0_18px_36px_-24px_rgba(28,25,21,0.4)]"
    >
      <div className="flex items-baseline gap-2.5">
        <span className="font-serif text-[22px] italic leading-none text-[#8D2F2A] tabular">{n}</span>
        <span className="font-serif text-[16px] font-semibold text-[#1C1915]">{title}</span>
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-[#4A433A]">{text}</p>
      <div className="mt-3" aria-hidden>
        {children}
      </div>
    </motion.div>
  );
}

function MiniRule({
  label,
  word,
  tone,
  delay,
}: {
  label: string;
  word: string;
  tone: "danger" | "warning";
  delay: number;
}) {
  return (
    <div
      className="demo-pop flex items-center justify-between rounded-md border border-[#E5DDD0] bg-[#FFFDF9] px-2.5 py-1.5"
      style={{ animationDelay: `${0.6 + delay * 0.35}s` }}
    >
      <span className="flex items-center gap-1.5">
        <span className="grid h-3 w-3 place-items-center rounded-sm bg-[#8D2F2A] text-[8px] leading-none text-white">✓</span>
        <span className="rounded bg-[#EAE2D3] px-1.5 text-[#1C1915]">{word}</span>
      </span>
      <span className={tone === "danger" ? "text-[#9B2226]" : "text-[#9A5B13]"}>{label}</span>
    </div>
  );
}
