import { api } from "./client";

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
    const next = encodeURIComponent(url.pathname + url.search);
    // A thrown redirect, as react-router's redirect() makes, without depending on react-router.
    throw new Response(null, { status: 302, headers: { Location: `/login?next=${next}` } });
  }
  return data.user;
}
