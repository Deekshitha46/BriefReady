# BriefReady — Round 2 Build

BriefReady turns a short client request into an evidence-linked project brief.

## Round 2 features

- Paste a client request
- Confirmed, unclear, and missing decision categorization
- Exact quote verification against the original text
- Green/amber source highlighting
- Editable brief and deliverables checklist
- Prioritized copy-ready client questions
- Plain-text and Markdown copying
- Browser localStorage draft saving
- Offline fallback with no API key required

## Local run

```powershell
cd frontend
npm install
npm run build
cd ..
python -m pip install -r backend/requirements.txt
python -m backend.app
```

Open `http://127.0.0.1:5000`.

## Tests

```powershell
python -m pytest -q
```

## Render deployment

1. Push this project to GitHub.
2. Create a Render Web Service from the repository.
3. Render uses `render.yaml` automatically, or set:
   - Build command: `cd frontend && npm install && npm run build && cd .. && pip install -r backend/requirements.txt`
   - Start command: `gunicorn --factory backend.app:create_app --bind 0.0.0.0:$PORT`
4. Optional: add `GEMINI_API_KEY` for enhanced extraction.

The app remains fully functional without the API key using deterministic fallback rules.
