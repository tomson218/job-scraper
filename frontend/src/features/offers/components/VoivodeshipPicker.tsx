import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CheckField } from "@/components/CheckField";
import { useMeta } from "@/features/meta";
import { cn } from "@/lib/utils";
import type { Filters } from "../filters/model";
import { toggle } from "../lib/toggle";

interface Props {
  filters: Filters;
  update: (p: Partial<Filters>) => void;
}

/** Filtr województw: popover z listą, skrót „moje regiony”. */
export function VoivodeshipPicker({ filters: f, update }: Props) {
  const { data: meta } = useMeta();
  const names = Object.fromEntries(meta?.voivodeships ?? []);
  const byVoi = meta?.stats.by_voivodeship ?? {};
  const mine = meta?.my_voivodeships ?? [];
  const sel = f.voi.map((v) => names[v] ?? v);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("bg-card", sel.length && "border-primary bg-accent")}>
          <span className="font-semibold">Województwo</span>
          <span className="text-muted-foreground">
            {!sel.length ? "wszystkie" : sel.length <= 2 ? sel.join(", ") : `${sel.length} wybrane`}
          </span>
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[440px] max-w-[calc(100vw-2rem)]">
        <div className="mb-2 flex gap-3">
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => update({ voi: mine })}>moje regiony</Button>
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => update({ voi: [] })}>wyczyść</Button>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-1.5">
          {meta?.voivodeships.map(([k, label]) => (
            <CheckField key={k} checked={f.voi.includes(k)} onChange={() => update({ voi: toggle(f.voi, k) })}
              label={<>
                <span className={cn(mine.includes(k) && "font-semibold")}>{label}</span>
                {byVoi[k] ? <span className="text-xs text-muted-foreground">{byVoi[k]}</span> : null}
              </>} />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
