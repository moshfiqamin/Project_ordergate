"use client";
// Tiny toast system: wrap the app in <ToastProvider>, then call useToast()(kind, title, text).
import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle, WarningCircle, XCircle } from "@phosphor-icons/react";

type Kind = "good" | "warn" | "crit";
type Item = { id: number; kind: Kind; title: string; text?: string };
const Ctx = createContext<(kind: Kind, title: string, text?: string) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const push = useCallback((kind: Kind, title: string, text?: string) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, kind, title, text }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4800);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toast-host" role="status" aria-live="polite">
        {items.map((t) => {
          const Icon = t.kind === "good" ? CheckCircle : t.kind === "warn" ? WarningCircle : XCircle;
          return (
            <div key={t.id} className={`og-toast og-toast--${t.kind}`}>
              <Icon className="ic" weight="fill" size={16} />
              <div><div className="og-toast-t">{t.title}</div>{t.text && <div className="og-toast-s">{t.text}</div>}</div>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
