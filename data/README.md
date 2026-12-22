# Synthetic demonstration data

All ten personas in [synthetic_personas.json](synthetic_personas.json) and all four [mock documents](../examples/synthetic_docs/) are **100% synthetic**. They contain no real MSDFS or TATT applicant records, national IDs, signatures, passwords, names or addresses. District names are geographic labels. The separate policy corpus describes public guidance.

From the project root with the project dependencies installed, run

```sh
.venv/bin/python data/synthetic_generator.py
```

The generator uses seed 42 and overwrites only the JSON file and the four named PNGs. Use the same Python and Pillow versions for byte-for-byte reproduction. Local review starts with these ten examples. Staff review starts empty. Submitted cases and officer notes stay in process memory and disappear on restart. The generator never reads them.

| Synthetic ID suffix | Scenario |
| --- | --- |
| 001 | Princes Town adult grant form conflict and TATT Option 1 |
| 002 | Adult grant with no form discrepancy |
| 003 | Minor grant and device support in Scarborough, Tobago |
| 004 | Public Assistance recipient needing medical evidence for TATT Option 2 |
| 005 | Device redeemed two years ago |
| 006 | Eight months away without a medical exception |
| 007 | Three-person caregiver household needing a Means Test |
| 008 | Missing Government Medical Officer certificate |
| 009 | Seven months away for medical treatment |
| 010 | Single-person household needing a Means Test and passbook review |

The passbook flag in case 010 is a simulated check. For a live demonstration, select **Document check** and use a PNG below. Each is stamped **SYNTHETIC TEST DOCUMENT - NOT VALID ID**.

| File | Optional name token | Expected result |
| --- | --- | --- |
| `synthetic_medical_cert_valid.png` | SAMPLE ALPHA | Pass |
| `synthetic_medical_cert_blurry.png` | SAMPLE ALPHA | Retake the blurry photo |
| `synthetic_medical_cert_missing_sig.png` | SAMPLE ALPHA | Missing signature, stamp or date |
| `synthetic_birth_cert_valid.png` | SAMPLE BETA | Pass |

Keep real records out of the repository, demos, tests and recordings. People using the app can check their own documents in memory. Omit names, contact details and identifiers from review notes. See [review access and retention](../docs/responsible-ai.md#human-review-and-accountability).
