import { useState } from "react";
import { motion } from "motion/react";
import heroSeedImg from "../assets/hero-seed.webp";

/** 柔和顺滑的慢绽曲线（避免生硬快弹） */
const SOFT_BLOOM_EASE = [0.25, 0.1, 0.25, 1] as const;

/**
 * 原版手绘「种子 × 枝叶 × 展开法典书卷」活态插画：
 * - 不使用会打破混合模式的外层鼠标 transform，彻底杜绝任何白色方框
 * - 无需鼠标悬停，载入即持续轻柔呼吸与微风摇曳
 * - 首次加载与点击重播均以 2.5 秒缓慢自下而上柔和舒展，如宣纸水墨晕开
 */
export function HeroBloomingFlower() {
  const [sproutKey, setSproutKey] = useState(0);

  return (
    <div
      onClick={() => setSproutKey((k) => k + 1)}
      className="relative w-full max-w-[468px] select-none cursor-pointer"
      title="轻点可柔和重播萌芽过程"
    >
      {/* 极淡纸面暖光持续呼吸（不依赖鼠标） */}
      <motion.div
        aria-hidden
        animate={{ scale: [0.95, 1.06, 0.95], opacity: [0.38, 0.72, 0.38] }}
        transition={{ duration: 6.8, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute inset-x-[12%] top-[10%] bottom-[20%] rounded-full"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(226, 212, 194, 0.52) 0%, rgba(250, 248, 244, 0) 72%)",
        }}
      />

      {/* 最外层即保持 mix-blend-multiply，确保绝不出现白底矩形 */}
      <div className="relative mix-blend-multiply">
        <motion.div
          key={sproutKey}
          initial={{
            clipPath: "inset(76% 6% 0% 6% round 46% 46% 0% 0%)",
            opacity: 0.25,
            scale: 0.95,
            y: 10,
          }}
          animate={{
            clipPath: "inset(0% 0% 0% 0% round 0% 0% 0% 0%)",
            opacity: 1,
            scale: 1,
            y: 0,
          }}
          transition={{ duration: 2.5, ease: SOFT_BLOOM_EASE }}
          style={{ transformOrigin: "50% 85%" }}
          className="mix-blend-multiply"
        >
          {/* 无需悬停：持续温和的植物微风摇曳与呼吸起伏 */}
          <motion.div
            animate={{
              rotate: [-1.45, 1.55, -1.45],
              y: [0, -5, 0],
              scale: [0.992, 1.008, 0.992],
            }}
            transition={{ duration: 7.4, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: "50% 85%" }}
            className="mix-blend-multiply"
          >
            <img
              src={heroSeedImg}
              alt="可平移法务台种子生长出法务书卷插画"
              className="block w-full h-auto pointer-events-none"
              draggable={false}
            />
          </motion.div>
        </motion.div>
      </div>

      {/* 籽核柔和扩散细环（重播时缓缓散开） */}
      <motion.span
        key={`ring-${sproutKey}`}
        aria-hidden
        initial={{ scale: 0.5, opacity: 0.42 }}
        animate={{ scale: 2.8, opacity: 0 }}
        transition={{ duration: 2.2, ease: SOFT_BLOOM_EASE }}
        className="pointer-events-none absolute left-1/2 top-[84%] h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#B43B2E]/40"
      />

      {/* 籽核持续柔光脉动 */}
      <motion.div
        aria-hidden
        animate={{ scale: [0.88, 1.55, 0.88], opacity: [0.22, 0.04, 0.22] }}
        transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-1/2 top-[84%] h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#B43B2E]/22 blur-[2px]"
      />

      {/* 书卷上方持续缓缓上浮的细微墨点 */}
      <motion.span
        aria-hidden
        animate={{ y: [4, -18, 4], x: [0, 5, 0], opacity: [0.12, 0.52, 0.12] }}
        transition={{ duration: 6.2, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[31%] top-[22%] h-1.5 w-1.5 rounded-full bg-[#332E29]/40"
      />
      <motion.span
        aria-hidden
        animate={{ y: [0, -22, 0], x: [0, -5, 0], opacity: [0.12, 0.46, 0.12] }}
        transition={{ duration: 7.4, delay: 1.2, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[64%] top-[19%] h-1.5 w-1.5 rounded-full bg-[#B43B2E]/45"
      />
      <motion.span
        aria-hidden
        animate={{ y: [2, -14, 2], opacity: [0.1, 0.38, 0.1] }}
        transition={{ duration: 5.6, delay: 2.4, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[72%] top-[41%] h-1 w-1 rounded-full bg-[#332E29]/35"
      />
    </div>
  );
}
