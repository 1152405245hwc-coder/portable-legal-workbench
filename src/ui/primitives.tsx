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
  | "neutral";

const TONE_CLASS: Record<BadgeTone, string> = {
  danger: "bg-[#FDF2F2] text-[#9B2226] border border-[#F5C2C2]",
  warning: "bg-[#FEF7EA] text-[#9A5B13] border border-[#F0D5A8]",
  success: "bg-[#EFF8F3] text-[#1E6B47] border border-[#BCE2CE]",
  unverified: "bg-[#F3F1EC] text-[#57534E] border border-dashed border-[#BDB5A7]",
  seal: "bg-[#F9ECEA] text-[#8D2F2A] border border-[#E8C9C5]",
  neutral: "bg-[#F4EFE6] text-[#4A433A] border border-[#E5DDD0]",
};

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
          "bg-[#8D2F2A] text-[#FFFDF9] border border-[#75231F] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_2px_6px_-1px_rgba(92,26,23,0.32)] hover:bg-[#7A2622] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_14px_-4px_rgba(92,26,23,0.42)]",
        variant === "ink" &&
          "bg-[#1B1815] text-[#FAF7F2] border border-[#14110F] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_6px_-1px_rgba(25,22,19,0.28)] hover:bg-[#2B2621]",
        variant === "secondary" &&
          "bg-[#FFFDF9] text-[#161310] border border-[#D4C9B8] shadow-[0_1px_2px_rgba(25,22,19,0.04)] hover:bg-[#F7F2EA] hover:border-[#B5A792]",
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
 * 朱砂印章：盖下时先放大、略旋转，再「压实」并晕开一圈淡墨。
 * 用于保存工作流、全部通过等「定案」时刻。
 */
export function SealStamp({ text, size = 56, className }: { text: string; size?: number; className?: string }) {
  const chars = Array.from(text).slice(0, 4);
  const grid = chars.length > 2;
  return (
    <motion.span
      aria-hidden
      initial={{ scale: 1.9, rotate: -14, opacity: 0 }}
      animate={{ scale: 1, rotate: -6, opacity: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 22, mass: 0.9 }}
      className={cn("relative inline-grid select-none place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <motion.span
        initial={{ scale: 0.6, opacity: 0.5 }}
        animate={{ scale: 1.5, opacity: 0 }}
        transition={{ duration: 0.7, ease: EASE_OUT_EXPO, delay: 0.08 }}
        className="absolute inset-0 rounded-md bg-[#8D2F2A]/25 blur-[3px]"
      />
      <span
        className={cn(
          "relative grid h-full w-full place-items-center rounded-[6px] border-[2.5px] border-[#A3362F] font-serif font-bold leading-none text-[#A3362F]",
          grid ? "grid-cols-2 gap-0 p-1" : "",
        )}
        style={{
          fontSize: grid ? size * 0.3 : size * 0.36,
          boxShadow: "inset 0 0 0 2px rgba(163,54,47,0.12)",
          backgroundColor: "rgba(163,54,47,0.04)",
        }}
      >
        {grid ? chars.map((c, i) => <span key={i} className="grid place-items-center">{c}</span>) : text}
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
