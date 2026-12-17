import { afterEach, describe, expect, it, vi } from "vitest";
import { removeUnwritableTenantFlags } from "./flags.js";

describe("removeUnwritableTenantFlags", () => {
  const originalAuthZeroLog = process.env.AUTH0_LOG;

  afterEach(() => {
    if (originalAuthZeroLog === undefined) {
      delete process.env.AUTH0_LOG;
    } else {
      process.env.AUTH0_LOG = originalAuthZeroLog;
    }
  });

  it("keeps allowed flags and strips the rest", () => {
    const result = removeUnwritableTenantFlags(
      {
        enable_sso: true,
        disable_impersonation: true,
        allow_changing_enable_sso: true,
      },
      "test"
    );

    expect(result).toEqual({ enable_sso: true });
  });

  it("returns an equivalent object when every flag is allowed", () => {
    expect(removeUnwritableTenantFlags({ enable_sso: true }, "test")).toEqual({
      enable_sso: true,
    });
  });

  it("logs nothing by default (AUTH0_LOG not set to debug)", () => {
    delete process.env.AUTH0_LOG;
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    removeUnwritableTenantFlags({ disable_impersonation: true }, "test");

    expect(logSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it("logs each stripped flag when AUTH0_LOG=debug", () => {
    process.env.AUTH0_LOG = "debug";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    removeUnwritableTenantFlags(
      { disable_impersonation: true, allow_changing_enable_sso: true },
      "test"
    );

    expect(logSpy).toHaveBeenCalledTimes(2);
    logSpy.mockRestore();
  });
});
