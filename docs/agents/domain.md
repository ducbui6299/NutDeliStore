# Domain Docs

## Layout

Use a single-context layout:

- `GLOSSARY.md` at the repository root.
- Architecture decision records in `docs/adr/`.

## Before exploring

Read the glossary and ADRs relevant to the work.

If these files do not exist, proceed silently. Do not flag their
absence or suggest creating empty files. Domain modeling creates
them when terms and decisions are resolved.

## Vocabulary

Use domain terms as defined in the glossary.
Avoid synonyms the glossary explicitly excludes.

If a term is missing, reconsider whether it belongs in the domain;
otherwise note the gap for domain modeling.

## Decisions

Surface any conflict with an existing ADR explicitly.
Identify the ADR and explain why the decision may need reopening.
