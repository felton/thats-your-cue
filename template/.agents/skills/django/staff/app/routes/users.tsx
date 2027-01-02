import { api, requireUser } from "@workspace/api";
import { Link } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { apiError } from "~/lib/staff";
import type { Route } from "./+types/users";

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await requireUser(request);
  const { data, response } = await api.GET("/api/staff/users");
  if (!data) throw apiError(response);
  return { users: data };
}

export default function Users({ loaderData }: Route.ComponentProps) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <title>Users</title>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Users</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {loaderData.users.map((user) => (
              <li key={user.id} className="flex justify-between">
                <Link to={`/users/${user.id}`} className="underline">
                  {user.username}
                </Link>
                <span className="text-muted-foreground">
                  {user.is_active ? "active" : "inactive"}
                  {user.is_staff && ", staff"}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </main>
  );
}
