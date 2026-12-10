# ownfirst

Build a client-access request guide and day-one ownership checklist for freelancers and agencies. Keep client accounts under client control and ask for only the permissions needed for the agreed work.

**Local preview; not published.** Platform screens, role semantics, plans, and account settings change. The guides are starting points, not proof of ownership, a completed audit, or a universal least-privilege recommendation. Confirm every permission against the provider's current documentation and the actual task. Never collect passwords, MFA codes, recovery codes, or tokens.

## Run locally

Requires Node.js 20+.

```sh
npm ci
npm run build
node dist/cli.js list
node dist/cli.js generate --platforms ga4,gtm --client 'Acme Bakery' --agency 'Northwind Studio' --format md --out guide.md
node dist/cli.js audit --format json
node dist/cli.js validate
```

`generate` supports `md` and `html`; it creates a new file and refuses to overwrite an existing one. `audit` prints Markdown, JSON, or CSV. `list` reports source review status. `validate` checks platform files against the JSON Schema offline; `validate --check-links` opts into network HEAD requests to an allowlist of official domains and does not follow redirects. An inaccessible or redirecting link is reported for manual review and is not evidence that content is wrong.

## Platform coverage

Nine platform files live in `platforms/`: GA4, Tag Manager, Search Console, Google Business Profile, Meta Business Portfolio, Google Ads, DNS/registrar, hosting, and CMS (WordPress/Webflow). Each records sources and verification status. Verified means the cited page was reviewed on its listed date for the provider behavior described; our task-dependent recommendations and generic checklist steps are editorial guidance. Provider-specific hosting roles are unverified. The Meta source could not be independently opened during review and is unverified. Guides show an inline **UNVERIFIED GUIDANCE** warning when any source for a platform is unverified. Hosting includes reviewed Vercel and Cloudflare references, but their permissions do not establish a universal hosting role. No claims are made that the tool checks a live account.

Google Ads Standard access may affect billing, and a Business Profile Manager can change substantial business information. DNS and hosting delegation varies by provider. WordPress capabilities can be customized, and Webflow permissions depend on roles and plans. Review inherited access, integrations, recovery, and billing separately.

## Development

```sh
npm run lint
npm run build
npm test
```

The tests use synthetic examples and mock network link checking. Update the relevant JSON file, source URL, review date, status, schema and tests when changing guidance. Contributions are welcome after the owner publishes the project; see CONTRIBUTING.md.

## Scope and license

No OAuth, account access, automated grants, hosted service, PDF export, or telemetry. MIT license; copyright 2026 cior. Source repository: https://github.com/cior/ownfirst.
