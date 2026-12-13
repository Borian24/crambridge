from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError

from app.errors import validation_error_handler
from app.routers import examples


app = FastAPI(title="Crambridge API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # dev frontend only
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok"}

app.add_exception_handler(RequestValidationError, validation_error_handler)
app.include_router(examples.router)