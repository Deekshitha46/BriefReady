import React, { useEffect, useState } from "react";
import SourcePane from "./components/SourcePane.jsx";
import BriefEditor from "./components/BriefEditor.jsx";
import QuestionList from "./components/QuestionList.jsx";
import ExportButtons from "./components/ExportButtons.jsx";

const STORAGE_KEY = "briefready_draft";

const addDeliverables = (brief) => {
  const existing = new Map(
    (brief.deliverables || []).map((item) => [item.quote, item])
  );
  const deliverables = (brief.confirmed || []).map((item) => (
    existing.get(item.quote) || {
      quote: item.quote,
      text: item.quote,
      completed: false,
    }
  ));
  return { ...brief, deliverables };
};

const App = () => {
  const [sourceText, setSourceText] = useState("");
  const [reviewedSource, setReviewedSource] = useState("");
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [clientReply, setClientReply] = useState("");
  const [mergeSuggestions, setMergeSuggestions] = useState([]);
  const [approvedCategories, setApprovedCategories] = useState([]);
  const [mergeDiff, setMergeDiff] = useState([]);
  const [mergeLoading, setMergeLoading] = useState(false);
  const [mergeError, setMergeError] = useState("");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return;
      const data = JSON.parse(stored);
      const restoredSource = typeof data.sourceText === "string" ? data.sourceText : "";
      setSourceText(restoredSource);
      setReviewedSource(
        typeof data.reviewedSource === "string" ? data.reviewedSource : restoredSource
      );
      if (data.brief && typeof data.brief === "object") {
        setBrief(addDeliverables(data.brief));
      }
      if (Array.isArray(data.mergeDiff)) setMergeDiff(data.mergeDiff);
    } catch (restoreError) {
      setStorageError("The saved draft could not be restored.");
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ sourceText, reviewedSource, brief, mergeDiff })
      );
      setStorageError("");
    } catch (saveError) {
      setStorageError("The draft could not be saved in this browser.");
    }
  }, [sourceText, reviewedSource, brief, mergeDiff]);

  const doExtract = async () => {
    const requestText = sourceText.trim();
    if (!requestText) return;

    setLoading(true);
    setError("");
    setClientReply("");
    setMergeSuggestions([]);
    setApprovedCategories([]);
    setMergeDiff([]);
    setMergeError("");
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: requestText }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Extraction failed.");
      }
      setSourceText(requestText);
      setReviewedSource(requestText);
      setBrief(addDeliverables(data));
    } catch (requestError) {
      setError(requestError.message || "Could not connect to the backend.");
    } finally {
      setLoading(false);
    }
  };

  const requestMerge = async (categories) => {
    setMergeLoading(true);
    setMergeError("");
    try {
      const payload = {
        v1_brief: brief,
        client_reply: clientReply.trim(),
      };
      if (categories) payload.approved_categories = categories;
      const response = await fetch("/api/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Reply review failed.");
      }
      return data;
    } catch (requestError) {
      setMergeError(requestError.message || "Could not connect to the backend.");
      return null;
    } finally {
      setMergeLoading(false);
    }
  };

  const suggestReplyUpdates = async () => {
    if (!clientReply.trim()) return;
    setMergeSuggestions([]);
    setApprovedCategories([]);
    setMergeDiff([]);
    const data = await requestMerge();
    if (data) setMergeSuggestions(data.suggestions || []);
  };

  const applyReplyUpdates = async () => {
    if (!approvedCategories.length) return;
    const data = await requestMerge(approvedCategories);
    if (data) {
      setBrief(addDeliverables(data.v2_brief));
      setMergeDiff(data.diff || []);
      setMergeSuggestions([]);
      setApprovedCategories([]);
      setClientReply("");
    }
  };

  const toggleApproval = (category) => {
    setApprovedCategories((current) => (
      current.includes(category)
        ? current.filter((value) => value !== category)
        : [...current, category]
    ));
  };

  const isReviewStale = Boolean(brief && sourceText.trim() !== reviewedSource);
  const version = brief?.version || 1;

  if (!brief) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 font-sans">
        <main className="max-w-4xl mx-auto p-6">
          <h1 className="text-2xl font-bold mb-2">BriefReady</h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-5">
            Turn a client request into a reviewable brief without filling in missing details.
          </p>
          <SourcePane
            initialText={sourceText}
            onChange={setSourceText}
            placeholder="Paste client request or chat message here..."
            disabled={loading}
          />
          {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
          {storageError && <p className="mt-2 text-sm text-amber-700" role="status">{storageError}</p>}
          <button
            onClick={doExtract}
            disabled={loading || !sourceText.trim()}
            className="mt-4 bg-indigo-600 text-white px-4 py-2 rounded hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "Reviewing..." : "Review Request"}
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 font-sans">
      <main className="max-w-7xl mx-auto p-6">
        <header className="mb-5">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">BriefReady</h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Review evidence, resolve open decisions, and prepare a client-ready draft.
          </p>
        </header>

        {isReviewStale && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status">
            <span>The source changed. This review may be out of date.</span>
            <button
              onClick={doExtract}
              disabled={loading || !sourceText.trim()}
              className="rounded bg-amber-800 px-3 py-1.5 text-white disabled:opacity-50"
            >
              {loading ? "Reviewing..." : "Rerun review"}
            </button>
          </div>
        )}
        {brief.fallback_mode && (
          <p className="mb-4 rounded border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100" role="status">
            Offline review is active. It uses conservative text rules; check the result carefully.
          </p>
        )}
        {error && <p className="mb-3 text-sm text-red-700" role="alert">{error}</p>}
        {storageError && <p className="mb-3 text-sm text-amber-700" role="status">{storageError}</p>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <SourcePane
            initialText={sourceText}
            onChange={(value) => {
              setSourceText(value);
              setMergeSuggestions([]);
              setMergeDiff([]);
            }}
            highlights={isReviewStale ? { green: [], amber: [] } : brief.highlights}
            disabled={loading}
          />

          <div className="flex min-w-0 flex-col gap-6">
            <BriefEditor
              brief={brief}
              version={version}
              onBriefChange={setBrief}
            />
            <QuestionList questions={brief.questions || []} />
            <ExportButtons brief={brief} version={version} />

            <section className="rounded-lg border border-gray-300 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
              <h2 className="font-semibold text-gray-900 dark:text-white">
                Review a client reply
              </h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                Suggested matches stay unconfirmed until you approve them.
              </p>
              <label className="sr-only" htmlFor="client-reply">Client reply</label>
              <textarea
                id="client-reply"
                value={clientReply}
                onChange={(event) => setClientReply(event.target.value)}
                disabled={isReviewStale}
                className="mt-3 min-h-24 w-full rounded border border-gray-300 bg-white p-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                placeholder="Paste the client's reply..."
              />
              <button
                onClick={suggestReplyUpdates}
                disabled={isReviewStale || mergeLoading || !clientReply.trim() || !brief.missing_decision?.length}
                className="mt-2 rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-50"
              >
                {isReviewStale
                  ? "Rerun review before merging"
                  : mergeLoading
                    ? "Checking reply..."
                    : "Find possible answers"}
              </button>
              {mergeError && <p className="mt-2 text-sm text-red-700" role="alert">{mergeError}</p>}

              {mergeSuggestions.length > 0 && (
                <div className="mt-4 space-y-3">
                  <h3 className="text-sm font-semibold">Review suggested updates</h3>
                  {mergeSuggestions.map((suggestion) => (
                    <label
                      key={suggestion.category}
                      className="flex items-start gap-2 rounded border border-gray-200 p-3 text-sm dark:border-gray-700"
                    >
                      <input
                        type="checkbox"
                        checked={approvedCategories.includes(suggestion.category)}
                        onChange={() => toggleApproval(suggestion.category)}
                        disabled={isReviewStale || mergeLoading}
                        className="mt-1"
                      />
                      <span>
                        <span className="block font-medium">{suggestion.prompt}</span>
                        <span className="mt-1 block text-gray-600 dark:text-gray-300">
                          Reply quote: “{suggestion.quote}”
                        </span>
                      </span>
                    </label>
                  ))}
                  <button
                    onClick={applyReplyUpdates}
                    disabled={isReviewStale || mergeLoading || !approvedCategories.length}
                    className="rounded bg-green-700 px-3 py-2 text-sm text-white disabled:opacity-50"
                  >
                    {mergeLoading ? "Applying..." : "Approve selected updates"}
                  </button>
                </div>
              )}
              {mergeSuggestions.length === 0 && clientReply.trim() && !mergeLoading && !mergeError && (
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300" role="status">
                  No possible answers are currently suggested.
                </p>
              )}
              {mergeDiff.length > 0 && (
                <div className="mt-4 rounded bg-green-50 p-3 text-sm text-green-950 dark:bg-green-950 dark:text-green-100">
                  <h3 className="font-semibold">What changed in v{version}</h3>
                  <ul className="mt-1 list-disc pl-5">
                    {mergeDiff.map((change, index) => (
                      <li key={`${change.field}-${index}`}>
                        {change.field === "confirmed"
                          ? `Confirmed from reply: “${change.new}”`
                          : `Resolved: ${change.item}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
