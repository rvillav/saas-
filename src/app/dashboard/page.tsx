import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  CalendarClock,
  FileText,
  KeyRound,
  Package,
  PackagePlus,
  ShoppingCart,
  Warehouse,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { formatCLP, formatDate, formatPercentChange } from "@/lib/format";
import { orgDisplayName } from "@/lib/organization";
import { cn } from "@/lib/utils";
import { SalesTrendChart, type SalesPoint } from "./SalesTrendChart";

const LOW_STOCK_THRESHOLD = 3;
const TREND_MONTHS = 6;
const MONTH_LABELS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

type RentalRow = {
  id: string;
  client_name: string;
  expected_return_date: string | null;
  status: string;
  quantity: number;
  products: { name: string } | null;
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const { denied } = await searchParams;
  const supabase = await createClient();

  const now = new Date();
  const trendStart = new Date(now.getFullYear(), now.getMonth() - (TREND_MONTHS - 1), 1);
  const today = now.toISOString().slice(0, 10);
  const in90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [profileRes, productsRes, salesRes, rentalsRes, quotesRes, movementsRes, expiringUnitsRes] = await Promise.all([
    supabase
      .from("users")
      .select("full_name, organizations(name, legal_name)")
      .eq("id", user?.id ?? "")
      .maybeSingle(),
    supabase.from("products").select("id, name, brand, current_stock, min_stock, unit_price, purchase_price"),
    supabase
      .from("sales")
      .select("total_amount, created_at")
      .eq("status", "COMPLETED")
      .gte("created_at", trendStart.toISOString()),
    supabase
      .from("rentals")
      .select("id, client_name, expected_return_date, status, quantity, products(name)")
      .in("status", ["ACTIVE", "OVERDUE"])
      .order("expected_return_date", { ascending: true, nullsFirst: false }),
    supabase.from("quotes").select("total_amount").in("status", ["DRAFT", "SENT"]),
    supabase
      .from("inventory_movements")
      .select("id, type, quantity, notes, created_at, products(name)")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("product_units")
      .select("id, serial_number, lot_number, expiration_date, products(name)")
      .eq("status", "IN_STOCK")
      .not("expiration_date", "is", null)
      .lte("expiration_date", in90Days)
      .order("expiration_date", { ascending: true })
      .limit(6),
  ]);

  // ── Ventas: serie mensual y comparación con el mes anterior ──
  const trend: SalesPoint[] = Array.from({ length: TREND_MONTHS }, (_, i) => {
    const d = new Date(trendStart.getFullYear(), trendStart.getMonth() + i, 1);
    return { label: MONTH_LABELS[d.getMonth()], total: 0, count: 0 };
  });
  for (const sale of salesRes.data ?? []) {
    const d = new Date(sale.created_at);
    const idx = (d.getFullYear() - trendStart.getFullYear()) * 12 + d.getMonth() - trendStart.getMonth();
    if (idx >= 0 && idx < TREND_MONTHS) {
      trend[idx].total += Number(sale.total_amount);
      trend[idx].count += 1;
    }
  }
  const thisMonth = trend[TREND_MONTHS - 1];
  const lastMonth = trend[TREND_MONTHS - 2];

  // ── Bodega ──
  const products = productsRes.data ?? [];
  const stockSaleValue = products.reduce((s, p) => s + Number(p.unit_price) * p.current_stock, 0);
  const stockCostValue = products.reduce((s, p) => s + Number(p.purchase_price ?? 0) * p.current_stock, 0);
  const totalUnits = products.reduce((s, p) => s + p.current_stock, 0);
  const lowStock = products
    .filter((p) => p.current_stock <= (p.min_stock ?? LOW_STOCK_THRESHOLD))
    .sort((a, b) => a.current_stock - b.current_stock);
  const expiringUnits = (expiringUnitsRes.data ?? []) as unknown as Array<{
    id: string;
    serial_number: string | null;
    lot_number: string | null;
    expiration_date: string;
    products: { name: string } | null;
  }>;

  // ── Arriendos ──
  const rentals = (rentalsRes.data ?? []) as unknown as RentalRow[];
  const isOverdue = (r: RentalRow) =>
    r.status === "OVERDUE" || (r.expected_return_date !== null && r.expected_return_date < today);
  const overdueRentals = rentals.filter(isOverdue);
  const upcomingRentals = rentals.filter((r) => !isOverdue(r) && r.expected_return_date).slice(0, 5);

  // ── Cotizaciones abiertas ──
  const openQuotes = quotesRes.data ?? [];
  const openQuotesValue = openQuotes.reduce((s, q) => s + Number(q.total_amount), 0);

  const profile = profileRes.data as
    | { full_name: string; organizations: { name: string; legal_name: string | null } | null }
    | null;
  const firstName = profile?.full_name?.split(" ")[0];
  const movements = movementsRes.data ?? [];
  const alertCount = lowStock.length + overdueRentals.length + expiringUnits.length;

  return (
    <div className="space-y-6">
      {denied === "1" && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          No tienes permisos para acceder a esa sección.
        </div>
      )}

      <PageHeader
        title={firstName ? `Hola, ${firstName}` : "Dashboard"}
        description={
          <>
            {profile?.organizations ? `${orgDisplayName(profile.organizations)} · ` : ""}
            {now.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })}
          </>
        }
        actions={
          <>
            <Link href="/dashboard/purchases?new=1" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
              <PackagePlus /> Ingresar compra
            </Link>
            <Link href="/dashboard/quotes" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
              <FileText /> Cotizar
            </Link>
            <Link href="/dashboard/sales?new=1" className={cn(buttonVariants({ size: "lg" }))}>
              <ShoppingCart /> Nueva venta
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Ventas del mes"
          value={formatCLP(thisMonth.total)}
          icon={ShoppingCart}
          tone="emerald"
          change={formatPercentChange(thisMonth.total, lastMonth.total)}
          hint={`${thisMonth.count} venta${thisMonth.count !== 1 ? "s" : ""} · vs. mes anterior`}
        />
        <StatCard
          label="Valor de bodega"
          value={formatCLP(stockSaleValue)}
          icon={Warehouse}
          tone="blue"
          hint={`A precio de venta · costo ${formatCLP(stockCostValue)}`}
        />
        <StatCard
          label="Arriendos activos"
          value={rentals.length}
          icon={KeyRound}
          tone="cyan"
          hint={
            overdueRentals.length > 0 ? (
              <span className="text-red-400">{overdueRentals.length} vencido{overdueRentals.length !== 1 ? "s" : ""}</span>
            ) : (
              "Ninguno vencido"
            )
          }
        />
        <StatCard
          label="Cotizaciones abiertas"
          value={openQuotes.length}
          icon={FileText}
          tone="violet"
          hint={`${formatCLP(openQuotesValue)} en borrador o enviadas`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Ventas de los últimos {TREND_MONTHS} meses</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">Ventas completadas, CLP con IVA</p>
            </div>
            <Link href="/dashboard/reports" className="flex items-center gap-1 text-xs text-primary hover:underline">
              Ver reportes <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {trend.some((p) => p.total > 0) ? (
              <SalesTrendChart data={trend} />
            ) : (
              <EmptyState
                icon={ShoppingCart}
                title="Aún no hay ventas en este período"
                description="Cuando registres ventas, aquí verás cómo evolucionan mes a mes."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Requiere atención
            </CardTitle>
            {alertCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                {alertCount}
              </span>
            )}
          </CardHeader>
          <CardContent className="space-y-1 px-2">
            {alertCount === 0 ? (
              <EmptyState icon={Package} title="Todo en orden" description="Sin stock bajo ni arriendos vencidos." className="py-8" />
            ) : (
              <>
                {overdueRentals.slice(0, 4).map((r) => (
                  <Link
                    key={r.id}
                    href="/dashboard/rentals"
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-muted/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{r.products?.name ?? "Equipo"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.client_name} · debía volver el {formatDate(r.expected_return_date)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                      Vencido
                    </span>
                  </Link>
                ))}
                {expiringUnits.map((u) => (
                  <Link
                    key={u.id}
                    href="/dashboard/products"
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-muted/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{u.products?.name ?? "Insumo"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.serial_number ? `S/N ${u.serial_number}` : `Lote ${u.lot_number ?? "—"}`} · vence {formatDate(u.expiration_date)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      Por vencer
                    </span>
                  </Link>
                ))}
                {lowStock.slice(0, 6).map((p) => (
                  <Link
                    key={p.id}
                    href="/dashboard/products"
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-muted/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm">{p.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{p.brand ?? "Sin marca"} · stock bajo</p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                        p.current_stock === 0 ? "bg-red-50 border border-red-200 text-red-700" : "bg-amber-50 border border-amber-200 text-amber-800"
                      )}
                    >
                      {p.current_stock === 0 ? "Agotado" : `${p.current_stock} u.`}
                    </span>
                  </Link>
                ))}
                {lowStock.length > 6 && (
                  <Link href="/dashboard/products" className="block px-2 pt-1 text-xs text-primary hover:underline">
                    Ver {lowStock.length - 6} productos más con stock bajo
                  </Link>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Movimientos recientes</CardTitle>
            <Link href="/dashboard/movements" className="flex items-center gap-1 text-xs text-primary hover:underline">
              Ver todos <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="px-0">
            {movements.length === 0 ? (
              <EmptyState
                icon={ArrowDownUp}
                title="No hay movimientos registrados aún"
                description="Ingresa una factura de compra para cargar tu bodega."
                action={
                  <Link href="/dashboard/purchases" className={cn(buttonVariants({ size: "lg" }))}>
                    <PackagePlus /> Ingresar compra
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {movements.map((mov) => (
                  <div key={mov.id} className="flex items-center gap-3 px-4 py-3">
                    <div
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                        mov.type === "IN" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
                      )}
                    >
                      <ArrowDownUp className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {(mov.products as unknown as { name: string } | null)?.name ?? "Producto"}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{mov.notes || "Sin notas"}</p>
                    </div>
                    <div className="text-right">
                      <p
                        className={cn(
                          "text-sm font-semibold tabular-nums",
                          mov.type === "IN" ? "text-emerald-400" : "text-red-400"
                        )}
                      >
                        {mov.type === "IN" ? "+" : "−"}
                        {mov.quantity}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDate(mov.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-cyan-400" />
              Próximas devoluciones
            </CardTitle>
            <Link href="/dashboard/rentals" className="flex items-center gap-1 text-xs text-primary hover:underline">
              Arriendos <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="px-0">
            {upcomingRentals.length === 0 ? (
              <EmptyState
                icon={KeyRound}
                title="Sin devoluciones programadas"
                description="Los arriendos activos con fecha de devolución aparecerán aquí."
              />
            ) : (
              <div className="divide-y divide-border">
                {upcomingRentals.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.products?.name ?? "Equipo"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.client_name} · {r.quantity} u.
                      </p>
                    </div>
                    <p className="shrink-0 text-xs font-semibold text-[#0B6E64]">{formatDate(r.expected_return_date)}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {products.length} productos · {totalUnits} unidades en bodega · stock bajo = {LOW_STOCK_THRESHOLD} unidades o menos
      </p>
    </div>
  );
}
