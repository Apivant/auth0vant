import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { applyErrorPageMode, resolveErrorPageUrl } from "./errorPageUrlResolver.js";

describe("errorPageUrlResolver", () => {
  let dir: string;
  let originalCwd: string;

  afterEach(async () => {
    process.chdir(originalCwd);
    await rm(dir, { recursive: true, force: true });
  });

  async function chdirWithProjectConfig(config?: Record<string, unknown>): Promise<void> {
    originalCwd = process.cwd();
    dir = await mkdtemp(join(tmpdir(), "error-page-url-resolver-test-"));
    if (config) {
      await writeFile(join(dir, ".auth0vant.json"), JSON.stringify(config));
    }
    process.chdir(dir);
  }

  describe("resolveErrorPageUrl", () => {
    it("derives the url from deployed_app_base_url", async () => {
      await chdirWithProjectConfig({
        deployed_app_base_url: "https://my-demo.onrender.com",
      });

      expect(resolveErrorPageUrl("/tenants/apivant-demo-00")).toBe(
        "https://my-demo.onrender.com/error-page"
      );
    });

    it("throws a clear error when no deployed_app_base_url is configured", async () => {
      await chdirWithProjectConfig();

      expect(() => resolveErrorPageUrl("/tenants/apivant-demo-00")).toThrow(
        /deployed_app_base_url/
      );
    });
  });

  describe("applyErrorPageMode", () => {
    it("keeps html as-is and strips any stale url, when html is present (liquid mode)", async () => {
      await chdirWithProjectConfig({
        deployed_app_base_url: "https://my-demo.onrender.com",
      });

      const result = applyErrorPageMode("/tenants/apivant-demo-00", {
        html: "<html>...</html>",
        show_log_link: true,
        url: "https://stale.example.com",
      });

      expect(result).toEqual({ html: "<html>...</html>", show_log_link: true });
    });

    it("derives url fresh and strips html, when html is absent (url mode)", async () => {
      await chdirWithProjectConfig({
        deployed_app_base_url: "https://my-demo.onrender.com",
      });

      const result = applyErrorPageMode("/tenants/apivant-demo-00", {
        show_log_link: true,
      });

      expect(result).toEqual({
        show_log_link: true,
        url: "https://my-demo.onrender.com/error-page",
      });
    });

    it("throws when in url mode but no deployed_app_base_url is configured", async () => {
      await chdirWithProjectConfig();

      expect(() =>
        applyErrorPageMode("/tenants/apivant-demo-00", { show_log_link: true })
      ).toThrow(/deployed_app_base_url/);
    });
  });
});
