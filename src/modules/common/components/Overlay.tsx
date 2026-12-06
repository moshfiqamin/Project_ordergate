"use client";
// Modal and Drawer built on the og- overlay look. Close on Escape or scrim click.
// Same path in and out (drawer slides from the right) per the design-craft rules.
import { useEffect } from "react";
import { X } from "@phosphor-icons/react";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
}

export function Modal({ title, subtitle, onClose, children, footer, wide }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean;
}) {
  useEscape(onClose);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-label={title} style={wide ? { maxWidth: 720 } : undefined}>
        <div className="og-modal-head">
          <div className="og-grow"><h2 className="og-h2">{title}</h2>{subtitle && <p className="og-small og-faint" style={{ marginTop: 2 }}>{subtitle}</p>}</div>
          <button className="og-icon-btn" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <div className="og-modal-body">{children}</div>
        {footer && <div className="og-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ title, subtitle, onClose, children, footer }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
}) {
  useEscape(onClose);
  return (
    <>
      <div className="modal-backdrop" style={{ zIndex: 80 }} onMouseDown={onClose} />
      <aside className="drawer-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="og-drawer-head">
          <div className="og-grow"><h2 className="og-h2">{title}</h2>{subtitle && <p className="og-small og-faint">{subtitle}</p>}</div>
          <button className="og-icon-btn" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <div className="og-drawer-body">{children}</div>
        {footer && <div className="og-drawer-foot">{footer}</div>}
      </aside>
    </>
  );
}
