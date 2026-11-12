// PUT /api/config – zapis ustawień (tylko podane pola; np. sama strona CV wysyła tylko cv_profiles).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateOfferData } from "@/features/offers/api/keys";
import { configKeys } from "@/features/settings/api/keys";
import type { Config, ConfigUpdate } from "@/features/settings/types";
import { http } from "@/shared/lib/http";

export function saveConfig(update: ConfigUpdate): Promise<Config> {
  return http.put<Config>("/config", update).then((r) => r.data);
}

export function useSaveConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveConfig,
    onSuccess: (cfg) => {
      qc.setQueryData(configKeys.all, cfg);
      return invalidateOfferData(qc); // profile CV, regiony, portale wpływają na listę i liczniki
    },
  });
}
