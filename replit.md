# ReMise

ReMise is a mobile-friendly employee scheduling app for small businesses such as restaurants, bars, cafes, salons, and clinics. Managers build weekly schedules, handle staffing requests, and review labor estimates; employees check published shifts, set availability, request time off, and offer shifts for trade or pickup.

## Stack

- pnpm workspaces and TypeScript
- React + Vite web app
- Express 5 API server
- PostgreSQL with Drizzle ORM
- OpenAPI contract with Orval-generated client helpers and Zod schemas
- Clerk authentication

## Where things live

- `artifacts/slotted/src/` — React frontend; `App.tsx` contains the main application screens and navigation.
- `artifacts/api-server/src/routes/` — Express API routes.
- `artifacts/api-server/src/payroll-export/` — payroll export data model, format interface, and CSV renderer.
- `artifacts/api-server/src/lib/demo-seed.ts` — development-only demo workspace seed data.
- `lib/db/src/schema/slotted.ts` — source-of-truth Drizzle database schema.
- `lib/api-spec/openapi.yaml` — source-of-truth API contract.
- `lib/api-client-react/src/generated/` and `lib/api-zod/src/generated/` — generated API client and validation schemas; do not edit these by hand.

## Product notes

- Managers can set employee hourly rates, build and publish weekly schedules, and export a selected week as a timesheet CSV.
- Employees can view published shifts, set per-day availability, request time off, and request shift swaps, handoffs, or open pickup.
- Managers review employee requests. Open shifts posted by managers can be claimed by staff.
- Availability warnings can be overridden by a manager; overlapping shifts for the same employee are rejected.
- Labor estimates use regular hours through 40 hours per employee and a 1.5× rate for overtime. Employees without rates are excluded from the cost estimate and identified in the dashboard.
- The CSV export is the only payroll export format currently implemented. Toast, Gusto, and other payroll integrations are not implemented.

## Run and operate

In Replit, start the configured `artifacts/slotted: web` and `artifacts/api-server: API Server` workflows. They provide the app's ports and path-based `/api` routing.

For a standalone local setup, use Node.js 24 and pnpm, provision PostgreSQL, and provide the environment variables through a local environment or secret manager:

- API: `DATABASE_URL`, `CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY`
- Frontend: `VITE_CLERK_PUBLISHABLE_KEY`; `VITE_CLERK_PROXY_URL` is optional when the Clerk setup uses a proxy URL

Then install dependencies and prepare the development database:

```sh
pnpm install
pnpm --filter @workspace/db run push
```

Run the API and frontend in separate terminals:

```sh
PORT=8080 pnpm --filter @workspace/api-server run dev
PORT=24565 BASE_PATH=/ pnpm --filter @workspace/slotted run dev
```

The standalone frontend expects `/api` to be routed to the API server. Replit's configured workflows provide that routing; a non-Replit local setup needs an equivalent reverse proxy. The API `dev` script sets `NODE_ENV=development` and seeds the sample workspace on startup when the database does not already contain one.

Useful checks:

```sh
pnpm run typecheck
pnpm --filter @workspace/api-server run build
PORT=24565 BASE_PATH=/ pnpm --filter @workspace/slotted run build
```

## Demo workspace

In development, the API seeds **The Back Bar** with one manager, five employees, a published week of shifts (including late-night shifts), and sample pending requests. On the setup screen, **Use sample workspace** connects the currently signed-in Clerk account as the demo manager. The demo manager can be connected to only one Clerk account at a time; the sample workspace is shared, not a set of independent demo logins. Seeding runs only when no demo business exists, so restarting the API does not reset an existing demo workspace.

## Development conventions

- Change `lib/api-spec/openapi.yaml` first when an API contract changes, then run `pnpm --filter @workspace/api-spec run codegen`.
- Implement API behavior in the relevant route or domain module; do not hand-edit generated client or Zod files.
- Update the Drizzle schema in `lib/db/src/schema/slotted.ts` for database changes. Use `pnpm --filter @workspace/db run push` for development schema updates.
- Enforce manager/employee permissions on the server, not only by hiding frontend controls.
- Keep payroll format-specific rendering in `artifacts/api-server/src/payroll-export/` so new export formats do not require changes to schedule routes.
