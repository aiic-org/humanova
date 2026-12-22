# SPDX-License-Identifier: Apache-2.0
"""Screen a single document image in memory. Only fixed labels leave the OCR step."""

from contextlib import closing
from functools import cache
import gc
import io
import re
from threading import Lock
from typing import Literal
import unicodedata

import numpy as np
from PIL import Image, ImageOps
from pydantic import BaseModel, ConfigDict
from rapidocr_onnxruntime import RapidOCR

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 16_000_000
MAX_NAME_LENGTH = 160
MIN_SIDE = 500
BLUR_THRESHOLD = 85.0

DocumentType = Literal["medical_certificate", "birth_certificate", "national_id", "bank_passbook"]


class DocumentValidationResult(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)

    document_type: DocumentType
    is_acceptable: bool
    blur_score: float
    is_blurry: bool
    resolution_ok: bool
    detected_keywords: list[str]
    missing_elements: list[str]
    name_matches_applicant: bool | None
    actionable_feedback: list[str]


# OCR can join words within headings. Allow those joins without matching arbitrary
# substrings. Only fixed labels can leave this module, even for a matched number.
_FIELDS = {
    "medical_certificate": {
        "medical practitioner, GMO or paediatrician": (
            r"\b(?:(?:government\s*)?medical\s*(?:officer|practitioner|doctor)|g\s*m\s*o|pa?ediatrician)\b"
        ),
        "permanent or disability wording": r"\b(?:permanent(?:ly)?(?:disability)?|disabilit(?:y|ies))\b",
        "signature, stamp or date": r"\b(?:signature|stamp(?:ed)?|date(?:d)?)\b",
    },
    "birth_certificate": {
        "birth": r"\bbirth(?:s|certificate)?\b",
        "register or certificate": r"\b(?:regist(?:er(?:ed)?|ration|ry)|(?:birth)?certificate)\b",
        "date": r"\b(?:date(?:of(?:birth)?)?|dob)\b",
        "name": r"\b(?:name|surname|names)\b",
    },
    "national_id": {
        "Trinidad and Tobago": r"\btrinidad\s*(?:and\s*)?tobago\b",
        "identification or ID": r"\b(?:identification|i\s*d)(?:card)?\b",
        # A candidate number only. No identity or registry lookup is performed.
        "registration number": r"\b\d{6,15}\b",
    },
    "bank_passbook": {
        "account": r"\baccount(?:holder(?:name)?)?\b",
        "bank or credit union": r"\b(?:bank|credit\s*union)\b",
        "holder name": r"\b(?:name|account\s*holder(?:name)?|holder\s*name)\b",
    },
}

_reader_lock = Lock()


def document_field_labels(document_type: DocumentType) -> tuple[str, ...]:
    """The public field vocabulary allowed in a document check summary."""
    return tuple(_FIELDS[document_type])


@cache
def _reader() -> RapidOCR:
    # The pinned wheel supplies standard PP-OCRv4 detector / recognizer weights.
    return RapidOCR(
        intra_op_num_threads=2,
        inter_op_num_threads=1,
        det_limit_type="max",
        det_limit_side_len=1280,
        print_verbose=False,
    )


def _normalise(text: str) -> str:
    folded = unicodedata.normalize("NFKD", text.casefold())
    letters = "".join(c for c in folded if not unicodedata.combining(c))
    return " ".join(re.findall(r"[^\W_]+", letters))


def _read_fields(
    pixels: np.ndarray, document_type: str, name_tokens: list[str]
) -> tuple[list[str], list[str], bool | None]:
    # Share only the model sessions. Every image and recognition result is local.
    try:
        with _reader_lock:
            lines, _ = _reader()(pixels)
        text = _normalise(" ".join(line[1] for line in lines or []))
    except Exception:
        raise RuntimeError("The document reader is unavailable. Please try again.") from None

    detected, missing = [], []
    for label, pattern in _FIELDS[document_type].items():
        (detected if re.search(pattern, text) else missing).append(label)
    matches = None
    if name_tokens:
        words = set(text.split())
        # Full token overlap or the entire name merged by the recognizer.
        matches = words.issuperset(name_tokens) or "".join(name_tokens) in words
    return detected, missing, matches


def _decode_image(data: bytearray) -> np.ndarray:
    with io.BytesIO(data) as stream:
        try:
            with Image.open(stream, formats=("PNG", "JPEG", "WEBP")) as image:
                if image.width * image.height > MAX_IMAGE_PIXELS or getattr(image, "is_animated", False):
                    raise ValueError
                ImageOps.exif_transpose(image, in_place=True)
                with closing(image.convert("L")) as gray:
                    return np.array(gray)
        except Exception:
            # Decoder plugins can surface embedded metadata in their exceptions.
            raise ValueError("Use one readable JPEG, PNG or WebP image up to 16 megapixels.") from None
        finally:
            with stream.getbuffer() as view:
                np.frombuffer(view, dtype=np.uint8).fill(0)


def _laplacian_variance(gray: np.ndarray) -> float:
    """Apply the four-neighbour Laplacian in signed arithmetic on interior pixels."""
    if min(gray.shape) < 3:
        return 0.0
    laplacian = gray[1:-1, 1:-1].astype(np.int16)
    try:
        laplacian *= -4
        laplacian += gray[:-2, 1:-1]
        laplacian += gray[2:, 1:-1]
        laplacian += gray[1:-1, :-2]
        laplacian += gray[1:-1, 2:]
        return float(laplacian.var())
    finally:
        laplacian.fill(0)


def validate_document_bytes(
    file_bytes: bytes | bytearray, document_type: str, expected_applicant_name: str | None = None
) -> DocumentValidationResult:
    """Check photo quality and visible wording. A supplied bytearray is consumed and wiped."""
    data = file_bytes if isinstance(file_bytes, bytearray) else bytearray()
    pixels = name = tokens = None
    try:
        if not isinstance(document_type, str) or document_type not in _FIELDS:
            raise ValueError("Choose a supported document type.")
        if not isinstance(file_bytes, (bytes, bytearray)) or not 0 < len(file_bytes) <= MAX_UPLOAD_BYTES:
            raise ValueError("Choose a non-empty image up to 10 MiB.")
        if expected_applicant_name is not None and (
            not isinstance(expected_applicant_name, str) or len(expected_applicant_name) > MAX_NAME_LENGTH
        ):
            raise ValueError("Use an applicant name of up to 160 characters.")
        name = (expected_applicant_name or "").strip()
        tokens = _normalise(name).split()
        if name and not tokens:
            raise ValueError("Please check the spelling of the applicant name.")

        if isinstance(file_bytes, bytes):
            data.extend(file_bytes)
        pixels = _decode_image(data)
        score = _laplacian_variance(pixels)
        blurry = score < BLUR_THRESHOLD
        resolution_ok = min(pixels.shape) >= MIN_SIDE
        detected, missing, matches = [], [], None
        feedback = []
        if blurry:
            feedback.append("The photo looks blurry. Hold the camera steady and tap to focus.")
        if not resolution_ok:
            feedback.append("Use a larger photo at least 500 pixels wide and 500 pixels tall.")
        # Avoid reporting missing evidence when the image cannot be read reliably.
        if not feedback:
            detected, missing, matches = _read_fields(pixels, document_type, tokens)
            if missing:
                feedback.append("Include the whole page and show each item listed as missing.")
            if matches is False:
                feedback.append("The name did not match. Check the spelling and make the full name visible.")
        return DocumentValidationResult(
            document_type=document_type,
            is_acceptable=not feedback,
            blur_score=score,
            is_blurry=blurry,
            resolution_ok=resolution_ok,
            detected_keywords=detected,
            missing_elements=missing,
            name_matches_applicant=matches,
            actionable_feedback=feedback or [
                "The basic checks passed. An officer still needs to verify the document."
            ],
        )
    finally:
        if pixels is not None:
            pixels.fill(0)
        np.frombuffer(data, dtype=np.uint8).fill(0)
        del pixels, data, file_bytes, expected_applicant_name, name, tokens
        gc.collect()
