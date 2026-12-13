"""Google Business Profile client.

Important: Google *Maps*/Places API only exposes ~5 reviews per place and cannot post
replies. Reading all reviews and replying requires the Business Profile API
(`mybusiness.googleapis.com/v4/.../reviews`) with OAuth scope
`https://www.googleapis.com/auth/business.manage`, on a Google Cloud project that has
been granted Business Profile API access (request form, takes days).

New reviews can be pushed via Pub/Sub notifications (NEW_REVIEW / UPDATED_REVIEW); the
poller in workers/tasks.py is the fallback and the backfill path.
"""

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime

import httpx

from app.core.config import get_settings

TOKEN_URL = "https://oauth2.googleapis.com/token"
API_V4 = "https://mybusiness.googleapis.com/v4"
SCOPES = ["https://www.googleapis.com/auth/business.manage"]

_STARS = {"ONE": 1, "TWO": 2, "THREE": 3, "FOUR": 4, "FIVE": 5}


@dataclass
class GoogleReview:
    name: str  # accounts/{a}/locations/{l}/reviews/{r}
    reviewer_display_name: str | None
    star_rating: int
    comment: str | None
    create_time: datetime
    update_time: datetime | None
    existing_reply: str | None


class GoogleBusinessClient:
    def __init__(self, refresh_token: str):
        self._refresh_token = refresh_token
        self._access_token: str | None = None
        self._http = httpx.Client(timeout=20)

    def _token(self) -> str:
        if self._access_token is None:
            s = get_settings()
            r = self._http.post(
                TOKEN_URL,
                data={
                    "client_id": s.google_client_id,
                    "client_secret": s.google_client_secret,
                    "refresh_token": self._refresh_token,
                    "grant_type": "refresh_token",
                },
            )
            r.raise_for_status()
            self._access_token = r.json()["access_token"]
        return self._access_token

    def _get(self, url: str, params: dict | None = None) -> dict:
        r = self._http.get(url, params=params, headers={"Authorization": f"Bearer {self._token()}"})
        r.raise_for_status()
        return r.json()

    def list_reviews(self, location_name: str) -> Iterator[GoogleReview]:
        page_token = None
        while True:
            params = {"pageSize": 50, "orderBy": "updateTime desc"}
            if page_token:
                params["pageToken"] = page_token
            data = self._get(f"{API_V4}/{location_name}/reviews", params)
            for raw in data.get("reviews", []):
                yield GoogleReview(
                    name=raw["name"],
                    reviewer_display_name=raw.get("reviewer", {}).get("displayName"),
                    star_rating=_STARS.get(raw.get("starRating", ""), 0),
                    comment=raw.get("comment"),
                    create_time=datetime.fromisoformat(raw["createTime"]),
                    update_time=(
                        datetime.fromisoformat(raw["updateTime"]) if raw.get("updateTime") else None
                    ),
                    existing_reply=(raw.get("reviewReply") or {}).get("comment"),
                )
            page_token = data.get("nextPageToken")
            if not page_token:
                return

    def put_reply(self, review_name: str, comment: str) -> None:
        r = self._http.put(
            f"{API_V4}/{review_name}/reply",
            json={"comment": comment},
            headers={"Authorization": f"Bearer {self._token()}"},
        )
        r.raise_for_status()
