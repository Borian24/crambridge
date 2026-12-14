import argparse
from datetime import timedelta

from pydantic import TypeAdapter
from sqlalchemy import select

from app.account_actions import email_action
from app.db import SessionLocal
from app.identity import AccountStatus, Role, User
from app.schemas.auth import NormalizedEmail


def main() -> None:
    parser = argparse.ArgumentParser(description="Invite a moderator as a Crambridge operator.")
    parser.add_argument("email")
    parser.add_argument("name")
    args = parser.parse_args()
    email = TypeAdapter(NormalizedEmail).validate_python(args.email).lower()
    name = args.name.strip()
    if not name or len(name) > 200:
        parser.error("Provide a name up to 200 characters.")
    with SessionLocal.begin() as db:
        user = db.scalar(select(User).where(User.email == email).with_for_update())
        if user is None:
            user = User(name=name, email=email, role=Role.MODERATOR)
            db.add(user)
            db.flush()
        elif user.role != Role.MODERATOR or user.status != AccountStatus.PENDING_EMAIL:
            parser.error("This email already belongs to an existing account.")
        email_action(
            db, user, "invite_moderator", email,
            "Set up your Crambridge moderator account", "/accept-moderator", timedelta(days=1),
        )


if __name__ == "__main__":
    main()
