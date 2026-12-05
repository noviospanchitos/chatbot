import { NextResponse } from "next/server";

/** Prisma devuelve BigInt en Message/TagAssignment; JSON.stringify no los soporta. */
export function serializeForJson<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, val) => (typeof val === "bigint" ? val.toString() : val))
  ) as T;
}

export function jsonResponse<T>(body: T, init?: ResponseInit) {
  return NextResponse.json(serializeForJson(body), init);
}
