import { useState } from "react";
import { motion } from "motion/react";
import heroSeedImg from "../assets/hero-seed.webp";
import { EASE_OUT_EXPO } from "./primitives";

/**
 * Turns the signature hand-drawn "seed sprouting vines & open legal books"
 * illustration (hero-seed.webp) into a living, breathing, animated centerpiece.
 * Keeps `mix-blend-multiply` on every transformed wrapper so the illustration melts
 * seamlessly into the warm `#FAF7F2` paper canvas with zero white bounding box.
 */
export function HeroBloomingFlower() {
  const [sproutKey, setSproutKey] = useState(0);

  return (
    <div
      onClick={() => setSproutKey((k) => k + 1)}
      className="relative w-full max-w-[480px] select-none cursor-pointer"
      title="点击重播萌芽生长动效"
    >
      {/* Warm Breathing Halo behind the Book Canopy */}
      <motion.div
        aria-hidden
        animate={{ scale: [0.95, 1.05, 0.95], opacity: [0.55, 0.85, 0.55] }}
        transition={{ duration: 6.2, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute inset-x-[12%] top-[10%] bottom-[22%] rounded-full"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(236, 214, 202, 0.55) 0%, rgba(250, 247, 242, 0) 70%)",
        }}
      />

      {/* Bottom-up Botanical Sprout Reveal + Root-Anchored Breeze Sway */}
      <motion.div
        key={sproutKey}
        initial={{ clipPath: "circle(13% at 50% 85%)", opacity: 0.72 }}
        animate={{ clipPath: "circle(115% at 50% 56%)", opacity: 1 }}
        transition={{ duration: 1.45, ease: EASE_OUT_EXPO }}
        className="relative mix-blend-multiply"
      >
        <motion.div
          animate={{
            rotate: [-1.15, 1.25, -1.15],
            y: [0, -3.5, 0],
            scale: [0.996, 1.006, 0.996],
          }}
          transition={{ duration: 6.8, repeat: Infinity, ease: "easeInOut" }}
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

      {/* Subtle Cinnabar Pulse at the Seed Core (Outside blend wrapper) */}
      <motion.div
        aria-hidden
        animate={{ scale: [0.85, 1.55, 0.85], opacity: [0.22, 0.03, 0.22] }}
        transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-1/2 top-[84%] h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#8D2F2A]/30 blur-[2px]"
      />

      {/* Gentle Floating Ink/Petal Motes above the Open Books */}
      <motion.span
        aria-hidden
        animate={{ y: [0, -14, 0], x: [0, 5, 0], opacity: [0.2, 0.65, 0.2] }}
        transition={{ duration: 5.4, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[32%] top-[20%] h-1.5 w-1.5 rounded-full bg-[#8D2F2A]/60"
      />
      <motion.span
        aria-hidden
        animate={{ y: [-4, -18, -4], x: [0, -4, 0], opacity: [0.18, 0.55, 0.18] }}
        transition={{ duration: 6.6, delay: 1.1, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[63%] top-[18%] h-2 w-2 rounded-full bg-[#B6896B]/45"
      />
      <motion.span
        aria-hidden
        animate={{ y: [0, -10, 0], opacity: [0.15, 0.5, 0.15] }}
        transition={{ duration: 4.9, delay: 2.2, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[72%] top-[40%] h-1.5 w-1.5 rounded-full bg-[#8D2F2A]/50"
      />
    </div>
  );
}
