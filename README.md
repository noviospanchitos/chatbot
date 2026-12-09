# Chat Genérico

CRM conversacional WhatsApp (Kapso) con mensajes en base de datos propia, bots A/B, etiquetado e asignación a agentes.

## Requisitos

- Docker y Docker Compose
- Node 20+ (solo si corrés la app fuera de Docker)

## Deploy en Railway

1. Creá un servicio desde el repo **`chat-generico`** (si el repo es el monorepo `cordoba-nutricion`, en Railway → Settings → **Root Directory** = `chat-generico`).
2. Agregá MySQL en Railway y vinculá `DATABASE_URL` al servicio (variable de referencia `${{MySQL.DATABASE_URL}}` o la URL completa).
3. Variables obligatorias: `AUTH_SECRET`, `DATABASE_URL`. Opcionales: `KAPSO_API_KEY`, `API_KEY_OPENAI`, `KAPSO_PHONE_NUMBER_ID`, `SEED_ADMIN_PASSWORD`, `CRON_SECRET`, `AUTO_MESSAGES_CRON_ENABLED`, `AUTO_MESSAGES_CRON_EXPR`, `AUTO_MESSAGES_CRON_TZ`.
4. El build corre `prisma generate` + `next build`; al iniciar ejecuta `prisma migrate deploy` y luego `next start`.
5. Después del primer deploy, corré el seed una vez (Railway shell): `npx prisma db seed`.

## Arranque rápido

```bash
cp .env.example .env
# Editar .env: AUTH_SECRET, SEED_ADMIN_PASSWORD, opcional KAPSO_API_KEY y API_KEY_OPENAI

npm run dev
```

Abre http://localhost:3000

- **Login:** `admin@local.dev` / contraseña de `SEED_ADMIN_PASSWORD` (default `admin123` en seed)

## Comandos

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Docker Compose: MySQL + Next.js |
| `npm run dev:app` | Solo Next (requiere MySQL en 3307) |
| `npm run db:migrate` | Prisma migrate dev |
| `npm run db:seed` | Seed roles, admin, canal, bots, tags |

## Webhook Kapso

Configurá en Kapso:

```
POST https://<tu-host>/api/webhooks/kapso
```

El sistema **no** usa `conversation_id` de Kapso. Resuelve conversaciones por teléfono + canal y guarda mensajes en MySQL.

## Variables de entorno

Ver `.env.example`.

| Variable | Uso |
|----------|-----|
| `CRON_SECRET` | Token para `POST /api/cron/auto-messages` (cron externo) |
| `AUTO_MESSAGES_CRON_ENABLED` | `true` para activar cron interno con node-cron |
| `AUTO_MESSAGES_CRON_EXPR` | Expresión cron (default `*/1 * * * *`, cada 1 min) |
| `AUTO_MESSAGES_CRON_TZ` | Zona horaria (default `America/Argentina/Cordoba`) |
| `CATALOG_SYNC_ENABLED` | `true` para sincronizar el catálogo de las tiendas Tiendanube de los bots |
| `CATALOG_SYNC_CRON_EXPR` | Expresión cron de la sincronización (default `*/30 * * * *`, cada 30 min) |
| `NOTIFY_EMAIL_TO` | Email del equipo que recibe los avisos de casos derivados por el bot |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Servidor de correo para esos avisos (ej. Gmail: `smtp.gmail.com`, `587`, la cuenta y una contraseña de aplicación) |
| `SMTP_FROM` | Opcional: remitente de los avisos (por defecto, `SMTP_USER`) |
| `APP_URL` | Opcional: URL pública del panel para el link del aviso (en Railway se usa `RAILWAY_PUBLIC_DOMAIN`) |

## Derivaciones al equipo

Cuando el bot le dice al cliente que una persona lo va a revisar, escribe una marca invisible (`[[DERIVAR:envio]]`, `reclamo`, `pago`, `cita`, `cambio` u `otro`). El sistema etiqueta la conversación como **Pendiente equipo** (pestaña *Pendientes equipo* del Inbox) y manda un email a `NOTIFY_EMAIL_TO`, una sola vez por motivo pendiente. Para cerrarlo, sacá la etiqueta desde *Editar etiquetas* en la conversación.

## Catálogo de tienda (Tiendanube)

En **Admin → Bots**, completá la **URL de la tienda** de un bot (ej. `https://mitienda.mitiendanube.com/`). El sistema lee la tienda pública (`sitemap.xml` + páginas de producto, sin API key), guarda productos, precios y stock por talle, y se los pasa al bot para que solo ofrezca talles con stock. Se actualiza con el cron (`CATALOG_SYNC_ENABLED`) o con el botón **Sincronizar catálogo**.

El job rellena `lastInboundAt`/`lastOutboundAt` desde mensajes si faltan. "Solo si el bot está activo" usa el flag **Activo** del bot en config, no `agentStatus` de la conversación.

## Seguimiento automático 24h

Mensajes si el lead no responde **dentro de la ventana de 24h** de WhatsApp (texto libre vía Kapso).

1. En **Admin → Seguimiento 24h** activá el seguimiento y creá reglas (global o por grupo, plantilla o IA).
2. Ejecutá el job de una de estas formas:
   - **Cron interno (recomendado en un solo servicio):** `AUTO_MESSAGES_CRON_ENABLED=true` en Railway/`.env`. Se inicia con `npm start` / `start:prod` (no uses Cron Schedule de Railway en el servicio web).
   - **Cron externo:** Railway Cron, cron-job.org, etc.:

```bash
curl -X POST "https://<tu-host>/api/cron/auto-messages" \
  -H "Authorization: Bearer <CRON_SECRET>"
```

3. Cuando el lead responde, el ciclo de reglas se reinicia para esa conversación.

## Grupos de leads

En **Admin → Grupos de leads** podés crear grupos, ver teléfonos/nombres, agregar personas y **Asignar bot** a todas las conversaciones abiertas de los miembros.

## Permisos (roles)

| Rol | Capacidades |
|-----|-------------|
| admin | Todo (`*`) |
| supervisor | Ver todas las conversaciones, asignar, config |
| agent | Ver sin asignar + propias, tomar chat, enviar mensajes |
| viewer | Solo lectura |

## Matriz de permisos

`conversations:read_all`, `conversations:read_assigned`, `conversations:assign`, `conversations:assign_self`, `conversations:reply`, `messages:send`, `tags:read`, `tags:write`, `tags:auto`, `bots:read`, `bots:write`, `channels:read`, `users:read`, `users:write`, `followups:read`, `followups:write`, `lead_groups:read`, `lead_groups:write`, etc.

## Flujo E2E de prueba

1. `npm run dev` y login.
2. Enviar webhook de prueba (Postman) a `/api/webhooks/kapso` con payload inbound simulado.
3. Ver conversación en **Inbox**.
4. Abrir detalle, asignar agente, enviar mensaje manual.
5. **Auto-etiquetar** (requiere `API_KEY_OPENAI`).
6. Con `agentStatus=ON` y OpenAI, el bot responde automáticamente al inbound.

## Stack

Next.js 15, Prisma, MySQL 8, TanStack Query, OpenAI, Kapso WhatsApp API.
