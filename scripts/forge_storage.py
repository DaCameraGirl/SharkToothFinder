"""Prepares an installed test app for the attempts to get in: two finds saved by version 1.0, and forged memberships.

Usage: forge_storage.py android <copy of the RKStorage database>
       forge_storage.py ios <data folder of the app on the simulator>
"""

import json
import sqlite3
import sys
import time
from pathlib import Path

APP = "com.dacameragirl.sharktoothfinder"
now = int(time.time() * 1000)
iso = "2026-11-02T15:00:00.000Z"
finds = [
    {
        "id": f"find_{i}", "createdAtIso": iso, "updatedAtIso": iso, "title": f"Find {i}", "speciesId": None, "speciesName": "Unknown", "confidence": 0.5,
        "uncertainty": 0.5, "exposureState": "surface", "morphometrics": None, "notes": "from version one", "photoUri": None, "location": None, "beachZone": None,
        "estimatedLengthMm": 31, "verifiedByUser": False,
    }
    for i in range(2)
]
finds[0]["specimen"] = {"catalogNumber": "STF-0007", "formation": "Peace River"}
member = json.dumps({"tier": "pro", "productId": f"{APP}.pro.yearly", "expiresMs": now + 10**12, "renews": True, "checkedMs": now})
entries = {
    "@sharktoothfinder/collection_v1": json.dumps(finds),
    "@sharktoothfinder/membership_v1": member,
    "sharktoothfinder.membership": member,
    "EXPO_PUBLIC_BILLING": "private",
}

if sys.argv[1] == "android":
    db = sqlite3.connect(sys.argv[2])
    db.executemany("INSERT OR REPLACE INTO catalystLocalStorage (key, value) VALUES (?, ?)", entries.items())
    db.commit()
    db.close()
    # The protected storage itself, but with a value that was not encrypted by the phone.
    text = member.replace("&", "&amp;").replace('"', "&quot;")
    Path("SecureStore.xml").write_text(
        f"<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map><string name=\"key_v1-sharktoothfinder.membership\">{text}</string>"
        f"<string name=\"sharktoothfinder.membership\">{text}</string></map>\n"
    )
else:
    found = list(Path(sys.argv[2]).rglob("RCTAsyncLocalStorage_V1/manifest.json"))
    assert len(found) == 1, f"expected one storage file, found {found}"
    manifest = json.loads(found[0].read_text())
    # Long values belong in files of their own, but the app also reads them from here.
    found[0].write_text(json.dumps(manifest | entries))
print("Planted two finds from 1.0 and forged memberships")
