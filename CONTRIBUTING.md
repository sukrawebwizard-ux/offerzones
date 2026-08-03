# Contributing to OfferZone

Thank you for helping improve OfferZone. Contributions of code, documentation,
tests, bug reports, and product feedback are welcome.

## Before you begin

- Read and follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- Search existing issues before opening a new one.
- For a substantial feature or architectural change, open an issue first so the
  approach can be discussed before implementation.
- Never include credentials, personal data, or production database exports.

## Local development

1. Fork the repository and clone your fork.
2. Use Node.js 20 or newer (Node.js 22 is recommended).
3. Install dependencies with `npm ci`.
4. Copy `.env.example` to `.env` and configure a development Supabase project.
5. Start the app with `npm run dev`.

Do not use a production Supabase project for local development or automated
tests.

## Making a change

1. Create a focused branch from `main`, such as `feat/offer-filters` or
   `fix/claim-validation`.
2. Keep the change narrowly scoped and follow the existing TypeScript style.
3. Add or update tests for behavior changes.
4. Update documentation when configuration, behavior, or public APIs change.
5. Run the required checks:

   ```bash
   npm run lint
   npm run test
   npm run build
   ```

## Pull requests

- Use a clear title and explain both the problem and the solution.
- Link related issues with `Closes #123` when applicable.
- Include screenshots or recordings for visible UI changes.
- Describe database migrations and their rollback or compatibility implications.
- Keep generated output, local environment files, and unrelated formatting out
  of the pull request.
- Confirm that no secrets or personal data are included.

Maintainers may request changes to preserve security, accessibility, consistency,
or project scope.

## Database and security changes

Supabase migrations, RLS policies, RPC functions, and Edge Functions are
security-sensitive. Pull requests that modify them should explain the affected
roles, expected authorization behavior, and how the change was tested. Service
role credentials must never be exposed to the browser.

## Reporting vulnerabilities

