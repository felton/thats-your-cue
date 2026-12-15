import { Mic } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "~/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "~/components/ui/navigation-menu";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Separator } from "~/components/ui/separator";
import { Textarea } from "~/components/ui/textarea";
import { toast, Toaster } from "~/components/ui/toast";

const takes = { "1": "Take 1", "2": "Take 2", "3": "Take 3" };

/**
 * One demo per component the template ships, keyed by file name in
 * app/components/ui. The Props page fails its test if a shipped component has no entry.
 */
export const demos: Record<string, () => ReactNode> = {
  button: () => (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button>Action</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Cut</Button>
      <Button variant="link">Link</Button>
      <Button size="icon" aria-label="Record">
        <Mic />
      </Button>
    </div>
  ),
  card: () => (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Scene 4</CardTitle>
        <CardDescription>Interior, diner, night. Three takes so far.</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm">
            Open
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>Take 2 is circled. The boom dipped into frame on take 3.</CardContent>
      <CardFooter>
        <Button size="sm">Roll again</Button>
      </CardFooter>
    </Card>
  ),
  dialog: () => (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>Wrap the day</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Wrap for today?</DialogTitle>
          <DialogDescription>
            Everyone gets released. Tomorrow's call time stays 7 AM.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Keep rolling</DialogClose>
          <DialogClose render={<Button />}>That's a wrap</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
  "dropdown-menu": () => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>Scene 4</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Takes</DropdownMenuLabel>
          <DropdownMenuItem>Mark as print</DropdownMenuItem>
          <DropdownMenuItem>Add a note</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive">Discard take</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
  input: () => <Input className="max-w-sm" placeholder="Scene number" aria-label="Scene number" />,
  label: () => (
    <div className="flex w-full max-w-sm flex-col gap-2">
      <Label htmlFor="demo-notes">Script notes</Label>
      <Textarea id="demo-notes" placeholder="Labels name the field they sit next to." />
    </div>
  ),
  "navigation-menu": () => (
    <NavigationMenu>
      <NavigationMenuList>
        <NavigationMenuItem>
          <NavigationMenuTrigger>Departments</NavigationMenuTrigger>
          <NavigationMenuContent>
            <ul className="grid w-56 gap-1 p-2">
              {["Camera", "Sound", "Lighting"].map((d) => (
                <li key={d}>
                  <NavigationMenuLink href="#props">{d}</NavigationMenuLink>
                </li>
              ))}
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  ),
  select: () => (
    <Select items={takes} defaultValue="2">
      <SelectTrigger className="w-40" aria-label="Take">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {Object.entries(takes).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
  separator: () => (
    <div className="flex h-5 items-center gap-4 text-sm">
      <span>Camera</span>
      <Separator orientation="vertical" />
      <span>Sound</span>
      <Separator orientation="vertical" />
      <span>Lighting</span>
    </div>
  ),
  // The Toaster is mounted here for the demo. In an app it goes in app/root.tsx, once.
  toast: () => (
    <Toaster>
      <Button
        variant="outline"
        onClick={() => toast.add({ title: "Take saved", description: "Scene 4, take 3." })}
      >
        Save the take
      </Button>
    </Toaster>
  ),
  textarea: () => <Textarea className="max-w-sm" placeholder="Continuity notes for scene 4…" />,
};
