#!/usr/bin/env python3
"""End-to-end acceptance check for the Biome API (contract: SPEC.md).

Usage: python3 scripts/accept.py https://<domain>      (live; creates 2 test businesses)
       python3 scripts/accept.py http://127.0.0.1:8080 --plain   (local router, plain /api/... paths)

Live Hostinger Agency ignores .htaccess, so by default routes are called as /api/index.php/<route>.
Exit code 0 only when every check passes.
"""
import base64
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://127.0.0.1:8080"
PREFIX = "/api" if "--plain" in sys.argv else "/api/index.php"
results = []


def call(method, route, body=None, token=None):
    """route is the part after /api, e.g. '/auth/me'. Returns (status, json-or-None)."""
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + PREFIX + route, data=data, method=method)
    req.add_header("Accept", "application/json")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            status, raw = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, raw = e.code, e.read()
    try:
        return status, json.loads(raw or b"null")
    except ValueError:
        return status, None


def check(name, cond, detail=""):
    results.append(bool(cond))
    print(f"{'PASS' if cond else 'FAIL'} {len(results):2d} {name}" + ("" if cond else f"  -> {detail}"))


def main():
    run = str(int(time.time()))
    pw = "Accept-" + run + "-pw!"
    email_a, email_b, email_s = (f"accept+{run}-{x}@example.com" for x in ("a", "b", "s"))

    s, j = call("GET", "/health")
    check("health ok", s == 200 and j == {"ok": True}, (s, j))

    s, a = call("POST", "/auth/signup", {"email": email_a, "password": pw, "businessName": "Accept A " + run})
    check("signup 201 {token,businessId}", s == 201 and a and a.get("token") and a.get("businessId"), (s, a))
    if s != 201:
        return
    tok_a, biz_a = a["token"], a["businessId"]

    s, j = call("POST", "/auth/signup", {"email": email_a, "password": pw, "businessName": "dup"})
    check("duplicate signup 409", s == 409, (s, j))

    s, j = call("POST", "/auth/signup", {"email": "not-an-email", "password": "x", "businessName": ""})
    check("invalid signup 400", s == 400, (s, j))

    s, j = call("POST", "/auth/login", {"email": email_a, "password": pw})
    check("owner login 200 role=owner", s == 200 and j.get("token") and j.get("role") == "owner", (s, j))

    s, j = call("POST", "/auth/login", {"email": email_a, "password": pw + "x"})
    check("bad password 401", s == 401, (s, j))

    s, j = call("GET", "/auth/me")
    check("me without token 401", s == 401, (s, j))

    s, j = call("GET", "/auth/me", token=tok_a)
    check("me returns owner + business", s == 200 and j.get("email") == email_a and j.get("role") == "owner"
          and j.get("businessId") == biz_a and j.get("businessName"), (s, j))

    card = {"name": "Accept card", "reward": "Free coffee", "stampsRequired": 3, "color": "#7c3aed"}
    s, j = call("PUT", "/card", card, tok_a)
    check("owner PUT card 200", s == 200, (s, j))

    s, j = call("PUT", "/card", dict(card, stampsRequired=1), tok_a)
    check("stampsRequired=1 rejected 400", s == 400, (s, j))

    s, j = call("PUT", "/card", dict(card, color="purple"), tok_a)
    check("bad color rejected 400", s == 400, (s, j))

    s, j = call("GET", "/card", token=tok_a)
    check("GET card returns saved fields", s == 200 and all(j.get(k) == v for k, v in card.items()), (s, j))

    s, j = call("GET", "/public/card/" + str(biz_a))
    check("public card (no auth)", s == 200 and j.get("reward") == card["reward"]
          and j.get("stampsRequired") == 3, (s, j))

    s, j = call("POST", "/staff", {"email": email_s, "password": pw}, tok_a)
    check("owner creates staff 201", s == 201 and j and j.get("id"), (s, j))

    s, j = call("POST", "/auth/login", {"email": email_s, "password": pw})
    check("staff login role=staff", s == 200 and j.get("role") == "staff", (s, j))
    tok_s = (j or {}).get("token")

    s, j = call("PUT", "/card", card, tok_s)
    check("staff PUT card 403", s == 403, (s, j))

    s, j = call("GET", "/card", token=tok_s)
    check("staff GET card 200", s == 200 and j.get("name") == card["name"], (s, j))

    today = datetime.now(timezone.utc)
    s, c = call("POST", "/customers", {"businessId": biz_a, "name": "Accept Customer",
                                       "birthday": today.strftime("1990-%m-%d")})
    cid = (c or {}).get("customerId")
    check("customer join 201 {customerId,passUrl}", s == 201 and cid and str(cid) in str(c.get("passUrl", "")), (s, c))

    s, j = call("POST", "/customers", {"businessId": biz_a, "name": "X", "birthday": "1990-13-45"})
    check("bad birthday 400", s == 400, (s, j))

    keys = {"serialNumber", "stamps", "stampsRequired", "reward", "businessName"}
    s, j = call("GET", f"/pass/{cid}/apple")
    check("apple pass JSON", s == 200 and keys <= set(j or {}), (s, j))
    s, j = call("GET", f"/pass/{cid}/google")
    check("google pass JSON", s == 200 and keys <= set(j or {}), (s, j))

    s, j = call("POST", "/stamps", {"customerId": cid}, tok_s)
    check("staff stamps -> 1, not redeemable", s == 200 and j.get("stamps") == 1 and j.get("redeemable") is False, (s, j))

    s, j = call("POST", "/redeem", {"customerId": cid}, tok_s)
    check("redeem too early 409", s == 409, (s, j))

    for _ in range(3):
        s, j = call("POST", "/stamps", {"customerId": cid}, tok_a)
    check("stamps cap at stampsRequired, redeemable", s == 200 and j.get("stamps") == 3 and j.get("redeemable") is True, (s, j))

    s, j = call("POST", "/redeem", {"customerId": cid}, tok_a)
    check("redeem -> stamps 0", s == 200 and j.get("stamps") == 0, (s, j))

    s, b = call("POST", "/auth/signup", {"email": email_b, "password": pw, "businessName": "Accept B " + run})
    tok_b = (b or {}).get("token")
    s, j = call("POST", "/stamps", {"customerId": cid}, tok_b)
    check("other business cannot stamp (404)", s == 404, (s, j))

    s, j = call("GET", "/stats", token=tok_b)
    check("tenant isolation: B sees 0 customers", s == 200 and j.get("customers") == 0, (s, j))

    title = "Accept msg " + run
    s, j = call("POST", "/messages", {"title": title, "body": "Hello from accept.py"}, tok_a)
    check("owner sends message", s in (200, 201) and isinstance(j.get("recipients"), int) and j["recipients"] >= 1, (s, j))

    s, j = call("GET", "/messages", token=tok_a)
    check("owner lists messages", s == 200 and any(m.get("title") == title for m in (j or [])), (s, j))

    s, j = call("GET", f"/customers/{cid}/messages")
    check("customer sees message (public)", s == 200 and any(m.get("title") == title for m in (j or [])), (s, j))

    s, j = call("POST", "/messages", {"title": "x", "body": "y"}, tok_s)
    check("staff send message 403", s == 403, (s, j))

    now = {"now": today.strftime("%Y-%m-%dT12:00:00Z")}
    s1, j1 = call("POST", "/automations/run", now, tok_a)
    s2, j2 = call("POST", "/automations/run", now, tok_a)
    check("automations run, idempotent same day", s1 == 200 and isinstance(j1.get("sent"), int)
          and s2 == 200 and j2.get("sent") == 0, ((s1, j1), (s2, j2)))

    s, j = call("GET", "/stats", token=tok_a)
    check("stats shape", s == 200 and j.get("customers") == 1 and len(j.get("visitsByHour", [])) == 24
          and len(j.get("visitsByWeekday", [])) == 7 and "returningPercent" in j, (s, j))

    # Card branding (logo, stamp icon). A minimal PNG: signature + IHDR chunk.
    png = "data:image/png;base64," + base64.b64encode(
        b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01\x08\x06\0\0\0\x1f\x15\xc4\x89").decode()
    s, j = call("PUT", "/card/image/logo", {"data": png}, tok_a)
    check("owner uploads logo", s == 200 and j.get("logo") == png, (s, j))

    s, j = call("PUT", "/card/image/logo", {"data": "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSkvPg=="}, tok_a)
    check("SVG/non-image upload rejected 400", s == 400, (s, j))

    s, j = call("PUT", "/card/image/logo", {"data": png}, tok_s)
    s2, j2 = call("DELETE", "/card/image/logo", token=tok_b)
    s3, j3 = call("GET", "/public/card/" + str(biz_a))
    check("staff cannot upload (403); other shop cannot remove A's logo", s == 403 and s2 == 200
          and j3.get("logo") == png, ((s, j), (s2, j2)))

    call("PUT", "/card", dict(card, icon="pizza"), tok_a)
    s, j = call("GET", "/public/card/" + str(biz_a))
    check("public card shows logo + chosen icon", s == 200 and j.get("logo") == png and j.get("icon") == "pizza", (s, j))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # network failure etc.: count as a failed check, keep the score honest
        check("unexpected error", False, repr(e))
    print(f"\n{sum(results)}/{len(results)} passed against {BASE}")
    sys.exit(0 if results and all(results) else 1)
