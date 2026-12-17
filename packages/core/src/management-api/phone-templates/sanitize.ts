// The API rejects an empty content.from (confirmed via auth0-deploy-cli's own
// PhoneTemplatesHandler, which independently special-cases this in both its createPhoneTemplate
// and updatePhoneTemplate - not re-verified against a live tenant this session) - dropped here,
// on both create and update, rather than sent as "".
function dropBlankContentFrom(content: Record<string, unknown>): Record<string, unknown> {
  if (content.from) return content;
  const { from: _from, ...rest } = content;
  return rest;
}

export function sanitizeCreateContent(
  body: Record<string, unknown>
): Record<string, unknown> {
  if (!body.content || typeof body.content !== "object") return body;
  return {
    ...body,
    content: dropBlankContentFrom(body.content as Record<string, unknown>),
  };
}

// Update's own content additionally drops "syntax" - the SDK's own update type
// (PartialPhoneTemplateContent) has no room for it at all, confirmed via
// auth0-deploy-cli's own updatePhoneTemplate, which rebuilds the content object from scratch
// (just body/from) rather than reusing whatever was pulled, for exactly this reason - it's
// read-only once a template is created.
export function sanitizeUpdateContent(
  body: Record<string, unknown>
): Record<string, unknown> {
  if (!body.content || typeof body.content !== "object") return body;
  const { syntax: _syntax, ...rest } = body.content as Record<string, unknown>;
  return { ...body, content: dropBlankContentFrom(rest) };
}
