"""TripSplit local web server and Gemini research API proxy."""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
import threading
import time
from collections import defaultdict, deque
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
MAX_BODY_BYTES = 32_000
RATE_LIMIT = 5
RATE_WINDOW_SECONDS = 60
REQUEST_TIMES: dict[str, deque[float]] = defaultdict(deque)
REQUEST_TIMES_LOCK = threading.Lock()


def load_dotenv() -> None:
    """Load simple KEY=value entries without overriding process environment."""
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name, value = name.strip(), value.strip().strip('"').strip("'")
        if name and name not in os.environ:
            os.environ[name] = value


load_dotenv()


def normalize_citations(steps: list[dict[str, Any]]) -> list[dict[str, str]]:
    citations: list[dict[str, str]] = []
    seen: set[str] = set()
    for step in steps:
        if step.get("type") != "model_output":
            continue
        for block in step.get("content", []) or []:
            for annotation in block.get("annotations", []) or []:
                if annotation.get("type") != "url_citation":
                    continue
                url = str(annotation.get("url", "")).strip()
                parsed = urlparse(url)
                if parsed.scheme not in {"https", "http"} or not parsed.netloc or url in seen:
                    continue
                seen.add(url)
                citations.append({
                    "title": str(annotation.get("title") or parsed.netloc)[:180],
                    "url": url,
                })
    return citations[:12]


def extract_output(payload: dict[str, Any]) -> tuple[str, list[dict[str, str]]]:
    parts: list[str] = []
    steps = payload.get("steps") or []
    for step in steps:
        if step.get("type") != "model_output":
            continue
        for block in step.get("content", []) or []:
            if block.get("type") == "text" and block.get("text"):
                parts.append(str(block["text"]))
    answer = "\n\n".join(parts).strip() or str(payload.get("output_text", "")).strip()
    return answer, normalize_citations(steps)


def build_research_prompt(data: dict[str, Any]) -> str:
    trip = data.get("trip") if isinstance(data.get("trip"), dict) else {}
    history = data.get("history") if isinstance(data.get("history"), list) else []
    context_lines = []
    for label, key in (("Starting city", "origin"), ("Destination", "destination"),
                       ("Dates", "dates"), ("Travelers", "travelers"),
                       ("Budget per traveler", "budget")):
        value = str(trip.get(key, "")).strip()
        if value:
            context_lines.append(f"- {label}: {value[:180]}")

    conversation_lines = []
    for item in history[-8:]:
        if not isinstance(item, dict):
            continue
        role = "Traveler" if item.get("role") == "user" else "TripSplit"
        content = re.sub(r"\s+", " ", str(item.get("content", ""))).strip()[:1600]
        if content:
            conversation_lines.append(f"{role}: {content}")

    return f"""You are TripSplit's travel research assistant. Research the travel request using Google Search grounding, then provide a concise, useful shortlist that fits the traveler's stated preferences.

TRIP CONTEXT
{chr(10).join(context_lines) if context_lines else '- No structured trip fields were provided'}

LATEST REQUEST
{str(data.get('prompt', '')).strip()[:5000]}

PRIOR CONVERSATION
{chr(10).join(conversation_lines) if conversation_lines else '- This is the first message'}

RESEARCH AND TRUST RULES
- Search the web for current, relevant facts. Prefer official tourism, transport, and provider pages where possible.
- Ground factual claims in the returned citations. The app will display source links below your answer.
- Do not invent live flight fares, hotel prices, availability, booking links, or provider integrations. If a price is not verifiable in the sources, say it needs checking directly with the provider.
- Separate sourced facts from your own recommendations. Note dates or conditions that could change.
- Do not say a booking has been made. TripSplit only helps the traveler research and compare.
- Keep the result focused: best-fit recommendation, why it fits, two alternatives with tradeoffs when useful, budget considerations, and what the traveler should verify before booking.
- If preferences are underspecified, state the key assumption and ask at most one useful follow-up question at the end."""


class TripSplitHandler(SimpleHTTPRequestHandler):
    server_version = "TripSplit/0.1"

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt: str, *args: Any) -> None:
        # Keep request logging useful without ever logging prompts or API headers.
        super().log_message(fmt, *args)

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self._cors_headers()
        self.end_headers()
        self.wfile.write(encoded)

    def _allowed_origins(self) -> set[str]:
        return {item.strip() for item in os.getenv("TRIPSPLIT_ALLOWED_ORIGINS", "").split(",") if item.strip()}

    def _rate_limited(self) -> bool:
        now = time.monotonic()
        client = self.client_address[0]
        with REQUEST_TIMES_LOCK:
            hits = REQUEST_TIMES[client]
            while hits and now - hits[0] >= RATE_WINDOW_SECONDS:
                hits.popleft()
            if len(hits) >= RATE_LIMIT:
                return True
            hits.append(now)
        return False

    def _cors_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin and origin in self._allowed_origins():
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors_headers()
        self.end_headers()

    def do_GET(self) -> None:
        if self.path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "provider": "Gemini API",
                "model": os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
                "configured": bool(os.getenv("GEMINI_API_KEY")),
            })
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path != "/api/plan":
            self._send_json(404, {"error": "Endpoint not found."})
            return

        allowed_origins = self._allowed_origins()
        request_origin = self.headers.get("Origin", "")
        if allowed_origins and request_origin not in allowed_origins:
            self._send_json(403, {"error": "This site is not allowed to use the TripSplit research API."})
            return

        raw_length = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_length)
        except ValueError:
            self._send_json(400, {"error": "Invalid request size."})
            return
        if length <= 0 or length > MAX_BODY_BYTES:
            self._send_json(413, {"error": "Request must be between 1 byte and 32 KB."})
            return
        try:
            data = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send_json(400, {"error": "Request body must be valid JSON."})
            return
        if not isinstance(data, dict):
            self._send_json(400, {"error": "Request body must be a JSON object."})
            return
        prompt = str(data.get("prompt", "")).strip()
        if not prompt:
            self._send_json(400, {"error": "Tell the agent what kind of trip you want to research."})
            return
        if len(prompt) > 5000:
            self._send_json(413, {"error": "Keep your request under 5,000 characters."})
            return

        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if not api_key:
            self._send_json(503, {"error": "Gemini is not configured yet. Add GEMINI_API_KEY to the server's .env file, then restart TripSplit."})
            return
        if self._rate_limited():
            self._send_json(429, {"error": "Too many research requests from this network. Please wait a minute and try again."})
            return

        model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
        endpoint = "https://generativelanguage.googleapis.com/v1beta/interactions"
        body = json.dumps({
            "model": model,
            "input": build_research_prompt(data),
            "tools": [{"type": "google_search"}],
        }).encode("utf-8")
        request = urllib.request.Request(
            endpoint,
            data=body,
            headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=100) as response:
                result = json.loads(response.read())
        except urllib.error.HTTPError as error:
            try:
                details = json.loads(error.read())
                message = details.get("error", {}).get("message", "Gemini request failed.")
            except (json.JSONDecodeError, AttributeError):
                message = "Gemini request failed. Check the API key, model, and quota."
            status = 429 if error.code == 429 else 502
            self._send_json(status, {"error": str(message)[:600]})
            return
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            self._send_json(502, {"error": f"Could not complete Gemini research: {str(error)[:300]}"})
            return

        answer, citations = extract_output(result)
        if not answer:
            self._send_json(502, {"error": "Gemini returned no answer. Please try again with a more specific request."})
            return
        self._send_json(200, {"answer": answer, "citations": citations, "model": model})


def main() -> None:
    host = os.getenv("TRIPSPLIT_HOST", "127.0.0.1")
    port = int(os.getenv("PORT", os.getenv("TRIPSPLIT_PORT", "4173")))
    server = ThreadingHTTPServer((host, port), TripSplitHandler)
    print(f"TripSplit is running at http://{host}:{port}")
    print("Press Ctrl+C to stop the server.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nTripSplit server stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
