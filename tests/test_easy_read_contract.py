# SPDX-License-Identifier: Apache-2.0
"""Keep applicant wording in sync with the fixed messages in the rules engine."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest

from src.engine.rules import ApplicantProfile, evaluate_eligibility


ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.skipif(not shutil.which("node"), reason="The browser wording check uses Node.js")
def test_easy_read_covers_live_reasons_requirements_and_review_messages():
    people = json.loads((ROOT / "data/synthetic_personas.json").read_text(encoding="utf-8"))
    profiles = [person["profile"] for person in people]
    # Also exercise mismatches and missing evidence outside the example cases.
    for age in (10, 25):
        profiles.append(profiles[0] | {
            "age": age, "years_residing_in_tt": 1, "is_tt_citizen_or_resident": False,
            "annual_income_ttd": 12001, "months_abroad_last_3_years": 8,
            "is_permanent_and_severe": False, "has_gmo_or_paediatric_certification": False,
        })
    messages, triggers = set(), set()
    for profile in profiles:
        report = evaluate_eligibility(ApplicantProfile(**profile))
        messages.update(report.review_triggers)
        triggers.update(report.review_triggers)
        for decision in report.decisions:
            messages.update(decision.reasons)
            messages.update(decision.missing_requirements)

    script = """
        import {readFileSync} from 'node:fs';
        import {explain} from './src/ui/static/easy-read.js';
        import {reviewInstruction, reviewLabels} from './src/ui/static/review-queue.js';
        const {messages, triggers} = JSON.parse(readFileSync(0, 'utf8'));
        const unmatched = messages.filter(text => explain(text) === text);
        const {rules} = reviewLabels({failed_documents: [], rule_triggers: triggers});
        for (const [i, text] of triggers.entries()) {
            if (reviewInstruction(text) === text || rules[i] === text) unmatched.push(text);
        }
        console.log(JSON.stringify(unmatched));
    """
    result = subprocess.run(
        ["node", "--input-type=module", "-e", script], cwd=ROOT,
        input=json.dumps({"messages": sorted(messages), "triggers": sorted(triggers)}),
        text=True, capture_output=True, check=True,
    )
    assert json.loads(result.stdout) == []
