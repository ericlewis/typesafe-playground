import Link from "next/link";
import type { CSSProperties } from "react";

const cardStyle: CSSProperties = {
  maxWidth: "720px",
  margin: "48px auto",
  padding: "36px 32px",
  borderRadius: "var(--radius, 14px)",
  background: "var(--panel)",
  border: "1px solid var(--line)",
  boxShadow: "var(--shadow)",
  color: "var(--ink)",
};

const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "8px",
  padding: "4px 10px",
  borderRadius: "999px",
  background: "var(--accent-soft)",
  color: "var(--accent)",
  fontSize: "12px",
  fontWeight: 600,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
};

const titleStyle: CSSProperties = {
  margin: "16px 0 8px",
  fontSize: "28px",
  lineHeight: 1.2,
  fontWeight: 600,
  color: "var(--ink)",
};

const subtitleStyle: CSSProperties = {
  margin: "0 0 24px",
  fontSize: "15px",
  lineHeight: 1.6,
  color: "var(--muted)",
};

const actionsStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "10px",
};

const primaryLinkStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  padding: "10px 16px",
  borderRadius: "10px",
  background: "#1a5c48",
  color: "#fcfbf7",
  fontSize: "14px",
  fontWeight: 600,
  textDecoration: "none",
};

const secondaryLinkStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  padding: "10px 14px",
  borderRadius: "10px",
  background: "var(--soft)",
  border: "1px solid var(--line)",
  color: "var(--ink)",
  fontSize: "14px",
  fontWeight: 500,
  textDecoration: "none",
};

export default function NotFound() {
  return (
    <section style={cardStyle} aria-labelledby="not-found-title">
      <span style={badgeStyle}>404 · Route Not Found</span>
      <h1 id="not-found-title" style={titleStyle}>
        That route doesn&apos;t exist on Herb Playground.
      </h1>
      <p style={subtitleStyle}>
        Jump back into an active workspace or inspect the live System One API
        reference below.
      </p>
      <div style={actionsStyle}>
        <Link href="/docs" style={primaryLinkStyle}>
          Interactive API Docs
        </Link>
        <Link href="/language/omni-studio?tab=router" style={secondaryLinkStyle}>
          10-Signal Router (&lt;5ms)
        </Link>
        <Link href="/language/omni-studio?tab=span" style={secondaryLinkStyle}>
          Span Extraction (PII / NER)
        </Link>
        <Link href="/language/omni-studio" style={secondaryLinkStyle}>
          Omni Studio
        </Link>
        <Link href="/" style={secondaryLinkStyle}>
          Playground Home
        </Link>
      </div>
    </section>
  );
}
