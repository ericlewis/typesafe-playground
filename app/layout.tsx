import type { Metadata } from "next";
import { Shell } from "../components/shell";
import "./globals.css";
import "./brand.css";
import "./dashboard.css";
import "./workspace.css";
import "./polish.css";
import "./navigation.css";
import "./viewport.css";
export const metadata: Metadata = {
  metadataBase: new URL("https://herb.ericlewis.ai"),
  title: "Herb · Playground",
  description:
    "An interactive workspace for Herb classification, conversation routing, and grounded document extraction.",
  openGraph: {
    type: "website",
    siteName: "Herb Playground",
    title: "Herb Playground — small experiments, clear decisions",
    description:
      "Interactive Herb experiments: classification, routing, extraction, and inspectable decisions.",
    images: [
      {
        url: "/opengraph-image",
        alt: "Herb decision playground — small experiments, clear decisions",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [
      {
        url: "/opengraph-image",
        alt: "Herb decision playground — small experiments, clear decisions",
      },
    ],
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{document.documentElement.dataset.theme=localStorage.getItem('typesafe-playground-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{}`,
          }}
        />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
