"""Dev seed: one organization with two locations. Run: python -m app.seed"""

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models import Location, Organization


def main() -> None:
    with SessionLocal() as db:
        if db.scalar(select(Organization).limit(1)):
            print("already seeded")
            return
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
        db.commit()
        print(f"seeded org {org.id}")


if __name__ == "__main__":
    main()
