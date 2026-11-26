# Project instructions for agents

Before adding or changing a playable fighter, read and follow
[the fighter integration checklist](docs/development/ADDING_FIGHTERS.md).
Include the applicable verification results and any unfinished checklist items
in the handoff. Do not mark a fighter complete based only on combat/asset tests.

Production data lives in `data/`. Use isolated temporary data directories for
tests. Do not change the live database or deploy/restart the production server
unless the user requests that operation.
