# Security Policy

## Supported versions

OfferZone is currently in active pre-1.0 development. Security fixes are applied
to the latest code on the `main` branch.

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability.

Use GitHub's private vulnerability reporting feature:

1. Open the repository's **Security** tab.
2. Select **Advisories** and then **Report a vulnerability**.
3. Include the affected area, reproduction steps, impact, and any suggested fix.

If private vulnerability reporting is not yet enabled, contact the maintainer
through the GitHub profile at <https://github.com/sukrawebwizard-ux> without
posting exploit details publicly.

You should receive an acknowledgement within seven days. Resolution timelines
depend on severity and complexity. Please allow time for a fix before public
disclosure.

## Scope

Reports are especially useful when they concern:

- authentication or authorization bypasses;
- Supabase Row Level Security policy failures;
- privilege escalation between customer, shop-owner, and admin roles;
- exposed secrets or service-role credentials;
- injection, cross-site scripting, or unsafe redirects;
- unauthorized access to private profile, claim, report, or reward data.

Do not test against infrastructure or accounts you do not own. Avoid privacy
violations, service disruption, spam, and destructive testing.

