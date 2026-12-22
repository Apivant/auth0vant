import type { Request, Response } from "express";

import { renderAppPasswordPage } from "./render.js";

export function handleAppPasswordPage({ response }: { response: Response }): void {
  response.send(renderAppPasswordPage({}));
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
  const password = (request.body as Record<string, string>).password;
  if (password !== appPassword) {
    response.status(401).send(renderAppPasswordPage({ error: "Incorrect password." }));
    return;
  }

  request.session.appAuthenticated = true;
  response.redirect("/");
}
