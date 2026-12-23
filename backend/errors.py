"""Structured API error definitions for Voxora."""

from __future__ import annotations

from typing import Any


class VoxoraError(Exception):
    """Domain error mapped cleanly to JSON API responses."""

    def __init__(
        self,
        message: str,
        status_code: int = 400,
        code: str = "bad_request",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.details = details or {}

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "error": self.message,
            "code": self.code,
        }
        if self.details:
            payload["details"] = self.details
        return payload


def register_error_handlers(app) -> None:
    """Register Flask error handlers that never leak stack traces."""
    from flask import jsonify
    from werkzeug.exceptions import HTTPException

    @app.errorhandler(VoxoraError)
    def handle_voxora_error(err: VoxoraError):
        return jsonify(err.to_dict()), err.status_code

    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        return (
            jsonify(
                {
                    "error": err.description or err.name,
                    "code": err.name.lower().replace(" ", "_"),
                }
            ),
            err.code or 500,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_error(_err: Exception):
        app.logger.exception("Unhandled server error")
        return (
            jsonify(
                {
                    "error": "An unexpected server error occurred. Please try again.",
                    "code": "internal_error",
                }
            ),
            500,
        )
