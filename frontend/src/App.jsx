import React, { useState, useEffect } from "react";
import SourcePane from "./components/SourcePane.jsx";
import BriefEditor from "./components/BriefEditor.jsx";
import QuestionList from "./components/QuestionList.jsx";
import ExportButtons from "./components/ExportButtons.jsx";

const App = () => {
  const [sourceText, setSourceText] = useState("");
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(false);

  // Restore and continuously save a local draft.
  useEffect(() => {
    try {
      const stored = localStorage.getItem("briefready_draft");
      if (stored) {
        const data = JSON.parse(stored);
        setSourceText(data.sourceText || "");
        setBrief(data.brief || null);
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        "briefready_draft",
        JSON.stringify({ sourceText, brief })
      );
    } catch (e) {}
  }, [sourceText, brief]);

  // POST /extract to backend
  const doExtract = async () => {
    if (!sourceText.trim()) return;
    setLoading(true);
    try {
      const resp = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: sourceText }),
      });
      const data = await resp.json();
      if (resp.ok) setBrief(data);
      else alert("Extraction failed: " + (data.detail || data.error || "Unknown error"));
    } catch (e) {
      alert("Network error connecting to backend");
    } finally {
      setLoading(false);
    }
  };

  // If no brief yet, show just the source pane + a placeholder
  if (!brief) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 font-sans">
        <main className="max-w-4xl mx-auto p-6">
          <h1 className="text-2xl font-bold mb-4">BriefReady</h1>
          <SourcePane
            initialText={sourceText}
            onChange={setSourceText}
            placeholder="Paste client request or chat message here..."
            disabled={loading}
          />
          <button
            onClick={doExtract}
            disabled={loading}
            className="mt-6 bg-indigo-600 text-white px-4 py-2 rounded hover:bg-indigo-700"
          >
            {loading ? "Extracting..." : "Extract Brief"}
          </button>
        </main>
      </div>
    );
  }

  // With a brief, show the full workspace
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 font-sans">
      <main className="max-w-7xl mx-auto p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <SourcePane
            initialText={sourceText}
            onChange={setSourceText}
            highlights={brief.highlights}
            disabled={loading}
          />

          <div className="flex flex-col gap-6">
            <BriefEditor brief={brief} version={1} onBriefChange={setBrief} />
            <QuestionList
              questions={brief.questions}
              onCopy={(q) => navigator.clipboard.writeText(q)}
            />
            <ExportButtons brief={brief} version={1} />
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;