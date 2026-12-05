export function renderAutoMessageTemplate(
  template: string,
  persona: { nombre: string | null; telefono: string | null }
): string {
  const nombre = persona.nombre?.trim() || "ahí";
  const telefono = persona.telefono?.trim() || "";
  return template
    .replace(/\{\{nombre\}\}/gi, nombre)
    .replace(/\{\{telefono\}\}/gi, telefono);
}
