import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateOfferData } from "@/features/offers/api/keys";
import { http } from "@/lib/http";
import type { Config, ConfigUpdate } from "./types";

export const settingsApi = {
  get: () => http.get<Config>("/config").then((r) => r.data),
  save: (cfg: ConfigUpdate) => http.put<Config>("/config", cfg).then((r) => r.data),
  extractCvSkills: (text: string) => http.post<{ skills: string[] }>("/cv/extract", { text }).then((r) => r.data),
};

export const configKeys = {
  all: ["config"] as const,
};

/** Świeży config przy każdym otwarciu ustawień (staleTime: 0). */
export const useConfig = (enabled = true) =>
  useQuery({ queryKey: configKeys.all, queryFn: settingsApi.get, enabled, staleTime: 0 });

export function useSaveConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.save,
    onSuccess: (cfg) => {
      qc.setQueryData(configKeys.all, cfg);
      return invalidateOfferData(qc); // profile CV, regiony, portale wpływają na listę i liczniki
    },
  });
}

/** Wklejona treść CV -> umiejętności rozpoznane przez backend. */
export const useCvExtract = () =>
  useMutation({ mutationFn: settingsApi.extractCvSkills });
