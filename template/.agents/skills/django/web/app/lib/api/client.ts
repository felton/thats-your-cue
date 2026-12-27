import createClient, { type Middleware } from "openapi-fetch";

import type { components, paths } from "./schema";

// Types generated from the Django API by `pnpm api:types`. Don't edit schema.d.ts by hand.
export type Schemas = components["schemas"];

/** Django's CSRF token, from the cookie that GET /api/auth/me sets. */
export function csrfToken(): string | undefined {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

// Django rejects writes without the CSRF token, so add it to every non-GET request.
const csrf: Middleware = {
  onRequest({ request }) {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const token = csrfToken();
      if (token) request.headers.set("X-CSRFToken", token);
    }
    return request;
  },
};

/**
 * The typed API client. Paths, bodies and responses are checked against the backend's schema:
 * `const { data, error, response } = await api.GET("/api/auth/me")`.
 *
 * Requests go to the same origin: Django in production, and Vite's proxy in dev.
 */
export const api = createClient<paths>({
  baseUrl: typeof window === "undefined" ? "http://localhost" : window.location.origin,
});
api.use(csrf);
