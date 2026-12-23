import type { Request, Response } from "express";

import { renderAppPasswordPage } from "./render.js";

// Only accept a same-origin, path-absolute return_to - anything else (an absolute URL, or a
// protocol-relative "//evil.com") would let this redirect off-site after a correct password.
function sanitizeReturnTo(value: unknown): string {
  if (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("://")
  ) {
    return value;
  }
  return "/";
}

export function handleAppPasswordPage({
  request,
  response,
}: {
  request: Request;
  response: Response;
}): void {
  const returnTo = sanitizeReturnTo(request.query.return_to);
  response.send(renderAppPasswordPage({ returnTo: returnTo !== "/" ? returnTo : undefined }));
}

export function handleAppPasswordSubmit({
  request,
  response,
  appPassword,
}: {
  request: Request;
  response: Response;
  appPassword: string;
}): void {
  const body = request.body as Record<string, string>;
  const returnTo = sanitizeReturnTo(body.return_to);
  if (body.password !== appPassword) {
    response
      .status(401)
      .send(
        renderAppPasswordPage({
          error: "Incorrect password.",
          returnTo: returnTo !== "/" ? returnTo : undefined,
        })
      );
    return;
  }

  request.session.appAuthenticated = true;
  response.redirect(returnTo);
}
