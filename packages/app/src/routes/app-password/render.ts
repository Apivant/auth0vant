function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function renderAppPasswordPage({
  error,
  returnTo,
}: {
  error?: string;
  returnTo?: string;
}): string {
  const errorBlock = error ? `<p style="color:#b00020">${error}</p>` : "";
  const returnToInput = returnTo
    ? `<input type="hidden" name="return_to" value="${escapeHtmlAttribute(returnTo)}">`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Password Required</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
  <style>
    :root { --pico-font-size: 14px; }
    body { max-width: 500px; margin: 2rem auto; padding: 0 1rem }
    button { width: auto; padding: 0.5rem 1rem }
  </style>
</head>
<body>
  <h1>Password required</h1>
  ${errorBlock}
  <form method="POST" action="/app-password">
    ${returnToInput}
    <label for="password">Password</label>
    <input type="password" name="password" id="password" autofocus>
    <button type="submit">Continue</button>
  </form>
</body>
</html>`;
}
