#!/usr/bin/env python3
"""Seeds a local dev platform with demo accounts, listings and photos, through the real API.

Accounts sign in by OTP read from Mailhog. Owners go through the owner request and an admin
approval. Photos come from frontend/docs-frontend/photo_my_house and are uploaded like a user would.
Re-running is safe: existing accounts sign in again, and listings whose title exists are skipped.
backend-dev restarts on every upload (cargo-watch sees the storage volume), which drops pending
OTP codes, so requests wait for /health and sign-ins start over when that happens.

Usage (dev stack up: db, mailhog, backend-dev):
    set -a; . backend/.env; set +a
    python3 backend/seed/seed_demo_data.py --api http://127.0.0.1:<backend-dev port>
"""

import argparse
import calendar
import email
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
PHOTO_DIR = REPO_ROOT / "frontend" / "docs-frontend" / "photo_my_house"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
OTP_CODE_PATTERN = re.compile(r"\b(\d{6})\b")
OTP_MAIL_WAIT_SECONDS = 15
MAX_RATE_LIMIT_RETRIES = 5
MAX_SIGN_IN_ATTEMPTS = 3
BACKEND_RESTART_WAIT_SECONDS = 120
# cargo-watch restarts backend-dev a few seconds after a file lands in storage.
UPLOAD_RESTART_SETTLE_SECONDS = 8

OWNERS = [
    {
        "email": "jeanpaul.mbarga@myhouse.dev",
        "first_name": "Jean-Paul",
        "last_name": "Mbarga",
        "phone": "+237670112233",
        "secondary_phone": "+237690112233",
        "id_number": "CM100200301",
    },
    {
        "email": "aicha.bello@myhouse.dev",
        "first_name": "Aïcha",
        "last_name": "Bello",
        "phone": "+237677445566",
        "secondary_phone": None,
        "id_number": "CM100200302",
    },
    {
        "email": "samuel.nkoulou@myhouse.dev",
        "first_name": "Samuel",
        "last_name": "Nkoulou",
        "phone": "+237699778899",
        "secondary_phone": "+237655778899",
        "id_number": "CM100200303",
    },
]

SEEKERS = [
    {"email": "marie.ngobassa@myhouse.dev", "first_name": "Marie", "last_name": "Ngo Bassa", "phone": "+237651234567"},
    {"email": "ibrahim.moussa@myhouse.dev", "first_name": "Ibrahim", "last_name": "Moussa", "phone": "+237662345678"},
]

# Signs up as a seeker and leaves an owner request pending, so the admin queue has an entry.
PENDING_REQUESTER = {
    "email": "clarisse.fotso@myhouse.dev",
    "first_name": "Clarisse",
    "last_name": "Fotso",
    "phone": "+237673456789",
    "id_number": "CM100200304",
}

# owner index, listing body, photo file names, final state ("published", "unavailable" or "draft").
LISTINGS = [
    (0, {"title": "Appartement meublé à Bonapriso", "type": "apartment", "city": "Douala", "neighborhood": "Bonapriso",
         "price": 350000, "surface_m2": 90, "rooms": 3,
         "description": "Appartement meublé de trois pièces au deuxième étage, salon lumineux, cuisine équipée et gardiennage 24 h/24. Proche des commerces de Bonapriso."},
     ["OIP.webp", "OIP (1).webp", "OIP (2).webp"], "published"),
    (0, {"title": "Studio moderne à Akwa", "type": "studio", "city": "Douala", "neighborhood": "Akwa",
         "price": 120000, "surface_m2": 30, "rooms": 1,
         "description": "Studio rénové avec coin cuisine et douche italienne, idéal pour un jeune actif. À cinq minutes à pied du boulevard de la Liberté."},
     ["OIP (3).webp", "OIP (4).webp"], "published"),
    (0, {"title": "Chambre étudiante à Ndokoti", "type": "room", "city": "Douala", "neighborhood": "Ndokoti",
         "price": 45000, "surface_m2": 14, "rooms": 1,
         "description": "Chambre dans une maison partagée, accès à la cuisine et au salon communs. Quartier animé et bien desservi par les taxis."},
     ["OIP (5).webp"], "unavailable"),
    (1, {"title": "Villa avec jardin à Bastos", "type": "villa", "city": "Yaoundé", "neighborhood": "Bastos",
         "price": 1200000, "surface_m2": 280, "rooms": 6,
         "description": "Grande villa de six pièces avec jardin arboré, garage pour deux voitures et logement de gardien. Quartier résidentiel calme et sécurisé."},
     ["OIP (6).webp", "OIP (7).webp", "OIP (8).webp"], "published"),
    (1, {"title": "Maison familiale à Mvog-Mbi", "type": "house", "city": "Yaoundé", "neighborhood": "Mvog-Mbi",
         "price": 250000, "surface_m2": 120, "rooms": 4,
         "description": "Maison de plain-pied avec quatre pièces, cour fermée et forage. Proche des écoles et du marché de Mvog-Mbi."},
     ["OIP (9).webp", "OIP (10).webp"], "published"),
    (1, {"title": "Duplex en finition à Omnisport", "type": "other", "city": "Yaoundé", "neighborhood": "Omnisport",
         "price": 400000, "surface_m2": 150, "rooms": 5,
         "description": "Duplex en cours de finition, visite possible sur rendez-vous. Annonce encore en brouillon, non visible du public."},
     ["OIP (11).webp"], "draft"),
    (2, {"title": "Appartement vue mer à Kribi", "type": "apartment", "city": "Kribi", "neighborhood": "Mpalla",
         "price": 300000, "surface_m2": 75, "rooms": 2,
         "description": "Appartement de deux pièces face à la plage, terrasse couverte et climatisation dans chaque pièce. Location au mois."},
     ["OIP (2).webp", "OIP (6).webp", "OIP.webp"], "published"),
    (2, {"title": "Studio calme à Bonamoussadi", "type": "studio", "city": "Douala", "neighborhood": "Bonamoussadi",
         "price": 90000, "surface_m2": 25, "rooms": 1,
         "description": "Studio au rez-de-chaussée d'une résidence fermée, eau et électricité au compteur individuel. Parking dans la cour."},
     ["OIP (8).webp", "OIP (4).webp"], "published"),
]


class ApiError(Exception):
    pass


class Api:
    def __init__(self, base_url: str, mailhog_url: str):
        self.base_url = base_url.rstrip("/")
        self.mailhog_url = mailhog_url.rstrip("/")

    def wait_for_backend(self):
        deadline = time.time() + BACKEND_RESTART_WAIT_SECONDS
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(self.base_url + "/health") as response:
                    if response.status == 200:
                        return
            except (urllib.error.URLError, http.client.HTTPException, ConnectionError):
                pass
            time.sleep(2)
        raise ApiError("backend did not come back after a restart")

    def upload(self, path, token, body, content_type, expected):
        """Posts a multipart upload, then lets the restart it triggers in backend-dev finish."""
        result = self.expect(expected, "POST", path, token=token, body=body, content_type=content_type)
        time.sleep(UPLOAD_RESTART_SETTLE_SECONDS)
        self.wait_for_backend()
        return result

    def request(self, method, path, *, token=None, json_body=None, body=None, content_type=None, cookie=None):
        """Returns (status, parsed JSON or None, refresh cookie or None). Waits out a 429 or a restart."""
        headers = {}
        data = body
        if json_body is not None:
            data = json.dumps(json_body).encode()
            headers["Content-Type"] = "application/json"
        elif content_type:
            headers["Content-Type"] = content_type
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if cookie:
            headers["Cookie"] = cookie
        for _ in range(MAX_RATE_LIMIT_RETRIES):
            req = urllib.request.Request(self.base_url + path, data=data, headers=headers, method=method)
            try:
                with urllib.request.urlopen(req) as response:
                    return response.status, _json(response.read()), _refresh_cookie(response.headers)
            except urllib.error.HTTPError as error:
                if error.code == 429:
                    wait = int(error.headers.get("Retry-After", "60"))
                    print(f"  rate limited on {path}, waiting {wait}s")
                    time.sleep(wait)
                    continue
                return error.code, _json(error.read()), None
            except (urllib.error.URLError, http.client.HTTPException, ConnectionError):
                # A dropped connection may have been processed: callers accept the replay outcome.
                print(f"  backend restarting during {path}, waiting")
                self.wait_for_backend()
        raise ApiError(f"{method} {path}: still rate limited after {MAX_RATE_LIMIT_RETRIES} tries")

    def expect(self, expected, method, path, **kwargs):
        status, payload, cookie = self.request(method, path, **kwargs)
        if status not in expected:
            raise ApiError(f"{method} {path} -> {status}: {payload}")
        return status, payload, cookie

    def otp_code(self, address: str, sent_after: float) -> str:
        deadline = time.time() + OTP_MAIL_WAIT_SECONDS
        query = urllib.parse.urlencode({"kind": "to", "query": address, "limit": 5})
        while time.time() < deadline:
            with urllib.request.urlopen(f"{self.mailhog_url}/api/v2/search?{query}") as response:
                messages = json.loads(response.read())["items"]
            recent = [m for m in messages if _mailhog_time(m) >= sent_after]
            for message in sorted(recent, key=lambda m: m["Created"], reverse=True):
                code = _otp_from_raw(message["Raw"]["Data"])
                if code:
                    return code
            time.sleep(1)
        raise ApiError(f"no OTP mail for {address} in Mailhog")


def _json(raw: bytes):
    try:
        return json.loads(raw) if raw else None
    except ValueError:
        return raw.decode(errors="replace")


def _refresh_cookie(headers):
    for value in headers.get_all("Set-Cookie") or []:
        if value.startswith("refresh_token="):
            return value.split(";", 1)[0]
    return None


def _mailhog_time(message) -> float:
    # Mailhog stamps messages in UTC, e.g. 2026-12-12T01:48:19.05Z.
    return calendar.timegm(time.strptime(message["Created"][:19], "%Y-%m-%dT%H:%M:%S"))


def _otp_from_raw(raw: str):
    parsed = email.message_from_string(raw)
    parts = parsed.walk() if parsed.is_multipart() else [parsed]
    for part in parts:
        payload = part.get_payload(decode=True)
        if payload:
            text = re.sub(r"<[^>]+>", " ", payload.decode(errors="replace"))
            match = OTP_CODE_PATTERN.search(text)
            if match:
                return match.group(1)
    return None


def multipart(fields, files):
    """Encodes text fields and (name, filename, bytes, mime) files as multipart/form-data."""
    boundary = uuid.uuid4().hex
    chunks = []
    for name, value in fields:
        chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    for name, filename, content, mime in files:
        chunks.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
            f"Content-Type: {mime}\r\n\r\n".encode()
            + content
            + b"\r\n"
        )
    chunks.append(f"--{boundary}--\r\n".encode())
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def sign_in(api: Api, person) -> tuple:
    """OTP sign-in, registering the account on first use. Returns (access token, refresh cookie)."""
    for _ in range(MAX_SIGN_IN_ATTEMPTS):
        try:
            return _sign_in_once(api, person)
        except ApiError as error:
            # A restart between the OTP request and its verification drops the code.
            print(f"  sign-in of {person['email']} failed ({error}), retrying")
            api.wait_for_backend()
    raise ApiError(f"could not sign in {person['email']}")


def _sign_in_once(api: Api, person) -> tuple:
    # Slack for clock drift between the host and the Docker VM.
    sent_after = time.time() - 5
    api.expect({200}, "POST", "/api/v1/auth/otp/request", json_body={"email": person["email"]})
    code = api.otp_code(person["email"], sent_after)
    _, payload, cookie = api.expect({200}, "POST", "/api/v1/auth/otp/verify",
                                    json_body={"email": person["email"], "code": code})
    data = payload["data"]
    if not data["is_new_user"]:
        return data["access_token"], cookie
    _, payload, cookie = api.expect({200}, "POST", "/api/v1/auth/register", json_body={
        "registration_ticket": data["registration_ticket"],
        "first_name": person["first_name"],
        "last_name": person["last_name"],
        "phone": person["phone"],
    })
    print(f"  registered {person['email']}")
    return payload["data"]["access_token"], cookie


def submit_owner_request(api: Api, token: str, person) -> str | None:
    """Submits an owner request with two photos as identity documents. Returns its id, or None if one is pending."""
    identity = {"full_name": f"{person['first_name']} {person['last_name']}", "id_type": "national_id",
                "id_number": person["id_number"]}
    fields = [("phone", person["phone"]), ("identity_data", json.dumps(identity))]
    if person.get("secondary_phone"):
        fields.append(("secondary_phone", person["secondary_phone"]))
    files = [("documents", name, (PHOTO_DIR / name).read_bytes(), "image/webp") for name in ("OIP (3).webp", "OIP (5).webp")]
    body, content_type = multipart(fields, files)
    status, payload, _ = api.upload("/api/v1/owner-requests", token, body, content_type, {201, 409})
    if status == 409:
        return None
    return payload["data"]["id"]


def role_of(api: Api, token: str) -> str:
    _, payload, _ = api.expect({200}, "GET", "/api/v1/users/me", token=token)
    return payload["data"]["role"]


def ensure_owner(api: Api, admin_token: str, person) -> str:
    """Returns an access token carrying the owner role, approving a fresh request when needed."""
    token, cookie = sign_in(api, person)
    if role_of(api, token) == "owner":
        return token
    request_id = submit_owner_request(api, token, person)
    if request_id is None:
        _, payload, _ = api.expect({200}, "GET", "/api/v1/admin/owner-requests?status=pending&q="
                                   + urllib.parse.quote(person["email"]), token=admin_token)
        request_id = payload["data"][0]["id"]
    api.expect({200}, "PATCH", f"/api/v1/admin/owner-requests/{request_id}", token=admin_token,
               json_body={"status": "approved"})
    print(f"  approved owner request of {person['email']}")
    # The role travels in the JWT, so a refresh is what makes it effective.
    _, payload, _ = api.expect({200}, "POST", "/api/v1/auth/refresh", cookie=cookie)
    return payload["data"]["access_token"]


def existing_titles(api: Api, token: str) -> set:
    _, payload, _ = api.expect({200}, "GET", "/api/v1/users/me/listings?per_page=50", token=token)
    return {listing["title"] for listing in payload["data"]}


def create_listing(api: Api, token: str, listing, photos, final_state):
    _, payload, _ = api.expect({201}, "POST", "/api/v1/listings", token=token, json_body=listing)
    listing_id = payload["data"]["id"]
    for name in photos:
        body, content_type = multipart([("listing_id", listing_id)],
                                       [("file", name, (PHOTO_DIR / name).read_bytes(), "image/webp")])
        api.upload("/api/v1/media/upload", token, body, content_type, {201})
    if final_state in ("published", "unavailable"):
        api.expect({200}, "POST", f"/api/v1/listings/{listing_id}/publish", token=token)
    if final_state == "unavailable":
        api.expect({200}, "PATCH", f"/api/v1/listings/{listing_id}/status", token=token,
                   json_body={"status": "unavailable"})
    print(f"  {final_state}: {listing['title']} ({len(photos)} photos)")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--api", required=True, help="backend base URL, e.g. http://127.0.0.1:3000")
    parser.add_argument("--mailhog", default="http://127.0.0.1:8025", help="Mailhog UI base URL")
    parser.add_argument("--admin-email", default=os.environ.get("ADMIN_BOOTSTRAP_EMAIL"))
    parser.add_argument("--admin-password", default=os.environ.get("ADMIN_BOOTSTRAP_PASSWORD"))
    args = parser.parse_args()

    # Demo data must never reach a shared environment.
    if urllib.parse.urlparse(args.api).hostname not in LOCAL_HOSTS:
        sys.exit("--api must point at a local backend (localhost or 127.0.0.1)")
    if not args.admin_email or not args.admin_password:
        sys.exit("set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD, or pass --admin-email/--admin-password")

    api = Api(args.api, args.mailhog)
    print("admin")
    _, payload, _ = api.expect({200}, "POST", "/api/v1/admin/auth/login",
                               json_body={"email": args.admin_email, "password": args.admin_password})
    admin_token = payload["data"]["access_token"]

    print("owners")
    owner_tokens = [ensure_owner(api, admin_token, owner) for owner in OWNERS]

    print("seekers")
    for seeker in SEEKERS:
        sign_in(api, seeker)
    token, _ = sign_in(api, PENDING_REQUESTER)
    if role_of(api, token) != "owner" and submit_owner_request(api, token, PENDING_REQUESTER):
        print(f"  pending owner request from {PENDING_REQUESTER['email']}")

    print("listings")
    titles = [existing_titles(api, token) for token in owner_tokens]
    for owner_index, listing, photos, final_state in LISTINGS:
        if listing["title"] in titles[owner_index]:
            print(f"  exists: {listing['title']}")
            continue
        create_listing(api, owner_tokens[owner_index], listing, photos, final_state)

    print("done")


if __name__ == "__main__":
    try:
        main()
    except ApiError as error:
        sys.exit(f"seed failed: {error}")
