import { socialImage } from "../../../lib/social-image";
export const alt = "Herb Playground — Herb plays Meteor dodge";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Image() {
  return socialImage("meteor-dodge");
}
