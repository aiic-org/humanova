# Synthetic demonstration data

Use [ten fictional applicants](synthetic_personas.json) and [four watermarked documents](../examples/synthetic_docs/) to test programme rules, document feedback and human review without using anyone’s personal records. The profiles use real T&T district names. The [policy corpus](policy_corpus.json) links the guidance to its public sources.

## Rebuild the examples

After [setup](../README.md#run-locally), run this command from the project root.

```sh
.venv/bin/python data/synthetic_generator.py
```

The [generator](synthetic_generator.py) uses seed 42 and overwrites only the JSON file and the four named PNGs. Use the same Python and Pillow versions for byte-for-byte reproduction. The generator works independently of submitted cases and officer notes.

## Find a case

Local review starts with these ten examples. Match the last three digits of a profile to its case in the [review portal](../docs/user-guide.md#try-the-local-examples). For example, `SYNTH-TT-001` opens as `SYNTH-CASE-001`. Staff review starts with an empty queue.

| Synthetic ID suffix | Scenario |
| --- | --- |
| 001 | Princes Town adult grant and preliminary TATT Option 1 referral |
| 002 | Adult grant applicant requesting step-free access in San Fernando |
| 003 | Minor grant and device support in Scarborough, Tobago |
| 004 | Public Assistance recipient needing medical evidence for TATT Option 2 |
| 005 | Device redeemed two years ago |
| 006 | Eight months away without a medical exception |
| 007 | Three-person caregiver household needing a Means Test |
| 008 | Missing Government Medical Officer certificate |
| 009 | Seven months away for medical treatment |
| 010 | Single-person household needing a Means Test and passbook review |

Case 010 simulates a passbook check where the reader misses the account holder’s name.

## Compare document results

Open **Check a document** and try these four images to compare clear, blurry and incomplete documents. Each carries the watermark **SYNTHETIC TEST DOCUMENT - NOT VALID ID**.

| File | Optional name token | Expected result |
| --- | --- | --- |
| `synthetic_medical_cert_valid.png` | SAMPLE ALPHA | Pass |
| `synthetic_medical_cert_blurry.png` | SAMPLE ALPHA | Retake the blurry photo |
| `synthetic_medical_cert_missing_sig.png` | SAMPLE ALPHA | Missing signature, stamp or date |
| `synthetic_birth_cert_valid.png` | SAMPLE BETA | Pass |

Humanova processes uploads in memory. Restarting the server clears submitted cases and officer notes. See [review access and retention](../docs/responsible-ai.md#human-review-and-accountability) for what a reviewer can see.
