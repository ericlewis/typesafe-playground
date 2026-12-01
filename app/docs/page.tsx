import type { Metadata } from "next";
import { DocsShell } from "../../components/docs/DocsShell";
import "./docs.css";

export const metadata: Metadata = {
  title: "Herb Docs · System One API & Interactive Explorer",
  description:
    "Interactive documentation, OpenAPI 3.1 reference, and live System One explorer for Herb (choice, noul, score, box, span).",
};

export default function DocsPage() {
  return <DocsShell />;
}
