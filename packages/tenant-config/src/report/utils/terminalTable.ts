import Table from "cli-table3";

// A plain string/number cell wraps at word (space) boundaries by default once its column has a
// fixed width (see renderTerminalTable's wordWrap option below) - fine for free-text prose, but a
// single unbroken token (a comma-free claim name) has no space to break on, so it gets truncated
// with an ellipsis instead of wrapping at all. Use this to force a character-level wrap for a cell
// like that instead - see userSchema.ts's claim columns for where this matters. For a dotted key,
// prefer breakBeforeDots below - breaking at its own natural segments reads far better than an
// arbitrary character cut.
export function noWordBoundaryCell(content: string): Table.CellOptions {
  return { content, wrapOnWordBoundary: false };
}

// Inserts a newline before every "." so a dotted key (e.g. "app_metadata.pods_profile.member_id")
// wraps at its own natural segment boundaries - "app_metadata" / ".pods_profile" / ".member_id" -
// instead of an arbitrary character cut partway through a segment. wordWrap: false tells cli-
// table3 to use exactly these newlines rather than re-wrapping the result itself. It does NOT
// disable the column's own width cap, though - a single segment still longer than the column gets
// truncated with an ellipsis like any other line would, so pair this with an auto (null) colWidths
// entry for that column unless every segment is already known to fit.
export function breakBeforeDots(content: string): Table.CellOptions {
  return { content: content.replace(/\./g, "\n."), wordWrap: false };
}

export interface TerminalTableOptions {
  // One entry per column, same order as `head` - a number caps that column at this many
  // characters wide and wraps longer content onto additional lines within the cell (instead of
  // cli-table3's own default of just growing the whole table to fit, which is what makes a
  // free-text column like a description stretch the table out to an unreadable width); `null`
  // leaves a column auto-sized. Pass only for a report that actually has a long free-text column
  // - most don't need this at all.
  colWidths?: (number | null)[];
}

// The terminal counterpart to a report's own Markdown table - built from the exact same row data
// (see each report's own build*Report vs. build*TerminalTable pair) so the two never drift apart,
// only how they're laid out does. A cell can already carry its own chalk color codes; cli-table3
// measures visible width correctly either way.
//
// style: { head: [], border: [] } turns off cli-table3's own default coloring (red headers, gray
// borders) - unlike chalk, it applies that unconditionally, with no TTY/NO_COLOR detection, so
// left alone it would color output even when piped or redirected. The only color this ever
// produces is whatever a caller already put in a cell (e.g. tenants.ts's Ready column), which -
// because that's chalk - behaves correctly either way.
export function renderTerminalTable(
  head: string[],
  rows: Table.Cell[][],
  options: TerminalTableOptions = {}
): string {
  const table = new Table({
    head,
    style: { head: [], border: [] },
    // wordWrap only actually wraps a column that colWidths gave a real (non-null) width - a
    // table with no colWidths at all behaves exactly as before.
    ...(options.colWidths ? { colWidths: options.colWidths, wordWrap: true } : {}),
  });
  for (const row of rows) table.push(row);
  return table.toString();
}
