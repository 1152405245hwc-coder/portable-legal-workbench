import { useState, type MouseEvent } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";
import heroSeedImg from "../assets/hero-seed.webp";
import { EASE_OUT_EXPO } from "./primitives";

/**
 * 原版手绘「种子 × 枝叶 × 展开法典书卷」活态插画：
 * - 加载时从底部籽荚向上有机抽芽（点击可重播并触发涟漪）
 * - 跟随鼠标做极克制的阻尼视差轻摆（离开后平滑归位）
 * - 每层保留 `mix-blend-multiply`，与 #FAF8F5 暖宣纸底无缝融合
 */
export function HeroBloomingFlower() {
  const [sproutKey, setSproutKey] = useState(0);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawRotate = useMotionValue(0);

  const springCfg = { stiffness: 120, damping: 20, mass: 0.8 };
  const x = useSpring(rawX, springCfg);
  const y = useSpring(rawY, springCfg);
  const tilt = useSpring(rawRotate, springCfg);

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    rawX.set(nx * 10);
    rawY.set(ny * 7);
    rawRotate.set(nx * 2.4);
  }

  function handleMouseLeave() {
    rawX.set(0);
    rawY.set(0);
    rawRotate.set(0);
  }

  return (
    <motion.div
      onClick={() => setSproutKey((k) => k + 1)}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ x, y, rotate: tilt }}
      className="relative w-full max-w-[470px] select-none cursor-pointer"
      title="点击重播萌芽生长动效"
    >
      {/* 极克制的纸面暖光呼吸 */}
      <motion.div
        aria-hidden
        animate={{ scale: [0.96, 1.04, 0.96], opacity: [0.42, 0.72, 0.42] }}
        transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute inset-x-[14%] top-[12%] bottom-[22%] rounded-full"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(226, 214, 200, 0.5) 0%, rgba(250, 248, 245, 0) 72%)",
        }}
      />

      {/* 籽核生长展开 + 锚定根部微风摇曳 */}
      <motion.div
        key={sproutKey}
        initial={{ clipPath: "circle(11% at 50% 85%)", opacity: 0.7 }}
        animate={{ clipPath: "circle(118% at 50% 54%)", opacity: 1 }}
        transition={{ duration: 1.55, ease: EASE_OUT_EXPO }}
        className="relative mix-blend-multiply"
      >
        <motion.div
          animate={{
            rotate: [-1.05, 1.15, -1.05],
            y: [0, -3.5, 0],
            scale: [0.996, 1.005, 0.996],
          }}
          transition={{ duration: 7.2, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "50% 85%" }}
          className="mix-blend-multiply"
        >
          <img
            src={heroSeedImg}
            alt="可平移法务台种子生长出法务书卷插画"
            className="w-full h-auto pointer-events-none"
            draggable={false}
          />
        </motion.div>
      </motion.div>

      {/* 籽核点击/生长扩散细环 */}
      <motion.span
        key={`ring-${sproutKey}`}
        aria-hidden
        initial={{ scale: 0.4, opacity: 0.55 }}
        animate={{ scale: 2.6, opacity: 0 }}
        transition={{ duration: 1.2, ease: EASE_OUT_EXPO }}
        className="pointer-events-none absolute left-1/2 top-[84%] h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#B43B2E]/50"
      />

      {/* 籽核呼吸微脉动 */}
      <motion.div
        aria-hidden
        animate={{ scale: [0.9, 1.5, 0.9], opacity: [0.2, 0.03, 0.2] }}
        transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-1/2 top-[84%] h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#B43B2E]/25 blur-[2px]"
      />

      {/* 极细墨点浮动 */}
      <motion.span
        aria-hidden
        animate={{ y: [0, -14, 0], x: [0, 4, 0], opacity: [0.15, 0.5, 0.15] }}
        transition={{ duration: 5.8, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[32%] top-[20%] h-1.5 w-1.5 rounded-full bg-[#161412]/45"
      />
      <motion.span
        aria-hidden
        animate={{ y: [-4, -18, -4], x: [0, -4, 0], opacity: [0.15, 0.45, 0.15] }}
        transition={{ duration: 6.8, delay: 1.1, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[64%] top-[18%] h-1.5 w-1.5 rounded-full bg-[#B43B2E]/50"
      />
      <motion.span
        aria-hidden
        animate={{ y: [0, -10, 0], opacity: [0.12, 0.4, 0.12] }}
        transition={{ duration: 5.2, delay: 2.1, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[72%] top-[40%] h-1 w-1 rounded-full bg-[#161412]/40"
      />
    </motion.div>
  );
}
