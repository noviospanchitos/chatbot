type TranscriptMessage = {
  direction: string;
  senderType: string;
  body: string | null;
  transcript?: string | null;
};

export function buildTranscriptLines(messages: TranscriptMessage[]) {
  const lines: string[] = [];
  for (const m of messages) {
    const text = (m.body || m.transcript || "").trim();
    if (!text) continue;
    const role =
      m.direction === "inbound" || m.senderType === "persona"
        ? "LEAD"
        : m.senderType === "bot"
          ? "BOT"
          : "EQUIPO";
    lines.push(`${role}: ${text}`);
  }
  return lines.join("\n");
}
