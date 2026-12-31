# SPDX-License-Identifier: Apache-2.0
"""Screen a single document image in memory. Only fixed labels leave the OCR step."""

from contextlib import closing
from datetime import date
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
ID_MIN_SHORT_SIDE = 400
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
_ID_WORDING = "ID heading or reverse-side details"
_ID_BACK = "expiry date and citizenship status"
_ID_LAYOUT = "date and country layout on the back of the ID"
_CLINICIAN = "medical practitioner, GMO or paediatrician"
_FIELDS = {
    "medical_certificate": {
        _CLINICIAN: (
            r"\b(?:(?:(?:government|chief)\s*)?medical\s*(?:officer|practitioner|doctor)"
            r"|g\s*m\s*o|pa?ediatrician)\b"
        ),
        "permanent or disability wording": (
            r"\b(?:permanent(?:ly)?(?:disability)?|disabilit(?:y|ies)(?:certificate)?)\b"
        ),
        "signature, stamp or date": r"\b(?:signature|stamp(?:ed)?|date(?:d)?)\b",
    },
    "birth_certificate": {
        "birth": r"\b(?:certificateof)?birth(?:s|certificate)?\b",
        "register or certificate": r"\b(?:regist(?:er(?:ed)?|ration|ry)|(?:birth)?certificate(?:ofbirth)?)\b",
        "date": r"\b(?:date(?:of(?:birth)?)?|dob)\b",
        "name": r"\b(?:name|surname|names)\b",
    },
    "national_id": {
        "Trinidad and Tobago": r"\btrinidad\s*(?:and\s*)?tobago\b",
        _ID_WORDING: r"\b(?:national\s*)?(?:identification|i\s*d)(?:card)?\b",
        # A candidate number only. No identity or registry lookup is performed.
        "registration number": r"\b\d{6,15}\b",
    },
    "bank_passbook": {
        "account": r"\baccount(?:holder(?:name)?|number|no)?\b",
        "bank or credit union": r"\b(?:bank|credit\s*union)\b",
        "holder name": r"\b(?:name|account\s*holder(?:name)?|holder\s*name)\b",
    },
}

# Applications can name every item on the evidence checklist. Keep this
# separate from field detection so we can explain why a clear photo failed.
_APPLICATION = re.compile(
    r"\b(?:application\s*for\s*(?:computeri[sz]ed\s*)?birth\s*certificate"
    r"|direct\s*deposit\s*form|to\s*be\s*eligible\s*for\s*a\s*disability\s*assistance\s*grant"
    r"|birth\s*certificate\s*number\s*certificate\s*attached)\b"
)
_EVIDENCE_PAGE = {
    "medical_certificate": "completed medical report or certificate",
    "birth_certificate": "issued birth certificate",
    "national_id": "national ID card",
    "bank_passbook": "passbook account page",
}

_reader_lock = Lock()


def document_field_labels(document_type: DocumentType) -> tuple[str, ...]:
    """The public field vocabulary allowed in a document check summary."""
    labels = (*_FIELDS[document_type], _EVIDENCE_PAGE[document_type])
    return (*labels, _ID_BACK, _ID_LAYOUT) if document_type == "national_id" else labels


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


def _medical_entry(lines: list[str]) -> bool:
    """Look for readable entries beyond printed prompts, never authenticate a signature."""
    for line in lines:
        if re.search(r"\b(?:signature|signed by|stamp(?:ed)?) (?!(?:of|or|and|here|date)\b)[a-z]{2,}", line):
            return True
        if re.search(r"\b(?:medical\s*officer|dr) (?!(?:name|signature|s?report)\b)[a-z]{2,}", line):
            return True
        if re.search(r"\b(?:board|reg(?:istration)?)\s*(?:no|number)\s*(?:[a-z]{1,4} )?\d{3,}\b", line):
            return True
        if re.search(r"\b(?:date\s*of\s*birth|birth|dob)\b", line):
            continue
        if re.search(r"\b(?:\d{1,2} \d{1,2} (?:\d{2}|\d{4})|\d{4} \d{1,2} \d{1,2})\b", line):
            return True
        month = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
        if re.search(rf"\b(?:\d{{1,2}} {month}|{month} \d{{1,2}}) \d{{4}}\b", line):
            return True
    return False


def _name_found(text: str, document_type: str, tokens: list[str]) -> bool:
    # On the T&T layout the child's names precede the place of birth and the
    # two parents. Restrict the search only when the section can be located.
    if document_type == "birth_certificate":
        given = re.search(r"\bgiven\s*names?\b", text)
        if given:
            start = re.search(r"\bsurname\b", text[:given.start()]) or given
            text = re.split(r"\b(?:place\s*of\s*birth|mother|father|informant)\b", text[start.end():], 1)[0]
    words = text.split()
    if set(words).issuperset(tokens):
        return True
    joined = "".join(tokens)
    if document_type != "national_id":
        return joined in words

    # The surname may span several words and appear first or last. Try each
    # boundary between surname and given names, preserving order within each
    # group. Compare whole OCR words so a prefix cannot count as a match.
    spellings = {"".join(tokens[i:] + tokens[:i]) for i in range(len(tokens))}
    for start in range(len(words)):
        candidate = ""
        for word in words[start:start + len(tokens)]:
            candidate += word
            if len(candidate) >= len(joined):
                if candidate in spellings:
                    return True
                break
    return False


def _id_layout_registration(lines: list, rows: list[str]) -> bool | None:
    """Check the registration cell. None means we couldn't locate the card layout."""
    if not lines or any(line[0] is None for line in lines):
        return None
    # When the small headings fade, the three date values still mark the
    # corners of a grid. Their chronology distinguishes the two columns.
    dates = []
    for i, row in enumerate(rows):
        if re.fullmatch(r"\d{4} \d\d \d\d", row):
            try:
                dates.append((date.fromisoformat(row.replace(" ", "-")), i))
            except ValueError:
                return None
    if len(dates) != 3:
        return None
    (dob, birth), (issued, issue), (expires, expiry) = sorted(dates)
    if not dob < issued < expires:
        return None

    boxes = np.asarray([line[0] for line in lines])
    centers = boxes.mean(axis=1)
    across = centers[expiry] - centers[issue]
    width = np.linalg.norm(across)
    if not width:
        return None
    right = across / width
    down = np.array([-right[1], right[0]])
    step = centers[birth] - centers[issue]
    height = step @ down
    # On both card designs the column gap spans roughly six row heights.
    if not 3 * height < width < 12 * height or abs(step @ right) > height:
        return None

    def below(i: int, anchor: int) -> bool:
        # The next value can be longer. Its box should span the column
        # centre and sit one row below the anchor, even on a rotated photo.
        x = (boxes[i] - centers[anchor]) @ right
        y = (centers[i] - centers[anchor]) @ down
        return x.min() <= 0 <= x.max() and abs(y - height) < height / 2

    if not any(row.startswith("trinidad") and below(i, birth) for i, row in enumerate(rows)):
        return None
    # Use the observed birth-date prefix only for this unlabelled layout.
    # A national insurance number farther down the card cannot fill this cell.
    prefix = dob.isoformat().replace("-", "")
    return any(re.fullmatch(prefix + r"\d{3}", row) and below(i, expiry) for i, row in enumerate(rows))


def _check_rows(
    rows: list[str], document_type: str, name_tokens: list[str], *, layout_registration: bool | None = None
) -> tuple[list[str], list[str], bool | None]:
    """Check normalized OCR lines and return only public field labels and match status."""
    text = " ".join(filter(None, rows))
    # The current EBC card prints its title on the front only. The reverse
    # also has unrelated long numbers. Allow the adjacent DOB column in OCR order.
    reverse = (document_type == "national_id" and re.search(r"\bexpiry\s*date\b", text)
               and re.search(r"\bcitizenship\s*status\b", text))
    detected, missing = [], []
    for label, pattern in _FIELDS[document_type].items():
        if label == _ID_WORDING and (reverse or layout_registration is not None):
            detected.append(_ID_BACK if reverse else _ID_LAYOUT)
            continue
        if label == "registration number" and (reverse or layout_registration is not None):
            labelled = r"\bregistration\s*(?:no|number)\s*(?:\d{4} \d\d \d\d )?\d{6,15}\b"
            found = layout_registration or (reverse and re.search(labelled, text))
        else:
            found = re.search(pattern, text)
        (detected if found else missing).append(label)
    if _APPLICATION.search(text):
        return detected, [_EVIDENCE_PAGE[document_type]], None
    if document_type == "medical_certificate" and not missing and not _medical_entry(rows):
        missing.append(_EVIDENCE_PAGE[document_type])
    matches = _name_found(text, document_type, name_tokens) if name_tokens else None
    return detected, missing, matches


def _id_reading_order(lines: list, rows: list[str]) -> list[str]:
    """Put the OCR boxes in card order, even when the camera was held sideways."""
    # RapidOCR turns each word upright but orders boxes in the original photo.
    # Use the printed layout to orient the whole card without rerunning OCR.
    if not lines or any(line[0] is None for line in lines):
        return rows
    boxes = np.asarray([line[0] for line in lines])
    sizes = np.ptp(boxes, axis=1)
    centers = boxes.mean(axis=1)
    # Rows advance along x for vertical text and y for horizontal text.
    axis = 0 if np.median(sizes[:, 1] - sizes[:, 0]) > 0 else 1
    tolerance = np.median(sizes[:, axis]) * 0.5

    def position(label: str) -> float | None:
        return next((centers[i, axis] for i, row in enumerate(rows) if re.fullmatch(label, row)), None)

    # On the reverse the expiry date is above citizenship status. On the
    # front the country name spans multiple lines, above the ID heading.
    for upper, lower in ((r"expiry\s*date", r"citizenship\s*status"),
                         ("trinidad", "tobago"), (r"republic\s*of", "name")):
        top, bottom = position(upper), position(lower)
        if top is not None and bottom is not None and abs(top - bottom) > tolerance:
            break
    else:
        return rows

    direction = 1 if bottom > top else -1
    down = centers[:, axis] * direction
    across = centers[:, 1 - axis] * (direction if axis == 1 else -direction)
    # A small tilt can put the two columns at slightly different heights.
    # Keep the two labels together, followed by their values left to right.
    groups: list[list[int]] = []
    for index in np.argsort(down):
        if not groups or down[index] - down[groups[-1][0]] > tolerance:
            groups.append([])
        groups[-1].append(index)
    return [rows[i] for group in groups for i in sorted(group, key=across.__getitem__)]


def _read_fields(
    pixels: np.ndarray, document_type: str, name_tokens: list[str]
) -> tuple[list[str], list[str], bool | None]:
    # Share only the model sessions. Every image and recognition result is local.
    try:
        with _reader_lock:
            lines, _ = _reader()(pixels)
        rows = [_normalise(line[1]) for line in lines or []]
        layout_registration = None
        if document_type == "national_id":
            layout_registration = _id_layout_registration(lines, rows)
            rows = _id_reading_order(lines, rows)
    except Exception:
        raise RuntimeError("The document reader is unavailable. Please try again.") from None
    return _check_rows(rows, document_type, name_tokens, layout_registration=layout_registration)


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
        short_side, long_side = sorted(pixels.shape)
        min_short = ID_MIN_SHORT_SIDE if document_type == "national_id" else MIN_SIDE
        resolution_ok = short_side >= min_short and long_side >= MIN_SIDE
        detected, missing, matches = [], [], None
        feedback = []
        if blurry:
            feedback.append("The photo looks blurry. Hold the camera steady and tap to focus.")
        if not resolution_ok:
            if document_type == "national_id":
                feedback.append(f"Use a larger ID photo at least {MIN_SIDE} by {min_short} pixels, "
                                "in either orientation.")
            else:
                feedback.append(f"Use a larger photo at least {MIN_SIDE} pixels wide and {MIN_SIDE} pixels tall.")
        # Avoid reporting missing evidence when the image cannot be read reliably.
        if not feedback:
            detected, missing, matches = _read_fields(pixels, document_type, tokens)
            if _EVIDENCE_PAGE[document_type] in missing:
                feedback.append(f"We couldn’t confirm this page. Show the {_EVIDENCE_PAGE[document_type]}.")
                if document_type == "medical_certificate":
                    feedback.append("Show the page with the officer’s completed details. "
                                    "If handwriting is hard to read, ask an officer to check it.")
            elif (_ID_BACK in detected or _ID_LAYOUT in detected) and missing:
                feedback.append("We found the back of the card. Check that the details listed below "
                                "are easy to read. If they look clear, ask an officer to check the card.")
            elif _ID_WORDING in detected and "registration number" in missing:
                feedback.append("Show the side with the registration number. "
                                "On the newer T&T ID card, use the back.")
            elif _CLINICIAN in missing:
                feedback.append("Show the page with the medical officer’s details. "
                                "On the two-page children’s report, use page 2.")
            elif missing:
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
