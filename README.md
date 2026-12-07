# BriefReady

BriefReady reviews one pasted client request and separates exact, confirmed wording from unclear language and missing decisions. It keeps unresolved items visible instead of filling them in as facts.

## Current workflow

1. Paste a client request and select **Review Request**.
2. Review exact quotes, vague wording, missing decisions, and prioritized client questions.
3. Edit checklist labels and completion status without changing their evidence quotes.
4. If the source changes, rerun the review before relying on its results.
5. Paste a client reply. Review proposed matches, explicitly approve the ones that are correct, and inspect the v2 change summary.
6. Copy the brief as plain text or Markdown.

Confirmed quotes from an approved reply are labeled separately from quotes in the original request. Reply matching is keyword-based and can propose a wrong match; it never confirms a proposal until a person approves it.

## Technology

- Frontend: React 18, Vite, Tailwind CSS
- Backend: Python, Flask
- Optional extraction API: Google Gemini `gemini-2.5-flash-lite`, configured with `GEMINI_API_KEY`
- Data source: the single request pasted by the user; no external dataset
- Storage: browser `localStorage` for the current draft; no application database

`POST /api/extract` returns evidence-linked review data. `POST /api/merge` first returns suggested reply matches; a second request with `approved_categories` applies only the categories approved by the user.

## Privacy and responsible use

Drafts are saved in the current browser's `localStorage`; anyone with access to that browser profile may be able to access them. When `GEMINI_API_KEY` is configured, the full pasted request is sent to Google's Gemini API for extraction. Without the key, extraction uses the local rule-based fallback. Do not paste sensitive client information unless permitted by the client and your applicable privacy requirements.

The fallback is intentionally conservative: it does not mark a sentence containing a detected vague term as confirmed. Otherwise, it can only quote exact source sentences; it does not understand intent or guarantee complete extraction. Review all results and reply-merge suggestions before sending them to a client.

## Run locally

From the project root:

```powershell
cd frontend
npm ci
npm run build
cd ..
python -m pip install -r backend/requirements.txt
python -m backend.app
```

Open `http://127.0.0.1:5000`.

For frontend development with Vite, run `npm run dev` from `frontend`; the dev server proxies `/api` to `http://localhost:5000`.

## Tests

From the project root:

```powershell
python -m pytest -q
```

The API tests cover conservative fallback classification, quote verification, date-based missing-decision handling, and the approval step in reply merge. These automated tests are not a substitute for user testing.

## Deployment

The repository includes a Render build and start configuration in [`render.yaml`](./render.yaml). The Render build regenerates the frontend bundle before starting Flask. Add `GEMINI_API_KEY` in the deployment environment only if the optional Gemini extraction is wanted. Provide the actual public demo URL separately when submitting.

## Submission evidence to complete

- Record real user testing with the participant count, tasks, findings, and changes made. No real-user results are claimed by this repository.
- Report each member's completed contribution based on actual work, rather than treating planned roles as proof of delivery.
- Disclose significant AI assistance and reused components truthfully in the event's submission materials.
- Keep known limitations visible: offline extraction is heuristic, reply matching is keyword-based, and user approval is required before a reply match becomes confirmed.
