import React from "react";

/**
 * ExportButtons — copy plain text or Markdown version of the brief.
 */
const ExportButtons = ({ brief, version }) => {
  const toPlainText = () => {
    const lines = [`BriefReady Project Brief (v${version})`, ""];
    if (brief.confirmed?.length) {
      lines.push("Confirmed:");
      brief.confirmed.forEach((c) => lines.push(`• "${c.quote}" — ${c.reason}`));
      lines.push("");
    }
    if (brief.unclear?.length) {
      lines.push("Unclear / Vague:");
      brief.unclear.forEach((u) => lines.push(`• "${u.quote}" — ${u.reason}`));
      lines.push("");
    }
    if (brief.missing_decision?.length) {
      lines.push("Missing Decisions:");
      brief.missing_decision.forEach((m) => lines.push(`• [${m.category}] ${m.prompt}`));
      lines.push("");
    }
    if (brief.questions?.length) {
      lines.push("Client Questions:");
      brief.questions.forEach((q) => lines.push(`• ${q.question}`));
      lines.push("");
    }
    return lines.join("\n");
  };

  const toMarkdown = () => {
    const lines = [`# BriefReady Project Brief (v${version})`, ""];
    if (brief.confirmed?.length) {
      lines.push("## Confirmed");
      brief.confirmed.forEach((c) => lines.push(`- "${c.quote}" — ${c.reason}`));
      lines.push("");
    }
    if (brief.unclear?.length) {
      lines.push("## Unclear / Vague");
      brief.unclear.forEach((u) => lines.push(`- "${u.quote}" — ${u.reason}`));
      lines.push("");
    }
    if (brief.missing_decision?.length) {
      lines.push("## Missing Decisions");
      brief.missing_decision.forEach((m) => lines.push(`- **[${m.category}]** ${m.prompt}`));
      lines.push("");
    }
    if (brief.questions?.length) {
      lines.push("## Client Questions");
      brief.questions.forEach((q) => lines.push(`- ${q.question}`));
      lines.push("");
    }
    return lines.join("\n");
  };

  const copyText = (text) => navigator.clipboard.writeText(text);

  return (
    <div className="flex gap-2">
      <button
        onClick={() => copyText(toPlainText())}
        className="flex-1 bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white px-3 py-2 rounded hover:bg-gray-300 dark:hover:bg-gray-600 text-sm"
      >
        Copy Plain Text
      </button>
      <button
        onClick={() => copyText(toMarkdown())}
        className="flex-1 bg-indigo-600 text-white px-3 py-2 rounded hover:bg-indigo-700 text-sm"
      >
        Copy Markdown
      </button>
    </div>
  );
};

export default ExportButtons;