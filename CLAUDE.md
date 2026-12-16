@AGENTS.md

# MedStock — SaaS de Gestión Médica

Multi-tenant SaaS para gestión de inventario médico, ventas, cotizaciones y arriendos. Producto: **MedStock** (CPAP Osorno es una organización cliente; sus datos de marca viven en `organizations`, no en el código).

## Stack

| Capa | Tecnología |
|------|-----------|
| Framework | Next.js 16.2.3 (App Router) |
| UI | React 19, Tailwind CSS v4, shadcn/ui (base-nova) |
| Backend | Supabase (Auth + Postgres + RLS + SSR 0.10.2) |
| Validación | Zod 4.4.2 |
| Rate limiting | Upstash Redis + @upstash/ratelimit |
| Observability | Sentry (@sentry/nextjs 10.x) |
| PDF | jsPDF + jspdf-autotable |
| Gráficos | recharts 3.x |
| TypeScript | v5, strict mode, alias `@/*` → `./src/*` |

## Arquitectura

- **App Router** con Server Components por defecto. Mutations exclusivamente via **Server Actions** en `src/app/actions/`.
- **Middleware** en `src/proxy.ts` (no `middleware.ts`): maneja sesión Supabase SSR, rate limiting y RBAC.
- **Multi-tenant** con `org_id` en todas las tablas. Aislamiento enforced por RLS en Postgres.
- **Autenticación** por email/password con Supabase Auth. Callback en `src/app/auth/confirm/route.ts`.

## Roles

Definidos en `src/lib/roles.ts`:

```
VIEWER(1) → USER(2) → ADMIN(3) → SUPER_ADMIN(4)
```

- `/dashboard/admin` requiere mínimo ADMIN.
- Redirige a `/dashboard?denied=1` si el rol es insuficiente.
- Usar los helpers de `roles.ts`, nunca comparar valores numéricos directamente.

## Estructura de rutas

```
src/app/
├── page.tsx                    Landing pública de venta (hero, módulos, FAQ, form de demo)
├── opengraph-image.tsx         Imagen OG generada; robots.ts y sitemap.ts junto a ella
├── login/page.tsx              Login
├── auth/confirm/route.ts       Callback email confirmation
├── api/health/route.ts         Health check
├── dashboard/
│   ├── layout.tsx              Layout protegido (sidebar + nav)
│   ├── page.tsx                Dashboard home
│   ├── admin/page.tsx          Panel admin (ADMIN+)
│   ├── sales/page.tsx          Ventas
│   ├── quotes/page.tsx         Cotizaciones
│   ├── quotes/[id]/page.tsx    Detalle cotización
│   ├── rentals/page.tsx        Arriendos
│   ├── products/page.tsx       Bodega — inventario de productos
│   ├── movements/page.tsx      Movimientos de inventario
│   ├── cashbox/page.tsx        Caja
│   ├── cashbox/transactions/   Transacciones de caja
│   ├── requests/page.tsx       Solicitudes de producto
│   ├── loans/page.tsx          Préstamos de insumos
│   ├── expenses/page.tsx       Gastos y pagos
│   ├── purchases/page.tsx      Facturas de compra (Client Component)
│   └── reports/                Reportes (Server Component)
│       ├── page.tsx            Resumen mensual + anual por categoría
│       ├── ReportCharts.tsx    Gráficos recharts (Client Component)
│       └── ReportFilters.tsx   Selectores mes/año (Client Component)
└── actions/
    ├── auth.ts
    ├── demo.ts                 Solicitud de demo desde la landing (RPC submit_demo_request)
    ├── organization.ts         Edición de datos de la empresa (ADMIN+)
    ├── sales.ts
    ├── quotes.ts
    ├── rentals.ts
    ├── products.ts
    ├── movements.ts
    ├── loans.ts
    └── purchases.ts
```

## Navegación (sidebar)

Definida en `src/app/dashboard/layout.tsx` como `navEntries`. Orden de grupos e ítems es significativo — refleja el flujo de trabajo:

- **Inventario**: Compras → Bodega → Préstamos → Solicitudes → Movimientos
- **Comercial**: Ventas → Cotizaciones → Arriendos → Gastos y Pagos
- **Caja**: Resumen de Caja → Movimientos de Caja
- Reportes y Administración como hojas independientes

Al cambiar el orden en el sidebar, modificar únicamente el array `navEntries` en `layout.tsx`.

## Landing y marketing (`/`)

- `/` es pública (`PUBLIC_EXACT_PATHS` en `src/proxy.ts`); si hay sesión muestra "Ir al panel" en vez de redirigir.
- Componentes en `src/components/marketing/`; logo compartido en `src/components/brand/Logo.tsx`.
- Formulario de demo → `submitDemoRequest` → RPC `submit_demo_request()` (`SECURITY DEFINER`, `GRANT` a `anon`): valida email y limita a 1 envío por email cada 10 min. Honeypot `website`. La tabla `demo_requests` solo es legible por SUPER_ADMIN; `anon` no tiene permisos directos sobre ella.
- Copy: no inventar testimonios, logos de clientes ni métricas. Los mockups usan datos de ejemplo.
- URL base para metadata/OG/sitemap: `NEXT_PUBLIC_APP_URL` (`src/lib/site.ts`).

## Marca por organización

- Columnas en `organizations`: `legal_name, rut, website, phone, email, address, logo_url` (migración `20261001000000`).
- `RoleProvider` carga la organización; usar `useOrganization()` en Client Components. Helpers en `src/lib/organization.ts` (`orgDisplayName`, `orgContactLines`, `orgOrFallback`).
- PDFs: encabezado y pie vía `drawOrgHeader` / `drawFooter` de `src/lib/pdf/shared.ts`. Nunca escribir nombres de clientes fijos en el código.
- La Edge Function `send-quote-email` sigue recibiendo `organizationName` (string).
- Edición en `/dashboard/admin` → "Datos de la empresa".

## Utilidades compartidas

- Moneda y fechas: `formatCLP`, `formatCLPCompact`, `formatDate`, `formatPercentChange` en `src/lib/format.ts`. No redefinir formateadores locales.
- UI del dashboard: `PageHeader`, `StatCard`, `EmptyState` en `src/components/dashboard/`.

## Módulo de Bodega (`/dashboard/products`)

- **Stats cards** (sobre los filtros de categoría, grid 4 cols): productos distintos · unidades en stock · **valor de compra** (`purchase_price × current_stock`) · **valor de venta** (`unit_price × current_stock`), todos en CLP.
- `purchase_price` es nullable; productos sin precio de compra registrado cuentan como $0 en el total de compra.
- Los valores se calculan en el cliente a partir de los datos ya cargados (sin query adicional).
- Los filtros de categoría (Mascarilla / CPAP / Tubo Calef. / Otros) están debajo de los stats.

## Clientes Supabase

- **Browser:** `src/lib/supabase/client.ts` — usar en Client Components.
- **Server:** `src/lib/supabase/server.ts` — usar en Server Components, Server Actions y Route Handlers.
- Nunca crear clientes fuera de estas dos rutas.

## Base de datos

- Moneda: **CLP** (pesos chilenos). IVA: **19%**.
- RLS forzado en todas las tablas (`FORCE ROW LEVEL SECURITY`).
- Políticas UPDATE con `WITH CHECK` para prevenir org_id hijacking.
- RPCs `SECURITY DEFINER` con validación de org ownership:
  - `create_sale()`, `delete_sale()`, `create_rental()`, `return_rental()`, `delete_rental()`
  - `create_loan()`, `return_loan()`
  - `create_purchase_invoice()`, `cancel_purchase_invoice()`
- **Defensa en profundidad de los RPC (migración `20260705000000_rpc_role_and_org_hardening`)**: como los RPC son `SECURITY DEFINER` (bypass de RLS) y son invocables directamente vía `/rest/v1/rpc/<fn>` con el JWT del usuario, el gate de rol **NO** puede vivir solo en el Server Action. Por eso cada RPC valida internamente, además del org ownership:
  - **Rol** con `get_user_role()`, replicando la matriz de los Server Actions: USER+ para `create_sale`, `delete_sale`, `create_rental`, `return_rental`, `create_loan`, `return_loan`, `create_purchase_invoice`; ADMIN+ para `delete_rental` y `cancel_purchase_invoice`. Lanza `UNAUTHORIZED` si no cumple.
  - **`EXECUTE` restringido**: `REVOKE ... FROM PUBLIC, anon` + `GRANT ... TO authenticated` (no basta el grant por defecto a PUBLIC).
  - **Filtro `organization_id = p_org_id`** en los `SELECT`/`UPDATE` sobre `products` de `create_sale`, `create_rental` y `create_loan` — antes descontaban stock por `id` sin filtrar org (IDOR cross-tenant); ahora alineados con `create_purchase_invoice`.
  - Al agregar o modificar un RPC mutante, mantener siempre: validación de org + validación de rol interna + `REVOKE`/`GRANT` explícito.
- `products` tiene columna `updated_at` (agregada en migración `20260622164329`). Los RPCs de compras y arriendos la actualizan al modificar stock.
- Migraciones en `supabase/migrations/`. Nunca modificar SQL directamente en prod sin migración.

## Convenciones de código

- **Server Actions**: validar input con Zod antes de cualquier operación DB.
- **Errores**: usar `src/lib/errors.ts`. Errores inesperados capturar con `Sentry.captureException`.
- **PDF**: generadores en `src/lib/pdf/`. No mezclar lógica de negocio con generación PDF.
- **Componentes UI**: usar exclusivamente los de `src/components/ui/` (shadcn/ui).
- **Clases CSS**: usar `cn()` de `src/lib/utils.ts` (tailwind-merge + clsx).
- **Gráficos**: usar recharts 3.x. `ValueType = number | string | ReadonlyArray<number | string>` — los formatters deben manejar el caso array. Para tooltips custom usar `(props: any)` como tipo del componente (incompatibilidad de tipos internos de recharts 3.x con `readonly`).
- No agregar comentarios salvo que el "por qué" sea no obvio.

## Variables de entorno

Ver `.env.example` para la lista completa. Variables clave:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SENTRY_DSN`
- `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`

## Rate limiting (src/proxy.ts)

- Auth paths (`/auth/*`, `/login`): 10 req/min por IP (sliding window)
- Rutas generales: 200 req/min por IP (sliding window)
- Implementado con Upstash Redis (`@upstash/ratelimit` + `@upstash/redis`).
- Inicialización lazy: si `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` no están definidas, el rate limiting se omite silenciosamente (útil en dev sin Redis).
- Responde `429 Too Many Requests` con header `Retry-After` al exceder el límite.
- IP extraída de `x-forwarded-for` (primer valor); cae a `"anon"` si el header no existe.

## Seguridad (CSP)

Configurado en `next.config.ts` con `withSentryConfig`. Incluye dominios Supabase e ingest.sentry.io. En dev permite `unsafe-eval`; en prod no.

## Módulo de Facturas de Compra (`/dashboard/purchases`)

- **Flujo**: crear factura con proveedor + ítems (precio compra IVA inc.) → stock sube automáticamente → en bodega se fija el precio de venta (`products.unit_price`).
- **Tablas**: `purchase_invoices` (cabecera) + `purchase_invoice_items` (líneas). Ambas con RLS por `organization_id`.
- **Campo `products.purchase_price`**: actualizado por el RPC con el último precio de compra unitario; sirve de referencia al fijar el precio de venta en bodega.
- **`create_purchase_invoice()` RPC**: atómico (`SECURITY DEFINER`) — acepta ítems con `product_name + brand + category` (ingreso manual) o `product_id` (backward-compat). Si el producto no existe en la org, lo crea automáticamente con SKU generado. Luego crea la factura, incrementa `current_stock`, actualiza `purchase_price` e inserta movimiento `IN`.
- **`cancel_purchase_invoice()` RPC**: valida stock suficiente antes de revertir, luego decrementa stock e inserta movimientos `OUT`, marca factura como `CANCELLED`.
- **Cálculo IVA**: precios de compra son IVA incluido → neto = `round(total / 1.19, 0)`, IVA = `total - neto`.
- **Roles**: creación USER+, anulación solo ADMIN+.
- **UI**: ingreso de productos **manual** — cada línea tiene Select de marca (ResMed / Philips / Yuwell, default ResMed), Input de nombre libre y Select de categoría (default Mascarilla). No usar dropdown que dependa de productos existentes en DB; el RPC se encarga de resolver o crear el producto.
- **Marcas predeterminadas**: `["ResMed", "Philips", "Yuwell"]` definidas en la constante `BRANDS` del componente.
- **Tabla expandible**: click fila → sub-tabla de ítems con desglose IVA, stats mensuales (facturas, monto invertido, unidades).
- **Importante — lógica en RPC, no en Server Action**: NO intentar crear productos desde el server action (RLS bloquearía la inserción). Toda la resolución producto → `product_id` ocurre dentro del RPC `SECURITY DEFINER`.
- **Select `onValueChange`**: en este proyecto retorna `string | null` — usar `v ?? ""` al asignar.

## Módulo de Arriendos (`/dashboard/rentals`)

- **Acciones disponibles**: crear arriendo (USER+), registrar devolución (USER+), eliminar arriendo (solo ADMIN+).
- **`delete_rental()` RPC**: SECURITY DEFINER — si el arriendo está ACTIVO u OVERDUE restaura el stock del producto e inserta movimiento `IN` antes de borrar el registro. Si ya estaba DEVUELTO o CANCELADO, borra directamente.
- **UI eliminar**: botón Trash2 visible solo para ADMIN+; abre Dialog de confirmación que advierte sobre la restauración de stock cuando aplica.

## Módulo de Reportes (`/dashboard/reports`)

- **Filtros**: año y mes via `searchParams` (URL); el Server Component los lee con `await searchParams`.
- **Datos mensuales**: join `sales → sale_items → products` filtrando por `status = COMPLETED` y rango de fechas. Agrupación por `products.category`.
- **Serie de tiempo anual**: misma query con rango año completo; cada punto del array `MonthlyPoint` tiene campos `MASCARILLA | CPAP | TUBO_CALEFACCIONADO | OTROS` (ingresos por categoría calculados desde `item.quantity * item.unit_price`).
- **Categorías de producto**: `MASCARILLA`, `CPAP`, `TUBO_CALEFACCIONADO`, `OTROS` (enum en DB, mismo valor en código).
- **Gráficos**: pie chart distribución, bar chart por categoría, horizontal bars top-5 por categoría, area chart serie anual.
- La columna `total` en la tabla anual usa `sales.total_amount` (valor oficial con IVA); el desglose por categoría usa `item.quantity * item.unit_price` (pueden diferir levemente por redondeo).

## Módulos pendientes / en desarrollo

- Paginación en listas (sales, quotes, rentals, movements) — client-side, `PAGE_SIZE = 25`, sobre datos ya cargados (aún sin límite en la query).
- Deploy: GitHub privado → Vercel → dominio custom + CI/CD con GitHub Actions.
- Sentry DSN pendiente de configurar en `.env.local`.

## Estado de producción

| Feature | Estado |
|---------|--------|
| Autenticación Supabase | ✅ Activo |
| RLS + RPCs SECURITY DEFINER | ✅ Activo |
| Hardening de rol/org en RPC (migración `20260705000000`) | ✅ Aplicada en remoto (`supabase db push`) |
| Sentry observability | ✅ Configurado (DSN pendiente en .env.local) |
| Rate limiting Upstash | ✅ Activo (`concise-ray-152709.upstash.io`) |
| Deploy Vercel | ⏳ Pendiente |
| Migración `20261001000000` (marca por org + demo_requests) | ⏳ Pendiente de `supabase db push` |
