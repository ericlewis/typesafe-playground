import { socialImage } from "../../../lib/social-image";
export const alt = "Herb Playground — Herb takes an IQ-style test";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Image() {
  return socialImage("iq-test");
}
