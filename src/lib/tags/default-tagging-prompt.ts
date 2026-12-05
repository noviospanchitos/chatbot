/** Genera el prompt de etiquetado a partir del prompt de ventas del bot */
export function defaultTaggingPromptFromBotPrompt(promptText: string): string {
  const context = promptText.trim();
  return `Eres un clasificador CRM para conversaciones de WhatsApp del mismo negocio que el asistente de ventas descrito abajo.

## Contexto del asistente de ventas
${context}

## Tu tarea
Analizá el transcript y asigná etiquetas del catálogo solo con evidencia clara en el chat:
- **Fase actual**: etapa del embudo (apertura, descubrimiento, presentación, etc.)
- **Perfil psicológico**: urgencia, perfil analítico u otros según tono y preguntas del lead
- **Temperatura**: intensidad de intención de compra (alta, media o baja)
- **Segmento** (persona): lead que consulta vs comprador que ya avanzó

Sé conservador: no inventes señales que no aparezcan en el diálogo.`;
}
