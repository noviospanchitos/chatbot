export function onlyDigits(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

export function normalizePhone(value: string): string | null {
  const digits = onlyDigits(value);
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

export function buildPhoneCandidates(toPhone: string): string[] {
  const digits = onlyDigits(toPhone);
  if (!digits) return [];
  const set = new Set<string>();
  set.add(digits);
  set.add(`+${digits}`);
  if (digits.startsWith("549")) {
    const without9 = `54${digits.slice(3)}`;
    set.add(without9);
    set.add(`+${without9}`);
  } else if (digits.startsWith("54") && !digits.startsWith("549")) {
    const with9 = `549${digits.slice(2)}`;
    set.add(with9);
    set.add(`+${with9}`);
  }
  return [...set];
}
