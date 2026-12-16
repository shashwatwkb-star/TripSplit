"""TripSplit local web server and Gemini research API proxy."""

from __future__ import annotations

import concurrent.futures
import json
import math
import os
import re
import ssl
import sys
import urllib.error
import urllib.request
import threading
import time
from collections import defaultdict, deque
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
MAX_BODY_BYTES = 32_000
RATE_LIMIT = 5
RATE_WINDOW_SECONDS = 60
REQUEST_TIMES: dict[str, deque[float]] = defaultdict(deque)
REQUEST_TIMES_LOCK = threading.Lock()

INDIA_BOUNDS = {
    "lamin": 6.0,
    "lamax": 37.5,
    "lomin": 68.0,
    "lomax": 97.5,
}
LIVE_CACHE_TTL_SECONDS = 15.0
LIVE_FLIGHTS_LOCK = threading.Lock()
LIVE_FLIGHTS_CACHE: dict[str, Any] = {
    "fetched_at": 0.0,
    "payload": None,
}

INDIAN_AIRLINES_BY_ICAO: dict[str, tuple[str, str]] = {
    "IGO": ("6E", "IndiGo"),
    "AIC": ("AI", "Air India"),
    "AXB": ("IX", "Air India Express"),
    "AKJ": ("QP", "Akasa Air"),
    "SEJ": ("SG", "SpiceJet"),
    "VTI": ("UK", "Vistara"),
    "LLR": ("9I", "Alliance Air"),
    "SDG": ("S5", "Star Air"),
    "F91": ("IC", "Fly91"),
    "FLY": ("IC", "Fly91"),
    "IAD": ("I5", "AIX Connect"),
    "BDA": ("BZ", "Blue Dart Aviation"),
    "GOW": ("G8", "Go First"),
    "UAE": ("EK", "Emirates"),
    "ETD": ("EY", "Etihad Airways"),
    "QTR": ("QR", "Qatar Airways"),
    "SIA": ("SQ", "Singapore Airlines"),
    "THY": ("TK", "Turkish Airlines"),
    "DLH": ("LH", "Lufthansa"),
    "BAW": ("BA", "British Airways"),
    "AFR": ("AF", "Air France"),
    "KLM": ("KL", "KLM"),
    "THA": ("TG", "Thai Airways"),
    "MAS": ("MH", "Malaysia Airlines"),
    "CPA": ("CX", "Cathay Pacific"),
    "SLK": ("MI", "SilkAir"),
    "ALK": ("UL", "SriLankan Airlines"),
    "BBC": ("BG", "Biman Bangladesh"),
    "RNA": ("RA", "Nepal Airlines"),
    "FDB": ("FZ", "flydubai"),
    "ABY": ("G9", "Air Arabia"),
    "SVA": ("SV", "Saudia"),
    "OMA": ("WY", "Oman Air"),
    "GFA": ("GF", "Gulf Air"),
    "KAC": ("KU", "Kuwait Airways"),
}

INDIA_MAJOR_AIRPORTS: list[tuple[str, str, float, float]] = [
    ("DEL", "Delhi", 28.5562, 77.1000),
    ("BOM", "Mumbai", 19.0896, 72.8656),
    ("BLR", "Bengaluru", 13.1986, 77.7066),
    ("HYD", "Hyderabad", 17.2403, 78.4294),
    ("MAA", "Chennai", 12.9941, 80.1709),
    ("CCU", "Kolkata", 22.6547, 88.4467),
    ("AMD", "Ahmedabad", 23.0734, 72.6266),
    ("PNQ", "Pune", 18.5822, 73.9197),
    ("GOX", "North Goa (Mopa)", 15.7364, 73.8682),
    ("GOI", "South Goa (Dabolim)", 15.3808, 73.8314),
    ("COK", "Kochi", 10.1520, 76.4019),
    ("JAI", "Jaipur", 26.8242, 75.8122),
    ("LKO", "Lucknow", 26.7606, 80.8893),
    ("GAU", "Guwahati", 26.1061, 91.5859),
    ("TRV", "Thiruvananthapuram", 8.4821, 76.9200),
    ("BBI", "Bhubaneswar", 20.2444, 85.8178),
    ("PAT", "Patna", 25.5913, 85.0880),
    ("IXC", "Chandigarh", 30.6735, 76.7885),
    ("SXR", "Srinagar", 33.9871, 74.7742),
    ("ATQ", "Amritsar", 31.7096, 74.7973),
    ("NAG", "Nagpur", 21.0922, 79.0472),
    ("IDR", "Indore", 22.7217, 75.8011),
    ("VNS", "Varanasi", 25.4524, 82.8593),
    ("VTZ", "Visakhapatnam", 17.7212, 83.2245),
    ("IXB", "Bagdogra", 26.6812, 88.3286),
    ("IXZ", "Port Blair", 11.6412, 92.7297),
    ("IXL", "Leh", 34.1359, 77.5465),
]

ADSB_LOL_INDIA_HUBS: list[tuple[float, float, int]] = [
    (28.55, 77.10, 250),  # North / Delhi FIR
    (19.09, 72.87, 250),  # West / Mumbai FIR
    (13.20, 77.71, 250),  # South / Bengaluru-Chennai
    (22.65, 88.45, 250),  # East / Kolkata
    (26.11, 91.59, 250),  # Northeast / Guwahati
    (21.15, 79.09, 250),  # Central / Nagpur
    (11.64, 92.73, 250),  # Andaman / Port Blair
]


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


def _in_india_bounds(lat: float, lon: float) -> bool:
    return (
        INDIA_BOUNDS["lamin"] <= lat <= INDIA_BOUNDS["lamax"]
        and INDIA_BOUNDS["lomin"] <= lon <= INDIA_BOUNDS["lomax"]
    )


def _airline_for_callsign(callsign: str) -> tuple[str, str]:
    clean = callsign.strip().upper()
    prefix = clean[:3]
    if prefix in INDIAN_AIRLINES_BY_ICAO:
        return INDIAN_AIRLINES_BY_ICAO[prefix]
    return ("", "Other / Private")


def _nearest_india_airport(lat: float, lon: float) -> dict[str, Any] | None:
    best: dict[str, Any] | None = None
    best_dist = float("inf")
    lat_rad = math.radians(lat)
    for code, city, alat, alon in INDIA_MAJOR_AIRPORTS:
        dlat = math.radians(alat - lat)
        dlon = math.radians(alon - lon) * math.cos(lat_rad)
        dist_km = 6371.0 * math.hypot(dlat, dlon)
        if dist_km < best_dist:
            best_dist = dist_km
            best = {"code": code, "city": city, "distanceKm": round(dist_km)}
    return best


def _normalize_aircraft(
    *,
    icao24: str,
    callsign: str,
    origin_country: str,
    lat: float,
    lon: float,
    altitude_ft: int | None,
    ground_speed_kts: int | None,
    track: float | None,
    vertical_rate_fpm: int | None,
    on_ground: bool,
    squawk: str,
    last_contact: int,
    aircraft_type: str = "",
    registration: str = "",
) -> dict[str, Any]:
    clean_callsign = callsign.strip().upper() or icao24.upper()
    iata_prefix, airline_name = _airline_for_callsign(clean_callsign)
    altitude_m = round(altitude_ft * 0.3048) if altitude_ft is not None else None
    speed_kmh = round(ground_speed_kts * 1.852) if ground_speed_kts is not None else None
    return {
        "icao24": icao24.lower(),
        "callsign": clean_callsign,
        "airlineCode": iata_prefix,
        "airlineName": airline_name,
        "originCountry": origin_country or "India",
        "lat": round(lat, 5),
        "lon": round(lon, 5),
        "altitudeFt": altitude_ft,
        "altitudeM": altitude_m,
        "groundSpeedKts": ground_speed_kts,
        "groundSpeedKmh": speed_kmh,
        "track": round(track, 1) if track is not None else 0.0,
        "verticalRateFpm": vertical_rate_fpm,
        "onGround": bool(on_ground),
        "squawk": squawk or "",
        "lastContact": last_contact,
        "aircraftType": aircraft_type,
        "registration": registration,
        "nearestAirport": _nearest_india_airport(lat, lon),
    }


def _build_ssl_context() -> ssl.SSLContext:
    """Build a verified TLS context across standard Python and MSYS2/Windows setups."""
    default_paths = ssl.get_default_verify_paths()
    if default_paths.cafile and Path(default_paths.cafile).is_file():
        return ssl.create_default_context()

    try:
        import certifi  # type: ignore
        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        pass

    prefix_root = Path(sys.prefix).parent
    candidates = [
        prefix_root / "etc" / "pki" / "ca-trust" / "extracted" / "pem" / "tls-ca-bundle.pem",
        prefix_root / "usr" / "ssl" / "certs" / "ca-bundle.crt",
        Path("/etc/ssl/certs/ca-certificates.crt"),
        Path("/etc/pki/tls/certs/ca-bundle.crt"),
    ]
    for candidate in candidates:
        if candidate.is_file():
            return ssl.create_default_context(cafile=str(candidate))

    ctx = ssl.create_default_context()
    if hasattr(ssl, "enum_certificates"):
        pem_parts: list[str] = []
        for store in ("ROOT", "CA"):
            for cert, enc, _ in ssl.enum_certificates(store):
                if enc == "x509_asn":
                    pem_parts.append(ssl.DER_cert_to_PEM_cert(cert))
        if pem_parts:
            ctx.load_verify_locations(cadata="\n".join(pem_parts))
    return ctx


SSL_CONTEXT = _build_ssl_context()


def _fetch_json(url: str, timeout: float = 12.0, headers: dict[str, str] | None = None) -> Any:
    req_headers = {"User-Agent": "TripSplit-India-LiveFlights/0.1", "Accept": "application/json"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers, method="GET")
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CONTEXT) as resp:
        return json.loads(resp.read())


def _fetch_opensky_india() -> tuple[list[dict[str, Any]], int]:
    url = (
        "https://opensky-network.org/api/states/all"
        f"?lamin={INDIA_BOUNDS['lamin']}&lomin={INDIA_BOUNDS['lomin']}"
        f"&lamax={INDIA_BOUNDS['lamax']}&lomax={INDIA_BOUNDS['lomax']}"
    )
    data = _fetch_json(url, timeout=12.0)
    states = data.get("states") or []
    snapshot_ts = int(data.get("time") or time.time())
    flights: list[dict[str, Any]] = []
    for row in states:
        if not isinstance(row, list) or len(row) < 12:
            continue
        lon = row[5]
        lat = row[6]
        if lat is None or lon is None or not _in_india_bounds(float(lat), float(lon)):
            continue
        icao24 = str(row[0] or "").strip()
        if not icao24:
            continue
        raw_alt = row[13] if len(row) > 13 and row[13] is not None else row[7]
        alt_ft = round(float(raw_alt) * 3.28084) if raw_alt is not None else None
        vel_kts = round(float(row[9]) * 1.94384) if row[9] is not None else None
        vrate_fpm = round(float(row[11]) * 196.85) if row[11] is not None else None
        on_ground = bool(row[8])
        if on_ground and alt_ft is None:
            alt_ft = 0
        flights.append(
            _normalize_aircraft(
                icao24=icao24,
                callsign=str(row[1] or ""),
                origin_country=str(row[2] or ""),
                lat=float(lat),
                lon=float(lon),
                altitude_ft=alt_ft,
                ground_speed_kts=vel_kts,
                track=float(row[10]) if row[10] is not None else 0.0,
                vertical_rate_fpm=vrate_fpm,
                on_ground=on_ground,
                squawk=str(row[14] or "") if len(row) > 14 else "",
                last_contact=int(row[4] or snapshot_ts),
            )
        )
    return flights, snapshot_ts


def _fetch_adsb_lol_india() -> tuple[list[dict[str, Any]], int]:
    by_hex: dict[str, dict[str, Any]] = {}
    now_ts = int(time.time())

    def fetch_hub(hub: tuple[float, float, int]) -> list[dict[str, Any]]:
        lat, lon, radius_nm = hub
        url = f"https://api.adsb.lol/v2/point/{lat}/{lon}/{radius_nm}"
        data = _fetch_json(url, timeout=6.0)
        return data.get("ac") or []

    with concurrent.futures.ThreadPoolExecutor(max_workers=len(ADSB_LOL_INDIA_HUBS)) as pool:
        futures = [pool.submit(fetch_hub, hub) for hub in ADSB_LOL_INDIA_HUBS]
        for fut in concurrent.futures.as_completed(futures):
            try:
                records = fut.result()
            except Exception:
                continue
            for ac in records:
                if not isinstance(ac, dict):
                    continue
                hex_id = str(ac.get("hex") or "").strip().lower()
                alat = ac.get("lat")
                alon = ac.get("lon")
                if not hex_id or alat is None or alon is None:
                    continue
                if not _in_india_bounds(float(alat), float(alon)):
                    continue
                raw_alt = ac.get("alt_baro")
                on_ground = raw_alt == "ground"
                alt_ft: int | None
                if on_ground:
                    alt_ft = 0
                elif isinstance(raw_alt, (int, float)):
                    alt_ft = int(round(float(raw_alt)))
                elif isinstance(ac.get("alt_geom"), (int, float)):
                    alt_ft = int(round(float(ac["alt_geom"])))
                else:
                    alt_ft = None
                gs_kts = round(float(ac["gs"])) if isinstance(ac.get("gs"), (int, float)) else None
                track = float(ac["track"]) if isinstance(ac.get("track"), (int, float)) else 0.0
                vrate = round(float(ac["baro_rate"])) if isinstance(ac.get("baro_rate"), (int, float)) else None
                seen_sec = float(ac.get("seen") or 0)
                by_hex[hex_id] = _normalize_aircraft(
                    icao24=hex_id,
                    callsign=str(ac.get("flight") or ""),
                    origin_country="ADS-B",
                    lat=float(alat),
                    lon=float(alon),
                    altitude_ft=alt_ft,
                    ground_speed_kts=gs_kts,
                    track=track,
                    vertical_rate_fpm=vrate,
                    on_ground=on_ground,
                    squawk=str(ac.get("squawk") or ""),
                    last_contact=max(0, int(now_ts - seen_sec)),
                    aircraft_type=str(ac.get("t") or "").strip(),
                    registration=str(ac.get("r") or "").strip(),
                )
    if not by_hex:
        raise RuntimeError("No live ADS-B aircraft returned from adsb.lol for India.")
    return list(by_hex.values()), now_ts


def _summarize_live_flights(flights: list[dict[str, Any]], source: str, snapshot_ts: int) -> dict[str, Any]:
    en_route = [f for f in flights if not f["onGround"]]
    altitudes = [f["altitudeFt"] for f in en_route if isinstance(f["altitudeFt"], int) and f["altitudeFt"] > 0]
    avg_alt = round(sum(altitudes) / len(altitudes)) if altitudes else 0
    bands = {
        "below10k": sum(1 for a in altitudes if a < 10_000),
        "mid10kTo30k": sum(1 for a in altitudes if 10_000 <= a <= 30_000),
        "above30k": sum(1 for a in altitudes if a > 30_000),
    }
    airline_counts: dict[str, int] = defaultdict(int)
    for f in flights:
        airline_counts[f["airlineName"]] += 1
    top_airlines = [
        {"name": name, "count": count}
        for name, count in sorted(airline_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:8]
    ]
    return {
        "ok": True,
        "region": "India",
        "bounds": INDIA_BOUNDS,
        "source": source,
        "snapshotAt": snapshot_ts,
        "fetchedAt": int(time.time()),
        "metrics": {
            "totalTracked": len(flights),
            "enRoute": len(en_route),
            "onGround": len(flights) - len(en_route),
            "avgAltitudeFt": avg_alt,
            "altitudeBands": bands,
            "topAirlines": top_airlines,
        },
        "flights": flights,
    }


def get_india_live_flights(force_refresh: bool = False) -> dict[str, Any]:
    now = time.monotonic()
    with LIVE_FLIGHTS_LOCK:
        cached_payload = LIVE_FLIGHTS_CACHE["payload"]
        age = now - float(LIVE_FLIGHTS_CACHE["fetched_at"])
        if cached_payload is not None and not force_refresh and age < LIVE_CACHE_TTL_SECONDS:
            return {**cached_payload, "cached": True, "cacheAgeSec": round(age, 1)}

    errors: list[str] = []
    by_icao: dict[str, dict[str, Any]] = {}
    sources_used: list[str] = []
    snapshot_ts = int(time.time())

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        fut_opensky = pool.submit(_fetch_opensky_india)
        fut_adsb = pool.submit(_fetch_adsb_lol_india)

        try:
            os_flights, os_ts = fut_opensky.result()
            if os_flights:
                sources_used.append("OpenSky Network")
                snapshot_ts = os_ts
                for item in os_flights:
                    by_icao[item["icao24"]] = item
        except Exception as exc:
            errors.append(f"OpenSky Network: {type(exc).__name__}: {str(exc)[:120]}")

        try:
            al_flights, al_ts = fut_adsb.result()
            if al_flights:
                sources_used.append("adsb.lol")
                snapshot_ts = max(snapshot_ts, al_ts)
                for item in al_flights:
                    existing = by_icao.get(item["icao24"])
                    if existing:
                        # Prefer adsb.lol live fields (usually fresher + includes type/registration).
                        merged = {**existing, **item}
                        if not merged["callsign"] and existing["callsign"]:
                            merged["callsign"] = existing["callsign"]
                        by_icao[item["icao24"]] = merged
                    else:
                        by_icao[item["icao24"]] = item
        except Exception as exc:
            errors.append(f"adsb.lol: {type(exc).__name__}: {str(exc)[:120]}")

    flights = list(by_icao.values())
    source = " + ".join(sources_used)

    if not flights:
        with LIVE_FLIGHTS_LOCK:
            stale = LIVE_FLIGHTS_CACHE["payload"]
        if stale is not None:
            return {
                **stale,
                "cached": True,
                "stale": True,
                "warning": "Showing last cached India snapshot while live feeds recover.",
            }
        raise RuntimeError(" ; ".join(errors) or "Live ADS-B feeds are currently unreachable.")

    payload = _summarize_live_flights(flights, source, snapshot_ts)
    with LIVE_FLIGHTS_LOCK:
        LIVE_FLIGHTS_CACHE["fetched_at"] = time.monotonic()
        LIVE_FLIGHTS_CACHE["payload"] = payload
    return {**payload, "cached": False, "cacheAgeSec": 0.0}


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
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "provider": "Gemini API",
                "model": os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
                "configured": bool(os.getenv("GEMINI_API_KEY")),
                "liveFlightsRegion": "India",
            })
            return
        if parsed.path == "/api/live-flights":
            query = parse_qs(parsed.query)
            force_refresh = query.get("refresh", ["0"])[0] == "1"
            try:
                payload = get_india_live_flights(force_refresh=force_refresh)
                self._send_json(200, payload)
            except Exception as error:
                self._send_json(502, {
                    "ok": False,
                    "error": f"Could not load live India ADS-B flights: {str(error)[:260]}",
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
            with urllib.request.urlopen(request, timeout=100, context=SSL_CONTEXT) as response:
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
