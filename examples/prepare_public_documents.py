# SPDX-License-Identifier: Apache-2.0
"""Render public document examples for local checks. Requires pypdfium2==4.30.0 and Pillow."""

import argparse
from contextlib import closing
from hashlib import sha256
from pathlib import Path
import sys
from typing import NamedTuple
from urllib.request import Request, urlopen

try:
    import pypdfium2 as pdf
except ImportError:
    sys.exit("Install the optional renderer with python -m pip install pypdfium2==4.30.0")


class Page(NamedTuple):
    number: int  # One-based page number in the published PDF.
    filename: str
    rect: tuple[float, float, float, float] | None = None  # Left, bottom, width, height in points.
    dpi: int = 150


DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "tmp" / "public-documents"
MINISTRY = "https://www.social.gov.tt/wp-content/uploads/"
SOURCES = {
    "uwi-fst.pdf": (
        "https://sta.uwi.edu/fst/sites/default/files/fst/documents/Certified_Documents_Specimen.pdf",
        "1402e5a4bd7aa6db4ba4bf6d5809a355dad05a61ecfeb28713764d4e15de113b",
        [
            Page(4, "birth-uwi.png", (416.25, 66.149, 351, 477.75)),
            Page(4, "birth-certified.png", (18, 72.649, 378, 477.75)),
            Page(4, "birth-certified-200dpi.png", (18, 72.649, 378, 477.75), 200),
        ],
    ),
    "redacted.pdf": (
        "https://www.isarey-document-attestation.com/dc/Trinidad-Tobago-Birth-Certificate-Apostille",
        "9bb9df1b8b2375efc6e3e23c0fe47890779829df6bc0ef427cfddc68f7ef2a5d",
        [Page(1, "birth-redacted.png")],
    ),
    "id.pdf": (
        "https://ebctt.com/wp-content/uploads/New-National-Identification-Card-2020-Feature-Guide.pdf",
        "eb54cb4d39ae750b0fb8e3660e5f0efb55d1822c7bcfe06af977c6ed37514487",
        [
            Page(5, "id-front.png", (41.9147, 359.204, 333, 211), 200),
            Page(5, "id-back.png", (237.839, 41.2642, 333, 211), 200),
        ],
    ),
    "dagm.pdf": (
        MINISTRY + "2025/11/Disability-Grant-for-Minors-Medical-Report_NOV2025.pdf",
        "aac6f50e8c56441baaf00f52bdaf4695ca7dc2bd91f99b9f554ec74568c71f9c",
        [Page(1, "medical-minor-1.png"), Page(2, "medical-minor-2.png")],
    ),
    "pag.pdf": (
        MINISTRY + "2021/04/Public-Assistanc-Form.pdf",
        "f33f925d4b541e5ee2051d346c1727ea6a8e76399f5af0b1da72a3a749e31353",
        [Page(3, "medical-public.png")],
    ),
    "adult.pdf": (
        MINISTRY + "2025/10/Disability-Assistance-Grant-Application-Form-AdultsV2-1.pdf",
        "0455532685e5194f66dbaf77eb143375fd7b5e046054198af756d9229c7bff76",
        [Page(2, "grant-application.png")],
    ),
    "deposit.pdf": (
        MINISTRY + "2025/11/Direct-DepositNOV2025.pdf",
        "4cb9a3c09466d8c7df7058c9f3ce1fed85a9c9b4ee16b35a0aa9b817f6171fb3",
        [Page(1, "direct-deposit.png")],
    ),
    "request.pdf": (
        "https://foreign.gov.tt/documents/489315/793956/17._CGNY_-_Birth_Certificate_"
        "Applications__Instructions.pdf/7a85541c-c30c-9b0a-85d6-e99a083ed4ec",
        "c31a2848e98e26d72e27e864366cb7347995ac9488c7eac7fc0f45ced5d90949",
        [Page(3, "birth-request.png")],
    ),
    "cert.pdf": (
        "https://www.hcwpolicylab.org/wp-content/uploads/2024/05/"
        "OCCUPATIONAL-HEALTH-AND-SAFETY-GUIDELINES-FOR-HEALTH-PROFESSIONALS-English-version.pdf",
        "93613efb14b5eb5a819c1fa1e22b43675e97c979b5c53bb17d6fde089e6e2ec0",
        [Page(21, "medical-completed.png"), Page(40, "medical-blank.png")],
    ),
    "panchayat.pdf": (
        "https://samarthpanchayat.gov.in/Handlers/GetFileDB.ashx?fp=gpresolutions&id=15948",
        "734c9d18c666045364edbf78dce9b3abfb310366dce3f3505f7552b1aa00aa7f",
        [Page(1, "passbook.png")],
    ),
}


def download(url):
    request = Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible, Humanova document checks)"})
    with urlopen(request, timeout=30) as response:
        if not response.url.startswith("https://"):
            raise ValueError("Expected an HTTPS download.")
        return response.read(32 * 1024 * 1024)


def render(document, spec, output):
    # Render the composed page so the publisher's redactions remain visible.
    with closing(document[spec.number - 1]) as page:
        crop = (0, 0, 0, 0)
        if spec.rect:
            x, y, width, height = spec.rect
            crop = (x, y, page.get_width() - x - width, page.get_height() - y - height)
        with closing(page.render(scale=spec.dpi / 72, crop=crop)) as bitmap:
            with bitmap.to_pil() as image:
                image.save(output / spec.filename, format="PNG")
        print(output / spec.filename)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Use local PDFs named " + ", ".join(SOURCES))
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    try:
        args.output_dir.mkdir(parents=True, exist_ok=True)
    except OSError as error:
        parser.error(str(error))

    failed = False
    for filename, (url, digest, pages) in SOURCES.items():
        try:
            data = (args.source_dir / filename).read_bytes() if args.source_dir else download(url)
            if sha256(data).hexdigest() != digest:
                raise ValueError("SHA-256 mismatch. Check the source before using this version.")
            with closing(pdf.PdfDocument(data)) as document:
                for spec in pages:
                    render(document, spec, args.output_dir)
        except Exception as error:
            print(f"Could not prepare {filename} ({url}). {error}", file=sys.stderr)
            failed = True
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
