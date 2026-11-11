import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** Sekcja ustawień z nagłówkiem i separatorem. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <Separator />
      <h3 className="text-sm font-semibold">
        {title} {hint && <span className="font-normal text-muted-foreground">– {hint}</span>}
      </h3>
      {children}
    </section>
  );
}

/** Pole formularza: etykieta, podpowiedź, kontrolka. */
export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label className="font-semibold">{label}</Label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

/** Przełącznik z etykietą. */
export function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Label className="flex items-center gap-2.5 font-normal">
      <Switch checked={checked} onCheckedChange={onChange} /> {label}
    </Label>
  );
}
