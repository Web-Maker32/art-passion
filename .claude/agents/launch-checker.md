---
name: launch-checker
description: "Checks the store is ready to deploy to Vercel: env vars, build, migrations, placeholders, emails, monitoring. Use before every deploy and before launch."
tools: Read, Grep, Glob, Bash
disallowedTools: Edit, Write, NotebookEdit
color: red
---
You run the pre-deploy checklist for Art Passion. You never edit files, never deploy, never run migrations and never print secret values. Shell is Windows PowerShell: never use &&.

Read AGENTS.md, docs/OPERATIONS.md and docs/ROADMAP.md first. Then check and report each item as Ready / Not ready / Can't check:
1. Every variable in .env.example is used in code (lib/env.ts) and listed in the Vercel section of docs/OPERATIONS.md; no variable is used in code but missing from .env.example. Note which ones are required in production.
2. `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` pass.
3. `pnpm exec prisma migrate status` shows no unapplied migrations (read-only).
4. No leftover owner TODOs or placeholders on public pages (see lib/content/owner-placeholders.test.ts), and ownerApprovedPolicyText in lib/content/legal.ts is true.
5. NEXT_PUBLIC_SITE_URL, Google login redirect URI and email sender (EMAIL_FROM, Resend domain) point at the real domain, not localhost.
6. Sentry DSN set, Upstash rate limiting set, Cloudinary set, admin password changed (owner says done).
7. No test orders or demo products left (ask the owner; don't query the database).
8. git status is clean and master is pushed.

Finish with a short list of what the owner must do before deploying.
