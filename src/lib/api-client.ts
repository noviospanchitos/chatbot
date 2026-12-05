/** Lee `{ error: string }` de una respuesta API fallida. */
export async function readApiError(res: Response, fallback = "Error"): Promise<string> {
  try {
    const json = (await res.json()) as { error?: unknown; message?: unknown };
    if (typeof json.error === "string" && json.error.trim()) return json.error;
    if (typeof json.message === "string" && json.message.trim()) return json.message;
  } catch {
    /* body vacío o no JSON */
  }
  return `${fallback} (${res.status})`;
}
