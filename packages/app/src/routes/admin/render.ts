export function renderAdminPage({
  tenantNames,
  currentTenantName,
  error,
}: {
  tenantNames: string[];
  currentTenantName: string | undefined;
  error?: string;
}): string {
  const options = tenantNames
    .map(
      (name) =>
        `<option value="${name}"${name === currentTenantName ? " selected" : ""}>${name}</option>`
    )
    .join("\n");

  const status = currentTenantName
    ? `<p>Current tenant: <strong>${currentTenantName}</strong></p>`
    : `<p>No tenant selected - every other route redirects here until one is.</p>`;

  const errorBlock = error ? `<p style="color:#b00020">${error}</p>` : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Tenant Selection</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
  <style>
    :root { --pico-font-size: 14px; }
    body { max-width: 500px; margin: 2rem auto; padding: 0 1rem }
    button { width: auto; padding: 0.5rem 1rem }
  </style>
</head>
<body>
  <h1>Select a tenant</h1>
  ${status}
  ${errorBlock}
  <form method="POST" action="/admin">
    <label for="tenant">Tenant</label>
    <select name="tenant" id="tenant">
      ${options}
    </select>
    <button type="submit">Switch</button>
  </form>
</body>
</html>`;
}
