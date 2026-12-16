# What this is, architecture, scripts, file layout

> Moved verbatim out of `CLAUDE.md` on 2026-12-16 to save tokens (CLAUDE.md loads into every chat; this file loads only when read). Still the source of truth for its topic.

## What this is

The Orcanos platform control plane, on Vercel. It manages tenant **accounts** —
databases, credentials, status, spend — plus the shared security audit trail.

It was extracted from the Accounts panel inside **Orcanos QMS AI**
(`c:\AI Projects\Orcanos QMS`, repo `zoharp/orcanos_qms_AI`), where it lived as
a modal in the chat sidebar gated to `@orcanos.com` admins. That panel is still
running. This app was built alongside it, not in place of it, so both can be
compared against the same production data before the old one is retired.

**The plan is that this app absorbs the rest of the platform's management
surface** — cost, users, AI setup — from QMS over time. Structure new work with
that in mind: a new area is a nav item in `AppShell` and a folder under
`src/app/`, not another modal bolted onto Accounts.

---

## Architecture

```
Browser ──▶ Next.js route handlers (Vercel, Node runtime)
                     │
                     ├──▶ master Supabase (PostgREST)   accounts, users, audit…
                     ├──▶ Supabase Management API        provisioning
                     ├──▶ Supabase Management API        bootstrap DDL (database/query)
                     ├──▶ customer SQL Server            connection test (mssql)
                     └──▶ customer Orcanos REST          QW_Login test
```

No backend of our own beyond the route handlers; no Cloud Run. Every privileged
credential is server-side only — **nothing is `NEXT_PUBLIC_`**, and no file under
`src/lib/` that touches `node:crypto` or a service key may be imported by a
client component.

That last rule already bit once: `normalizeOrcanosUrl` lives in its own
dependency-free `src/lib/orcanos-url.ts` precisely because both the forms and
the server need it, while `src/lib/orcanos.ts` reaches `decryptSecret`.

### Scripts

| File | What it does |
|---|---|
| `run_dev.bat` | Frees port 3100, creates + opens `.env.local` if absent (and stops — the app cannot start without it), installs deps on first run, `npm run dev` in the foreground so Ctrl+C works |
| `deploy.bat` | typecheck → `next build` → commit → fetch → push. **It asks nothing at all** — running the script is the approval, and the typecheck/build gates are what protect production. The commit message comes from the command line (`deploy.bat "Fix audit filter"`) or defaults to `Deploy <date> <time>`. Only a *failure* stops and waits; success ends on a 20-second `timeout` so a double-clicked window stays readable without blocking. If the remote is ahead it rebases first and then **re-runs typecheck and build**, because after a rebase the thing being deployed is no longer what was built; a conflict aborts cleanly and pushes nothing. |

Same shape as the `run_dev.bat` / `deploy.bat` pair in the traceability-matrix
project. Don't add scripts for things `npm` already does — the `.bat` files
exist because the team is on Windows.

### File layout

```
src/
├── app/
│   ├── page.tsx                     ◀── redirect by session
│   ├── login/, auth/callback/       ◀── sign-in + OAuth landing
│   ├── accounts/, audit/            ◀── the two sections (+ usage/, security/ … admin pages)
│   └── api/
│       ├── auth/…                   ◀── config, google, office365, local/login, me, logout
│       ├── accounts/…               ◀── list, create, [id], usage-logs, test-connection(s)
│       ├── accounts/provision/[jobId]  ◀── drives a provisioning job
│       ├── audit-log/
│       └── orcanos/test-login/
├── components/                      ◀── all 'use client'
└── lib/
    ├── env.ts          ◀── every env read, with a message naming the variable
    ├── crypto.ts       ◀── AES-256-GCM, wire-compatible with the Python
    ├── session.ts      ◀── JWT + cookie + requirePlatformStaff
    ├── login.ts        ◀── the shared tail of every sign-in
    ├── supabase.ts     ◀── master-DB PostgREST helpers
    ├── users.ts        ◀── users / auth_methods lookups
    ├── connections.ts  ◀── SQL Server + vector DB tests
    ├── orcanos.ts      ◀── QW_Login test + SSRF guard  (server only)
    ├── orcanos-url.ts  ◀── URL normalisation           (client-safe)
    ├── provisioning.ts ◀── the resumable job state machine
    └── audit.ts        ◀── security_audit_log writes
```

---

