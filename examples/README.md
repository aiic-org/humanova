# Document checks with published examples

Humanova picks out the child’s name on a birth certificate, flags a blank medical report and asks for the correct side of a national ID. The [release audit](../docs/audit-report.md#verification-results) records **26 passing checks** with published examples.

The 29 December 2026 comparison covers four documents from the [Ministry’s adult grant checklist](https://www.social.gov.tt/disability-assistance-grant-adults/) and includes the children’s medical report from the [Ministry’s forms page](https://www.social.gov.tt/forms/).

## Try the name check

After [preparing the images](#reproduce-the-checks), open **Check a document**, choose **Birth certificate** and select `tmp/public-documents/birth-uwi.png`. Enter **Fruit**, the child’s given name on the university’s example. Repeat with **John Cake**, the father’s name. The first matches and the second triggers a mismatch.

A pass means the reader found the expected text in a clear photo. Document authenticity, medical findings and eligibility require separate review.

## What changed in the test run

| Source and image | Original behaviour | After the changes |
| --- | --- | --- |
| [UWI St Augustine, page 4](https://sta.uwi.edu/fst/sites/default/files/fst/documents/Certified_Documents_Specimen.pdf#page=4) · `birth-uwi.png` | Both the child and father matched as applicant. | The child matches. The parent's name triggers a mismatch. |
| [UWI certified copy](https://sta.uwi.edu/fst/sites/default/files/fst/documents/Certified_Documents_Specimen.pdf#page=4) · `birth-certified.png` and `birth-certified-200dpi.png` | Found the labels but missed the child's name at 150 dpi. | The name matches at 200 and 300 dpi. At 150 dpi the reader finds only the labels. Use the 200 dpi PNG to test the name. |
| [Isarey's redacted T&T certificate](https://www.isarey-document-attestation.com/dc/Trinidad-Tobago-Birth-Certificate-Apostille#page=1) · `birth-redacted.png` | The reader detected all four field labels. | Passes with no name supplied. Redacted values can still leave readable labels. |
| [Consulate birth certificate request, page 3](https://foreign.gov.tt/documents/489315/793956/17._CGNY_-_Birth_Certificate_Applications__Instructions.pdf/7a85541c-c30c-9b0a-85d6-e99a083ed4ec#page=3) · `birth-request.png` | Passed as a birth certificate. | Requests the issued certificate. |
| [Adult grant application, page 2](https://www.social.gov.tt/wp-content/uploads/2025/10/Disability-Assistance-Grant-Application-Form-AdultsV2-1.pdf#page=2) · `grant-application.png` | Passed as both birth and medical evidence. | Flagged under both types. |
| [Children's medical report](https://www.social.gov.tt/wp-content/uploads/2025/11/Disability-Grant-for-Minors-Medical-Report_NOV2025.pdf) · `medical-minor-1.png`, `medical-minor-2.png` | Page 1 lacked clinician wording. Blank page 2 passed. | Page 1 points to page 2. Blank page 2 prompts for completed details. |
| [Public Assistance medical report, page 3](https://www.social.gov.tt/wp-content/uploads/2021/04/Public-Assistanc-Form.pdf#page=3) · `medical-public.png` | The blank report passed. | Requests the completed report. |
| [Bhutan Ministry of Health manual, pages 21 and 40](https://www.hcwpolicylab.org/wp-content/uploads/2024/05/OCCUPATIONAL-HEALTH-AND-SAFETY-GUIDELINES-FOR-HEALTH-PROFESSIONALS-English-version.pdf#page=21) · `medical-completed.png`, `medical-blank.png` | Missed the joined disability heading on the completed example. Accepted the blank. | The completed example passes and the blank is flagged. Identifying the selected disability checkbox still requires a person. |
| [EBC ID specimen, page 5](https://ebctt.com/wp-content/uploads/New-National-Identification-Card-2020-Feature-Guide.pdf#page=5) · `id-front.png`, `id-back.png` | Neither side passed alone. | The front prompts for the side with the registration number. The back passes with the printed name and fails with a different name. |
| [Ministry direct deposit application](https://www.social.gov.tt/wp-content/uploads/2025/11/Direct-DepositNOV2025.pdf) · `direct-deposit.png` | Passed as a passbook. | Requests the passbook account page. |
| [Indian village council passbook](https://samarthpanchayat.gov.in/Handlers/GetFileDB.ashx?fp=gpresolutions&id=15948#page=1) · `passbook.png` | The reader found the bank, account and holder labels. | Passes the same three checks. |

The completed medical report and passbook come from Bhutan and India respectively. The next local validation step is to test completed T&T medical reports and passbooks.

## Reproduce the checks

With the project environment active, run these commands from the repository root. Only the first two commands require a connection. Skip them if the PNGs are already present.

```sh
python -m pip install pypdfium2==4.30.0
python examples/prepare_public_documents.py
python -m pytest -v examples/test_public_documents.py
```

The optional preparation script checks the SHA-256 of each source PDF before rendering. Use `--source-dir PATH` with the filenames in [the source list](prepare_public_documents.py) to work from local copies. The script preserves the publishers' redactions and renders at 150 dpi, with 200 dpi for the two ID faces and the additional certified copy. The resulting PNGs stay in a Git-ignored directory. The source publishers retain their rights.

The [26 checks](test_public_documents.py) use the 15 images, a compact 695 × 440 JPEG of the EBC card back and five rotated views. The rotated tests cover both sides turned left and right and the back upside down, with extra space around the card and no orientation metadata. Each test uploads one image through FastAPI and the local RapidOCR model and checks the outcome, image quality, missing labels and optional name result. A direct PDF upload returned HTTP 422. The app accepts JPEG, PNG and WebP.

Two of the checks remove the small headings from the EBC card's OCR output while preserving the positions of the remaining text. The back should pass when the registration number is visible. When that number is removed, the app should flag it as missing even though the insurance number is still visible.

In Chrome at a 390-pixel viewport, six uploads covered all four document types. Sharing a flagged medical check with a local reviewer gave the case high priority and showed the reviewer the missing field label.

## Additional observations

The full EBC feature guide page also passed because it contains both sides of the card. A page with the right words can pass even if it is a published illustration. The older [2024 children's report](https://social.gov.tt/wp-content/uploads/2024/05/MEDICAL-REPORT-19.7.2019-revised-1.5.2024.pdf#page=2) showed the same blank-page problem as the newer form and is now flagged.

An issued disability certificate from a public Indian government filing passed at 200 dpi. At 150 dpi OCR joined the three words in the medical officer's title. The reader now recognizes that spelling and the same certificate passed at both resolutions. This one-off check ran in memory. The personal document is excluded from the example set.

On a [second institutional passbook scan, page 146](https://osepa.odisha.gov.in/webadmin/report_pdf/STARS%20Annual%20Report%202020%20and%202021%20Hindi_01_08_58pme40090bebd72353dbf253bdee1380e36.pdf#page=146), OCR missed the holder label despite a passing sharpness score. The download could not be verified again over HTTPS, so this scan is excluded from the repeatable set.
