# Python examples

Check all four programmes and retrieve the policy sources directly in Python. After [setup](../README.md#run-locally), open a Python session from the repository root. Both examples run locally without starting the web server.

## Deterministic pre-assessment

```python
from src.engine.rules import ApplicantProfile, evaluate_eligibility

profile = ApplicantProfile(
    age=25,
    is_tt_citizen_or_resident=True,
    years_residing_in_tt=4.0,
    months_abroad_last_3_years=0.0,
    medical_absence_exception=False,
    annual_income_ttd=6000.0,
    household_size=4,
    household_income_inadequate=False,
    disability_type='visual',
    is_permanent_and_severe=True,
    has_gmo_or_paediatric_certification=True,
    existing_grants=[],
    years_since_last_tatt_device=None,
    is_caregiver_for_disabled_child=False,
)
report = evaluate_eligibility(profile)
print(report.model_dump_json(indent=2))
```

Look for `DAGA` and `TATT` in `report.decisions`. This profile passes the adult grant checks and opens a route to phone support under TATT Option 1. The `review_triggers` field explains the next step. TATT verifies that the applicant receives the grant before approving the subsidy.

The rules run in memory without a network connection or AI model. The assessment date in T&T sets the disability grant amounts. To replay a particular date, pass a Python `date` as `as_of`.

## Local citations and explanations

```python
from src.rag.pipeline import PolicyCitationRetriever

retriever = PolicyCitationRetriever(offline=True)
citations = retriever.retrieve_citations('What are the age and residence rules for the adult disability grant?', top_k=3)
print(retriever.retrieval_mode)  # embedding or lexical
print(retriever.explain('How does the TATT TT$900 subsidy work?'))
```

Inspect `citations` for the original [Humanova policy records](../data/policy_corpus.json) and their ranking scores. `explain()` pairs Humanova’s summaries with agency names, official links and source review dates.

Both search modes use Haystack’s in-memory document store. The default `offline=True` keeps searches local and skips model downloads.

- **`embedding`** — With the [optional dependencies](../README.md#optional-semantic-search) and a cached `sentence-transformers/all-MiniLM-L6-v2` model, Haystack compares the meaning of the question and policy passages on the CPU.
- **`lexical`** — When embeddings are unavailable, Humanova ranks passages by matching words and numbers. Check `retriever.embedding_error` for the reason.

To allow a public model download, use `PolicyCitationRetriever(offline=False)`. The [MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) declares Apache-2.0. Humanova uses your Hugging Face cache settings or defaults to `.cache/huggingface/`.

You can supply a `local_llm(query, citations)` callable to add a labelled draft. The sourced summaries remain available even if the draft fails.
