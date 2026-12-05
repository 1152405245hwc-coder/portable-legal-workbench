import { motion } from "motion/react";
import { EASE_OUT_EXPO } from "./primitives";

/**
 * Animated Warm Paper & Ink botanical flower for the landing hero.
 * Uses vector strokes, cinnabar petals, and fluttering scroll ribbons that bloom on load
 * and sway continuously in a gentle breeze.
 */
export function HeroBloomingFlower() {
  return (
    <div className="relative flex w-full max-w-[460px] items-center justify-center select-none">
      <svg
        viewBox="0 0 420 400"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="随风摇曳并绽放的纸墨法务花"
      >
        <defs>
          <radialGradient id="heroWarmGlow" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#F5EAE5" stopOpacity="0.9" />
            <stop offset="65%" stopColor="#FAF7F2" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#FAF7F2" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft breathing paper halo behind the bloom */}
        <motion.circle
          cx="210"
          cy="185"
          r="150"
          fill="url(#heroWarmGlow)"
          animate={{ scale: [0.96, 1.04, 0.96], opacity: [0.75, 1, 0.75] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "210px 185px" }}
        />

        {/* Quiet paper horizon */}
        <motion.line
          x1="96"
          y1="354"
          x2="324"
          y2="354"
          stroke="#DDD3C2"
          strokeWidth="1.2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
        />

        {/* Whole plant gentle breeze sway anchored at root */}
        <motion.g
          animate={{ rotate: [-1.4, 1.6, -1.4] }}
          transition={{ duration: 7.2, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "210px 348px" }}
        >
          {/* Main Central Stem */}
          <motion.path
            d="M210 340 C206 285, 218 232, 208 164"
            fill="none"
            stroke="#1C1915"
            strokeWidth="2.1"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, ease: EASE_OUT_EXPO }}
          />

          {/* Left Sweeping Stem */}
          <motion.path
            d="M209 278 C176 254, 140 232, 114 188"
            fill="none"
            stroke="#1C1915"
            strokeWidth="1.6"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.85, delay: 0.16, ease: EASE_OUT_EXPO }}
          />

          {/* Right Sweeping Stem */}
          <motion.path
            d="M210 258 C248 236, 282 214, 306 168"
            fill="none"
            stroke="#1C1915"
            strokeWidth="1.6"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.85, delay: 0.24, ease: EASE_OUT_EXPO }}
          />

          {/* Lower Curly Botanical Tendrils */}
          <motion.path
            d="M208 310 C184 298, 168 308, 158 292"
            fill="none"
            stroke="#6E655A"
            strokeWidth="1.2"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.7, delay: 0.2, ease: EASE_OUT_EXPO }}
          />
          <motion.path
            d="M211 298 C236 286, 254 294, 266 278"
            fill="none"
            stroke="#6E655A"
            strokeWidth="1.2"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.7, delay: 0.28, ease: EASE_OUT_EXPO }}
          />

          {/* Unfurling Leaves */}
          <motion.path
            d="M178 258 C154 252, 144 232, 152 216 C172 222, 184 238, 178 258 Z"
            fill="#EAE2D3"
            stroke="#1C1915"
            strokeWidth="1.3"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.55, delay: 0.35, ease: EASE_OUT_EXPO }}
            style={{ transformOrigin: "178px 258px" }}
          />
          <motion.path
            d="M242 240 C266 234, 278 214, 270 198 C250 204, 236 220, 242 240 Z"
            fill="#EAE2D3"
            stroke="#1C1915"
            strokeWidth="1.3"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.55, delay: 0.42, ease: EASE_OUT_EXPO }}
            style={{ transformOrigin: "242px 240px" }}
          />

          {/* Left Blossom — Blooming Vellum & Cinnabar Flower */}
          <motion.g
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: [-2.2, 2.2, -2.2] }}
            transition={{
              scale: { duration: 0.65, delay: 0.48, ease: EASE_OUT_EXPO },
              opacity: { duration: 0.45, delay: 0.48 },
              rotate: { duration: 5.4, repeat: Infinity, ease: "easeInOut" },
            }}
            style={{ transformOrigin: "114px 188px" }}
          >
            {/* Outer Petals */}
            <path
              d="M114 188 C92 180, 74 156, 86 134 C102 142, 114 162, 114 188 Z"
              fill="#FFFDF9"
              stroke="#1C1915"
              strokeWidth="1.3"
            />
            <path
              d="M114 188 C134 180, 150 156, 138 134 C122 144, 114 162, 114 188 Z"
              fill="#EAE2D3"
              stroke="#1C1915"
              strokeWidth="1.3"
            />
            {/* Inner Cinnabar Heart Petal */}
            <path
              d="M114 186 C100 166, 98 140, 114 126 C130 140, 128 166, 114 186 Z"
              fill="#F9ECEA"
              stroke="#8D2F2A"
              strokeWidth="1.4"
            />
            <circle cx="114" cy="160" r="3.5" fill="#8D2F2A" />
          </motion.g>

          {/* Right Blossom — Open Rule Scroll Flower */}
          <motion.g
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: [2.2, -2.2, 2.2] }}
            transition={{
              scale: { duration: 0.65, delay: 0.56, ease: EASE_OUT_EXPO },
              opacity: { duration: 0.45, delay: 0.56 },
              rotate: { duration: 5.8, repeat: Infinity, ease: "easeInOut" },
            }}
            style={{ transformOrigin: "306px 168px" }}
          >
            <path
              d="M306 168 C284 158, 270 132, 284 112 C298 122, 306 144, 306 168 Z"
              fill="#EAE2D3"
              stroke="#1C1915"
              strokeWidth="1.3"
            />
            <path
              d="M306 168 C328 160, 344 134, 330 112 C316 124, 306 144, 306 168 Z"
              fill="#FFFDF9"
              stroke="#1C1915"
              strokeWidth="1.3"
            />
            <path
              d="M306 166 C294 146, 294 120, 308 106 C322 120, 320 146, 306 166 Z"
              fill="#F2F6F9"
              stroke="#1E435A"
              strokeWidth="1.4"
            />
            <circle cx="306" cy="140" r="3.5" fill="#1E435A" />
          </motion.g>

          {/* Crown Main Flower — Layered Lotus-Vellum Blossom */}
          <motion.g
            initial={{ scale: 0.2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.75, delay: 0.32, ease: EASE_OUT_EXPO }}
            style={{ transformOrigin: "208px 164px" }}
          >
            {/* Left & Right Unfurling Outer Petals */}
            <motion.path
              d="M208 164 C166 154, 134 118, 152 82 C176 96, 198 126, 208 164 Z"
              fill="#FFFDF9"
              stroke="#1C1915"
              strokeWidth="1.4"
              animate={{ rotate: [0, -3.2, 0] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "208px 164px" }}
            />
            <motion.path
              d="M208 164 C250 154, 282 118, 264 82 C240 96, 218 126, 208 164 Z"
              fill="#EAE2D3"
              stroke="#1C1915"
              strokeWidth="1.4"
              animate={{ rotate: [0, 3.2, 0] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "208px 164px" }}
            />

            {/* Mid Layer Petals */}
            <motion.path
              d="M208 162 C180 140, 166 100, 184 68 C200 88, 208 122, 208 162 Z"
              fill="#F9ECEA"
              stroke="#8D2F2A"
              strokeWidth="1.4"
              animate={{ rotate: [0, -1.8, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "208px 162px" }}
            />
            <motion.path
              d="M208 162 C236 140, 250 100, 232 68 C216 88, 208 122, 208 162 Z"
              fill="#F9ECEA"
              stroke="#8D2F2A"
              strokeWidth="1.4"
              animate={{ rotate: [0, 1.8, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "208px 162px" }}
            />

            {/* Center Blooming Bud */}
            <motion.path
              d="M208 160 C190 128, 190 86, 208 58 C226 86, 226 128, 208 160 Z"
              fill="#8D2F2A"
              stroke="#1C1915"
              strokeWidth="1.2"
              animate={{ scaleY: [0.97, 1.03, 0.97] }}
              transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "208px 160px" }}
            />
            {/* Delicate golden paper stamen lines */}
            <motion.circle
              cx="208"
              cy="94"
              r="3.2"
              fill="#FFFDF9"
              animate={{ opacity: [0.7, 1, 0.7] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            />
          </motion.g>

          {/* Bookmark Ribbon Accents on Leaves */}
          <motion.path
            d="M150 220 L144 236 L150 232 L156 236 Z"
            fill="#8D2F2A"
            animate={{ y: [0, 2.5, 0] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.path
            d="M270 202 L264 218 L270 214 L276 218 Z"
            fill="#8D2F2A"
            animate={{ y: [0, 2.5, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.g>

        {/* Root Seed Pod (Anchored Still) */}
        <g>
          <path
            d="M210 354 C192 342, 188 318, 210 302 C232 318, 228 342, 210 354 Z"
            fill="#EAE2D3"
            stroke="#1C1915"
            strokeWidth="1.6"
          />
          <motion.path
            d="M210 344 C202 335, 202 320, 210 310 C218 320, 218 335, 210 344 Z"
            fill="#8D2F2A"
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: "210px 328px" }}
          />
        </g>

        {/* Gently drifting floating petals */}
        <motion.path
          d="M148 92 C144 86, 150 78, 156 84 C158 90, 152 96, 148 92 Z"
          fill="#8D2F2A"
          fillOpacity="0.65"
          animate={{ y: [-4, -18, -4], x: [0, 8, 0], opacity: [0.25, 0.75, 0.25] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.path
          d="M268 78 C264 72, 270 64, 276 70 C278 76, 272 82, 268 78 Z"
          fill="#C06C65"
          fillOpacity="0.65"
          animate={{ y: [0, -16, 0], x: [0, -6, 0], opacity: [0.3, 0.8, 0.3] }}
          transition={{ duration: 6.2, delay: 1.2, repeat: Infinity, ease: "easeInOut" }}
        />
      </svg>
    </div>
  );
}
