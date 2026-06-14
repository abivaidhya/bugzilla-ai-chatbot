function normalizeSeverity(sev) {
  if (!sev) return "unknown";
  return String(sev).toLowerCase();
}

function severityBucket(sev) {
  const s = normalizeSeverity(sev);
  if (["critical", "blocker", "highest", "s1"].includes(s)) return "critical";
  if (["high", "major", "s2"].includes(s)) return "high";
  if (["medium", "normal", "s3"].includes(s)) return "medium";
  if (["low", "minor", "trivial", "s4", "s5"].includes(s)) return "low";
  return "other";
}

function countBy(items, keyFn) {
  const out = {};
  for (const item of items) {
    const k = keyFn(item);
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}

function topIssueTheme(bugs) {
  const text = bugs
    .map((b) => String(b?.summary || ""))
    .join(" ")
    .toLowerCase();

  const themes = [
    { id: "api failures", keywords: ["api", "timeout", "500", "gateway", "latency"] },
    { id: "authentication", keywords: ["login", "auth", "mfa", "password", "session", "token"] },
    { id: "ui issues", keywords: ["ui", "layout", "alignment", "button", "modal", "css"] },
    { id: "crashes", keywords: ["crash", "panic", "segfault", "exception"] },
  ];

  for (const t of themes) {
    if (t.keywords.some((k) => text.includes(k))) return t.id;
  }
  return null;
}

function formatBugLine(bug) {
  const id = bug?.id ?? "unknown";
  const status = bug?.status || "UNKNOWN";
  const severity = bug?.severity || "unknown";
  const summary = bug?.summary || "(no summary)";
  return `#${id} [${status}] (${severity}) — ${summary}`;
}

function formatSearchResults(data) {
  const bugs = Array.isArray(data?.bugs) ? data.bugs : [];
  if (bugs.length === 0) return "No bugs found for that query.";

  const sevCounts = countBy(bugs, (b) => severityBucket(b?.severity));
  const highish = (sevCounts.critical || 0) + (sevCounts.high || 0);
  const theme = topIssueTheme(bugs);

  const highlightParts = [];
  if (highish > 0) highlightParts.push(`${highish} high/critical`);
  if (sevCounts.medium) highlightParts.push(`${sevCounts.medium} medium`);
  if (sevCounts.low) highlightParts.push(`${sevCounts.low} low`);

  const highlight = highlightParts.length ? `Severity: ${highlightParts.join(", ")}.` : "";
  const insight = theme ? `Most issues look related to ${theme}.` : "";

  const top = bugs.slice(0, 5).map((b) => `- ${formatBugLine(b)}`).join("\n");
  const more = bugs.length > 5 ? `\n…and ${bugs.length - 5} more.` : "";

  return `Found ${bugs.length} bugs. ${highlight} ${insight}\n${top}${more}`.trim();
}

function formatBugDetails(data) {
  const bug = Array.isArray(data?.bugs) ? data.bugs[0] : null;
  if (!bug) return "Bug not found.";

  const id = bug.id;
  const status = bug.status || "UNKNOWN";
  const severity = bug.severity || "unknown";
  const summary = bug.summary || "(no summary)";

  return `Bug ${id} is currently ${status} with ${severity} severity. Summary: ${summary}`;
}

function formatCreateResult(data) {
  const id = data?.id;
  return id ? `Created bug ${id}.` : "Bug created.";
}

function formatUpdateResult(data, bugId) {
  const ok = data?.ok;
  if (ok === false) return `Could not update bug ${bugId || ""}.`.trim();
  return `Updated bug ${bugId}.`;
}

function formatUnknown() {
  return "Sorry, I couldn’t understand your request. Can you rephrase?";
}

module.exports = {
  formatSearchResults,
  formatBugDetails,
  formatCreateResult,
  formatUpdateResult,
  formatUnknown,
};

