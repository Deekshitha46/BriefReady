import React, { useState } from "react";

const unclearLabel = (item) => {
  if (item.quote) return `"${item.quote}"`;
  if (item.candidate) return `Unverified suggestion (not a source quote): "${item.candidate}"`;
  return "Added for review";
};

const ExportButtons = ({ brief, version }) => {
  const [copyStatus, setCopyStatus] = useState("");

  const toPlainText = () => {
    const lines = [`BriefReady Project Brief (v${version})`, ""];
    lines.push("Confirmed:");
    if (brief.confirmed?.length) {
      brief.confirmed.forEach((item) => {
        const source = item.source === "client_reply" ? "approved client reply" : "original request";
        lines.push(`- "${item.quote}" [${source}]`);
      });
    } else {
      lines.push("- None confirmed.");
    }

    lines.push("", "Deliverables checklist:");
    if (brief.deliverables?.length) {
      brief.deliverables.forEach((item) => {
        lines.push(`- [${item.completed ? "x" : " "}] ${item.text} (evidence: "${item.quote}")`);
      });
    } else {
      lines.push("- No confirmed deliverables yet.");
    }

    if (brief.unclear?.length) {
      lines.push("", "Unclear / needs review:");
      brief.unclear.forEach((item) => lines.push(`- ${unclearLabel(item)} — ${item.reason}`));
    }
    if (brief.missing_decision?.length) {
      lines.push("", "To be confirmed:");
      brief.missing_decision.forEach((item) => {
        lines.push(`- [${item.category}] ${item.prompt}`);
      });
    }
    if (brief.questions?.length) {
      lines.push("", "Client questions:");
      [...brief.questions]
        .sort((a, b) => (a.priority || 99) - (b.priority || 99))
        .forEach((item) => lines.push(`- ${item.question}`));
    }
    return lines.join("\n");
  };

  const toMarkdown = () => {
    const lines = [`# BriefReady Project Brief (v${version})`, "", "## Confirmed"];
    if (brief.confirmed?.length) {
      brief.confirmed.forEach((item) => {
        const source = item.source === "client_reply" ? "approved client reply" : "original request";
        lines.push(`- "${item.quote}" _(source: ${source})_`);
      });
    } else {
      lines.push("- None confirmed.");
    }

    lines.push("", "## Deliverables checklist");
    if (brief.deliverables?.length) {
      brief.deliverables.forEach((item) => {
        lines.push(`- [${item.completed ? "x" : " "}] ${item.text} _(evidence: "${item.quote}")_`);
      });
    } else {
      lines.push("- No confirmed deliverables yet.");
    }

    if (brief.unclear?.length) {
      lines.push("", "## Unclear / needs review");
      brief.unclear.forEach((item) => lines.push(`- ${unclearLabel(item)} — ${item.reason}`));
    }
    if (brief.missing_decision?.length) {
      lines.push("", "## To be confirmed");
      brief.missing_decision.forEach((item) => {
        lines.push(`- **[${item.category}]** ${item.prompt}`);
      });
    }
    if (brief.questions?.length) {
      lines.push("", "## Client questions");
      [...brief.questions]
        .sort((a, b) => (a.priority || 99) - (b.priority || 99))
        .forEach((item) => lines.push(`- ${item.question}`));
    }
    return lines.join("\n");
  };

  const copyText = async (text) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(text);
      setCopyStatus("Copied to clipboard.");
    } catch (error) {
      setCopyStatus(error.message || "Could not copy the brief.");
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => copyText(toPlainText())}
          className="flex-1 rounded bg-gray-200 px-3 py-2 text-sm text-gray-900 hover:bg-gray-300 dark:bg-gray-700 dark:text-white dark:hover:bg-gray-600"
        >
          Copy Plain Text
        </button>
        <button
          type="button"
          onClick={() => copyText(toMarkdown())}
          className="flex-1 rounded bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-700"
        >
          Copy Markdown
        </button>
      </div>
      {copyStatus && <p className="mt-2 text-sm text-gray-600 dark:text-gray-300" role="status">{copyStatus}</p>}
    </div>
  );
};

export default ExportButtons;
