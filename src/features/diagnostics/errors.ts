export const DIAGNOSTICS_LOAD_ERROR = "Teşhis geçmişin şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const DIAGNOSTICS_AUTH = "Oturumun kapandı. Giriş yapıp listeyi yeniden aç.";

const FRIENDLY = new Set([DIAGNOSTICS_LOAD_ERROR, DIAGNOSTICS_AUTH]);

export function isFriendlyDiagnosticError(message: string): boolean {
  return FRIENDLY.has(message);
}

function errorParts(error: unknown): { code: string; blob: string } {
  if (typeof error !== "object" || error == null) {
    return { code: "", blob: "" };
  }
  const code = "code" in error && error.code != null ? String(error.code) : "";
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  const details = "details" in error && typeof error.details === "string" ? error.details : "";
  return { code, blob: `${message} ${details}` };
}

export function diagnosticFailure(error: unknown): string {
  const { code, blob } = errorParts(error);
  if (code === "PGRST301" || code === "42501" || /jwt|row-level security/i.test(blob)) {
    return DIAGNOSTICS_AUTH;
  }
  return DIAGNOSTICS_LOAD_ERROR;
}
