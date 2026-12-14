# Responsible AI

**Status: starter policy for a design scaffold.** These are implementation and evaluation requirements to resolve before any use with applicants. The repository does not yet enforce them through an application.

## Purpose and human oversight

Support access to information and assistive-device navigation in Trinidad and Tobago. Do not automate approvals, rejections, benefit calculations, or other official decisions. The project is independent and claims no government or TATT affiliation or endorsement.

Make the distinction between official source material, project guidance, and AI-generated content clear. Users and caseworkers should be able to inspect citations, correct extracted fields, and refer questions to a qualified human reviewer. Never interpret missing information or an extraction failure as proof of ineligibility.

## Evidence, freshness, and uncertainty

- Use reviewed sources with recorded provenance, permissions, retrieval dates, and applicable effective dates.
- Review sources for changes before presenting consequential guidance.
- Explain gaps, conflicts, and uncertainty; avoid unsupported answers when evidence is insufficient.
- Keep rule interpretations reviewable and versioned. Have domain reviewers validate any proposed eligibility logic.
- Treat documents and retrieved text as untrusted input, including instructions embedded in them.

## Privacy and synthetic data

Use artificial examples while building and demonstrating the scaffold. `data/synthetic_generator.py` is a placeholder and does not yet generate data. Future synthetic examples should be clearly labeled and must not be copied from real applicant records.

Before collecting personal information, define the minimum necessary fields, informed consent, access roles, retention and deletion rules, and an incident response process. Assess any external model or connector for its handling of that information. Do not expose applicant records, identification documents, medical information, or credentials through source control, logs, telemetry, or demonstrations.

Dependency smoke tests disable Haystack telemetry. This does not establish a privacy guarantee for a future application; review every integration separately.

## Inclusion and accessibility

The planned interface targets WCAG 2.2 Level AA. Use clear language, semantic structure, accessible form labels and errors, keyboard operation, visible focus, text alternatives, and layouts that accommodate resizing and reflow. Include manual screen-reader and keyboard testing alongside automated checks.

Invite people with disabilities and relevant community representatives to evaluate future workflows. Assess whether missing documents, limited connectivity, disability-related communication needs, or language differences create avoidable barriers. Provide a human assistance path and a way to correct information. No accessibility conformance has been established for this scaffold or its draft PDF.

## Evaluation and release questions

- Do draft answers cite evidence that actually supports their claims?
- Do stale sources, missing inputs, and conflicting rules lead to clarification or human referral?
- Are OCR errors visible and correctable before extracted fields influence guidance?
- Do rule tests cover reviewed examples and boundary cases without encoding unsupported assumptions?
- Can users complete the intended tasks with a keyboard and assistive technologies?
- Have privacy controls, connector permissions, retention, and correction workflows been reviewed?

Record findings and unresolved issues before expanding a pilot. The current environment smoke tests establish dependency importability only; they do not establish effectiveness, safety, fairness, legal compliance, or accessibility.

See [technical-note.md](technical-note.md) for the proposed architecture and [README.md](../README.md) for project licensing and attribution.
