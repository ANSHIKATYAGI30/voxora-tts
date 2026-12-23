"""Vercel Serverless Python entrypoint for Voxora."""

from backend.app import create_app

app = create_app()
