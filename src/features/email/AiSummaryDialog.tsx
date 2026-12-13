import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { buildMaskedSummaryPrompt, unmaskSensitiveText } from "../../lib/piiMasker";
import { useUiStore } from "../../stores/uiStore";
import type { EmailDigest } from "../../types/domain";
import { usePrivacyAiSettings, useSaveAiSummary } from "./useEmailDigests";

export interface AiSummaryDialogProps {
  digest: EmailDigest;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AiSummaryDialog({ digest, open, onOpenChange }: AiSummaryDialogProps) {
  const { data: settings } = usePrivacyAiSettings();
  const saveAiSummary = useSaveAiSummary();
  const openSettings = useUiStore((s) => s.openSettings);
  const [pastedSummary, setPastedSummary] = useState("");
  const [byokResult, setByokResult] = useState<string | null>(null);
  const [apiKeyMissing, setApiKeyMissing] = useState(false);
  const [byokBusy, setByokBusy] = useState(false);

  useEffect(() => {
    setPastedSummary("");
    setByokResult(null);
    setApiKeyMissing(false);
  }, [open, digest.id]);

  const mode = settings?.mode ?? "copy";
  const provider = settings?.provider ?? "gemini";
  const customKeywords = settings?.customKeywords ?? [];

  const { prompt, mask } = useMemo(
    () =>
      buildMaskedSummaryPrompt({
        senderName: digest.senderName,
        subject: digest.subject,
        body: digest.cleanedBody || digest.extractiveSummary,
        customKeywords,
      }),
    [digest.cleanedBody, digest.extractiveSummary, digest.senderName, digest.subject, customKeywords],
  );

  const maskedSummary = useMemo(() => {
    const parts = [
      `${mask.stats.emails} email`,
      `${mask.stats.amounts} nominal`,
      `${mask.stats.keywords} entitas`,
    ];
    if (mask.stats.phones > 0) {
      parts.push(`${mask.stats.phones} telepon`);
    }
    return `${parts.join(", ")} disamarkan`;
  }, [mask.stats]);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("Prompt tersamar disalin");
    } catch {
      toast.error("Gagal menyalin prompt tersamar");
    }
  };

  const handlePasteAndSave = async () => {
    const pasted = pastedSummary.trim();
    if (!pasted) return;
    const summary = unmaskSensitiveText(pasted, mask.replacements);
    try {
      await saveAiSummary.mutateAsync({ digestId: digest.id, summary });
      toast.success("Ringkasan AI tersimpan");
      onOpenChange(false);
    } catch {
      toast.error("Gagal menyimpan ringkasan AI");
    }
  };

  const isApiKeyMissingError = (error: unknown): boolean =>
    error === "API_KEY_MISSING" ||
    (typeof error === "string" && error.includes("API_KEY_MISSING")) ||
    (error instanceof Error && error.message.includes("API_KEY_MISSING"));

  const handleSummarizeWithAi = async () => {
    setApiKeyMissing(false);
    setByokBusy(true);
    try {
      const response = await invoke<string>("summarize_masked_email", {
        provider,
        // Gemini: Rust memasang systemInstruction + schema JSON sendiri; OpenAI tetap butuh prompt lengkap.
        maskedPrompt: provider === "gemini" ? mask.maskedText : prompt,
      });
      if (response === "API_KEY_MISSING") {
        setApiKeyMissing(true);
        return;
      }
      const summary = unmaskSensitiveText(response, mask.replacements);
      setByokResult(summary);
      await saveAiSummary.mutateAsync({ digestId: digest.id, summary });
      toast.success("Ringkasan AI tersimpan");
    } catch (error) {
      if (isApiKeyMissingError(error)) {
        setApiKeyMissing(true);
      } else {
        toast.error("Gagal meringkas dengan AI");
      }
    } finally {
      setByokBusy(false);
    }
  };

  const handleOpenSettings = () => {
    onOpenChange(false);
    openSettings("integrations");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Ringkas AI"
      description="Data sensitif disamarkan di perangkat sebelum prompt keluar."
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-forest-muted">{maskedSummary}</p>

        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-forest">Pratinjau teks tersamar</span>
          <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-[var(--radius-control)] border border-sand bg-sage-soft/40 px-3 py-2 text-sm text-forest">
            {mask.maskedText}
          </pre>
        </div>

        {mode === "copy" ? (
          <>
            <div>
              <Button variant="primary" onClick={() => void handleCopyPrompt()}>
                Salin Prompt Tersamar
              </Button>
            </div>
            <label htmlFor="ai-summary-paste" className="flex flex-col gap-1">
              <span className="text-sm font-medium text-forest">Tempel hasil ringkasan di sini</span>
              <textarea
                id="ai-summary-paste"
                value={pastedSummary}
                rows={4}
                onChange={(event) => setPastedSummary(event.target.value)}
                placeholder="Tempel hasil ringkasan di sini"
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 py-2 text-sm text-forest placeholder:text-forest-muted"
              />
            </label>
            <div>
              <Button
                variant="primary"
                disabled={!pastedSummary.trim() || saveAiSummary.isPending}
                onClick={() => void handlePasteAndSave()}
              >
                Buka Samaran &amp; Simpan
              </Button>
            </div>
          </>
        ) : (
          <>
            <div>
              <Button
                variant="primary"
                disabled={byokBusy || saveAiSummary.isPending}
                onClick={() => void handleSummarizeWithAi()}
              >
                Ringkas dengan AI
              </Button>
            </div>
            {apiKeyMissing ? (
              <p role="alert" className="text-sm text-danger">
                Kunci API belum diatur.{" "}
                <button
                  type="button"
                  onClick={handleOpenSettings}
                  className="font-medium text-forest underline underline-offset-2 hover:text-forest-muted"
                >
                  Buka Settings Integrasi
                </button>
              </p>
            ) : null}
            {byokResult ? (
              <div className="rounded-[var(--radius-control)] bg-sage-soft/60 px-3 py-2">
                <p className="text-[10px] font-medium text-forest">Ringkasan AI</p>
                <p className="whitespace-pre-line text-sm text-forest">{byokResult}</p>
              </div>
            ) : null}
          </>
        )}
      </div>
    </Dialog>
  );
}
