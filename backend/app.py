"""Flask application factory for Voxora."""

from __future__ import annotations

from flask import Flask
from flask_cors import CORS

from backend import database
from backend.config import Config, load_config
from backend.errors import register_error_handlers
from backend.routes import api_bp


def create_app(config: Config | None = None) -> Flask:
    cfg = config or load_config()
    app = Flask(__name__)
    app.config["VOXORA_CONFIG"] = cfg
    app.config["MAX_CONTENT_LENGTH"] = 256 * 1024  # 256 KB max JSON request

    if cfg.cors_origins:
        CORS(
            app,
            resources={r"/api/*": {"origins": cfg.cors_origins}},
            methods=["GET", "POST", "DELETE", "OPTIONS"],
            allow_headers=["Content-Type"],
        )

    database.init_db(cfg.db_path)
    register_error_handlers(app)
    app.register_blueprint(api_bp)
    return app


if __name__ == "__main__":
    application = create_app()
    application.run(host="127.0.0.1", port=5000, debug=False)
