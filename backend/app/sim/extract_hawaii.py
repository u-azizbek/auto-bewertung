"""Pick a handful of businesses from the Google Local "review-Hawaii" dataset.

Standard library only, so it runs on any machine without the app installed:

    python3 backend/app/sim/extract_hawaii.py ~/Downloads/review-Hawaii_10.json.gz backend/data/hawaii

Writes reviews.jsonl.gz (only the chosen businesses) and locations.json next to it. The output
folder is gitignored: the dataset is third-party data and must not be committed.

The dataset has no business names, so the locations get neutral made-up names that describe
what the reviews are about. They are not the real businesses' names.
"""

import gzip
import json
import sys
from pathlib import Path

# gmap_id -> how the location appears in the simulation. Chosen for many written reviews,
# many owner replies and recent activity: two resorts and four restaurants.
LOCATIONS = {
    "0x7c007275d5c243cb:0x4ac6ece1c08d1ba": {
        "key": "waikiki-resort",
        "name": "Waikīkī Beach Resort",
        "city": "Honolulu",
        "address": "Waikīkī, Honolulu, HI",
        "persona_key": "customer_success",
    },
    "0x7954778ec6a99dc5:0x65cec723a9eaa336": {
        "key": "kohala-resort",
        "name": "Kohala Coast Resort",
        "city": "Waikoloa",
        "address": "Kohala Coast, Island of Hawaiʻi, HI",
        "persona_key": "formal",
    },
    "0x7c004fe0fd3eb70d:0x13a22eb0675cd966": {
        "key": "north-shore-shrimp",
        "name": "North Shore Shrimp Truck",
        "city": "Haleʻiwa",
        "address": "North Shore, Oʻahu, HI",
        "persona_key": "store_manager",
    },
    "0x7c007275c23a4ca5:0xf397625ec03e8551": {
        "key": "waikiki-grill",
        "name": "Waikīkī Grill & Bakery",
        "city": "Honolulu",
        "address": "Kalākaua Avenue area, Honolulu, HI",
        "persona_key": "store_manager",
    },
    "0x7c00636087db530d:0x2a19d3e88675be4c": {
        "key": "kapolei-kitchen",
        "name": "Kapolei Family Kitchen",
        "city": "Kapolei",
        "address": "Kapolei, Oʻahu, HI",
        "persona_key": "store_manager",
    },
    "0x7c006f444fc07e7b:0xe88f4f05f6b8cae0": {
        "key": "harbor-grill",
        "name": "Harbor View Bar & Grill",
        "city": "ʻAiea",
        "address": "Pearl Harbor area, Oʻahu, HI",
        "persona_key": "customer_success",
    },
}


def main(source: str, out_dir: str) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    counts = dict.fromkeys(LOCATIONS, 0)
    with (
        gzip.open(source, "rt", encoding="utf-8") as src,
        gzip.open(out / "reviews.jsonl.gz", "wt", encoding="utf-8") as dst,
    ):
        for line in src:
            # Cheap pre-filter before parsing 1.5 million lines.
            if '"gmap_id": "0x' not in line:
                continue
            gmap = line.rsplit('"gmap_id": "', 1)[-1].split('"', 1)[0]
            if gmap not in LOCATIONS:
                continue
            row = json.loads(line)
            counts[gmap] += 1
            dst.write(
                json.dumps(
                    {
                        "location": LOCATIONS[gmap]["key"],
                        "user_id": row["user_id"],
                        "name": row.get("name"),
                        "time": row["time"],
                        "rating": row["rating"],
                        "text": row.get("text"),
                        "resp": row.get("resp"),
                    },
                    ensure_ascii=False,
                )
                + "\n"
            )
    (out / "locations.json").write_text(
        json.dumps(list(LOCATIONS.values()), ensure_ascii=False, indent=2), encoding="utf-8"
    )
    for gmap, n in counts.items():
        print(f"{LOCATIONS[gmap]['name']}: {n} reviews")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
