import { afterEach, describe, expect, it, vi } from "vitest";
import { convertLifetimesToMinutes } from "./lifetimes.js";

describe("convertLifetimesToMinutes", () => {
  const originalAuthZeroLog = process.env.AUTH0_LOG;

  afterEach(() => {
    if (originalAuthZeroLog === undefined) {
      delete process.env.AUTH0_LOG;
    } else {
      process.env.AUTH0_LOG = originalAuthZeroLog;
    }
  });

  it("converts every hours field present to its minutes sibling", () => {
    const result = convertLifetimesToMinutes(
      {
        session_lifetime: 8760,
        idle_session_lifetime: 0.0333,
        ephemeral_session_lifetime: 1,
        idle_ephemeral_session_lifetime: 0.5,
      },
      "test"
    );

    expect(result).toEqual({
      session_lifetime_in_minutes: 525600,
      idle_session_lifetime_in_minutes: 2,
      ephemeral_session_lifetime_in_minutes: 60,
      idle_ephemeral_session_lifetime_in_minutes: 30,
    });
  });

  it("leaves other fields untouched and doesn't mutate the original object", () => {
    const original = { friendly_name: "Apivant", session_lifetime: 8760 };

    const result = convertLifetimesToMinutes(original, "test");

    expect(result).toEqual({
      friendly_name: "Apivant",
      session_lifetime_in_minutes: 525600,
    });
    expect(original).toEqual({ friendly_name: "Apivant", session_lifetime: 8760 });
  });

  it("returns an equivalent object when no lifetime fields are present", () => {
    expect(convertLifetimesToMinutes({ friendly_name: "Apivant" }, "test")).toEqual({
      friendly_name: "Apivant",
    });
  });

  it("logs nothing by default (AUTH0_LOG not set to debug)", () => {
    delete process.env.AUTH0_LOG;
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    convertLifetimesToMinutes({ session_lifetime: 8760 }, "test");

    expect(logSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it("logs each converted field when AUTH0_LOG=debug", () => {
    process.env.AUTH0_LOG = "debug";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    convertLifetimesToMinutes(
      { session_lifetime: 8760, idle_session_lifetime: 0.0333 },
      "test"
    );

    expect(logSpy).toHaveBeenCalledTimes(2);
    logSpy.mockRestore();
  });
});
