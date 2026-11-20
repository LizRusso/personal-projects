# ReMise

ReMise is a mobile-friendly employee scheduling app for small businesses such as restaurants, bars, cafes, salons, and clinics. Managers build and publish weekly schedules, coordinate coverage, and see labor estimates; employees can check upcoming shifts, manage availability, request time off, and arrange shift coverage.

## Scheduling pain points ReMise solves

| Scheduling pain point | ReMise feature |
| --- | --- |
| Last-minute call-outs and no-shows | Managers can post urgent open shifts or turn an assigned shift into an open one. Team members can claim an opening. |
| Scheduling someone on a day they said they cannot work | Per-day availability is shown to managers. Scheduling an unavailable employee requires a clear warning and manager override. |
| Accidentally assigning overlapping shifts | The server rejects overlapping shifts for the same employee; back-to-back shifts are allowed. |
| Shift swaps and coverage requests lost in text messages | Employees can request swaps, handoffs, and open pickup. The manager reviews and approves or denies employee-initiated requests. |
| Time-off requests getting lost | Employees submit date-range requests with a reason, and managers review them on the Requests page. |
| Surprise overtime and labor costs | Managers can set hourly rates and see weekly hours, overtime warnings, and estimated labor cost. Overtime is estimated at 1.5× the rate; the dashboard identifies employees without a rate. |
| Retyping scheduled hours into payroll | Managers can download a weekly CSV timesheet with shift lines, employee subtotals, and a grand total. The export format is structured to allow future Toast, Gusto, and other payroll formats; those integrations are not implemented yet. |

## How it's built

The app uses a pnpm workspace with a React + Vite frontend, an Express 5 API, and PostgreSQL managed through Drizzle ORM. Clerk handles authentication. The API contract lives in OpenAPI, with Orval generating the typed React client and Zod schemas. Payroll export formatting is separated into its own server module so additional formats can be added without changing schedule routes.

## Running locally

Use Node.js 24 and pnpm. Install dependencies, provide a PostgreSQL database and development Clerk configuration, then apply the schema:

```sh
pnpm install
pnpm --filter @workspace/db run push
```

Provide these values through your local environment or a secret manager; do not commit credentials:

- API: `DATABASE_URL`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
- Frontend: `VITE_CLERK_PUBLISHABLE_KEY`; `VITE_CLERK_PROXY_URL` is optional for setups that use a Clerk proxy URL

Start the API and web app in separate terminals:

```sh
PORT=8080 pnpm --filter @workspace/api-server run dev
PORT=24565 BASE_PATH=/ pnpm --filter @workspace/slotted run dev
```

The frontend requests the API under `/api`. Replit's configured `artifacts/slotted: web` and `artifacts/api-server: API Server` workflows provide the required routing and service configuration. A standalone local setup needs an equivalent reverse proxy from `/api` to the API server.

The API development command seeds **The Back Bar** when the database does not already contain a demo business. After signing in, select **Use sample workspace** to connect the current Clerk account as the demo manager. The shared demo manager can be connected to one account at a time. The seeded workspace includes five employees, a published sample week with late-night shifts, and pending requests; it is not reset on each server restart.

## Roadmap

- Notifications for urgent open shifts and request approvals
- Toast and other payroll integrations using the export-format interface
- Further mobile layout and interaction polish
