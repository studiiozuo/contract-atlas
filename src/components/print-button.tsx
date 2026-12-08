"use client";
import { Btn } from "./ui";
export function PrintButton() {
  return <Btn variant="primary" onClick={() => window.print()}>Print / Save as PDF</Btn>;
}
