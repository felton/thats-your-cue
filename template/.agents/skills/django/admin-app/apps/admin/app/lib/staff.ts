/**
 * What a staff route's clientLoader throws when an API call fails. Django answers 401 when the
 * login isn't staff. This page only explains that: the staff check in Django is the protection.
 */
export function apiError(response: Response) {
  return response.status === 401
    ? new Response(null, { status: 403, statusText: "This account isn't staff." })
    : new Response(null, { status: response.status, statusText: "The API call failed." });
}
