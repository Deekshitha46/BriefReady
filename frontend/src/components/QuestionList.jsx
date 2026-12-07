import React, { useState } from "react";

const QuestionList = ({ questions = [] }) => {
  const [copyStatus, setCopyStatus] = useState("");
  const sortedQuestions = [...questions].sort(
    (a, b) => (a.priority || 99) - (b.priority || 99)
  );

  const copyText = async (text) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(text);
      setCopyStatus("Copied to clipboard.");
    } catch (error) {
      setCopyStatus(error.message || "Could not copy the question.");
    }
  };

  return (
    <section className="rounded-lg border border-gray-300 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold text-gray-900 dark:text-white">
          Client Questions (prioritized)
        </h2>
        {sortedQuestions.length > 0 && (
          <button
            type="button"
            onClick={() => copyText(
              sortedQuestions.map((item, index) => `${index + 1}. ${item.question}`).join("\n")
            )}
            className="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600"
          >
            Copy All
          </button>
        )}
      </div>
      {sortedQuestions.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">No questions generated yet.</p>
      ) : (
        <ol className="space-y-2">
          {sortedQuestions.map((item, index) => (
            <li
              key={`${item.priority}-${index}-${item.question}`}
              className="flex items-start gap-2 rounded border border-gray-200 p-2 text-sm dark:border-gray-700"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300">
                {item.priority || index + 1}
              </span>
              <span className="flex-1 text-gray-800 dark:text-gray-200">{item.question}</span>
              <button
                type="button"
                onClick={() => copyText(item.question)}
                className="text-xs text-indigo-700 hover:underline dark:text-indigo-300"
                aria-label={`Copy question: ${item.question}`}
              >
                Copy
              </button>
            </li>
          ))}
        </ol>
      )}
      {copyStatus && <p className="mt-2 text-sm text-gray-600 dark:text-gray-300" role="status">{copyStatus}</p>}
    </section>
  );
};

export default QuestionList;
