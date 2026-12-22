"use client";

import { createSale, deleteSale } from "@/app/actions/sales";
import { createClient } from "@/lib/supabase/client";
import { useEffect, useState, useCallback, useMemo } from "react";
import { useUserRole } from "@/components/RoleProvider";
import { hasMinRole } from "@/lib/roles";
import { friendlyError } from "@/lib/errors";
import {
  ShoppingCart,
  Plus,
  X,
  Save,
  Trash2,
  AlertCircle,
  Search,
  TrendingUp,
  CheckCircle2,
  XCircle,
  RotateCcw,
  CreditCard,
  Banknote,
  Building2,
  FileCheck2,
  HelpCircle,
  Download,
  Hash,
} from "lucide-react";
import { exportToCsv } from "@/lib/exportCsv";
import { ClientPicker } from "@/components/clients/ClientPicker";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatCLP } from "@/lib/format";

type Sale = {
  id: string;
  sale_number: number;
  client_name: string;
  client_rut: string | null;
  client_email: string | null;
  payment_method: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  status: string;
  notes: string | null;
  created_at: string;
  sale_items?: {
    quantity: number;
    products: { name: string } | null;
  }[];
};

type AvailableUnit = {
  id: string;
  serial_number: string | null;
  lot_number: string | null;
  expiration_date: string | null;
  status: string;
};

type Product = {
  id: string;
  name: string;
  sku: string | null;
  brand: string | null;
  category: string;
  unit_price: number;
  current_stock: number;
  product_units?: AvailableUnit[];
};

type SaleItem = {
  _rowId: string;
  kitParentRowId?: string;
  product_id: string;
  name: string;
  sku: string | null;
  quantity: number;
  unit_price: number;
  stock: number; // available
  unit_ids: string[];
};

const PAYMENT_METHODS: Record<string, { label: string; icon: typeof Banknote }> = {
  CASH:     { label: "Efectivo",      icon: Banknote },
  TRANSFER: { label: "Transferencia", icon: Building2 },
  CARD:     { label: "Tarjeta",       icon: CreditCard },
  CHECK:    { label: "Cheque",        icon: FileCheck2 },
  OTHER:    { label: "Otro",          icon: HelpCircle },
};

const STATUS_CFG: Record<string, { label: string; color: string; icon: typeof CheckCircle2 }> = {
  COMPLETED: { label: "Completada",  color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20", icon: CheckCircle2 },
  CANCELLED: { label: "Cancelada",   color: "bg-muted text-muted-foreground border-border",    icon: XCircle },
  REFUNDED:  { label: "Reembolsada", color: "bg-amber-500/10 text-amber-500 border-amber-500/20",    icon: RotateCcw },
};


const PAGE_SIZE = 25;

export default function SalesPage() {
  const [supabase] = useState(() => createClient());
  const { profile } = useUserRole();
  const canWrite = profile ? hasMinRole(profile.role, "USER") : false;
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [items, setItems] = useState<SaleItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stockErrors, setStockErrors] = useState<Record<number, string>>({});
  const [page, setPage] = useState(0);
  const [clientForm, setClientForm] = useState({
    name: "",
    rut: "",
    email: "",
    phone: "",
    notes: "",
  });

  const fetchSales = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("sales")
      .select("*, sale_items (quantity, products (name))")
      .order("created_at", { ascending: false });
    if (error) setError(friendlyError(error.message));
    else setSales(data ?? []);
    setLoading(false);
  }, [supabase]);

  const fetchProducts = useCallback(async () => {
    const { data } = await supabase
      .from("products")
      .select("id, name, sku, brand, category, unit_price, current_stock, product_units(id, serial_number, lot_number, expiration_date, status)")
      .order("name");
    setProducts((data ?? []) as unknown as Product[]);
  }, [supabase]);

  const findDefaultHeatedTube = useCallback(
    (cpapBrand: string | null): Product | undefined => {
      const tubes = products.filter((p) => p.category === "TUBO_CALEFACCIONADO");
      if (tubes.length === 0) return undefined;
      if (cpapBrand) {
        const sameBrandInStock = tubes.find(
          (t) =>
            t.current_stock > 0 &&
            (t.brand ?? "").trim().toLowerCase() === cpapBrand.trim().toLowerCase()
        );
        if (sameBrandInStock) return sameBrandInStock;
      }
      return tubes.find((t) => t.current_stock > 0) ?? tubes[0];
    },
    [products]
  );

  useEffect(() => {
    fetchSales();
    fetchProducts();
  }, [fetchSales, fetchProducts]);

  // Soporta ?new=1 y ?fromQuote=<uuid>
  useEffect(() => {
    if (products.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const isNew = params.get("new") === "1";
    const fromQuoteId = params.get("fromQuote");
    if (isNew) {
      setShowModal(true);
      window.history.replaceState({}, "", "/dashboard/sales");
      return;
    }
    if (fromQuoteId) {
      window.history.replaceState({}, "", "/dashboard/sales");
      supabase
        .from("quotes")
        .select("client_name, client_rut, client_email, client_phone, notes, quote_number, quote_items(product_id, quantity, unit_price)")
        .eq("id", fromQuoteId)
        .maybeSingle()
        .then(({ data }) => {
          if (!data) return;
          setClientForm({
            name: data.client_name ?? "",
            rut: data.client_rut ?? "",
            email: data.client_email ?? "",
            phone: data.client_phone ?? "",
            notes: `Desde Cotización N° ${String(data.quote_number ?? "").padStart(4, "0")}${data.notes ? ` · ${data.notes}` : ""}`,
          });
          const quoteItems = (data.quote_items ?? []) as Array<{ product_id: string | null; quantity: number; unit_price: number }>;
          const quoteHasTube = quoteItems.some((qi) => {
            const p = products.find((pr) => pr.id === qi.product_id);
            return p?.category === "TUBO_CALEFACCIONADO";
          });
          const mapped: SaleItem[] = [];
          for (const qi of quoteItems) {
            if (!qi.product_id) continue;
            const prod = products.find((p) => p.id === qi.product_id);
            if (!prod) continue;
            const rowId = crypto.randomUUID();
            mapped.push({
              _rowId: rowId,
              product_id: prod.id,
              name: prod.name,
              sku: prod.sku,
              quantity: qi.quantity,
              unit_price: Number(qi.unit_price),
              stock: prod.current_stock,
              unit_ids: [],
            });
            if (prod.category === "CPAP" && !quoteHasTube) {
              const tube = findDefaultHeatedTube(prod.brand);
              if (tube) {
                mapped.push({
                  _rowId: crypto.randomUUID(),
                  kitParentRowId: rowId,
                  product_id: tube.id,
                  name: tube.name,
                  sku: tube.sku,
                  quantity: qi.quantity,
                  unit_price: 0,
                  stock: tube.current_stock,
                  unit_ids: [],
                });
              }
            }
          }
          setItems(mapped);
          setShowModal(true);
        });
    }
  }, [products, supabase, findDefaultHeatedTube]);

  // ── Filtered sales ────────────────────────────────────────────────────────
  const filtered = sales.filter((s) =>
    s.client_name.toLowerCase().includes(search.toLowerCase()) ||
    String(s.sale_number).includes(search)
  );
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  // ── Stats ─────────────────────────────────────────────────────────────────
  const todayStr = new Date().toDateString();
  const todaySales = sales.filter(
    (s) => s.status === "COMPLETED" && new Date(s.created_at).toDateString() === todayStr
  );
  const todayTotal = todaySales.reduce((a, s) => a + Number(s.total_amount), 0);
  const monthTotal = sales
    .filter((s) => {
      const d = new Date(s.created_at);
      const now = new Date();
      return s.status === "COMPLETED" && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    })
    .reduce((a, s) => a + Number(s.total_amount), 0);

  // ── Item management ───────────────────────────────────────────────────────
  function addItem() {
    setItems((prev) => [
      ...prev,
      {
        _rowId: crypto.randomUUID(),
        product_id: "",
        name: "",
        sku: null,
        quantity: 1,
        unit_price: 0,
        stock: 0,
        unit_ids: [],
      },
    ]);
  }

  function updateItem(idx: number, field: string, value: string | number) {
    setItems((prev) => {
      let updated = [...prev];
      const current = updated[idx];
      if (!current) return prev;

      if (field === "product_id") {
        const p = products.find((pr) => pr.id === value);
        if (p) {
          const nextRow: SaleItem = {
            ...current,
            product_id: p.id,
            name: p.name,
            sku: p.sku,
            quantity: current.quantity || 1,
            unit_price: current.kitParentRowId ? 0 : p.unit_price,
            stock: p.current_stock,
            unit_ids: [],
          };
          updated[idx] = nextRow;

          // Quitar tubo kit previo si este ítem ya no es CPAP (o cambió de CPAP)
          updated = updated.filter((it) => it.kitParentRowId !== current._rowId);

          // Si es un equipo CPAP, incluir automáticamente 1 tubo calefaccionado por unidad
          if (p.category === "CPAP" && !current.kitParentRowId) {
            const defaultTube = findDefaultHeatedTube(p.brand);
            if (defaultTube) {
              const newIdx = updated.findIndex((it) => it._rowId === current._rowId);
              updated.splice(newIdx + 1, 0, {
                _rowId: crypto.randomUUID(),
                kitParentRowId: current._rowId,
                product_id: defaultTube.id,
                name: defaultTube.name,
                sku: defaultTube.sku,
                quantity: nextRow.quantity,
                unit_price: 0,
                stock: defaultTube.current_stock,
                unit_ids: [],
              });
            }
          }
        }
      } else if (field === "quantity") {
        const nextQty = Math.max(1, Number(value));
        updated[idx] = { ...current, quantity: nextQty };
        // Sincronizar cantidad del tubo calefaccionado vinculado al kit CPAP
        updated = updated.map((it) =>
          it.kitParentRowId === current._rowId ? { ...it, quantity: nextQty } : it
        );
      } else if (field === "unit_price") {
        updated[idx] = { ...current, unit_price: Number(value) };
      }
      return updated;
    });
    setStockErrors((prev) => { const n = { ...prev }; delete n[idx]; return n; });
  }

  function removeItem(idx: number) {
    setItems((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      return prev.filter((it, i) => i !== idx && it.kitParentRowId !== target._rowId);
    });
    setStockErrors({});
  }

  function toggleItemUnit(idx: number, unitId: string) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const exists = it.unit_ids.includes(unitId);
        const nextIds = exists
          ? it.unit_ids.filter((id) => id !== unitId)
          : [...it.unit_ids, unitId];
        return {
          ...it,
          unit_ids: nextIds,
          quantity: Math.max(it.quantity, nextIds.length),
        };
      })
    );
  }

  // Prices are IVA-included — extract neto and IVA.
  const total = items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const subtotal = Math.round(total / 1.19);
  const tax = total - subtotal;

  function validateStock(): boolean {
    const errors: Record<number, string> = {};
    // Sum quantities per product in the current items
    const qtyByProduct: Record<string, number> = {};
    items.forEach((item, idx) => {
      qtyByProduct[item.product_id] = (qtyByProduct[item.product_id] ?? 0) + item.quantity;
      const available = item.stock;
      if (qtyByProduct[item.product_id] > available) {
        errors[idx] = `Stock insuficiente — disponible: ${available}`;
      }
    });
    setStockErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleDelete(sale: Sale) {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar la venta #${String(sale.sale_number).padStart(4, "0")}? Esta acción revertirá el stock automáticamente y no se puede deshacer.`)) {
      return;
    }

    setLoading(true);
    setError(null);

    const res = await deleteSale(sale.id);
    if (!res.ok) {
      setError(res.error);
    } else {
      await fetchSales();
      await fetchProducts();
    }

    setLoading(false);
  }

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (items.length === 0) { setError("Agrega al menos un producto."); return; }
    if (items.some(i => !i.product_id)) { setError("Por favor, selecciona un producto en todas las líneas."); return; }
    if (!validateStock()) { setError("Hay productos sin stock suficiente."); return; }

    setSaving(true);
    setError(null);

    const res = await createSale({
      client_name: clientForm.name,
      client_rut: clientForm.rut || null,
      client_email: clientForm.email || null,
      client_phone: clientForm.phone || null,
      payment_method: paymentMethod as "CASH" | "TRANSFER" | "CARD" | "CHECK" | "OTHER",
      notes: clientForm.notes || null,
      items: items.map((i) => ({
        product_id: i.product_id,
        quantity: i.quantity,
        unit_price: i.unit_price,
        unit_ids: i.unit_ids.length > 0 ? i.unit_ids : undefined,
      })),
    });

    if (!res.ok) {
      setError(res.error);
      setSaving(false);
      return;
    }

    setShowModal(false);
    setItems([]);
    setClientForm({ name: "", rut: "", email: "", phone: "", notes: "" });
    setPaymentMethod("CASH");
    await fetchSales();
    await fetchProducts();
    setSaving(false);
  }

  function handleExportCsv() {
    exportToCsv(
      `ventas-medstock-${new Date().toISOString().slice(0, 10)}.csv`,
      ["N° Venta", "Fecha", "Cliente", "RUT", "Método de pago", "Neto", "IVA", "Total", "Estado"],
      filtered.map((s) => [
        String(s.sale_number).padStart(4, "0"),
        new Date(s.created_at).toLocaleDateString("es-CL"),
        s.client_name,
        s.client_rut,
        PAYMENT_METHODS[s.payment_method]?.label ?? s.payment_method,
        s.subtotal,
        s.tax_amount,
        s.total_amount,
        STATUS_CFG[s.status]?.label ?? s.status,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Ventas</h1>
          <p className="text-muted-foreground mt-1">Registra ventas y descuenta el stock automáticamente</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExportCsv} className="gap-1.5">
            <Download className="w-4 h-4" />
            Exportar CSV
          </Button>
          {canWrite && (
            <Button
              onClick={() => {
                setItems([]);
                setClientForm({ name: "", rut: "", email: "", phone: "", notes: "" });
                setPaymentMethod("CASH");
                setError(null);
                setShowModal(true);
              }}
              className="gap-2"
            >
              <Plus className="w-4 h-4" />
              Nueva venta
            </Button>
          )}
        </div>
      </div>

      {error && !showModal && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-muted/20">
          <p className="text-xs text-muted-foreground font-medium">Total ventas</p>
          <p className="text-2xl font-bold mt-1">{sales.filter(s => s.status === "COMPLETED").length}</p>
        </Card>
        <Card className="p-4 bg-emerald-500/5 border-emerald-500/20">
          <p className="text-xs text-emerald-500 font-medium">Hoy</p>
          <p className="text-2xl font-bold text-emerald-500 mt-1">{todaySales.length}</p>
          <p className="text-xs text-emerald-500/60 mt-0.5">{formatCLP(todayTotal)}</p>
        </Card>
        <Card className="p-4 bg-blue-500/5 border-blue-500/20 col-span-2">
          <p className="text-xs text-blue-500 font-medium flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> Este mes
          </p>
          <p className="text-2xl font-bold text-blue-500 mt-1">{formatCLP(monthTotal)}</p>
        </Card>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Buscar por cliente o N° de venta..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          className="pl-9"
        />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>N°</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Productos</TableHead>
                <TableHead>Pago</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center">
                    <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center">
                    <ShoppingCart className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-50" />
                    <p className="text-muted-foreground text-sm">No hay ventas registradas.</p>
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((sale) => {
                  const cfg = STATUS_CFG[sale.status] ?? STATUS_CFG.COMPLETED;
                  const StatusIcon = cfg.icon;
                  const pm = PAYMENT_METHODS[sale.payment_method];
                  const PmIcon = pm?.icon ?? HelpCircle;
                  return (
                    <TableRow key={sale.id}>
                      <TableCell className="font-mono text-muted-foreground">
                        #{String(sale.sale_number).padStart(4, "0")}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{sale.client_name}</p>
                        {sale.client_rut && <p className="text-xs text-muted-foreground">{sale.client_rut}</p>}
                      </TableCell>
                      <TableCell>
                        {sale.sale_items?.length ? (
                          <div className="flex flex-col gap-1">
                            {sale.sale_items.map((item, i) => (
                              <span key={i} className="text-sm truncate max-w-[200px]" title={item.products?.name ?? ""}>
                                <span className="font-medium">{item.quantity}x</span> {item.products?.name ?? "Producto eliminado"}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Sin productos</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <PmIcon className="w-3.5 h-3.5" />
                          {pm?.label ?? sale.payment_method}
                        </span>
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold">{formatCLP(sale.total_amount)}</p>
                        <p className="text-xs text-muted-foreground">IVA: {formatCLP(sale.tax_amount)}</p>
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${cfg.color}`}>
                          <StatusIcon className="w-3.5 h-3.5" />
                          {cfg.label}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {new Date(sale.created_at).toLocaleDateString("es-CL")}
                      </TableCell>
                      <TableCell className="text-center">
                        {canWrite && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(sale)}
                            title="Eliminar venta y revertir stock"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} de {filtered.length}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page === 0}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages - 1}>
              Siguiente
            </Button>
          </div>
        </div>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="flex flex-col sm:max-w-3xl max-h-[90vh] p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b border-border shrink-0">
            <DialogTitle className="text-lg font-bold">Nueva Venta</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreate} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 min-h-0">
              {error && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}

              <div className="space-y-4 p-4 rounded-xl bg-muted/30 border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Datos del cliente</p>
                <ClientPicker
                  onSelect={(c) =>
                    setClientForm((prev) => ({
                      ...prev,
                      name: c.full_name,
                      rut: c.rut ?? "",
                      email: c.email ?? "",
                      phone: c.phone ?? "",
                    }))
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Nombre *</Label>
                    <Input
                      name="client_name"
                      required
                      value={clientForm.name}
                      onChange={(e) => setClientForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Nombre del cliente"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>RUT</Label>
                    <Input
                      name="client_rut"
                      value={clientForm.rut}
                      onChange={(e) => setClientForm((f) => ({ ...f, rut: e.target.value }))}
                      placeholder="12.345.678-9"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input
                      name="client_email"
                      type="email"
                      value={clientForm.email}
                      onChange={(e) => setClientForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="correo@ejemplo.cl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Teléfono</Label>
                    <Input
                      name="client_phone"
                      value={clientForm.phone}
                      onChange={(e) => setClientForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+56 9 1234 5678"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 p-4 rounded-xl bg-muted/30 border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Método de pago</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(PAYMENT_METHODS).map(([key, pm]) => {
                    const Icon = pm.icon;
                    const isSelected = paymentMethod === key;
                    return (
                      <Button
                        type="button"
                        key={key}
                        variant={isSelected ? "default" : "secondary"}
                        size="default"
                        onClick={() => setPaymentMethod(key)}
                        className="h-9 px-3.5 gap-2"
                      >
                        <Icon className="w-4 h-4" />
                        {pm.label}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">Productos *</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addItem}
                    disabled={products.filter(p => p.current_stock > 0).length === 0}
                    className="h-9 px-3 gap-1.5 text-[#0B6E64] border-[#CBE5E1] hover:bg-[#E6F4F1]"
                  >
                    <Plus className="w-4 h-4" />
                    Agregar línea
                  </Button>
                </div>

                {items.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground text-sm border border-dashed rounded-xl">
                    <ShoppingCart className="w-6 h-6 mx-auto mb-2 opacity-50" />
                    Agrega los productos de esta venta
                  </div>
                ) : (
                  <div className="space-y-3">
                    {items.map((item, idx) => (
                      <div
                        key={item._rowId}
                        className={`rounded-xl border p-3.5 space-y-3 ${
                          item.kitParentRowId
                            ? "ml-4 border-[#CBE5E1] bg-[#F2F9F8]"
                            : "bg-muted/20"
                        }`}
                      >
                        {item.kitParentRowId && (
                          <div className="flex items-center justify-between text-xs font-medium text-[#0B6E64]">
                            <span>↳ Incluido en kit CPAP (descuenta de inventario, $0 adicional)</span>
                          </div>
                        )}
                        <div className="flex flex-col gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Select
                              value={item.product_id}
                              onValueChange={(val) => updateItem(idx, "product_id", val as string)}
                            >
                              <SelectTrigger className="flex-1 min-w-0 h-9">
                                <SelectValue placeholder="Seleccionar producto...">
                                  {(val: string | null) => {
                                    if (!val) return "Seleccionar producto...";
                                    const p = products.find((pr) => pr.id === val);
                                    return p ? `${p.name}${p.sku ? ` [${p.sku}]` : ""}` : val;
                                  }}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {products.map((p) => (
                                  <SelectItem key={p.id} value={p.id} disabled={p.current_stock === 0}>
                                    {p.name}{p.sku ? ` [${p.sku}]` : ""} — Stock: {p.current_stock}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeItem(idx)}
                              title="Eliminar línea"
                              className="text-muted-foreground hover:text-destructive shrink-0 h-9 w-9"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>

                          <div className="grid grid-cols-3 gap-3 items-end">
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">Cantidad</Label>
                              <Input
                                type="number"
                                min="1"
                                max={item.stock}
                                value={item.quantity}
                                onChange={(e) => updateItem(idx, "quantity", e.target.value)}
                                className={`h-9 text-center ${stockErrors[idx] ? "border-destructive focus-visible:ring-destructive" : ""}`}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">Precio unit. (CLP)</Label>
                              <Input
                                type="number"
                                step="1"
                                min="0"
                                value={item.unit_price}
                                onChange={(e) => updateItem(idx, "unit_price", e.target.value)}
                                className="h-9 text-right"
                              />
                            </div>
                            <div className="space-y-1 text-right">
                              <span className="block text-xs text-muted-foreground">Subtotal</span>
                              <div className="h-9 flex items-center justify-end text-sm font-semibold tabular-nums text-foreground">
                                {formatCLP(item.quantity * item.unit_price)}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between px-0.5">
                          {stockErrors[idx] ? (
                            <p className="text-xs text-destructive flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5" />
                              {stockErrors[idx]}
                            </p>
                          ) : item.product_id ? (
                            <p className="text-xs text-muted-foreground">
                              Disponible: <span className={item.stock - item.quantity < 5 ? "text-amber-700 font-semibold" : "text-[#0B6E64] font-semibold"}>{item.stock - item.quantity}</span> unidades tras la venta
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">Seleccione un producto para ver el stock</p>
                          )}
                        </div>

                        {/* Selector de N° de Serie disponibles en bodega */}
                        {(() => {
                          const prod = products.find((p) => p.id === item.product_id);
                          const availUnits = (prod?.product_units ?? []).filter(
                            (u) => u.status === "IN_STOCK" && (u.serial_number || u.lot_number)
                          );
                          if (availUnits.length === 0) return null;
                          return (
                            <div className="border-t border-border/60 pt-2.5 space-y-1.5">
                              <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                                <Hash className="h-3.5 w-3.5 text-[#0B6E64]" />
                                Series / lotes disponibles (opcional — selecciona las unidades entregadas):
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {availUnits.map((u) => {
                                  const selected = item.unit_ids.includes(u.id);
                                  return (
                                    <button
                                      key={u.id}
                                      type="button"
                                      onClick={() => toggleItemUnit(idx, u.id)}
                                      className={`rounded-md border px-2.5 py-1 text-xs font-mono transition-colors ${
                                        selected
                                          ? "border-[#0B6E64] bg-[#0B6E64] text-white font-semibold"
                                          : "border-border bg-white text-foreground hover:border-[#0B6E64]"
                                      }`}
                                    >
                                      {u.serial_number ? `S/N: ${u.serial_number}` : `Lote: ${u.lot_number}`}
                                      {u.expiration_date ? ` · Venc ${u.expiration_date}` : ""}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {items.length > 0 && (
                <div className="p-4 rounded-xl bg-[#F2F9F8] border border-[#CBE5E1] space-y-1.5">
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>Neto (sin IVA)</span>
                    <span className="tabular-nums">{formatCLP(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-muted-foreground">
                    <span>IVA incluido (19%)</span>
                    <span className="tabular-nums">{formatCLP(tax)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold pt-2 border-t border-[#CBE5E1] mt-2">
                    <span>Total (IVA incluido)</span>
                    <span className="text-[#0B6E64] tabular-nums">{formatCLP(total)}</span>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Notas</Label>
                <Textarea
                  name="notes"
                  rows={2}
                  value={clientForm.notes}
                  onChange={(e) => setClientForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Observaciones de la venta..."
                  className="resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-border bg-[#F6F8FA] shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-sm text-muted-foreground">
                {items.length > 0 ? (
                  <span>
                    Total a cobrar:{" "}
                    <strong className="text-base text-[#0E1A22] tabular-nums">
                      {formatCLP(total)}
                    </strong>
                  </span>
                ) : (
                  <span>Agrega al menos un producto para confirmar</span>
                )}
              </div>
              <div className="flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowModal(false)}
                  className="h-10 px-5 text-sm font-medium"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={saving || items.length === 0}
                  className="h-10 px-6 text-sm font-semibold bg-[#0B6E64] hover:bg-[#095A52] text-white gap-2"
                >
                  {saving ? (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Confirmar Venta
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
