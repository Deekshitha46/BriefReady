import React, { useEffect } from "react";

/**
 * SourcePane — displays the original client text with inline highlights.
 * Highlights: green (Confirmed exact quotes), amber (Unclear/vague words).
 * Uses character positions from backend `highlights` prop.
 */
const SourcePane = ({
  initialText = "",
  onChange,
  highlights = { green: [], amber: [] },
  disabled = false,
  placeholder = "Paste client request...",
}) => {
  const [text, setText] = React.useState(initialText);
  // Apply highlight overlay spans by inserting mark elements into a parallel div
  // Simpler approach: render text with highlights as inline spans in a <pre>
  React.useEffect(() => {
    setText(initialText);
  }, [initialText]);

  const handleChange = (e) => {
    const newText = e.target.value;
    setText(newText);
    if (onChange) onChange(newText);
  };

  // Build highlighted HTML from spans
  const renderHighlighted = () => {
    if (!text) return <span className="text-gray-400">{placeholder}</span>;

    const spans = [];
    let lastIdx = 0;
    // Merge and sort all highlights by start position
    const allHighlights = [
      ...highlights.green.map(([s, e]) => ({ start: s, end: e, class: "bg-confirm/30 text-confirm font-medium" })),
      ...highlights.amber.map(([s, e]) => ({ start: s, end: e, class: "bg-unclear/30 text-unclear font-medium" })),
    ].sort((a, b) => a.start - b.start);

    for (const h of allHighlights) {
      const start = Math.max(lastIdx, 0, h.start);
      const end = Math.min(text.length, h.end);
      if (start > lastIdx) {
        spans.push(text.slice(lastIdx, start));
      }
      if (end > start) {
        spans.push(
          <mark key={`${h.start}-${h.end}`} className={h.class}>
            {text.slice(start, end)}
          </mark>
        );
        lastIdx = end;
      }
    }
    if (lastIdx < text.length) {
      spans.push(text.slice(lastIdx));
    }
    return spans;
  };

  return (
    <div className="w-full min-w-0 flex flex-col border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800">
      <div className="p-3 border-b border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
        <h3 className="font-semibold text-gray-900 dark:text-white">
          Client Request (Source)
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Green = Confirmed exact quote · Amber = Unclear / vague
        </p>
      </div>
      <div className="flex-1 overflow-auto p-4 min-h-[500px]">
        <pre className="whitespace-pre-wrap text-base leading-relaxed">
          {renderHighlighted()}
        </pre>
      </div>
      <div className="p-3 border-t border-gray-300 dark:border-gray-700">
        <textarea
          value={text}
          onChange={handleChange}
          disabled={disabled}
          className="w-full min-h-[120px] p-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          placeholder={placeholder}
          aria-label="Client request text"
        />
      </div>
    </div>
  );
};

export default SourcePane;