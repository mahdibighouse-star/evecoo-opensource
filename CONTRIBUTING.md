# Contributing to BIOME

Thanks for helping! BIOME (BigHouse Intelligent Operations Management Enterprise) is a digital stamp-card and customer-retention app for local shops.

## Workflow
1. Open an issue describing the bug or feature (use the templates).
2. Create a branch: `feat/<short-name>` or `fix/<short-name>`.
3. Keep PRs small and focused; fill in the PR template.
4. Make sure CI is green: `npm run typecheck && npm test` and `cd php && vendor/bin/phpunit`.
5. All user-facing text goes into `messages/fr.json` **and** `messages/en.json` (French is the default).

## Local setup
See the README ("Run locally" and "Tests").

## Code style
- TypeScript strict, no new runtime dependencies without discussion.
- PHP 8.2+, prepared statements only, errors as catalog keys.
- Respect `prefers-reduced-motion`; no horizontal scroll at 390 px.
