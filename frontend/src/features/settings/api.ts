import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateOfferData } from "@/features/offers/api/keys";
import { http } from "@/shared/lib/http";
import type { Config, ConfigUpdate, CvUploadResult } from "@/features/settings/types";

export const settingsApi = {
  get: () => http.get<Config>("/config").then((r) => r.data),
  save: (cfg: ConfigUpdate) => http.put<Config>("/config", cfg).then((r) => r.data),
  extractCvSkills: (text: string) => http.post<{ skills: string[] }>("/cv/extract", { text }).then((r) => r.data),

  uploadCvFile: (profileId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return http.post<CvUploadResult>(`/cv/${encodeURIComponent(profileId)}/file`, form).then((r) => r.data);
  },
  deleteCvFile: (profileId: string) =>
    http.delete<{ deleted: boolean }>(`/cv/${encodeURIComponent(profileId)}/file`).then((r) => r.data),
};

/** Link do pobrania pliku CV profilu (zwykły <a download>, nie XHR). */
export const cvFileUrl = (profileId: string) => http.getUri({ url: `/cv/${encodeURIComponent(profileId)}/file` });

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

export function useUploadCvFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ profileId, file }: { profileId: string; file: File }) => settingsApi.uploadCvFile(profileId, file),
    onSuccess: () => invalidateOfferData(qc), // dopasowanie i „ma plik” przy ofertach
  });
}

export function useDeleteCvFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.deleteCvFile,
    onSuccess: () => invalidateOfferData(qc),
  });
}

/** Wklejona treść CV -> umiejętności rozpoznane przez backend. */
export const useCvExtract = () =>
  useMutation({ mutationFn: settingsApi.extractCvSkills });
