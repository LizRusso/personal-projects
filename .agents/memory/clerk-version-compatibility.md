---
name: Clerk version compatibility
description: Runtime compatibility lesson for the Clerk React and Shared packages.
---

**Rule:** Keep `@clerk/react` and `@clerk/shared` on a compatible release pair, and match the app's auth UI components to the installed major version.

**Why:** The 5.54.0/3.48.1 pair typechecked but Vite failed at runtime because `loadClerkUiScript` was missing. A compatible 6.19.1/4.48.0 pair started cleanly.

**How to apply:** Check the actual installed package exports and verify the Vite page loads after changing Clerk versions; TypeScript alone does not catch this class of mismatch.
