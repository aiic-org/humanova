# SPDX-License-Identifier: Apache-2.0
"""Serve the navigator and screen documents using request-local memory only."""

from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path
from threading import Lock
from typing import Annotated, Any

from fastapi import APIRouter, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.routing import APIRoute
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from python_multipart.multipart import parse_options_header
from starlette.concurrency import run_in_threadpool
from starlette.formparsers import MultiPartException, MultiPartParser

from src.caseworker.dashboard import (
    ApplicantSummary, ApplicantUpdate, CasePacket, CaseSummary, CreateCaseRequest,
    OfficerDecisionRequest, ReviewMode, ReviewStatus, StaleDecision,
)
from src.engine.rules import ApplicantProfile, EligibilityReport, evaluate_eligibility
from src.ocr.validator import (
    MAX_NAME_LENGTH,
    MAX_UPLOAD_BYTES,
    DocumentType,
    DocumentValidationResult,
    validate_document_bytes,
)
from src.rag.programmes import SourceUnavailable, programme_citations
from src.ui.review import ReviewQueues

STATIC_DIR = Path(__file__).resolve().parent / "static"
_startup_lock = Lock()


def _queues() -> ReviewQueues:
    # Also supports ASGI clients that omit lifespan events.
    with _startup_lock:
        if not hasattr(app.state, "cases"):
            app.state.cases = ReviewQueues()
        return app.state.cases


@asynccontextmanager
async def lifespan(application: FastAPI):
    await run_in_threadpool(_queues)
    try:
        yield
    finally:
        del application.state.cases


app = FastAPI(title="Humanova", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=STATIC_DIR, check_dir=False), name="static")


@app.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/sw.js", include_in_schema=False)
def service_worker() -> FileResponse:
    # Serving the worker from the root lets it control the intake page at /.
    return FileResponse(STATIC_DIR / "sw.js", media_type="text/javascript",
                        headers={"Cache-Control": "no-cache"})


@app.middleware("http")
async def prevent_api_caching(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, error: RequestValidationError) -> JSONResponse:
    # Default validation responses include the invalid field's original value.
    if request.url.path == "/api/validate-document":
        detail = "Choose a document type, one image and an optional name of up to 160 characters."
    elif request.url.path.startswith("/api/cases"):
        if request.url.path.endswith("/decision"):
            detail = ("Choose a role and action. Give at least five characters of reasoning without "
                      "contact details. Overrides require a programme and outcome.")
        else:
            detail = "Check the eligibility answers, district and review options."
    else:
        detail = "Check the required answers and use valid numbers for ages, income and time."
    return JSONResponse({"detail": detail}, status_code=422)


class EvaluationResult(BaseModel):
    report: EligibilityReport
    citations: dict[str, list[dict[str, Any]]]
    review_mode: ReviewMode


@app.exception_handler(SourceUnavailable)
async def missing_citation(request: Request, error: SourceUnavailable) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, status_code=503)


@app.post("/api/evaluate")
def evaluate(profile: ApplicantProfile) -> EvaluationResult:
    report = evaluate_eligibility(profile)
    return EvaluationResult(report=report, citations=programme_citations(report), review_mode=_queues().mode)


@app.get("/caseworker", include_in_schema=False)
def caseworker_portal() -> FileResponse:
    return FileResponse(STATIC_DIR / "caseworker.html")


@app.get("/api/review-mode")
def review_mode() -> dict[str, ReviewMode]:
    return {"mode": _queues().mode}


@app.post("/api/cases", status_code=201)
def create_case(submission: CreateCaseRequest, request: Request, response: Response) -> CasePacket:
    queues = _queues()
    packet = queues.for_submission(request, response).create_case(submission)
    queues.offer_updates(packet.case_id, request, response)
    return packet


@app.delete("/api/cases", status_code=204)
def clear_local_review(request: Request, response: Response):
    _queues().clear_local(request, response)


@app.get("/api/cases")
def list_cases(
    request: Request, response: Response,
    status: ReviewStatus | None = None,
    has_contradiction: bool | None = None,
    district: str | None = None,
) -> list[CasePacket]:
    return _queues().for_reviewer(request, response).list_cases(status, has_contradiction, district)


@app.get("/api/cases/queue")
def case_queue(request: Request, response: Response) -> list[CaseSummary]:
    return _queues().for_reviewer(request, response).list_summaries()


@app.get("/api/cases/{case_id}")
def case_detail(case_id: str, request: Request, response: Response) -> CasePacket:
    try:
        return _queues().for_reviewer(request, response).get_case(case_id)
    except KeyError:
        raise HTTPException(404, "Review case not found.") from None


@app.get("/api/cases/{case_id}/update")
def applicant_update(case_id: str, request: Request, response: Response,
                     summary: bool = False) -> ApplicantUpdate | ApplicantSummary:
    try:
        return _queues().applicant_update(case_id, request, response, summary)
    except KeyError:
        raise HTTPException(404, "Review update not found.") from None


@app.delete("/api/cases/{case_id}/update", status_code=204)
def revoke_applicant_updates(case_id: str, request: Request, response: Response):
    try:
        _queues().revoke_updates(case_id, request, response)
    except KeyError:
        raise HTTPException(404, "Review update not found.") from None


@app.post("/api/cases/{case_id}/decision")
def record_decision(case_id: str, decision: OfficerDecisionRequest,
                    request: Request, response: Response) -> CasePacket:
    try:
        queue = _queues().for_reviewer(request, response, decision.actor_role,
                                       expected_event_id=decision.expected_event_id)
        return queue.record_decision(case_id, decision)
    except StaleDecision:
        raise HTTPException(409, "This case has changed. Review the latest history before saving.") from None
    except KeyError:
        raise HTTPException(404, "Review case not found.") from None


_TOO_LARGE = "Choose one image up to 10 MiB."
_BAD_FORM = "Send one image with its document type and optional applicant name."


class _ImageBuffer(BytesIO):
    """Never roll over to a temporary file, even for a large, chunked upload."""

    def write(self, data: bytes) -> int:
        if self.tell() + len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, _TOO_LARGE)
        return super().write(data)

    def close(self) -> None:
        if not self.closed:
            with self.getbuffer() as view:
                view[:] = bytes(len(view))
            super().close()


async def _bounded_stream(request: Request):
    # Count actual bytes including field headers, even without Content-Length.
    remaining = MAX_UPLOAD_BYTES + 16 * 1024
    async for chunk in request.stream():
        remaining -= len(chunk)
        if remaining < 0:
            raise HTTPException(413, _TOO_LARGE)
        yield chunk


class _ImageForm(MultiPartParser):
    """Use Starlette's streaming parser but replace its spooled file factory."""

    def __init__(self, request: Request, buffer: _ImageBuffer):
        super().__init__(request.headers, _bounded_stream(request), max_part_size=1024)
        self.buffer = buffer
        self.complete = False

    def on_headers_finished(self) -> None:
        part = self._current_part
        disposition, params = parse_options_header(part.content_disposition)
        field = params.get(b"name")
        if (
            disposition != b"form-data"
            or field not in (b"file", b"document_type", b"expected_applicant_name")
            or (field == b"file") != (b"filename" in params)
            or any(name == field.decode("ascii") for name, _ in self.items)
        ):
            raise MultiPartException(_BAD_FORM)
        part.field_name = field.decode("ascii")
        if field == b"file":
            # Discard the supplied filename. The decoder identifies the format.
            part.file = UploadFile(file=self.buffer, size=0)

    def on_end(self) -> None:
        self.complete = True


class _UploadRoute(APIRoute):
    def get_route_handler(self):
        endpoint = super().get_route_handler()

        async def handle(request: Request):
            media_type, _ = parse_options_header(request.headers.get("content-type"))
            if media_type != b"multipart/form-data":
                raise HTTPException(415, _BAD_FORM)
            with _ImageBuffer() as buffer:
                parser = _ImageForm(request, buffer)
                try:
                    # Populate Request.form() before FastAPI can use the disk-backed
                    # default. The context wipes the buffer even if validation fails.
                    request._form = await parser.parse()
                except (MultiPartException, ValueError):
                    raise HTTPException(400, _BAD_FORM) from None
                if not parser.complete:
                    raise HTTPException(400, _BAD_FORM)
                return await endpoint(request)

        return handle


uploads = APIRouter(route_class=_UploadRoute)


@uploads.post("/api/validate-document")
async def validate_document(
    file: Annotated[UploadFile, File()],
    document_type: Annotated[DocumentType, Form()],
    expected_applicant_name: Annotated[str | None, Form(max_length=MAX_NAME_LENGTH)] = None,
) -> DocumentValidationResult:
    data = bytearray(await file.read())
    try:
        await file.close()
        return await run_in_threadpool(
            validate_document_bytes, data, document_type, expected_applicant_name
        )
    except ValueError:
        raise HTTPException(
            422, "Use one readable JPEG, PNG or WebP image up to 16 megapixels and check the name."
        ) from None
    except RuntimeError:
        raise HTTPException(503, "The document reader is unavailable. Please try again.") from None
    finally:
        data[:] = bytes(len(data))
        del data, file, expected_applicant_name


app.include_router(uploads)
