import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { X } from "lucide-react";

export type BadgeTone =
  | "danger"
  | "warning"
  | "success"
  | "unverified"
  | "brand"
  | "neutral";

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return <span className={`plw-badge plw-badge-${tone}`}>{children}</span>;
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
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
      className={`plw-btn plw-btn-${variant} plw-btn-${size} ${className}`.trim()}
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
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="plw-sheet-backdrop" onClick={onClose}>
      <aside
        className="plw-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plw-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="plw-sheet-head">
          <div className="plw-sheet-head-text">
            <h2 id="plw-sheet-title">{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button
            type="button"
            className="plw-icon-btn"
            aria-label="关闭"
            onClick={onClose}
          >
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>
        <div className="plw-sheet-body">{children}</div>
        {footer ? <div className="plw-sheet-foot">{footer}</div> : null}
      </aside>
    </div>
  );
}
