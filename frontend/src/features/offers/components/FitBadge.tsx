import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Fit } from "../types";

/** Wynik dopasowania do CV + dymek z tym, co masz, a czego brakuje. */
export function FitBadge({ fit: f, showProfileName }: { fit: Fit; showProfileName: boolean }) {
  const tone = f.score >= 70 ? "hi" : f.score >= 45 ? "mid" : "lo";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={cn("cursor-help rounded-md border px-2 py-0.5 text-[12.5px] whitespace-nowrap text-muted-foreground",
          tone === "hi" && "border-primary bg-accent")}>
          <b className={cn("text-[13.5px] tabular-nums",
            tone === "hi" ? "text-primary" : tone === "mid" ? "text-star" : "text-muted-foreground")}>{f.score}%</b>{" "}
          {showProfileName ? f.profile_name : "dopasowania"}
        </div>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-sm text-left">
        <div className="grid gap-1">
          <div className="font-semibold">Profil: {f.profile_name}</div>
          {f.matched.length > 0 && <div>✓ masz: {f.matched.join(", ")}</div>}
          {f.missing.length > 0 && <div>✗ brakuje: {f.missing.join(", ")}</div>}
          {!f.matched.length && !f.missing.length && <div>brak listy technologii – liczone z tytułu i poziomu</div>}
          {f.level && <div>poziom oferty: {f.level}</div>}
          {f.req_years != null && <div>wymagane doświadczenie: {f.req_years} lat</div>}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
