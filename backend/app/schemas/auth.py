from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, EmailStr, StringConstraints

from app.identity import AccountStatus, Role


def normalize_email(value: object) -> object:
    if isinstance(value, str):
        return value.strip().lower()
    return value


NormalizedEmail = Annotated[EmailStr, BeforeValidator(normalize_email)]
Password = Annotated[str, StringConstraints(min_length=8, max_length=1024)]


class Registration(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    email: NormalizedEmail
    password: Password
    role: Literal[Role.LEARNER, Role.PARENT, Role.TUTOR]
    birth_date: date | None = None
    parent_email: NormalizedEmail | None = None


class Account(BaseModel):
    id: str
    name: str
    email: str
    role: Role
    status: AccountStatus


class EmailRequest(BaseModel):
    email: NormalizedEmail


class EmailToken(BaseModel):
    token: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class SetPassword(EmailToken):
    password: Password


class Login(EmailRequest):
    password: Annotated[str, StringConstraints(min_length=1, max_length=1024)]
    remember: bool = False


class SessionResponse(BaseModel):
    access_token: str
    user: Account
