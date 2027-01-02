import { api, requireUser } from "@workspace/api";
import { Form, Link, useNavigation } from "react-router";

import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { apiError, writeError } from "~/lib/staff";
import type { Route } from "./+types/user";

export async function clientLoader({ request, params }: Route.ClientLoaderArgs) {
  await requireUser(request);
  const { data, response } = await api.GET("/api/staff/users/{user_id}", {
    params: { path: { user_id: Number(params.id) } },
  });
  if (!data) throw apiError(response);
  return { user: data };
}

// A write: the api client sends the CSRF token, and Django checks it.
export async function clientAction({ request, params }: Route.ClientActionArgs) {
  const form = await request.formData();
  const { error, response } = await api.PATCH("/api/staff/users/{user_id}", {
    params: { path: { user_id: Number(params.id) } },
    body: { is_active: form.get("is_active") === "true" },
  });
  return { error: error ? writeError(response) : null };
}

export default function User({ loaderData, actionData }: Route.ComponentProps) {
  const { user } = loaderData;
  const busy = useNavigation().state !== "idle";
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <title>{user.username}</title>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>{user.username}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p>{user.is_active ? "Active" : "Inactive"}</p>
          {actionData?.error && <p className="text-destructive">{actionData.error}</p>}
        </CardContent>
        <CardFooter className="justify-between">
          <Link to="/users" className="underline">
            All users
          </Link>
          <Form method="post">
            <input type="hidden" name="is_active" value={String(!user.is_active)} />
            <Button type="submit" disabled={busy}>
              {user.is_active ? "Deactivate" : "Activate"}
            </Button>
          </Form>
        </CardFooter>
      </Card>
    </main>
  );
}
