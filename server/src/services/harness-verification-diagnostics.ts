import { redactDiagnosticText } from "@paperclipai/adapter-utils";
import type { AdapterEnvironmentTestResult } from "@paperclipai/adapter-utils";

export interface HarnessVerificationDiagnostic {
  code: string;
  level: "warn" | "error";
  message: string;
  detail?: string;
  retryable?: boolean;
}

const safeText = (value: string, maxLength: number) => redactDiagnosticText(value)
  .replace(/[\u0000-\u001f\u007f]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .slice(0, maxLength);

/** Keep failed check context while redacting credentials and bounding stored text. */
export function harnessVerificationDiagnostics(result: AdapterEnvironmentTestResult): HarnessVerificationDiagnostic[] {
  const failed = result.checks.filter(check => check.level === "error" || check.level === "warn");
  const relevant = failed.length
    ? failed
    : result.checks.filter(check => /hello_probe|model|provider|auth|command|environment/i.test(check.code));
  return relevant.slice(0, 12).map(check => ({
    code: safeText(check.code, 100).replace(/[^a-zA-Z0-9_.:-]/g, "_"),
    level: check.level === "warn" ? "warn" : "error",
    message: safeText(check.message, 400) || "The execution configuration check did not pass.",
    ...(check.detail ? { detail: safeText(check.detail, 800) } : {}),
    ...(typeof check.retryable === "boolean" ? { retryable: check.retryable } : {}),
  }));
}
