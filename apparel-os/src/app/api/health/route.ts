import { NextResponse } from "next/server";
export const GET = () => NextResponse.json({ ok: true, service: "graphic-tee-ai", at: new Date().toISOString() });
