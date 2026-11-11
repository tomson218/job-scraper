import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/components/ui/dialog";
import { Textarea } from "@/shared/components/ui/textarea";
import { usePatchOffer } from "@/features/offers/api/mutations";
import type { Filters } from "@/features/offers/types";
import type { Offer } from "@/features/offers/types";

export function NoteDialog({ offer, filters, onClose }: { offer: Offer | null; filters: Filters; onClose: () => void }) {
  const patch = usePatchOffer(filters);
  const [text, setText] = useState("");
  useEffect(() => setText(offer?.note ?? ""), [offer]);

  const save = () => {
    if (!offer) return;
    patch.mutate({ uid: offer.uid, patch: { note: text.trim() } }, {
      onSuccess: () => { toast.success("Notatka zapisana"); onClose(); },
      onError: (e) => toast.error("Nie zapisano: " + e.message),
    });
  };

  return (
    <Dialog open={!!offer} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <DialogHeader>
            <DialogTitle>Notatka</DialogTitle>
            <DialogDescription className="line-clamp-2">{offer?.title}</DialogDescription>
          </DialogHeader>
          <Textarea rows={6} className="field-sizing-fixed" autoFocus value={text} onChange={(e) => setText(e.target.value)}
            placeholder="np. wysłane CV 05.11, rozmowa w piątek, kontakt: …" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Anuluj</Button>
            <Button type="submit" disabled={patch.isPending}>Zapisz</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
