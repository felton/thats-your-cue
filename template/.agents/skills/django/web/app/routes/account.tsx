import { LogOut } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { Button } from "~/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "~/components/ui/card";
import { api } from "~/lib/api/client";
import { requireUser } from "~/lib/auth";
import type { Route } from "./+types/account";

// An example of a page that needs a login and shows data from the API. Copy this pattern for
// new pages.
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  return { user: await requireUser(request) };
}

export default function Account({ loaderData }: Route.ComponentProps) {
  const navigate = useNavigate();

  async function logout() {
    await api.POST("/api/auth/logout");
    navigate("/login");
  }

  return (
    <main className="flex min-h-svh items-center justify-center px-4">
      <title>Account</title>
      <Card className="w-full max-w-xs">
        <CardHeader>
          <CardTitle>
            <h1>Account</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            Logged in as <strong>{loaderData.user.username}</strong>.
          </p>
        </CardContent>
        <CardFooter className="justify-between">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            Home
          </Link>
          <Button variant="outline" onClick={logout}>
            <LogOut data-icon="inline-start" /> Log out
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
