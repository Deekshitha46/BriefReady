import React from "react";

const Checklist = ({
  deliverables = [],
  missing = [],
  onDeliverableChange,
}) => (
  <section className="rounded-r-lg border-l-4 border-indigo-500 bg-indigo-50 p-4 dark:bg-indigo-950">
    <h3 className="mb-1 font-medium text-gray-900 dark:text-white">
      Deliverables checklist
    </h3>
    <p className="mb-3 text-xs text-gray-600 dark:text-gray-300">
      Checklist items come only from confirmed quotes. Edit the working label without changing its evidence.
    </p>

    {deliverables.length === 0 && missing.length === 0 ? (
      <p className="text-sm text-gray-600 dark:text-gray-300">
        No confirmed deliverables yet. Ask the client about the missing decisions below.
      </p>
    ) : (
      <ul className="space-y-2">
        {deliverables.map((item, index) => (
          <li
            key={`${item.quote}-${index}`}
            className="rounded border border-indigo-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-900"
          >
            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={Boolean(item.completed)}
                onChange={(event) => onDeliverableChange(index, "completed", event.target.checked)}
                aria-label={`Mark deliverable complete: ${item.text}`}
                className="mt-1"
              />
              <span className="flex-1">
                <input
                  type="text"
                  value={item.text || ""}
                  onChange={(event) => onDeliverableChange(index, "text", event.target.value)}
                  aria-label={`Edit deliverable based on: ${item.quote}`}
                  className="w-full border-b border-gray-200 bg-transparent py-1 text-sm text-gray-900 focus:border-indigo-500 dark:border-gray-700 dark:text-white"
                />
                <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                  Evidence: “{item.quote}”
                </span>
              </span>
            </div>
          </li>
        ))}
        {missing.map((item, index) => (
          <li
            key={`missing-${item.category}-${index}`}
            className="flex items-start gap-2 rounded border border-dashed border-gray-400 p-3 text-sm text-gray-700 dark:text-gray-200"
          >
            <span className="rounded bg-gray-200 px-2 py-0.5 text-xs font-semibold dark:bg-gray-700">
              To be confirmed
            </span>
            <span className="flex-1">{item.prompt}</span>
            <span className="text-xs text-gray-500">{item.category}</span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

export default Checklist;
