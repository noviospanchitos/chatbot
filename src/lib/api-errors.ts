import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { KapsoApiError } from "@/lib/kapso/errors";

export function apiError(e: unknown) {
  if (e instanceof ZodError) {
    return NextResponse.json(
      { error: "Datos inválidos", details: e.flatten() },
      { status: 400 }
    );
  }
  if (e instanceof KapsoApiError) {
    const status = e.statusCode >= 400 && e.statusCode < 500 ? e.statusCode : 422;
    return NextResponse.json({ error: e.message }, { status });
  }
  if (e instanceof Error) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  return NextResponse.json({ error: "Error interno" }, { status: 500 });
}
