import { describe, expect, it } from "vitest";
import type { AdapterEnvironmentTestResult } from "@paperclipai/adapter-utils";
import { harnessVerificationDiagnostics } from "../harness-verification-diagnostics.js";

describe("harness verification diagnostics", () => {
  it("retains actionable failed checks while redacting credentials and bounding output", () => {
    const result = {
      adapterType: "opencode_local",
      status: "fail",
      checks: [
        { code: "opencode_hello_probe_process_failed", level: "error", message: "OpenCode could not use Authorization: Bearer fixture-token-value", detail: "provider rejected api_key=sk-fixturecredential12345", retryable: false },
        { code: "opencode_hello_probe_usage", level: "info", message: "usage was not returned", detail: "not a failure" },
      ],
    } as unknown as AdapterEnvironmentTestResult;

    const diagnostics = harnessVerificationDiagnostics(result);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({ code: "opencode_hello_probe_process_failed", level: "error", retryable: false });
    expect(diagnostics[0]?.message).toContain("OpenCode could not use");
    expect(JSON.stringify(diagnostics)).not.toContain("fixture-token-value");
    expect(JSON.stringify(diagnostics)).not.toContain("sk-fixturecredential12345");
    expect(diagnostics[0]?.detail?.length).toBeLessThanOrEqual(800);
  });

  it("returns only relevant probe checks when no check is marked failed", () => {
    const result = {
      adapterType: "opencode_local",
      status: "warn",
      checks: [
        { code: "ssh_host_key_verified", level: "info", message: "Host key verified" },
        { code: "opencode_hello_probe_unexpected_output", level: "info", message: "Probe output did not match", detail: "expected acknowledgement" },
      ],
    } as unknown as AdapterEnvironmentTestResult;
    expect(harnessVerificationDiagnostics(result).map(check => check.code)).toEqual(["opencode_hello_probe_unexpected_output"]);
  });
});
