import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SOCIAL_PAGES, type SocialPage } from "./social";
const mark =
  "data:image/jpeg;base64," +
  readFileSync(join(process.cwd(), "public/brand/mark.jpg")).toString("base64");
const headingFont = readFileSync(
  join(process.cwd(), "public/brand/heading.ttf"),
);
const bodyFont = readFileSync(join(process.cwd(), "public/brand/body.ttf"));
export function socialImage(key: SocialPage) {
  const p = SOCIAL_PAGES[key];
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: "linear-gradient(135deg, #f5f4ee 0%, #eef2ea 58%, #e4efe8 100%)",
        color: "#1f2d27",
        fontFamily: "BrandSans",
        padding: "40px 48px",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "#fcfbf7",
            border: "1px solid #1f2d27",
            borderRadius: 12,
            padding: "8px 16px 8px 8px",
            boxShadow: "4px 4px 0 #1a5c48",
          }}
        >
          <img
            src={mark}
            width={44}
            height={44}
            alt=""
            style={{ borderRadius: 8 }}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: -1 }}>
              Herb
            </div>
            <div style={{ fontSize: 10, letterSpacing: 2, color: "#5e6d64" }}>
              DECISION PLAYGROUND
            </div>
          </div>
        </div>
        <div
          style={{
            fontSize: 13,
            letterSpacing: 1,
            background: "#1a5c48",
            color: "#fcfbf7",
            borderRadius: 8,
            padding: "9px 14px",
          }}
        >
          {p.category}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 40,
          position: "relative",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", width: 635 }}>
          <div
            style={{
              display: "flex",
              fontSize: 12,
              letterSpacing: 2,
              color: "#1a5c48",
              marginBottom: 18,
            }}
          >
            SYSTEM ONE · INTELLIGENCE BEYOND CHAT
          </div>
          <div
            style={{
              fontSize: key === "ast-governance" ? 68 : 78,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: -4,
            }}
          >
            {p.title}
          </div>
          <div
            style={{
              fontSize: 25,
              color: "#4d5e55",
              lineHeight: 1.35,
              marginTop: 20,
              maxWidth: 610,
            }}
          >
            {p.description}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 375,
            border: "2px solid #1f2d27",
            borderRadius: 12,
            overflow: "hidden",
            background: "#fcfbf7",
            boxShadow: "6px 6px 0 #1a5c48",
          }}
        >
          <div
            style={{
              display: "flex",
              background: "#1f2d27",
              color: "#fcfbf7",
              fontSize: 13,
              padding: "9px 14px",
            }}
          >
            Herb / decision workspace
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: 22,
              gap: 21,
            }}
          >
            {p.steps.map((step, i) => (
              <div
                key={step}
                style={{ display: "flex", gap: 12, alignItems: "center" }}
              >
                <div
                  style={{
                    display: "flex",
                    width: 27,
                    height: 27,
                    background: "#e5f1ec",
                    color: "#1a5c48",
                    border: "1px solid #1a5c48",
                    borderRadius: 6,
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  {i + 1}
                </div>
                <div style={{ fontSize: 18, width: 275 }}>{step}</div>
              </div>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              background: "#cbeb86",
              color: "#1f2d27",
              borderTop: "1px solid #1f2d27",
              padding: "15px 14px",
              fontSize: 16,
              fontWeight: 700,
              justifyContent: "center",
            }}
          >
            {p.result}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          borderTop: "1px solid #c8cfc0",
          paddingTop: 17,
          justifyContent: "space-between",
          fontSize: 13,
          color: "#4d5e55",
          position: "relative",
        }}
      >
        <div>Small model. Clear choices.</div>
        <div>
          {p.path === "/" ? "herb.ericlewis.ai" : p.path}
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [
        {
          name: "BrandSans",
          data: new Uint8Array(bodyFont).buffer,
          weight: 400,
          style: "normal",
        },
        {
          name: "BrandSans",
          data: new Uint8Array(headingFont).buffer,
          weight: 700,
          style: "normal",
        },
      ],
    },
  );
}
