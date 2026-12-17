"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Search,
  Package,
  Users,
  FileInput,
  Hash,
  ArrowRight,
  ShoppingCart,
  KeyRound,
  FileText,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const QUICK_ROUTES = [
  { label: "Nueva venta", href: "/dashboard/sales?new=1", icon: ShoppingCart },
  { label: "Ingresar factura de compra (PDF)", href: "/dashboard/purchases?new=1", icon: FileInput },
  { label: "Bodega e inventario", href: "/dashboard/products", icon: Package },
  { label: "Clientes y pacientes", href: "/dashboard/clients", icon: Users },
  { label: "Arriendos", href: "/dashboard/rentals", icon: KeyRound },
  { label: "Cotizaciones", href: "/dashboard/quotes", icon: FileText },
  { label: "Resumen de caja", href: "/dashboard/cashbox", icon: Wallet },
  { label: "Reportes y margen", href: "/dashboard/reports", icon: TrendingUp },
];

type SearchResult = {
  id: string;
  kind: "PRODUCT" | "SERIAL" | "CLIENT" | "INVOICE";
  title: string;
  subtitle: string;
  href: string;
};

export function CommandPalette() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      const pattern = `%${q}%`;
      const [prods, units, clients, invs] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, sku, brand, current_stock")
          .or(`name.ilike.${pattern},sku.ilike.${pattern},brand.ilike.${pattern}`)
          .limit(5),
        supabase
          .from("product_units")
          .select("id, serial_number, lot_number, status, products(name)")
          .or(`serial_number.ilike.${pattern},lot_number.ilike.${pattern}`)
          .neq("status", "CANCELLED")
          .limit(5),
        supabase
          .from("clients")
          .select("id, full_name, rut, phone")
          .or(`full_name.ilike.${pattern},rut.ilike.${pattern}`)
          .limit(5),
        supabase
          .from("purchase_invoices")
          .select("id, invoice_number, supplier_name, purchase_date")
          .or(`invoice_number.ilike.${pattern},supplier_name.ilike.${pattern}`)
          .limit(4),
      ]);

      const merged: SearchResult[] = [];

      for (const p of prods.data ?? []) {
        merged.push({
          id: `p-${p.id}`,
          kind: "PRODUCT",
          title: p.name,
          subtitle: `${p.brand ?? "Sin marca"} · ${p.sku ?? "Sin SKU"} · Stock: ${p.current_stock}`,
          href: "/dashboard/products",
        });
      }

      for (const u of (units.data ?? []) as unknown as Array<{
        id: string;
        serial_number: string | null;
        lot_number: string | null;
        status: string;
        products: { name: string } | null;
      }>) {
        merged.push({
          id: `u-${u.id}`,
          kind: "SERIAL",
          title: u.serial_number ? `S/N: ${u.serial_number}` : `Lote: ${u.lot_number}`,
          subtitle: `${u.products?.name ?? "Equipo"} · ${u.status}`,
          href: "/dashboard/products",
        });
      }

      for (const c of clients.data ?? []) {
        merged.push({
          id: `c-${c.id}`,
          kind: "CLIENT",
          title: c.full_name,
          subtitle: [c.rut, c.phone].filter(Boolean).join(" · ") || "Cliente registrado",
          href: "/dashboard/clients",
        });
      }

      for (const inv of invs.data ?? []) {
        merged.push({
          id: `i-${inv.id}`,
          kind: "INVOICE",
          title: `Factura N° ${inv.invoice_number}`,
          subtitle: `${inv.supplier_name} · ${inv.purchase_date}`,
          href: "/dashboard/purchases",
        });
      }

      setResults(merged);
      setSearching(false);
    }, 200);

    return () => clearTimeout(timer);
  }, [query, open, supabase]);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  const filteredRoutes = query.trim()
    ? QUICK_ROUTES.filter((r) =>
        r.label.toLowerCase().includes(query.trim().toLowerCase())
      )
    : QUICK_ROUTES;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-border bg-[#F6F8FA] px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-[#B5C5CE] hover:text-foreground"
      >
        <Search className="h-3.5 w-3.5" />
        <span>Buscar producto, serie o cliente…</span>
        <kbd className="ml-2 rounded border border-border bg-white px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          Ctrl K
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[540px] p-0 overflow-hidden gap-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Búsqueda rápida</DialogTitle>
          </DialogHeader>
          <div className="flex items-center border-b border-border px-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca por producto, N° de serie, cliente, factura o módulo…"
              className="border-0 shadow-none focus-visible:ring-0 h-12 text-sm"
            />
          </div>

          <div className="max-h-80 overflow-y-auto p-2 space-y-3">
            {searching && (
              <p className="px-3 py-2 text-xs text-muted-foreground">Buscando…</p>
            )}

            {results.length > 0 && (
              <div>
                <p className="px-2 pb-1 text-[11px] font-semibold text-muted-foreground">
                  Resultados
                </p>
                <div className="space-y-0.5">
                  {results.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => go(r.href)}
                      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-[#E6F4F1] transition-colors"
                    >
                      {r.kind === "SERIAL" ? (
                        <Hash className="h-4 w-4 text-[#0B6E64] shrink-0" />
                      ) : r.kind === "CLIENT" ? (
                        <Users className="h-4 w-4 text-[#0B6E64] shrink-0" />
                      ) : r.kind === "INVOICE" ? (
                        <FileInput className="h-4 w-4 text-[#0B6E64] shrink-0" />
                      ) : (
                        <Package className="h-4 w-4 text-[#0B6E64] shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">{r.title}</p>
                        <p className="truncate text-xs text-muted-foreground">{r.subtitle}</p>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {filteredRoutes.length > 0 && (
              <div>
                <p className="px-2 pb-1 text-[11px] font-semibold text-muted-foreground">
                  Accesos rápidos
                </p>
                <div className="space-y-0.5">
                  {filteredRoutes.map((r) => (
                    <button
                      key={r.href}
                      type="button"
                      onClick={() => go(r.href)}
                      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm text-foreground hover:bg-muted transition-colors"
                    >
                      <r.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="flex-1">{r.label}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
