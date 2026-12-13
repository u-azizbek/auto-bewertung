"""Dev seed: one organization with two locations and a demo owner. Run: python -m app.seed"""

import secrets

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Location, Membership, Organization, Role, User

DEMO_EMAIL = "demo@example.com"


def main() -> None:
    with SessionLocal() as db:
        org = db.scalar(select(Organization).limit(1))
        if org:
            print("organization already seeded")
        else:
            org = Organization(name="Demo Bäckerei GmbH")
            db.add(org)
            db.flush()
            for name in ("Bäckerei Mitte", "Bäckerei Altona"):
                db.add(
                    Location(
                        organization_id=org.id,
                        name=name,
                        brand_context={
                            "sign_off": "Ihr Team der Demo Bäckerei",
                            "contact_channel": "info@demo-baeckerei.de",
                            "opening_hours": "Mo-Sa 6:30-18:00",
                        },
                    )
                )
            print(f"seeded org {org.id}")

        if db.scalar(select(User).where(User.email == DEMO_EMAIL)):
            print(f"{DEMO_EMAIL} already exists (reset with: make user email={DEMO_EMAIL})")
        else:
            password = secrets.token_urlsafe(12)
            user = User(
                email=DEMO_EMAIL, full_name="Demo Owner", password_hash=hash_password(password)
            )
            db.add(user)
            db.flush()
            db.add(Membership(user_id=user.id, organization_id=org.id, role=Role.owner))
            print(f"created {DEMO_EMAIL} with password: {password}  (shown once, dev only)")
        db.commit()


if __name__ == "__main__":
    main()
