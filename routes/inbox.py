"""Inbox sync, contact extraction, and CSV export."""

from __future__ import annotations

import logging
from functools import wraps

from flask import Blueprint, Response, jsonify, request, session

from routes.auth import credentials_from_session
from services.csv_service import contacts_to_csv
from services.gmail_service import GmailService

log = logging.getLogger(__name__)
inbox_bp = Blueprint("inbox", __name__)


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        creds = credentials_from_session()
        if not creds:
            return jsonify({"error": "Not authenticated"}), 401
        return view(creds, *args, **kwargs)
    return wrapper


@inbox_bp.route("/contacts")
@login_required
def contacts(creds):
    try:
        max_results = int(request.args.get("max", 100))
    except ValueError:
        max_results = 100
    max_results = max(10, min(max_results, 500))

    try:
        gmail = GmailService(creds)
        # Persist any refreshed token back into the session.
        session["credentials"]["token"] = gmail._creds.token
        session.modified = True
        contacts = gmail.fetch_inbox_contacts(max_results=max_results)
    except Exception as e:  # noqa: BLE001
        log.exception("Failed to fetch inbox contacts")
        return jsonify({"error": str(e)}), 500

    return jsonify({"count": len(contacts), "contacts": contacts})


@inbox_bp.route("/contacts.csv")
@login_required
def contacts_csv(creds):
    try:
        max_results = int(request.args.get("max", 100))
    except ValueError:
        max_results = 100
    max_results = max(10, min(max_results, 500))

    gmail = GmailService(creds)
    contacts = gmail.fetch_inbox_contacts(max_results=max_results)
    csv_text = contacts_to_csv(contacts)

    return Response(
        csv_text,
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=inbox_contacts.csv"},
    )
