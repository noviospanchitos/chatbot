export const PREVIEW_PHONE = "5491155550100";
export const PREVIEW_PHONE_DISPLAY = "+54 9 11 5555-0100";
export const PREVIEW_PERSONA_NAME = "Contacto de prueba";

export const PREVIEW_SEED_MESSAGES = [
  {
    id: "seed-1",
    direction: "inbound" as const,
    senderType: "persona" as const,
    body: "Hola, quiero info sobre la consulta",
    senderLabel: "Cliente (simulado)",
  },
];

/** Keys iniciales de etiquetas en preview (mismo formato que el catálogo real). */
export const PREVIEW_SEED_CONV_TAG_KEYS = ["fase_actual:FASE_1", "temperatura:media"];
export const PREVIEW_SEED_PERSONA_TAG_KEYS = ["segmento:lead"];
