/**
 * What a staff route's clientLoader throws when an API call fails. Django answers 401 when the
 * login isn't staff, and 403 when it lacks the permission. This page only explains that: the
 * checks in Django are the protection.
 */
export function apiError(response: Response) {
  const statusText =
    response.status === 401
      ? "This account isn't staff."
      : response.status === 403
        ? "This account doesn't have permission to see this."
        : "The API call failed.";
  return new Response(null, {
    status: response.status === 401 ? 403 : response.status,
    statusText,
  });
}

/** The message for a failed write, such as a PATCH from a clientAction. */
export function writeError(response: Response) {
  if (response.status === 403) return "This account doesn't have permission to change this.";
  if (response.status === 400) return "That change isn't allowed.";
  return "Couldn't save.";
}
