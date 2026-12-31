# SPDX-License-Identifier: Apache-2.0
"""Keep local review sessions separate or use one staff-only review queue."""

import os
import secrets
from threading import Lock

from fastapi import HTTPException, Request, Response

from src.caseworker.dashboard import ApplicantSummary, ApplicantUpdate, CaseworkerQueueStore, ReviewMode

_COOKIE = "humanova_review"
_RECEIPT = "humanova_update"
_PATH = "/api/cases"


class ReviewQueues:
    def __init__(self):
        self._keys = {}
        for role, variable in (("caseworker", "HUMANOVA_CASEWORKER_KEY"),
                               ("ngo_advocate", "HUMANOVA_ADVOCATE_KEY")):
            key = os.environ.get(variable)
            if key is None:
                continue
            # An invalid deployment setting must not silently enable local review.
            if len(key) < 32 or not key.isascii() or not key.isprintable() or " " in key:
                raise ValueError(f"{variable} needs at least 32 visible ASCII characters without spaces.")
            if key in self._keys.values():
                raise ValueError("Use distinct reviewer keys for each role.")
            self._keys[role] = key
        self.mode: ReviewMode = "staff" if self._keys else "local"
        self._shared = CaseworkerQueueStore(seed=self.mode == "local")
        self._sessions: dict[str, CaseworkerQueueStore] = {}
        self._receipts: dict[str, str] = {}
        self._lock = Lock()

    def _local(self, request: Request, response: Response, *, writing: bool,
               expected_event_id: str | None = None) -> CaseworkerQueueStore:
        # Anonymous reads can use the untouched examples. Every write, including
        # notes on an example, goes into the current browser's own queue.
        token = request.cookies.get(_COOKIE)
        with self._lock:
            if token in self._sessions:
                return self._sessions[token]
            if not writing:
                return self._shared
            # A first decision can only apply to a bundled example. Fail before
            # allocating a session if the reference is missing or out of date.
            if "case_id" in request.path_params:
                example = self._shared.get_case(request.path_params["case_id"])
                example.require_current(expected_event_id)
            token = secrets.token_urlsafe(32)
            queue = CaseworkerQueueStore()
            self._sessions[token] = queue
        response.set_cookie(_COOKIE, token, path=_PATH, httponly=True, samesite="strict",
                            secure=request.url.scheme == "https")
        return queue

    def clear_local(self, request: Request, response: Response) -> None:
        if self.mode != "local":
            raise HTTPException(403, "Only local review sessions can be cleared here.")
        with self._lock:
            self._sessions.pop(request.cookies.get(_COOKIE), None)
        response.delete_cookie(_COOKIE, path=_PATH, httponly=True, samesite="strict",
                               secure=request.url.scheme == "https")

    def for_submission(self, request: Request, response: Response) -> CaseworkerQueueStore:
        if request.headers.get("X-Review-Mode", "local") != self.mode:
            raise HTTPException(409, "Review access has changed. Check your eligibility again before sending.")
        if self.mode == "staff":
            return self._shared
        return self._local(request, response, writing=True)

    def offer_updates(self, case_id: str, request: Request, response: Response) -> None:
        # Local review already has a session. In staff mode, grant read access
        # only to this submission's applicant view, never to the review queue.
        if self.mode != "staff" or request.headers.get("X-Applicant-Updates") != "1":
            return
        token = secrets.token_urlsafe(32)
        with self._lock:
            self._receipts[case_id] = token
        response.set_cookie(_RECEIPT, token, path=f"{_PATH}/{case_id}/update", httponly=True,
                            samesite="strict", secure=request.url.scheme == "https")

    def _check_receipt(self, case_id: str, request: Request, *, revoke: bool = False) -> None:
        token = request.cookies.get(_RECEIPT, "")
        with self._lock:
            expected = self._receipts.get(case_id)
            if not expected or not token.isascii() or not secrets.compare_digest(token, expected):
                raise KeyError(case_id)
            if revoke:
                del self._receipts[case_id]

    def applicant_update(self, case_id: str, request: Request, response: Response,
                         summary: bool) -> ApplicantUpdate | ApplicantSummary:
        if self.mode == "local":
            queue = self._local(request, response, writing=False)
        else:
            self._check_receipt(case_id, request)
            queue = self._shared
        return queue.applicant_update(case_id, mode=self.mode, summary=summary)

    def revoke_updates(self, case_id: str, request: Request, response: Response) -> None:
        self._check_receipt(case_id, request, revoke=True)
        response.delete_cookie(_RECEIPT, path=f"{_PATH}/{case_id}/update", httponly=True,
                               samesite="strict", secure=request.url.scheme == "https")

    def for_reviewer(self, request: Request, response: Response,
                     actor_role: str | None = None, *,
                     expected_event_id: str | None = None) -> CaseworkerQueueStore:
        if self.mode == "local":
            return self._local(request, response, writing=actor_role is not None,
                               expected_event_id=expected_event_id)
        scheme, _, token = request.headers.get("Authorization", "").partition(" ")
        if scheme.lower() == "bearer" and token.isascii():
            for role, key in self._keys.items():
                if secrets.compare_digest(token, key):
                    if actor_role is not None and actor_role != role:
                        raise HTTPException(403, "Use the role assigned to your reviewer key.")
                    response.headers["X-Reviewer-Role"] = role
                    return self._shared
        raise HTTPException(401, "Enter a valid reviewer key.", headers={"WWW-Authenticate": "Bearer"})
