import { api, requireUser } from "@workspace/api";
import { LogOut } from "lucide-react";
import { useNavigate } from "react-router";

import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { site } from "~/lib/site";
import type { Route } from "./+types/home";

// A page that needs a login. Copy this pattern for new pages.
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  return { user: await requireUser(request) };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const navigate = useNavigate();

  async function logout() {
    await api.POST("/api/auth/logout");
    navigate("/login");
  }

  return (
    <main className="flex min-h-svh items-center justify-center px-4">
      <title>{site.name}</title>
      <Card className="w-full max-w-xs">
        <CardHeader>
          <CardTitle>
            <h1>{site.name}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            Logged in as <strong>{loaderData.user.username}</strong>.
          </p>
        </CardContent>
        <CardFooter className="justify-between">
          <Button variant="outline" onClick={logout}>
            <LogOut data-icon="inline-start" /> Log out
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
