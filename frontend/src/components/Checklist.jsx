import React from "react";

/**
 * Checklist — To-be-confirmed deliverables.
 * Each item has a checkbox and a text field. If a client reply later resolves this
 * item, it gets upgraded to Confirmed in the BriefEditor parent.
 */
const Checklist = ({ missing = [] }) => {
  // State is managed by BriefEditor; this just renders read-only items
  const listItems = missing.map((item, i) => (
    <div
      key={i}
      className="flex items-center gap-2 border-b last:border-0 py-2 text-sm text-gray-700 dark:text-gray-300"
    >
      <span
        className="flex-1 capitalize"
      >
        {item.prompt}
      </span>
      <span className="text-xs font-medium text-gray-500">
        ({item.category})
      </span>
    </div>
  ));

  // If no missing items, show a placeholder line
  if (missing.length === 0) {
    return <div className="text-sm text-gray-500 dark:text-gray-400 border-b last:border-0 py-2">— no missing decisions —</div>;
  }

  return <div className="space-y-1">{listItems}</div>;
};

export default Checklist;