# AGENTS.md — Charoli Gestión

Guía de contexto para agentes de IA que trabajen en este repo. Leé esto antes de tocar código.

## Qué es este proyecto

Sistema interno de costeo de productos para una empresa que fabrica elementos de cosecha de fruta (lonas, correas, mallas, etc.). Calcula el costo de un producto a partir de tres entradas: materias primas (con precio por proveedor y conversión de unidades), estructura del producto (subgrupos/componentes, máximo 2 niveles) y mano de obra (procesos por producto, tarifados por tiempo o por costo fijo).

Toda la lógica de cálculo vive en **vistas de Postgres** (no en el código de la app): un cambio de precio o de tiempo de proceso se propaga solo. Ver [README.md](README.md) para las fórmulas completas y el detalle de reglas de negocio (merma por material vs. merma de uso, factor de conversión propio de cada materia prima, tope de 2 niveles de estructura, etc.) — no las dupliques acá, son la fuente de verdad y pueden cambiar.

## Producto e instancias

El producto se llama **Charoli Gestión** (identificador técnico `charoli-gestion`). Se despliega **una instancia por empresa**: cada empresa tiene su propio proyecto de Supabase y su propio worker. No es multi-tenant: no agregues `empresa_id` a las tablas. Los datos de la empresa son configuración, no código; no escribas el nombre de una empresa en el código ni en `public/`. Los fiscales (razón social, CUIT, domicilio) están en `arca_emisor` y se editan en Configuración → ARCA; la identidad (nombre de fantasía, color de marca, contacto y logo) está en la tabla `empresa` y se edita en Configuración → Empresa. El logo se guarda en la base (base64), no en `public/`: los PDF lo leen de ahí y el menú lo pide a `/empresa/logo`.

Nombres que todavía no cambiaron, a propósito: el worker de Cloudflare sigue siendo `silfe-costos` (renombrarlo crea otro worker con otra URL) y el proyecto remoto de Supabase también se llama `silfe-costos`.

## Ubicación local

El repo vive en `SILFE/charoli-gestion/` y sus worktrees en la carpeta hermana `SILFE/charoli-gestion-worktrees/`. No hay carpeta contenedora ni repo padre.

## Stack

- **Next.js 16** (App Router, Server Actions) + React 19 + TypeScript (`strict: true`)
- **Tailwind CSS 4**
- **Supabase** (Postgres 17 + Auth) — sin signup abierto, usuarios se crean a mano desde el dashboard
- Deploy a **Cloudflare Workers** vía `@opennextjs/cloudflare` (no Vercel)

## Estructura de `src/`

Patrón de carpetas por feature, sin capas hexagonales ni `hooks/`/`types/` separados:

```
src/
├── middleware.ts          # guard de auth (Supabase SSR), redirige a /login; deja pasar /api/v1 (cada ruta valida su clave de API). Sigue como middleware (edge) y no `proxy.ts`: en Next 16 proxy corre sólo en Node y OpenNext lo soporta en Workers como experimental
├── app/
│   ├── login/             # única ruta pública
│   └── (app)/              # todo lo demás, requiere sesión
│       ├── clientes/
│       ├── configuracion/      # parámetros, arca/ y empresa/ (identidad de la empresa)
│       ├── empresa/logo/       # sirve el logo de la tabla empresa (con sesión)
│       ├── iva/                # IVA ventas / compras y retenciones de IVA por mes, y su Excel
│       ├── mano-obra/
│       ├── materias-primas/
│       ├── procesos/
│       ├── productos/
│       ├── proveedores/
│       ├── stock/              # saldos, movimientos por artículo, conteo y producciones/
│       └── unidades/
├── components/             # Modal, ModalError, nav, ui compartidos
└── lib/
    ├── tipos.ts            # tipos TS compartidos (centralizado, no hay carpeta types/)
    ├── empresa/            # validación, logo (lectura y PDF) e identidad para el menú
    ├── api/                # API de integraciones: claves, autenticación y respuestas JSON
    └── supabase/           # client.ts (browser), server.ts (SSR/cookies) y servicio.ts (service-role, sólo /api/v1)
```

Convención por feature: `page.tsx` + `acciones.ts` (Server Actions) + componentes/formularios propios + `[id]/` para el detalle. Seguí este patrón al agregar una feature nueva, no inventes una capa distinta.

Alias de import: `@/*` → `./src/*`.

## Supabase

- Migraciones en `supabase/migrations/`, todas fechadas y numeradas secuencialmente. Antes de escribir una migración nueva, mirá las últimas dos para el estilo (RLS siempre en migración separada del schema, ej. `..._esquema.sql` + `..._rls.sql`).
- RLS habilitado en todas las tablas: `anon` sin acceso, `authenticated` con acceso completo (app interna de uso de la empresa). Si se pide restringir por rol, el lugar natural es una migración de RLS nueva, no tocar las existentes.
- `supabase/seed.sql` es idempotente (`on conflict do nothing`) — se puede correr las veces que haga falta.
- Proyecto Supabase remoto ya existe y está linkeado: `silfe-costos`, región `sa-east-1`, ref `utqryndbycglekqifnfs`. Para aplicar migraciones: `supabase link --project-ref <ref>` (si hace falta) + `supabase db push`.
- Ojo: el historial de migraciones remoto puede no coincidir 1:1 con lo que hay en local si se aplicaron cambios manuales antes — verificar con `supabase migration list` antes de asumir que un `db push` es limpio.

## Comandos

```
npm run dev          # next dev
npm run build        # next build
npm run typecheck    # tsc --noEmit
npm run lint         # eslint . (Next 16 ya no trae `next lint`)
npm run preview      # build + preview local sobre el runtime de Cloudflare
npm run deploy       # build + deploy a Cloudflare Workers
```

## Variables de entorno

Dos públicas, en `.env.local` (ver `.env.example`):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

En `wrangler.jsonc`, `NEXT_PUBLIC_SUPABASE_URL` está además hardcodeada en `vars` porque el Worker de Cloudflare no lee `.env` al deployar — si cambia la URL del proyecto Supabase, hay que actualizarla ahí también.

Secreto del Worker (no va en `.env.local` ni en `wrangler.jsonc`):
- `ARCA_CLAVE_CIFRADO`: 32 bytes en base64 (`openssl rand -base64 32`). Cifra con AES-256-GCM la clave privada del certificado de ARCA y el ticket de WSAA guardados en `arca_credencial`.
  - Local: en `.dev.vars` (gitignored; ver `.dev.vars.example`). `initOpenNextCloudflareForDev` (en `next.config.ts`) lo carga en `getCloudflareContext().env` durante `next dev`.
  - Producción: `npx wrangler secret put ARCA_CLAVE_CIFRADO`. En el Worker, OpenNext lo expone en `getCloudflareContext().env` y en `process.env`.
  - Se lee sólo en `src/lib/arca/secreto.ts`. Si falta, la pantalla de ARCA muestra un error de configuración.
  - Si se pierde o se cambia, las claves guardadas quedan irrecuperables: hay que volver a subir las credenciales de cada ambiente.
  - La clave privada nunca sale del servidor: las consultas de la pantalla no seleccionan `clave_cifrada` ni `ta_cifrado`, y las Server Actions no devuelven clave, token ni sign.
- `SUPABASE_SERVICE_ROLE_KEY`: la service-role key del proyecto de Supabase (Dashboard → Project Settings → API). La usan sólo las rutas de la API de integraciones (`/api/v1/*`), que no tienen sesión: validan su clave de API (tabla `api_clave`) y escriben con este cliente.
  - Local: en `.dev.vars` (con `supabase start`, es la `SERVICE_ROLE_KEY` de `supabase status`).
  - Producción: `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`.
  - Se lee sólo en `src/lib/supabase/servicio.ts`. Si falta, la API responde 500 y el log del Worker dice qué falta.
  - Saltea la RLS: no la uses fuera de `/api/v1`. Los permisos que tiene `service_role` sobre tablas y funciones se otorgan explícitamente en `supabase/migrations/20261106000006_rls_api_compras.sql`; si la API pasa a llamar otra función o tabla, hay que otorgárselos en una migración nueva.

## Estado del proyecto (a la fecha de este archivo)

Recién arrancado: esquema de costeo base, hardening de triggers, deploy a Cloudflare, y el módulo de clientes (zonas + contactos) agregado más recientemente. Sin tests automatizados todavía. Antes de asumir que algo "ya existe", confirmá contra el código — este proyecto cambia rápido.
