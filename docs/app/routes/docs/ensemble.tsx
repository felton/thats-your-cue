import { mdxComponents } from "~/components/docs/mdx-components";
import Content from "~/content/ensemble.mdx";
import { docMeta } from "~/content/nav";

import type { Route } from "./+types/ensemble";

export function meta(_args: Route.MetaArgs) {
  return docMeta("ensemble");
}

export default function Ensemble() {
  return <Content components={mdxComponents} />;
}
