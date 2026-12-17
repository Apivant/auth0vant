import { describe, expect, it, vi } from "vitest";
import { printCliError } from "./ui.js";
import { ManagementApiError } from "./management-api/api-client.js";

describe("printCliError", () => {
  it("prints a ManagementApiError's message plus any extra data beyond message", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new ManagementApiError(
      404,
      "GET /clients/abc123",
      "The client does not exist",
      {
        statusCode: 404,
        error: "Not Found",
        message: "The client does not exist",
        errorCode: "inexistent_client",
      }
    );

    printCliError(error);

    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining(error.message));
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        JSON.stringify(
          { statusCode: 404, error: "Not Found", errorCode: "inexistent_client" },
          null,
          2
        )
      )
    );
    errorSpy.mockRestore();
  });

  it("prints only the message when a ManagementApiError carries no extra data", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new ManagementApiError(
      404,
      "GET /clients/abc123",
      "The client does not exist"
    );

    printCliError(error);

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining(error.message));
    errorSpy.mockRestore();
  });

  it("prints a plain Error's message", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    printCliError(new Error("something broke"));

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("something broke"));
    errorSpy.mockRestore();
  });

  it("prints a non-Error value by coercing it to a string", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    printCliError("just a string");

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("just a string"));
    errorSpy.mockRestore();
  });
});
