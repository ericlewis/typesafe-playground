"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export type CodeSnippetTab = {
  id: string;
  label: string;
  code: string;
};

export function CodeBlock({
  tabs,
  code,
  label,
}: {
  tabs?: CodeSnippetTab[];
  code?: string;
  label?: string;
}) {
  const [activeId, setActiveId] = useState(tabs?.[0]?.id ?? "default");
  const [copied, setCopied] = useState(false);

  const activeCode = tabs
    ? (tabs.find((t) => t.id === activeId)?.code ?? tabs[0]?.code ?? "")
    : (code ?? "");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="docs-codeblock docs-code-wrap">
      <div className="docs-codeblock-head">
        {tabs && tabs.length > 0 ? (
          <div className="docs-codeblock-tabs" role="tablist" aria-label="Code language">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeId === tab.id}
                className={`docs-codeblock-tab${activeId === tab.id ? " is-active" : ""}`}
                onClick={() => setActiveId(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="docs-codeblock-label">{label ?? "JSON"}</span>
        )}
        <button
          type="button"
          className="docs-copy-btn"
          onClick={handleCopy}
          aria-label="Copy code snippet"
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="docs-code-pre">
        <code>{activeCode}</code>
      </pre>
    </div>
  );
}
