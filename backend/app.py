"""
Entry point for running the BriefReady Flask backend standalone.
Run: python -m backend.app (from project root) or python backend/app.py from backend dir.
"""
import os
from . import create_app

if __name__ == "__main__":
    app = create_app()
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=False)