import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

export type BadgeTone =
  | "danger"
  | "warning"
  | "success"
  | "unverified"
  | "seal"
  | "indigo"
  | "neutral";

const TONE_CLASS: Record<BadgeTone, string> = {
  danger: "bg-[#FDF2F2] text-[#9E2A2B] border border-[#F3C5C5]",
  warning: "bg-[#FEF7EA] text-[#9A5B13] border border-[#F0D5A8]",
  success: "bg-[#EFF8F3] text-[#1E6B47] border border-[#BCE2CE]",
  unverified: "bg-[#F3F1EC] text-[#57534E] border border-dashed border-[#BDB5A7]",
  seal: "bg-[#EEF4F7] text-[#1D4459] border border-[#C9DCE6]",
  indigo: "bg-[#EEF4F7] text-[#1D4459] border border-[#C9DCE6]",
  neutral: "bg-[#F4EFE6] text-[#4A433A] border border-[#E4DCD0]",
};

/** 极简几何品牌线稿标（展开书卷 × 嫩芽，呼应首页手绘插画，取代生硬汉字方块） */
export function BrandMark({
  tone = "light",
  size = 24,
  className,
}: {
  tone?: "light" | "dark";
  size?: number;
  className?: string;
}) {
  const stroke = tone === "dark" ? "#FAF7F2" : "#161310";
  const accent = tone === "dark" ? "#68A4BF" : "#1D4459";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <path
        d="M4.5 21.5 Q9.2 18.2 14 20.5 Q18.8 18.2 23.5 21.5"
        stroke={stroke}
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M14 20.5 V9.5"
        stroke={stroke}
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M14 14.5 C10.4 13.4 8.2 10.6 8.8 7.6 C11.8 8.2 13.8 10.8 14 14.5 Z"
        stroke={stroke}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M14 12.2 C17.6 11.1 19.8 8.3 19.2 5.3 C16.2 5.9 14.2 8.5 14 12.2 Z"
        stroke={stroke}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="23.2" r="1.6" fill={accent} />
    </svg>
  );
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ink" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  return (
    <button
      type={props.type ?? "button"}
      {...props}
      className={cn(
        "group/btn inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer select-none transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100",
        size === "sm" ? "h-8 px-3 text-xs" : "h-9.5 px-4 text-[13px]",
        variant === "primary" &&
          "bg-[#1D4459] text-[#FFFDF9] border border-[#163648] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_2px_6px_-2px_rgba(22,54,72,0.3)] hover:bg-[#163648] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_14px_-4px_rgba(22,54,72,0.4)]",
        variant === "ink" &&
          "bg-[#191714] text-[#FAF7F2] border border-[#13110F] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_2px_6px_-2px_rgba(25,22,19,0.24)] hover:bg-[#2A2621]",
        variant === "secondary" &&
          "bg-[#FFFDF9] text-[#161310] border border-[#D8CEC0] hover:bg-[#F7F2EA] hover:border-[#B8AC9A]",
        variant === "ghost" && "bg-transparent text-[#4A433A] border border-transparent hover:bg-[#EFE9DF] hover:text-[#161310]",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function SlideOverSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay fixed inset-0 z-50 bg-[#1C1915]/20" />
        <Dialog.Content
          className="sheet-content fixed top-0 right-0 z-50 flex h-full w-full max-w-[560px] flex-col bg-[#FFFDF9] border-l border-[#E5DDD0] shadow-[-24px_0_60px_-30px_rgba(28,25,21,0.35)] focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#E5DDD0] px-6 py-4 bg-[#FAF7F2]">
            <div className="min-w-0">
              <Dialog.Title className="font-serif text-[17px] font-semibold text-[#1C1915]">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1 text-xs text-[#766D62]">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="关闭"
                className="rounded-lg p-1.5 text-[#766D62] hover:bg-[#EFE9DF] hover:text-[#1C1915] transition-colors cursor-pointer"
              >
                <X size={16} strokeWidth={1.6} />
              </button>
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer ? (
            <div className="flex items-center justify-between gap-3 border-t border-[#E5DDD0] bg-[#FAF7F2] px-6 py-3.5">
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}


/** 数字变化时轻轻上浮替换，用于统计数 */
export function AnimatedCount({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("relative inline-flex overflow-hidden tabular", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: "70%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-70%", opacity: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * 极细精致线框放行印记：仅保留给「全部阻断清零 / 审校通过」的高光时刻。
 */
export function SealStamp({ text, size = 48, className }: { text: string; size?: number; className?: string }) {
  return (
    <motion.span
      aria-hidden
      initial={{ scale: 1.35, rotate: -8, opacity: 0 }}
      animate={{ scale: 1, rotate: -3, opacity: 1 }}
      transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
      className={cn("relative inline-flex select-none items-center justify-center", className)}
      style={{ minWidth: size * 1.45, height: size * 0.64 }}
    >
      <span
        className="relative inline-flex h-full w-full items-center justify-center gap-1 rounded-[4px] border border-[#1E6B47]/70 bg-[#EFF8F3]/75 px-2.5 font-serif font-semibold tracking-[0.18em] text-[#1E6B47]"
        style={{
          fontSize: Math.max(11, Math.round(size * 0.27)),
          boxShadow: "inset 0 0 0 2px #FFFDF9, inset 0 0 0 3px rgba(30,107,71,0.28)",
        }}
      >
        {text}
      </span>
    </motion.span>
  );
}

/** 墨线小插画：一株从书页间长出的芽，用于空状态 */
export function InkSprout({ className }: { className?: string }) {
  const draw = (delay: number) => ({
    initial: { pathLength: 0, opacity: 0 },
    animate: { pathLength: 1, opacity: 1 },
    transition: { duration: 0.9, delay, ease: EASE_OUT_EXPO },
  });
  return (
    <svg viewBox="0 0 120 90" className={className} fill="none" aria-hidden>
      <motion.path d="M14 74 Q60 62 106 74" stroke="#CFC4B2" strokeWidth="1.2" {...draw(0)} />
      <motion.path d="M22 72 Q40 60 60 70 Q80 60 98 72" stroke="#1C1915" strokeWidth="1.3" {...draw(0.1)} />
      <motion.path d="M60 70 L60 66" stroke="#1C1915" strokeWidth="1.3" {...draw(0.3)} />
      <motion.path d="M60 68 C60 52 59 42 60 30" stroke="#1C1915" strokeWidth="1.4" strokeLinecap="round" {...draw(0.4)} />
      <motion.path d="M60 44 C50 40 44 32 46 24 C54 26 60 34 60 44 Z" stroke="#1C1915" strokeWidth="1.2" fill="#F3E3DF" {...draw(0.7)} />
      <motion.path d="M60 36 C69 32 76 24 74 16 C66 18 60 26 60 36 Z" stroke="#1C1915" strokeWidth="1.2" fill="#EAE2D3" {...draw(0.85)} />
      <motion.circle cx="60" cy="28" r="2.6" fill="#8D2F2A" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.2, type: "spring", stiffness: 400, damping: 14 }} />
    </svg>
  );
}
