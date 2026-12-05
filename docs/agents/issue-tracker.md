# Issue tracker: Local Markdown

Issues and specs live in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`.
- Spec: `.scratch/<feature-slug>/spec.md`.
- One implementation ticket per file:
  `.scratch/<feature-slug>/issues/<NN>-<slug>.md`.
- Number tickets from `01`; never combine all tickets into one file.
- Record triage state as `Status:` near the top of each issue.
  Use the values in `triage-labels.md`.
- Append comments and conversation history under `## Comments`.

## Tracker operations

- Publish: create the appropriate spec or ticket file.
- Fetch: read the referenced ticket path or number.

## Wayfinding operations

- Map: `.scratch/<effort>/map.md`, containing Notes,
  Decisions-so-far, and Fog.
- Child ticket: `.scratch/<effort>/issues/NN-<slug>.md`.
- Record `Type:` as research, prototype, grilling, or task.
- For wayfinding tickets, use `Status: open`, `claimed`, or `resolved`.
- Record dependencies as `Blocked by: NN, NN`.
- A ticket is unblocked when all its dependencies are resolved.
- Work on the lowest-numbered open, unblocked, unclaimed ticket.
- Set `Status: claimed` and save before starting work.
- On completion, append the answer under `## Answer`,
  set `Status: resolved`, and add a summary and ticket link
  to Decisions-so-far in the map.
