import type { Metadata } from "next";
import { Rounds } from "./rounds";

export const metadata: Metadata = { title: "My rounds, GolfUtah" };

export default function RoundsPage() {
  return <Rounds />;
}
