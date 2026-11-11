import type { ReactNode } from "react";
import { Separator } from "@/shared/components/ui/separator";
import { Switch } from "@/shared/components/ui/switch";
import { cn } from "@/shared/lib/utils";

/** Sekcja ustawień z nagłówkiem i separatorem. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <Separator />
      <h3 className="text-sm font-semibold">
        {title} {hint && <small className="text-sm font-normal text-muted-foreground">– {hint}</small>}
      </h3>
      {children}
    </section>
  );
}

/** Pole formularza: <label> obejmujący nazwę, podpowiedź i kontrolkę (powiązanie bez id). */
export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid content-start gap-1.5 text-sm", className)}>
      <span className="font-semibold">{label}</span>
      {hint && <small className="text-xs text-muted-foreground">{hint}</small>}
      {children}
    </label>
  );
}

/** Przełącznik z etykietą. */
export function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 text-sm">
      <Switch checked={checked} onCheckedChange={onChange} /> {label}
    </label>
  );
}
