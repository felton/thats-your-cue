import { mdxComponents } from "~/components/docs/mdx-components";
import Content from "~/content/backstage.mdx";
import { docMeta } from "~/content/nav";

import type { Route } from "./+types/backstage";

export function meta(_args: Route.MetaArgs) {
  return docMeta("backstage");
}

export default function Backstage() {
  return <Content components={mdxComponents} />;
}
