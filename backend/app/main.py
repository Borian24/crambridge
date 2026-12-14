import os

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError

from app.errors import validation_error_handler
from app.events import identify_request
from app.origins import BrowserOrigins
from app.routers import auth, availability, examples, notifications, offers, public_tutors, resources, tutor_profiles


app = FastAPI(title="Crambridge API")
frontend_origin = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
browser_origins = [frontend_origin]

app.add_middleware(
    CORSMiddleware,
    allow_origins=browser_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)
app.add_middleware(BrowserOrigins, allowed=browser_origins)
app.middleware("http")(identify_request)

@app.get("/health")
def health():
    return {"status": "ok"}

app.add_exception_handler(RequestValidationError, validation_error_handler)
app.include_router(examples.router)
app.include_router(auth.router)
app.include_router(tutor_profiles.router)
app.include_router(availability.router)
app.include_router(offers.router)
app.include_router(notifications.router)
app.include_router(resources.router)
app.include_router(public_tutors.router)


@app.get("/users/me", response_model=auth.Account)
def own_account(user: auth.ActiveUser, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return auth.account_response(user)
