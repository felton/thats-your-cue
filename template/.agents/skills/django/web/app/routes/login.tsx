import { api } from "@workspace/api";
import { Form, redirect, useNavigation } from "react-router";

import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import type { Route } from "./+types/login";

function nextPath(url: string) {
  const next = new URL(url).searchParams.get("next");
  // Only follow paths on this site.
  return next?.startsWith("/") && !next.startsWith("//") ? next : "/account";
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // Also sets the CSRF cookie the login POST needs.
  const { data } = await api.GET("/api/auth/me");
  if (data?.user) throw redirect(nextPath(request.url));
  return null;
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const { error, response } = await api.POST("/api/auth/login", {
    body: { username: String(form.get("username")), password: String(form.get("password")) },
  });
  if (error) {
    return { error: response.status === 401 ? "Wrong username or password." : "Couldn't log in." };
  }
  return redirect(nextPath(request.url));
}

export default function Login({ actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <main className="flex min-h-svh items-center justify-center px-4">
      <title>Log in</title>
      <Card className="w-full max-w-xs">
        <CardHeader>
          <CardTitle>
            <h1>Log in</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Form method="post" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="username">Username</Label>
              <Input id="username" name="username" autoComplete="username" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>
            {actionData?.error && (
              <p role="alert" className="text-sm text-destructive">
                {actionData.error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? "Logging in…" : "Log in"}
            </Button>
          </Form>
        </CardContent>
      </Card>
    </main>
  );
}
