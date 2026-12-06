# Security

## Report a vulnerability

Please do not open a public issue. Use [GitHub private reporting](https://github.com/dhivyasreedhar/promptgen/security/advisories/new) and include steps to reproduce. Only the latest `main` is supported.

## Known limits

Promptgen is not ready for private customer data:

- Authentication is one optional shared password, with no user accounts.
- Tenant isolation has not been independently tested.
- The crawler requires HTTPS and stays on the submitted domain, but does not check whether that domain resolves to a private address. Restrict outbound network access before exposing it publicly.
- There is no rate limiting, so a public deployment can spend your API credits.
