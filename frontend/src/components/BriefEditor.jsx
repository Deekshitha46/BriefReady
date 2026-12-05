import React, { useEffect, useState } from "react";
import Checklist from "./Checklist.jsx";

const BriefEditor = ({ brief, version = 1, onBriefChange }) => {
  // Local editable state for brief items
  const [confirmed, setConfirmed] = useState(brief.confirmed || []);
  const [unclear, setUnclear] = useState(brief.unclear || []);
  const [missing, setMissing] = useState(brief.missing_decision || []);

  const categories = [
    { key: "confirmed", label: "Confirmed", items: confirmed, color: "border-confirm", bg: "bg-confirm/10", editable: true },
    { key: "unclear", label: "Unclear", items: unclear, color: "border-unclear", bg: "bg-unclear/10", editable: true },
    { key: "missing", label: "Missing Decisions (To be confirmed)", items: missing, color: "border-gray-400", bg: "bg-gray-100 dark:bg-gray-800", editable: false },
  ];

  const handleUpdate = (catKey, index, field, value) => {
    const setters = { confirmed: setConfirmed, unclear: setUnclear, missing: setMissing };
    setters[catKey]((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleDelete = (catKey, index) => {
    const setters = { confirmed: setConfirmed, unclear: setUnclear, missing: setMissing };
    setters[catKey]((prev) => prev.filter((_, i) => i !== index));
  };

  // Effect to synchronize local state with the brief prop
  useEffect(() => {
    setConfirmed(brief.confirmed || []);
    setUnclear(brief.unclear || []);
    setMissing(brief.missing_decision || []);
  }, [brief]);

  // Effect to notify parent component about brief changes
  useEffect(() => {
    if (onBriefChange) {
      onBriefChange({
        ...brief,
        confirmed,
        unclear,
        missing_decision: missing,
      });
    }
  }, [confirmed, unclear, missing]);

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Header */}
      <div className="mb-4">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">
          Evidence-Locked Brief
          <span className="text-sm font-normal text-gray-500 dark:text-gray-400 ml-2">
            v{version}
          </span>
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Each Confirmed line is anchored to a verbatim quote from the source text.
        </p>
      </div>

      {/* Brief cards */}
      <div className="flex-1 overflow-auto space-y-4">
        {categories.map((cat) => (
          <div key={cat.key} className={`border-l-4 ${cat.color} rounded-r-lg ${cat.bg} p-4`}>
            <h4 className="font-medium mb-3 capitalize text-gray-900 dark:text-white">
              {cat.label} ({cat.items.length})
            </h4>
            {cat.items.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">— none —</p>
            ) : (
              <ul className="space-y-2">
                {cat.items.map((item, i) => (
                  <li
                    key={`${cat.key}-${i}`}
                    className="flex flex-col gap-1 bg-white dark:bg-gray-900 p-3 rounded border"
                  >
                    {cat.key === "missing" ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-300 uppercase">
                          {item.category}
                        </span>
                        <span className="flex-1 text-sm">{item.prompt}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start gap-2">
                          <span className="text-xs font-mono text-gray-500">
                            "{item.quote}"
                          </span>
                          {cat.editable && (
                            <button
                              onClick={() => handleDelete(cat.key, i)}
                              className="text-xs text-red-500 hover:underline ml-auto"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={item.quote}
                          onChange={(e) => handleUpdate(cat.key, i, "quote", e.target.value)}
                          className="w-full text-sm p-1 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                          placeholder={cat.key === "confirmed" ? "Exact quote from source" : "Vague phrase"}
                        />
                        <input
                          type="text"
                          value={item.reason}
                          onChange={(e) => handleUpdate(cat.key, i, "reason", e.target.value)}
                          className="w-full text-sm p-1 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                          placeholder="Reason / note"
                        />
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {cat.editable && (
              <button
                onClick={() => {
                  const setters = { confirmed: setConfirmed, unclear: setUnclear, missing: setMissing };
                  setters[cat.key]((prev) => [...prev, { quote: "", reason: "" }]);
                }}
                className="mt-2 text-sm text-indigo-600 hover:underline"
              >
                + Add item
              </button>
            )}
          </div>
        ))}

        {/* TBC Deliverables Checklist */}
        <Checklist missing={missing} />
      </div>
    </div>
  );
};

export default BriefEditor;