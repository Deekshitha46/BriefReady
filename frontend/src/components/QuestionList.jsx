import React from "react";

/**
 * QuestionList — prioritized client questions. Copy each question to clipboard.
 */
const QuestionList = ({ questions = [], onCopy }) => {
  const handleCopyOne = (q) => {
    navigator.clipboard.writeText(q);
    if (onCopy) onCopy(q);
  };

  const handleCopyAll = () => {
    const text = questions
      .sort((a, b) => a.priority - b.priority)
      .map((q, i) => `${i + 1}. ${q.question}`)
      .join("\n");
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="flex-1 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-semibold text-gray-900 dark:text-white">
          Client Questions (prioritized)
        </h4>
        <button
          onClick={handleCopyAll}
          className="text-xs bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600"
        >
          Copy All
        </button>
      </div>
      {questions.length === 0 ? (
        <p className="text-sm text-gray-500">No questions generated yet.</p>
      ) : (
        <ul className="space-y-2">
          {questions
            .sort((a, b) => a.priority - b.priority)
            .map((q, i) => (
              <li
                key={i}
                className="flex items-start gap-2 text-sm p-2 rounded border border-gray-200 dark:border-gray-700"
              >
                <span className="shrink-0 w-5 h-5 flex items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                  {q.priority ?? i + 1}
                </span>
                <span className="flex-1 text-gray-800 dark:text-gray-200">{q.question}</span>
                <button
                  onClick={() => handleCopyOne(q.question)}
                  className="text-xs text-indigo-600 hover:underline"
                  title="Copy question"
                >
                  Copy
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
};

export default QuestionList;