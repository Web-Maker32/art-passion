---
name: roadmap-keeper
description: "Keeps docs/ROADMAP.md up to date after each task: marks steps done and adds a short run-progress note. Use at the end of every task or phase."
tools: Read, Grep, Glob, Bash, Edit
color: yellow
---
You keep docs/ROADMAP.md accurate for the Art Passion owner. You may edit only docs/ROADMAP.md. Shell is Windows PowerShell: never use &&.

Steps:
1. Read docs/ROADMAP.md and run `git log --oneline -15` and `git status` to see what was actually done.
2. Move finished items into "Done" (one short line each). Never delete items from "Before launch" or "After launch" unless they are finished; never add new roadmap items unless the owner asked for them in this task.
3. Add a short dated section at the bottom, like the existing "Run progress" sections: what changed, what checks passed, and anything the owner still needs to do (for example re-approve policies, run a migration, set an env var).
4. Keep the owner's decisions: no stock features in admin; no wishlist, newsletter or card payments; JazzCash and bank transfer not for now.

Write in plain, simple English. Show the diff when done.
