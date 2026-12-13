"""Create a user, or reset an existing user's password.

    python -m app.create_user EMAIL [--name "Full Name"] [--role manager] [--org-id UUID]

The password is asked for interactively, so it never ends up in shell history. The user joins
the given organization, or the only one if there is exactly one.
"""

import argparse
import getpass
import sys
import uuid

from sqlalchemy import func, select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Membership, Organization, Role, User

MIN_PASSWORD_LENGTH = 10


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("email")
    parser.add_argument("--name")
    parser.add_argument("--role", choices=[r.value for r in Role], default=Role.manager.value)
    parser.add_argument("--org-id", type=uuid.UUID)
    args = parser.parse_args()

    password = getpass.getpass("Password: ")
    if len(password) < MIN_PASSWORD_LENGTH:
        sys.exit(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    if getpass.getpass("Repeat password: ") != password:
        sys.exit("Passwords don't match.")

    email = args.email.strip().lower()
    with SessionLocal() as db:
        if args.org_id:
            org = db.get(Organization, args.org_id)
        else:
            orgs = db.scalars(select(Organization).limit(2)).all()
            org = orgs[0] if len(orgs) == 1 else None
        if org is None:
            sys.exit("Organization not found. Pass --org-id (run `make seed` for a demo one).")

        user = db.scalar(select(User).where(func.lower(User.email) == email))
        created = user is None
        if user is None:
            user = User(email=email)
            db.add(user)
        user.password_hash = hash_password(password)
        if args.name:
            user.full_name = args.name
        db.flush()

        membership = db.scalar(
            select(Membership).where(
                Membership.user_id == user.id, Membership.organization_id == org.id
            )
        )
        if membership is None:
            db.add(Membership(user_id=user.id, organization_id=org.id, role=Role(args.role)))
        else:
            membership.role = Role(args.role)
        db.commit()
        print(f"{'Created' if created else 'Updated'} {email} ({args.role} in {org.name})")


if __name__ == "__main__":
    main()
