"""
BriefReady Flask app factory.
Serves the built React bundle as a single-page app and exposes JSON APIs.
"""
import os
from flask import Flask, send_from_directory, jsonify


def create_app(test_config=None):
    app = Flask(__name__, static_folder=None)

    # Allow cross-origin requests during dev (frontend served via Vite dev server).
    from flask_cors import CORS
    CORS(app, resources={r"/*": {"origins": "*"}})

    if test_config is None:
        app.config.from_mapping(
            SECRET_KEY=os.environ.get("FLASK_SECRET_KEY", "dev-briefready"),
            GEMINI_API_KEY=os.environ.get("GEMINI_API_KEY", ""),
        )
    else:
        app.config.update(test_config)

    # API routes
    from backend.routes.extract import bp as extract_bp
    from backend.routes.merge import bp as merge_bp
    app.register_blueprint(extract_bp, url_prefix="/api")
    app.register_blueprint(merge_bp, url_prefix="/api")

    # Serve built React frontend from frontend/dist
    frontend_dist = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "frontend", "dist",
    )

    @app.route("/")
    def index():
        index_file = os.path.join(frontend_dist, "index.html")
        if os.path.isfile(index_file):
            return send_from_directory(frontend_dist, "index.html")
        return "BriefReady frontend not built yet (run npm run build in frontend/).", 200, {"Content-Type": "text/plain"}

    @app.route("/<path:path>")
    def static_files(path):
        full = os.path.join(frontend_dist, path)
        if os.path.isfile(full):
            return send_from_directory(frontend_dist, path)
        return send_from_directory(frontend_dist, "index.html")

    @app.route("/api/health")
    def health():
        return jsonify({"status": "ok", "gemini_configured": bool(app.config.get("GEMINI_API_KEY"))})

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(debug=True, port=5000)