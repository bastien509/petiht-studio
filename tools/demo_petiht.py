"""A local demo Petiht on 127.0.0.1, for trying Petiht Studio without petiht.com (spec registration RG4).

It is the test suite's fake Petiht (tests/fake_petiht.py): sign-in, sign-up with an emailed
code, credits, and the creative tools with drawn results. Nothing leaves this computer, and
the page shows a DEMO banner while it is connected.

    python tools/demo_petiht.py [--port 8765] [--activation]

Then in Petiht Studio: Settings > Advanced, API address and the demo key and secret printed
below; sign in as the demo user, or press "Create a Petiht account". With --activation, new
accounts need the code printed here when they are made (as if Petiht had emailed it).
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tests"))
from fake_petiht import FakePetiht  # noqa: E402

# Demo values for this local server only (they open nothing anywhere else).
DEMO = {"api_key": "demo-key-petiht-studio", "api_secret": "demo-secret-petiht-studio", "username": "demo", "password": "demo-petiht"}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--activation", action="store_true", help="new accounts need the emailed code")
    a = ap.parse_args()
    f = FakePetiht(**DEMO, activation_required=a.activation, polls_until_done=2)
    f.start(a.port)
    print("Demo Petiht running (local only). In Petiht Studio, Settings > Advanced:")
    print(f"  API address  {f.base_url}")
    print(f"  API key      {DEMO['api_key']}")
    print(f"  API secret   {DEMO['api_secret']}")
    print(f"Sign in as {DEMO['username']} / {DEMO['password']}, or create an account.")
    if a.activation:
        print(f"Activation code for new accounts: {f.activation_code} (a resend prints a new one)")
    print("Ctrl+C to stop.")
    seen = 0
    try:
        while True:
            time.sleep(1)
            while seen < len(f.activation_emails):
                print(f"  'emailed' code: {f.activation_emails[seen]}")
                seen += 1
    except KeyboardInterrupt:
        f.stop()


if __name__ == "__main__":
    main()
