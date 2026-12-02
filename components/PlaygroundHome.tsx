"use client";
import Link from "next/link";
import { WorkspaceGuide } from "./WorkspaceGuide";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, Gauge, Search, ShieldCheck, X } from "lucide-react";
import { playgroundGroups } from "../lib/playground";
import { WorkspaceCardGrid } from "./WorkspaceCardGrid";

export function PlaygroundHome() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const total = playgroundGroups.reduce(
    (sum, group) => sum + group.examples.length,
    0,
  );
  const groups = playgroundGroups
    .filter((group) => category === "all" || category === group.id)
    .map((group) => ({
      ...group,
      examples: group.examples.filter((example) =>
        `${example.label} ${example.detail} ${group.label}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((group) => group.examples.length);
  const count = groups.reduce((sum, group) => sum + group.examples.length, 0);
  return (
    <div
      className={`workspace playground-home${category === "all" && !query.trim() ? " home-overview" : ""}`}
    >
      <header className="home-intro">
        <div className="home-hero-top">
          <div>
            <p className="home-eyebrow">HERB / DECISION PLAYGROUND</p>
            <h1>
              Small model. <span>Many possibilities.</span>
            </h1>
            <p className="home-description">
              Explore Herb through {total} hands-on examples. Give it context,
              define the choices, and watch a decision take shape.
            </p>
          </div>
          <div
            className="home-signal"
            aria-label="How Herb works: context, fixed choices, decision"
          >
            <span>Context</span>
            <ArrowRight size={15} aria-hidden="true" />
            <span className="home-signal-core">Fixed choices</span>
            <ArrowRight size={15} aria-hidden="true" />
            <span>Decision</span>
            <p>
              A classifier at the center.
              <br />
              You control what happens next.
            </p>
          </div>
        </div>
        <div className="home-guide">
          <WorkspaceGuide />
          <Link
            href="/language/omni-studio?tab=race"
            prefetch={false}
            className="button workspace-guide-trigger"
          >
            <Gauge size={15} aria-hidden="true" /> Speed Race
          </Link>
          <Link
            href="/reliability"
            prefetch={false}
            className="button workspace-guide-trigger"
          >
            <ShieldCheck size={15} aria-hidden="true" /> Decision Reliability
          </Link>
          <div className="home-drive-links">
            <Link
              href="/language/omni-studio"
              prefetch={false}
              className="home-drive-link is-featured"
            >
              <span className="home-drive-dot" aria-hidden="true" />
              <span>
                <strong>Herb Omni Studio</strong>
                <small>Vision, audio &amp; box localization</small>
              </span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <Link
              href="/reliability"
              prefetch={false}
              className="home-drive-link"
            >
              <span className="home-drive-dot is-lime" aria-hidden="true" />
              <span>
                <strong>Risk-Coverage &amp; Determinism</strong>
                <small>0/1,500 repeatability &amp; live probe</small>
              </span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <Link
              href="/docs"
              prefetch={false}
              className="home-drive-link"
            >
              <span className="home-drive-dot" aria-hidden="true" />
              <span>
                <strong>Interactive API Docs</strong>
                <small>OpenAPI 3.1 &amp; live explorer</small>
              </span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <a
              href="https://drive.ericlewis.ai/"
              target="_blank"
              rel="noopener noreferrer"
              className="home-drive-link"
            >
              <span className="home-drive-dot is-terracotta" aria-hidden="true" />
              <span>
                <strong>Herb Drives 3D</strong>
                <small>Live self-driving simulator</small>
              </span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
            <a
              href="https://drive.ericlewis.ai/decision-lab/"
              target="_blank"
              rel="noopener noreferrer"
              className="home-drive-link"
            >
              <span className="home-drive-dot is-lime" aria-hidden="true" />
              <span>
                <strong>Decision Lab</strong>
                <small>Interactive ticket routing</small>
              </span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>
      <div className="home-discovery">
        <div className="home-search">
          <Search size={17} aria-hidden="true" />
          <input
            aria-label="Search examples"
            type="search"
            placeholder="Find an example…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button aria-label="Clear search" onClick={() => setQuery("")}>
              <X size={15} />
            </button>
          )}
        </div>
        <div
          className="home-filters"
          role="group"
          aria-label="Filter examples by type"
        >
          {[{ id: "all", label: "All examples" }, ...playgroundGroups].map(
            (group) => (
              <button
                key={group.id}
                aria-pressed={category === group.id}
                onClick={() => setCategory(group.id)}
              >
                {group.label}
              </button>
            ),
          )}
        </div>
      </div>
      <p className="home-count" role="status">
        {count} of {total} examples
      </p>
      <div className="home-sections">
        {groups.map((group) => {
          return (
            <section
              key={group.id}
              aria-labelledby={`home-${group.id}`}
              className="home-section"
            >
              <div className="home-section-heading">
                <h2 id={`home-${group.id}`}>
                  {group.label}
                  <span>{group.examples.length}</span>
                </h2>
                <p>{group.description}</p>
                <Link
                  href={group.href}
                  prefetch={false}
                  className="home-section-link"
                  aria-label={`Open the ${group.label} section`}
                >
                  View section <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              <WorkspaceCardGrid examples={group.examples} />
            </section>
          );
        })}
        {!count && (
          <div className="home-no-results">
            <h2>No matching examples</h2>
            <p>Try a different term, or browse the full playground.</p>
            <button
              onClick={() => {
                setQuery("");
                setCategory("all");
              }}
            >
              Show all examples
            </button>
          </div>
        )}
      </div>
      <footer className="home-note">
        <span>Built around choices, not generated answers.</span>
        <Link href="/language/examples" prefetch={false}>
          Build your own experiment <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </footer>
    </div>
  );
}
