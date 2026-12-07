import React from "react";
import Checklist from "./Checklist.jsx";

const BriefEditor = ({ brief, version = 1, onBriefChange }) => {
  const confirmed = brief.confirmed || [];
  const unclear = brief.unclear || [];
  const missing = brief.missing_decision || [];
  const deliverables = brief.deliverables || [];

  const update = (key, value) => {
    onBriefChange({ ...brief, [key]: value });
  };

  const updateUnclear = (index, field, value) => {
    update(
      "unclear",
      unclear.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      ))
    );
  };

  const removeConfirmed = (index) => {
    const removed = confirmed[index];
    onBriefChange({
      ...brief,
      confirmed: confirmed.filter((_, itemIndex) => itemIndex !== index),
      deliverables: deliverables.filter((item) => item.quote !== removed.quote),
    });
  };

  const updateDeliverable = (index, field, value) => {
    update(
      "deliverables",
      deliverables.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      ))
    );
  };

  return (
    <section className="flex min-w-0 flex-col">
      <header className="mb-4">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">
          Evidence-Locked Brief
          <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">
            v{version}
          </span>
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Confirmed wording stays tied to an exact quote from the request or an approved client reply.
        </p>
      </header>

      <div className="space-y-4">
        <section className="rounded-r-lg border-l-4 border-confirm bg-confirm/10 p-4">
          <h3 className="mb-3 font-medium text-gray-900 dark:text-white">
            Confirmed ({confirmed.length})
          </h3>
          {confirmed.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              No requirements could be safely confirmed. Review the unclear wording and ask the client.
            </p>
          ) : (
            <ul className="space-y-2">
              {confirmed.map((item, index) => (
                <li
                  key={`${item.source || "request"}-${index}-${item.quote}`}
                  className="rounded border bg-white p-3 dark:border-gray-700 dark:bg-gray-900"
                >
                  <div className="flex items-start gap-2">
                    <blockquote className="flex-1 text-sm font-mono text-gray-800 dark:text-gray-200">
                      “{item.quote}”
                    </blockquote>
                    <button
                      type="button"
                      onClick={() => removeConfirmed(index)}
                      aria-label={`Remove confirmed quote: ${item.quote}`}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Evidence: {item.source === "client_reply" ? "approved client reply" : "original request"}
                  </p>
                  {item.reason && (
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{item.reason}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-r-lg border-l-4 border-unclear bg-unclear/10 p-4">
          <h3 className="mb-3 font-medium text-gray-900 dark:text-white">
            Unclear ({unclear.length})
          </h3>
          {unclear.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">No unclear wording detected.</p>
          ) : (
            <ul className="space-y-2">
              {unclear.map((item, index) => (
                <li
                  key={`unclear-${index}`}
                  className="rounded border bg-white p-3 dark:border-gray-700 dark:bg-gray-900"
                >
                  <p className="text-sm font-mono text-gray-800 dark:text-gray-200">
                    {item.quote
                      ? `“${item.quote}”`
                      : item.candidate
                        ? `Unverified model suggestion (not quoted from source): “${item.candidate}”`
                        : "Added for review"}
                  </p>
                  <label className="mt-2 block text-xs text-gray-600 dark:text-gray-300">
                    Review note
                    <input
                      type="text"
                      value={item.reason || ""}
                      onChange={(event) => updateUnclear(index, "reason", event.target.value)}
                      className="mt-1 w-full rounded border border-gray-300 bg-white p-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => update("unclear", unclear.filter((_, itemIndex) => itemIndex !== index))}
                    className="mt-2 text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => update("unclear", [...unclear, { quote: "", reason: "Added for human review." }])}
            className="mt-2 text-sm text-indigo-700 hover:underline dark:text-indigo-300"
          >
            + Add an item for review
          </button>
        </section>

        <Checklist
          deliverables={deliverables}
          missing={missing}
          onDeliverableChange={updateDeliverable}
        />
      </div>
    </section>
  );
};

export default BriefEditor;
