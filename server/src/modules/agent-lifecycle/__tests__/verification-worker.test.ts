import { describe, expect, it, vi } from "vitest";
import { createLifecycleWorker } from "../application/worker.js";
import type { LifecycleAgent, LifecycleDriver, LifecycleStore } from "../application/ports.js";

const agent: LifecycleAgent = {
  id: "agent-verify", companyId: "company-verify", lifecycleState: "verifying", lifecycleVersion: 4,
  lifecycleRequiredPluginIds: [], lifecycleError: null,
  lifecycleOperation: { id: "operation-verify", hostComplete: false, completedPluginIds: [], attempts: 0,
    verificationRequestId: "verification-verify" },
};

function storeFor(claim: () => Promise<LifecycleAgent | null>): LifecycleStore {
  return {
    get: async () => agent, change: async () => agent, claim, renew: async () => true,
    setRequiredPlugins: async () => true, completeHost: async () => true, completePlugin: async () => true,
    defer: async () => false, pending: async () => [],
  };
}

describe("durable verification worker requests", () => {
  it("coalesces concurrent local requests for one agent", async () => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let claims = 0;
    const runHost = vi.fn(async () => { await gate; return "complete" as const; });
    const driver: LifecycleDriver = { requiredPluginIds: async () => [], runHost, runPlugin: async () => "complete" };
    const worker = createLifecycleWorker(storeFor(async () => ++claims === 1 ? agent : null), driver, () => {});
    const first = worker.process(agent.id);
    const duplicate = worker.process(agent.id);
    release();
    await Promise.all([first, duplicate]);
    expect(runHost).toHaveBeenCalledTimes(1);
  });

  it("aborts the owned verification when its durable request is cancelled", async () => {
    let markStarted!: () => void;
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    let claims = 0;
    const driver: LifecycleDriver = {
      requiredPluginIds: async () => [],
      runHost: async (_agent, signal) => {
        markStarted();
        await new Promise<void>((_resolve, reject) => signal!.addEventListener("abort", () => reject(
          Object.assign(new Error("cancelled"), { code: "ABORT_ERR" })), { once: true }));
        return "complete";
      },
      runPlugin: async () => "complete",
    };
    const worker = createLifecycleWorker(storeFor(async () => ++claims === 1 ? agent : null), driver, () => {});
    const request = worker.process(agent.id);
    await started;
    expect(worker.cancel(agent.id)).toBe(true);
    await request;
  });
});
