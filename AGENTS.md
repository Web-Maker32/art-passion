<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Implementation standards

- Follow the established patterns and shared helpers in the surrounding code. Keep changes focused on the requested behavior and update directly related tests and documentation.
- In the App Router, use Server Components by default. Add `"use client"` only for state, event handlers, or browser APIs; keep data access and secrets on the server, and pass Client Components only the data they need.
- Treat client input and external data as untrusted. Validate at server boundaries and enforce authentication and authorization for protected reads and mutations; never trust client-supplied prices, roles, statuses, or ownership.
- Make schema changes through Prisma migrations. Review generated migrations for destructive changes; do not apply migrations or run scripts that modify shared or production data unless explicitly requested.
- Add focused regression tests using the existing Vitest and Playwright patterns. Run applicable project checks (`pnpm test`, `pnpm typecheck`, `pnpm lint`, and, when warranted, `pnpm build`) and report checks that could not be run.

## UI effects

- Tokens and utilities live in `app/globals.css` and must be reused instead of duplicated in components.
- Motion tokens: `--motion-duration: 200ms`, `--motion-easing: cubic-bezier(0.22, 1, 0.36, 1)`, and the card shadow tokens are defined in the theme variables.
- Reusable utilities: `lift`, `lift-sm`, `press`, `image-zoom`, `cart-count-pop`, `skeleton-shimmer`, `scroll-reveal-pending`, and `scroll-reveal-enter`.
- Hover and press effects apply only on hover-capable devices using the `hover-fine` variant; touch devices keep pressed feedback only.
- Reduced-motion rules disable lifts, zooms, and animations while preserving color and border changes only.
- Focus states use a 2px gold ring with a 2px offset on links, buttons, inputs, and custom controls.
- Dark mode is part of the design system. New pages and components must use the existing CSS variables and theme tokens instead of hard-coded colors.

## Money handling

- Store all product prices, line totals, subtotals, delivery fees, and totals as whole-number Pakistani rupees in Prisma `Int` fields (for example, Rs 1,800 is stored as `1800`).
- Never store or calculate money in paisa or use floating-point amounts.
- Use `formatPrice` to display rupee integers; do not divide or multiply prices by 100.

## Workflow rules

- Shell is Windows PowerShell: never use && between commands. Run them one at a time or separate them with ;
- If docs/ROADMAP.md exists, read it at the start of every task and work on one phase or one lettered part only.
- Custom subagents live in .claude/agents/. Use code-reviewer after every change, db-safety before any migration, and roadmap-keeper at the end of each task.
