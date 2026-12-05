import { motion } from "motion/react";
import {
  CROSS_BORDER_LABEL,
  JUDICIAL_BRANCH_LABEL,
  type TreeSelection,
} from "../lib/treeBuilder";
import { EASE_OUT_EXPO } from "./primitives";

const SHORT_REG_LABEL: Record<TreeSelection["regBranch"], string> = {
  finance: "金融资管",
  medicine: "医药健康",
  "ai-tech": "AI 与科技",
  general: "一般商业",
};

export function LivingSeedTree({
  step,
  selection,
  ruleCount,
}: {
  step: 1 | 2 | 3 | 4;
  selection: TreeSelection;
  ruleCount: number;
}) {
  const showReg = step >= 1;
  const showJudicial = step >= 2 || selection.judicialBranches.length > 0;
  const showCrossBorder = step >= 3;
  const customCount =
    selection.customForbidden.filter((x) => x.trim()).length +
    selection.customRequired.filter((x) => x.trim()).length;

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E6DFD3] bg-[#FFFDF9]/80 px-5 py-6">
      <svg
        viewBox="0 0 380 340"
        className="w-full max-w-[360px] select-none overflow-visible"
        role="img"
        aria-label="随企业条件动态生长的工作流树"
      >
        {/* Subtle Paper Horizon */}
        <line x1="60" y1="306" x2="320" y2="306" stroke="#E5DDD0" strokeWidth="1" />

        {/* Seed & Root Core (Always Present) */}
        <g>
          <path
            d="M190 306 C178 296, 175 276, 190 264 C205 276, 202 296, 190 306 Z"
            fill="#EAE2D3"
            stroke="#1C1915"
            strokeWidth="1.4"
          />
          <motion.path
            d="M190 296 C185 289, 185 278, 190 272 C195 278, 195 289, 190 296 Z"
            fill="#8D2F2A"
            animate={{ scale: [1, 1.06, 1] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: "190px 284px" }}
          />
          {/* Main Central Trunk */}
          <motion.path
            d="M190 264 C190 228, 188 190, 190 140"
            fill="none"
            stroke="#1C1915"
            strokeWidth="1.8"
            strokeLinecap="round"
            initial={{ pathLength: 0.45 }}
            animate={{ pathLength: showJudicial ? 1 : 0.72 }}
            transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
          />
        </g>

        {/* Left Branch: Pillar 1 - Administrative Regulation */}
        {showReg ? (
          <motion.g
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            style={{ transformOrigin: "189px 218px" }}
          >
            <motion.path
              d="M189 218 C154 205, 118 190, 84 160"
              fill="none"
              stroke="#1C1915"
              strokeWidth="1.5"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            />
            {/* Folio Leaf */}
            <path
              d="M84 160 C60 156, 42 138, 46 116 C68 118, 86 135, 84 160 Z"
              fill="#F9ECEA"
              stroke="#8D2F2A"
              strokeWidth="1.3"
            />
            <circle cx="84" cy="160" r="3" fill="#8D2F2A" />
            <text
              x="66"
              y="102"
              textAnchor="middle"
              fill="#8D2F2A"
              fontSize="11"
              fontWeight="600"
            >
              监管 · {SHORT_REG_LABEL[selection.regBranch]}
            </text>
          </motion.g>
        ) : null}

        {/* Center Crown Branch: Pillar 2 - Judicial & External Communication */}
        {showJudicial ? (
          <motion.g
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          >
            <motion.path
              d="M190 144 C186 112, 184 88, 190 56"
              fill="none"
              stroke="#1C1915"
              strokeWidth="1.5"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            />
            {selection.judicialBranches.includes("external-comm") ? (
              <motion.g
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
              >
                <path
                  d="M187 116 C164 104, 146 92, 134 74"
                  fill="none"
                  stroke="#1C1915"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <rect
                  x="96"
                  y="48"
                  width="54"
                  height="24"
                  rx="6"
                  fill="#EAE2D3"
                  stroke="#1C1915"
                  strokeWidth="1.1"
                />
                <text x="123" y="64" textAnchor="middle" fill="#1C1915" fontSize="10.5">
                  商务沟通
                </text>
              </motion.g>
            ) : null}
            {selection.judicialBranches.includes("contract-risk") ? (
              <motion.g
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.05, ease: EASE_OUT_EXPO }}
              >
                <rect
                  x="162"
                  y="24"
                  width="56"
                  height="24"
                  rx="6"
                  fill="#FFFDF9"
                  stroke="#1C1915"
                  strokeWidth="1.2"
                />
                <text x="190" y="40" textAnchor="middle" fill="#1C1915" fontSize="10.5" fontWeight="600">
                  合同风控
                </text>
              </motion.g>
            ) : null}
            {selection.judicialBranches.includes("dispute-letter") ? (
              <motion.g
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.1, ease: EASE_OUT_EXPO }}
              >
                <path
                  d="M190 108 C212 96, 228 84, 244 68"
                  fill="none"
                  stroke="#1C1915"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <rect
                  x="228"
                  y="44"
                  width="54"
                  height="24"
                  rx="6"
                  fill="#EAE2D3"
                  stroke="#1C1915"
                  strokeWidth="1.1"
                />
                <text x="255" y="60" textAnchor="middle" fill="#1C1915" fontSize="10.5">
                  争议发函
                </text>
              </motion.g>
            ) : null}
          </motion.g>
        ) : null}

        {/* Right Branch: Pillar 3 - Cross-Border / Data Compliance */}
        {showCrossBorder ? (
          <motion.g
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            style={{ transformOrigin: "191px 206px" }}
          >
            <motion.path
              d="M191 206 C228 194, 264 178, 296 148"
              fill="none"
              stroke="#1C1915"
              strokeWidth="1.5"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            />
            <path
              d="M296 148 C320 144, 338 126, 334 104 C312 106, 294 123, 296 148 Z"
              fill={selection.crossBorder === "overseas" ? "#E8F0F5" : "#EAE2D3"}
              stroke={selection.crossBorder === "overseas" ? "#1E435A" : "#1C1915"}
              strokeWidth="1.3"
            />
            <circle
              cx="296"
              cy="148"
              r="3"
              fill={selection.crossBorder === "overseas" ? "#1E435A" : "#1C1915"}
            />
            <text
              x="306"
              y="92"
              textAnchor="middle"
              fill={selection.crossBorder === "overseas" ? "#1E435A" : "#1C1915"}
              fontSize="11"
              fontWeight="600"
            >
              {selection.crossBorder === "overseas" ? "涉外 · 出海数据" : "境内数据保护"}
            </text>
          </motion.g>
        ) : null}

        {/* Custom Redline Buds */}
        {Array.from({ length: Math.min(customCount, 6) }).map((_, idx) => {
          const positions = [
            [144, 154],
            [236, 152],
            [158, 126],
            [222, 128],
            [116, 186],
            [264, 182],
          ];
          const [cx, cy] = positions[idx];
          return (
            <motion.circle
              key={idx}
              cx={cx}
              cy={cy}
              r="4.5"
              fill="#8D2F2A"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 20 }}
            />
          );
        })}
      </svg>

      <div className="mt-2 text-center">
        <div className="text-xs font-medium text-[#1C1915]">
          {selection.companyName.trim() ? `${selection.companyName.trim()}的法务树` : "随选择实时生长"}
        </div>
        <div className="mt-1 text-[11.5px] text-[#766D62] tabular">
          已长出 {ruleCount} 条专属检查规则
          {step >= 2 && selection.judicialBranches.length > 0
            ? ` · ${selection.judicialBranches.map((b) => JUDICIAL_BRANCH_LABEL[b]).join(" / ")}`
            : ""}
          {step >= 3 ? ` · ${CROSS_BORDER_LABEL[selection.crossBorder]}` : ""}
        </div>
      </div>
    </div>
  );
}
