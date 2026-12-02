import type { Metadata } from "next";
import { ReliabilityShowcase } from "../../components/reliability/ReliabilityShowcase";
import "./reliability.css";

export const metadata: Metadata = {
  title: "Herb Reliability · Risk-Coverage & Decision Determinism",
  description:
    "Interactive Risk-Coverage explorer, 0/1,500 live repeatability proof, 4-domain enterprise workflow replay, and live /v1/systemone determinism prober.",
};

export default function ReliabilityPage() {
  return <ReliabilityShowcase />;
}
