<!-- Page 1: The access barrier -->
# Humanova

**A guide to social grants and assistive phones in Trinidad and Tobago**

Before a trip to the Local Board, Humanova gives people with disabilities and their caregivers a personal plan. In five steps, they can see which programmes fit, what evidence to bring and who to contact.

## Apply at 25 or wait until 40?

Consider a 25-year-old in Princes Town who has a visual disability and has lived in T&T for four years. The Ministry of the People, Social Development and Family Services gives two different answers about the adult Disability Assistance Grant.

| Ministry source | Minimum age | Residence before applying |
| --- | --- | --- |
| [Adult grant guidance](https://www.social.gov.tt/disability-assistance-grant-adults/) | 18 years | 3 years |
| [Downloadable form, page 2](https://www.social.gov.tt/wp-content/uploads/2020/10/Disability-Assistance-Grant-Application-Form-Adults-v2.pdf#page=2) | 40 years | 20 years |

**This applicant can start today.** They meet both the age and residence rules in the Ministry’s online guidance and [2023 guide, page 6](https://social.gov.tt/wp-content/uploads/2023/09/Guide-for-Social-Services-PART-1-2023.pdf#page=6). Humanova’s checklist explains what the medical report must say and which bank records to bring to the Local Board.

## Why this matters locally

The [National Policy on Persons with Disabilities (2019)](https://www.social.gov.tt/wp-content/uploads/2020/10/National-Policy-of-Persons-with-Disabailities-April-25-2019-1.pdf#page=29) calls for accessible information and technical aids (printed pages 19–20). Humanova connects the two. Applicants can hear their plan aloud and learn how proof of a disability grant can help them get up to TT$900 towards a phone.

> **A request from local users**
>
> Six blind and visually impaired people in T&T used Humanova independently. They praised the voice check, high contrast and personal action plan, then asked if they could keep using Humanova after the hackathon.

<!-- Page 2: The personal action plan -->
## From a question to a plan

Run the app using the README instructions. Open **Find help** at [127.0.0.1:8000](http://127.0.0.1:8000/). Try the fictional Princes Town case without setting staff keys.

1. **Choose how to answer.** Use a keyboard, enlarge the text up to 200% or turn on high contrast. Supported browsers can read questions aloud and take spoken answers. Check what the browser heard.
2. **Enter the example.** Age 25, citizen or legal resident, four years in T&T, no time away. Annual income TT$6,000, household of four with adequate income. Select a permanent, severe visual disability and a medical certificate. Leave the grant boxes empty. Answer no to caregiving and previous phone help.
3. **Choose See my results.** The plan puts the adult grant first. Open **Rules and sources** to check the evidence. The Telecommunications Authority of Trinidad and Tobago (TATT) needs proof of grant receipt before it can approve phone help.

### Four programmes, different next steps

| Programme | What the applicant needs to check |
| --- | --- |
| [Adult disability grant](https://www.social.gov.tt/disability-assistance-grant-adults/) | Annual income up to TT$12,000, absence limits and a Government Medical Officer’s report on inability to earn. |
| [Child disability grant](https://www.social.gov.tt/disability-assistance-grant-minors/) | Under 18, a severe or complete permanent disability, an authorised medical report and an eligible guardian. |
| [Public Assistance](https://www.social.gov.tt/public-assistance-grant/) | The Local Board checks household means. Monthly amounts range from TT$1,300 to TT$1,900 by household size. |
| [TATT phone subsidy](https://tatt.org.tt/wp-content/uploads/2025/10/Universal-Service-Initiative-for-PwDs-Implementation-Plan-Jan-2025.pdf#page=13) | Up to TT$900. Disability grant recipients need no extra medical report. The sight or hearing route needs a listed benefit and medical evidence. Allow four years after redemption. |

> **Monthly disability grants from 1 January 2027**
>
> Humanova shows TT$2,250 for adults and TT$1,750 for children. Earlier cases keep their original rates. See the Finance (No. 2) Act 2026, [section 7](https://printery.gov.tt/e-gazette/2026/Acts/Act%20No.%2028%20%20of%202026%20-%20The%20Finance%20%28No.%202%29%20Act%2C%202026.pdf#page=7) and [section 21](https://printery.gov.tt/e-gazette/2026/Acts/Act%20No.%2028%20%20of%202026%20-%20The%20Finance%20%28No.%202%29%20Act%2C%202026.pdf#page=46).

<!-- Page 3: Oversight and deployment -->
## Catch a problem before the visit

In **Check a document**, select a medical certificate. In `examples/synthetic_docs/`, try the watermarked medical certificate ending in `valid.png`. Then check the one ending in `missing_sig.png`. Humanova flags missing signature, stamp or date wording. Only the latest check can go to review.

### What happens to a flagged photo?

- **The applicant chooses.** Retake the photo or use **Ask for a review** and include the failed check. The reviewer sees the warning without the image, optional name or raw text.
- **The reviewer responds.** Choose **Prepare my review on this device**, then **Open for reviewer**. A failed check raises priority. Ask for more information, record a reason and write a message. **Return to applicant** shows the next step. The history keeps the original result.
- **The agency decides.** RapidOCR reads printed fields. Haystack finds policy guidance. Python rules explain each result. Applicants apply directly to the Local Board or TATT for a final decision.

> **321 automated tests passed**
>
> Our checks included 250 Python tests, 71 JavaScript tests, ten fictional profiles and four sample documents. In a browser check, the applicant saw the reviewer’s request for a signed and dated report. Case notes stayed out of the reply.

### A pilot for Trinidad and Tobago

1. **Verify the guidance.** Assign Ministry and TATT contacts to review dated rules, forms and contact details. Work with disability organisations to test voice, screen readers and assisted intake across both islands.
2. **Protect case records.** Move from in-memory records to secure storage with deletion rules. Set up encrypted connections and individual staff accounts. Review privacy with the agency, including how browsers process speech.
3. **Count repeat visits.** Compare how often missing paperwork leads to another trip before and during the pilot. Track task completion and false warnings by document type, device and access method. Offer staff support throughout.

**Humanova contributors** · AIIC Open-Source AI Hackathon 2026–2027 · Track 01 INCLUDE-TT. [Documentation CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Code Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)
