import type { ButtonHTMLAttributes, ReactNode } from "react";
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
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  return (
    <button
      type={props.type ?? "button"}
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed",
        size === "sm" ? "h-8 px-3 text-xs" : "h-9.5 px-4 text-[13px]",
        variant === "primary" && "bg-[#8D2F2A] text-[#FFFDF9] border border-[#8D2F2A] hover:bg-[#73221E] hover:border-[#73221E]",
        variant === "secondary" && "bg-[#FFFDF9] text-[#1C1915] border border-[#CFC4B2] hover:bg-[#F4EFE6] hover:border-[#B5A792]",
        variant === "ghost" && "bg-transparent text-[#4A433A] border border-transparent hover:bg-[#EFE9DF] hover:text-[#1C1915]",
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
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#1C1915]/30 backdrop-blur-[1.5px] transition-opacity duration-200" />
        <Dialog.Content
          className="fixed top-0 right-0 z-50 flex h-full w-full max-w-[560px] flex-col bg-[#FFFDF9] border-l border-[#E5DDD0] shadow-2xl focus:outline-none"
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
