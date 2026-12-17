import { describe, expect, it } from "vitest";
import {
  findPlaceholderNames,
  remaskPlaceholders,
  resolvePlaceholders,
} from "./keywordPlaceholders.js";

describe("findPlaceholderNames", () => {
  it("finds a placeholder nested inside arrays and objects", () => {
    const record = {
      name: "My Action",
      secrets: [{ name: "MGMT_CLIENT_SECRET", value: "##MGMT_CLIENT_SECRET##" }],
    };

    expect(findPlaceholderNames(record)).toEqual(new Set(["MGMT_CLIENT_SECRET"]));
  });

  it("finds multiple distinct placeholders, including more than one in the same string", () => {
    const record = { url: "https://example.com/##PATH_TOKEN##?key=##API_KEY##" };

    expect(findPlaceholderNames(record)).toEqual(new Set(["PATH_TOKEN", "API_KEY"]));
  });

  it("returns an empty set when nothing matches the pattern", () => {
    expect(findPlaceholderNames({ name: "Plain App" })).toEqual(new Set());
  });
});

describe("resolvePlaceholders", () => {
  it("replaces a placeholder with its env value", () => {
    const record = { secret: "##CAPTCHA_SECRET##" };

    const { resolved, values } = resolvePlaceholders(
      record,
      { CAPTCHA_SECRET: "real-secret-value" },
      "attack-protection/captcha"
    );

    expect(resolved).toEqual({ secret: "real-secret-value" });
    expect(values).toEqual(new Map([["CAPTCHA_SECRET", "real-secret-value"]]));
  });

  it("replaces a placeholder embedded inside a larger string", () => {
    const record = { url: "https://hooks.slack.com/services/##SLACK_TOKEN##" };

    const { resolved } = resolvePlaceholders(
      record,
      { SLACK_TOKEN: "T000/B000/XYZ" },
      "log-streams/Slack"
    );

    expect(resolved).toEqual({
      url: "https://hooks.slack.com/services/T000/B000/XYZ",
    });
  });

  it("leaves a record with no placeholders untouched", () => {
    const record = { name: "Plain App" };

    const { resolved, values } = resolvePlaceholders(record, {}, "clients/Plain App");

    expect(resolved).toEqual(record);
    expect(values.size).toBe(0);
  });

  it("throws, naming the source and the missing var, when the env var isn't set", () => {
    const record = { secret: "##CAPTCHA_SECRET##" };

    expect(() => resolvePlaceholders(record, {}, "attack-protection/captcha")).toThrow(
      /"attack-protection\/captcha".*"##CAPTCHA_SECRET##".*"CAPTCHA_SECRET"/
    );
  });

  it("throws when the env var is set but blank", () => {
    const record = { secret: "##CAPTCHA_SECRET##" };

    expect(() =>
      resolvePlaceholders(record, { CAPTCHA_SECRET: "" }, "attack-protection/captcha")
    ).toThrow(/"CAPTCHA_SECRET"/);
  });
});

describe("remaskPlaceholders", () => {
  it("replaces a resolved value echoed back in a response with its placeholder again", () => {
    const apiResponse = { secret: "real-secret-value", name: "captcha" };

    const masked = remaskPlaceholders(
      apiResponse,
      new Map([["CAPTCHA_SECRET", "real-secret-value"]])
    );

    expect(masked).toEqual({ secret: "##CAPTCHA_SECRET##", name: "captcha" });
  });

  it("re-masks a value embedded inside a larger returned string", () => {
    const apiResponse = { url: "https://hooks.slack.com/services/T000/B000/XYZ" };

    const masked = remaskPlaceholders(
      apiResponse,
      new Map([["SLACK_TOKEN", "T000/B000/XYZ"]])
    );

    expect(masked).toEqual({ url: "https://hooks.slack.com/services/##SLACK_TOKEN##" });
  });

  it("is a no-op when nothing was resolved", () => {
    const apiResponse = { name: "Plain App" };

    expect(remaskPlaceholders(apiResponse, new Map())).toEqual(apiResponse);
  });

  it("doesn't touch unrelated fields that don't contain a resolved value", () => {
    const apiResponse = { secret: "real-secret-value", other: "unrelated" };

    const masked = remaskPlaceholders(
      apiResponse,
      new Map([["CAPTCHA_SECRET", "real-secret-value"]])
    );

    expect(masked.other).toBe("unrelated");
  });
});
