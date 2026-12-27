import { redirect } from "react-router";

import { api } from "~/lib/api/client";

/**
 * Use in a route's clientLoader to require a login. Returns the user, or redirects to /login,
 * which comes back to this page afterwards.
 *
 *   export async function clientLoader({ request }: Route.ClientLoaderArgs) {
 *     const user = await requireUser(request);
 *     ...
 *   }
 */
export async function requireUser(request: Request) {
  const { data } = await api.GET("/api/auth/me");
  if (!data?.user) {
    const url = new URL(request.url);
    throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  return data.user;
}
