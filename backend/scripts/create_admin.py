"""Create or promote an administrator account.

Usage (from the backend directory):
    python -m scripts.create_admin --email admin@example.com --name "Admin"
The password is read from the ADMIN_PASSWORD environment variable or prompted for.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal, init_db  # noqa: E402
from app.models.enums import UserRole  # noqa: E402
from app.models.user import User, UserProfile  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Create a MediGuard AI administrator")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", default="MediGuard Administrator")
    parser.add_argument("--password", default=os.environ.get("ADMIN_PASSWORD"))
    args = parser.parse_args()

    password = args.password or getpass.getpass("Password (min 8 chars, letters and numbers): ")
    if len(password) < 8 or not any(c.isdigit() for c in password):
        raise SystemExit("Password must be at least 8 characters and include a number.")

    init_db()
    with SessionLocal() as db:
        user = db.execute(select(User).where(User.email == args.email.lower())).scalar_one_or_none()
        if user is None:
            user = User(
                email=args.email.lower(),
                full_name=args.name,
                password_hash=hash_password(password),
                role=UserRole.admin,
                email_verified=True,
                profile=UserProfile(),
            )
            db.add(user)
            print(f"Created administrator {user.email}")
        else:
            user.role = UserRole.admin
            user.password_hash = hash_password(password)
            print(f"Promoted existing account {user.email} to administrator and reset its password")
        db.commit()


if __name__ == "__main__":
    main()
