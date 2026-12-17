"use client";

import { createClient } from "@/lib/supabase/client";
import {
  createPurchaseInvoice,
  cancelPurchaseInvoice,
} from "@/app/actions/purchases";
import { useEffect, useState, useCallback, useRef } from "react";
import { useUserRole } from "@/components/RoleProvider";
import { hasMinRole } from "@/lib/roles";
import { friendlyError } from "@/lib/errors";
import {
  PackagePlus,
  Plus,
  X,
  Save,
  Trash2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Ban,
  FileInput,
  Building2,
  FileUp,
  QrCode,
  Hash,
  CheckCircle2,
  Truck,
  FileText,
  Download,
  Paperclip,
} from "lucide-react";
import { SiiBarcodeScanner } from "@/components/purchases/SiiBarcodeScanner";
import type {
  ParsedPurchaseInvoice,
  ParsedSiiTed,
  ParsedUnitTrace,
} from "@/lib/purchases/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatCLP } from "@/lib/format";
import { exportToCsv } from "@/lib/exportCsv";

/* ─── Types ──────────────────────────────────────────────────────────────── */

type ProductUnitRow = {
  id: string;
  serial_number: string | null;
  lot_number: string | null;
  expiration_date: string | null;
  status: string;
};

type InvoiceItem = {
  id: string;
  product_id: string;
  quantity: number;
  unit_purchase_price: number;
  supplier_code?: string | null;
  products: { name: string; sku: string | null; category: string } | null;
  product_units?: ProductUnitRow[];
};

type PurchaseInvoice = {
  id: string;
  invoice_number: string;
  supplier_name: string;
  supplier_rut: string | null;
  purchase_date: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  shipping_cost?: number;
  pdf_path?: string | null;
  status: string;
  notes: string | null;
  created_at: string;
  purchase_invoice_items: InvoiceItem[];
};

type LineItemUnit = ParsedUnitTrace & { _uid: string };

type LineItem = {
  _id: string;
  supplier_code: string;
  product_name: string;
  brand: string;
  category: string;
  quantity: number;
  unit_purchase_price: number;
  units: LineItemUnit[];
  showUnits?: boolean;
};

/* ─── Constants ─────────────────────────────────────────────────────────── */

const EMPTY_FORM = {
  invoice_number: "",
  supplier_name: "",
  supplier_rut: "",
  purchase_date: new Date().toISOString().split("T")[0],
  shipping_cost: 0,
  notes: "",
};

const BRANDS = ["ResMed", "Philips", "Yuwell", "Otros"] as const;

const CATEGORIES = [
  { key: "MASCARILLA", label: "Mascarilla" },
  { key: "CPAP", label: "CPAP" },
  { key: "TUBO_CALEFACCIONADO", label: "Tubo Calef." },
  { key: "OTROS", label: "Otros" },
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  MASCARILLA: "Mascarilla",
  CPAP: "CPAP",
  TUBO_CALEFACCIONADO: "Tubo Calef.",
  OTROS: "Otros",
};


const newLineItem = (): LineItem => ({
  _id: crypto.randomUUID(),
  supplier_code: "",
  product_name: "",
  brand: "ResMed",
  category: "MASCARILLA",
  quantity: 1,
  unit_purchase_price: 0,
  units: [],
  showUnits: false,
});

const newUnitRow = (): LineItemUnit => ({
  _uid: crypto.randomUUID(),
  serial_number: "",
  lot_number: "",
  expiration_date: "",
});

/* ─── Component ─────────────────────────────────────────────────────────── */

export default function PurchasesPage() {
  const { profile } = useUserRole();
  const supabase = createClient();
  const isAdmin = profile ? hasMinRole(profile.role, "ADMIN") : false;

  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [actionError, setActionError] = useState("");

  // Dialogs
  const [showCreate, setShowCreate] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseInvoice | null>(null);

  // Create form
  const [form, setForm] = useState(EMPTY_FORM);
  const [lineItems, setLineItems] = useState<LineItem[]>([newLineItem()]);
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // PDF & SII PDF417 import state
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const attachPdfInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [attachingInvoiceId, setAttachingInvoiceId] = useState<string | null>(null);
  const [uploadingPdfId, setUploadingPdfId] = useState<string | null>(null);
  const [parsingPdf, setParsingPdf] = useState(false);
  const [parseNotice, setParseNotice] = useState<{
    provider?: string;
    message: string;
    warnings?: string[];
    siiTotal?: number;
  } | null>(null);
  const [showScanner, setShowScanner] = useState(false);

  /* ── Data fetching ─────────────────────────────────────────── */

  const fetchData = useCallback(async () => {
    setLoading(true);
    setFetchError("");

    const invRes = await supabase
      .from("purchase_invoices")
      .select(
        `id, invoice_number, supplier_name, supplier_rut, purchase_date,
         subtotal, tax_amount, total_amount, shipping_cost, pdf_path, status, notes, created_at,
         purchase_invoice_items(
           id, product_id, quantity, unit_purchase_price, supplier_code,
           products(name, sku, category),
           product_units(id, serial_number, lot_number, expiration_date, status)
         )`
      )
      .order("created_at", { ascending: false });

    if (invRes.error) setFetchError(friendlyError(invRes.error.message));
    else setInvoices((invRes.data ?? []) as unknown as PurchaseInvoice[]);

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    fetchData();
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      openCreate();
      window.history.replaceState({}, "", "/dashboard/purchases");
    }
  }, [fetchData]);

  /* ── Create dialog helpers ─────────────────────────────────── */

  function openCreate() {
    setForm({
      ...EMPTY_FORM,
      purchase_date: new Date().toISOString().split("T")[0],
    });
    setLineItems([newLineItem()]);
    setActionError("");
    setParseNotice(null);
    setPendingPdfFile(null);
    setShowCreate(true);
  }

  function closeCreate() {
    setShowCreate(false);
    setActionError("");
    setParseNotice(null);
    setPendingPdfFile(null);
  }

  async function uploadInvoicePdf(invoiceId: string, file: File): Promise<string | null> {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/purchases/${invoiceId}/pdf`, {
      method: "POST",
      body: fd,
    });
    const json = (await res.json()) as { ok: boolean; error?: string };
    if (!res.ok || !json.ok) {
      return json.error ?? "No se pudo guardar el respaldo PDF.";
    }
    return null;
  }

  async function handleAttachExistingPdf(invoiceId: string, file: File) {
    setUploadingPdfId(invoiceId);
    setFetchError("");
    const err = await uploadInvoicePdf(invoiceId, file);
    setUploadingPdfId(null);
    setAttachingInvoiceId(null);
    if (attachPdfInputRef.current) attachPdfInputRef.current.value = "";
    if (err) {
      setFetchError(err);
      return;
    }
    fetchData();
  }

  async function handlePdfFile(file: File) {
    setActionError("");
    setParseNotice(null);
    setPendingPdfFile(file);
    setParsingPdf(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/purchases/parse-pdf", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: ParsedPurchaseInvoice;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) {
        setActionError(json.error ?? "No se pudo leer la factura PDF.");
        return;
      }

      const d = json.data;
      setForm((prev) => ({
        ...prev,
        supplier_name: d.supplier_name || prev.supplier_name,
        supplier_rut: d.supplier_rut || prev.supplier_rut,
        invoice_number: d.invoice_number || prev.invoice_number,
        purchase_date: d.purchase_date || prev.purchase_date,
        shipping_cost: d.shipping_cost || 0,
        notes: d.shipping_description
          ? `Incluye despacho: ${d.shipping_description}`
          : prev.notes,
      }));

      if (d.items.length > 0) {
        setLineItems(
          d.items.map((it) => ({
            _id: crypto.randomUUID(),
            supplier_code: it.supplier_code,
            product_name: it.product_name,
            brand: (BRANDS as readonly string[]).includes(it.brand) ? it.brand : "Otros",
            category: it.category,
            quantity: it.quantity,
            unit_purchase_price: it.unit_purchase_price,
            units: it.units.map((u) => ({
              _uid: crypto.randomUUID(),
              serial_number: u.serial_number,
              lot_number: u.lot_number,
              expiration_date: u.expiration_date,
            })),
            showUnits: it.units.length > 0,
          }))
        );
      }

      const serialCount = d.items.reduce(
        (acc, it) => acc + it.units.filter((u) => u.serial_number).length,
        0
      );
      setParseNotice({
        provider: d.provider,
        message:
          d.provider === "GENERIC"
            ? "Cabecera extraída desde PDF."
            : `Factura ${d.provider} leída: ${d.items.length} producto(s), ${serialCount} serie(s) detectadas.`,
        warnings: d.warnings,
        siiTotal: d.total_amount || undefined,
      });
    } catch {
      setActionError("Error de red al procesar el PDF.");
    } finally {
      setParsingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  }

  function handleSiiTedDecoded(ted: ParsedSiiTed) {
    setActionError("");
    setForm((prev) => ({
      ...prev,
      supplier_name: ted.supplier_name || prev.supplier_name,
      supplier_rut: ted.supplier_rut || prev.supplier_rut,
      invoice_number: ted.invoice_number || prev.invoice_number,
      purchase_date: ted.purchase_date || prev.purchase_date,
    }));
    setParseNotice((prev) => ({
      provider: prev?.provider ?? "SII PDF417",
      message: `Timbre SII leído — Factura N° ${ted.invoice_number} · Total SII: ${formatCLP(ted.total_amount)}${ted.first_item ? ` · 1er ítem: ${ted.first_item}` : ""}`,
      warnings: prev?.warnings,
      siiTotal: ted.total_amount || prev?.siiTotal,
    }));
  }

  function addLineItem() {
    setLineItems((prev) => [...prev, newLineItem()]);
  }

  function removeLineItem(id: string) {
    setLineItems((prev) => prev.filter((i) => i._id !== id));
  }

  function updateLineItem(
    id: string,
    field: keyof Omit<LineItem, "_id" | "units">,
    value: string | number | boolean
  ) {
    setLineItems((prev) =>
      prev.map((item) =>
        item._id === id ? { ...item, [field]: value } : item
      )
    );
  }

  function addUnitToItem(itemId: string) {
    setLineItems((prev) =>
      prev.map((item) =>
        item._id === itemId
          ? { ...item, showUnits: true, units: [...item.units, newUnitRow()] }
          : item
      )
    );
  }

  function updateItemUnit(
    itemId: string,
    uid: string,
    field: keyof ParsedUnitTrace,
    value: string
  ) {
    setLineItems((prev) =>
      prev.map((item) =>
        item._id === itemId
          ? {
              ...item,
              units: item.units.map((u) =>
                u._uid === uid ? { ...u, [field]: value } : u
              ),
            }
          : item
      )
    );
  }

  function removeItemUnit(itemId: string, uid: string) {
    setLineItems((prev) =>
      prev.map((item) =>
        item._id === itemId
          ? { ...item, units: item.units.filter((u) => u._uid !== uid) }
          : item
      )
    );
  }

  /* ── Computed totals ───────────────────────────────────────── */

  const itemsOnlyTotal = lineItems.reduce(
    (sum, i) => sum + i.quantity * i.unit_purchase_price,
    0
  );
  const itemsTotal = itemsOnlyTotal + (Number(form.shipping_cost) || 0);
  const itemsSubtotal = Math.round(itemsTotal / 1.19);
  const itemsTax = itemsTotal - itemsSubtotal;

  /* ── Handlers ──────────────────────────────────────────────── */

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setActionError("");

    const validItems = lineItems.filter((i) => i.product_name.trim() !== "");
    if (validItems.length === 0) {
      setActionError("Debe ingresar el nombre de al menos un producto.");
      return;
    }
    for (const item of validItems) {
      if (item.quantity < 1) {
        setActionError("La cantidad debe ser al menos 1 en todos los ítems.");
        return;
      }
    }

    setSaving(true);
    const result = await createPurchaseInvoice({
      invoice_number: form.invoice_number,
      supplier_name: form.supplier_name,
      supplier_rut: form.supplier_rut || null,
      purchase_date: form.purchase_date,
      shipping_cost: Number(form.shipping_cost) || 0,
      notes: form.notes || null,
      items: validItems.map((i) => ({
        supplier_code: i.supplier_code.trim(),
        product_name: i.product_name.trim(),
        brand: i.brand,
        category: i.category as "MASCARILLA" | "CPAP" | "TUBO_CALEFACCIONADO" | "OTROS",
        quantity: i.quantity,
        unit_purchase_price: i.unit_purchase_price,
        units: i.units
          .filter(
            (u) =>
              u.serial_number.trim() ||
              u.lot_number.trim() ||
              u.expiration_date.trim()
          )
          .map((u) => ({
            serial_number: u.serial_number.trim(),
            lot_number: u.lot_number.trim(),
            expiration_date: u.expiration_date.trim(),
          })),
      })),
    });
    if (!result.ok) {
      setSaving(false);
      setActionError(result.error);
      return;
    }

    if (pendingPdfFile && result.id) {
      const uploadErr = await uploadInvoicePdf(result.id, pendingPdfFile);
      if (uploadErr) {
        setFetchError(
          `La factura se registró correctamente, pero falló el respaldo del PDF: ${uploadErr}`
        );
      }
    }

    setSaving(false);
    closeCreate();
    fetchData();
  }

  async function handleCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    const result = await cancelPurchaseInvoice(cancelTarget.id);
    setCancelling(false);

    if (!result.ok) {
      setActionError(result.error);
      setCancelTarget(null);
      return;
    }
    setCancelTarget(null);
    fetchData();
  }

  /* ── Monthly stats ─────────────────────────────────────────── */

  const now = new Date();
  const thisMonthInvoices = invoices.filter((inv) => {
    const d = new Date(inv.created_at);
    return (
      inv.status === "CONFIRMED" &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    );
  });
  const monthTotal = thisMonthInvoices.reduce(
    (s, inv) => s + Number(inv.total_amount),
    0
  );
  const monthUnits = thisMonthInvoices.reduce(
    (s, inv) =>
      s + inv.purchase_invoice_items.reduce((q, it) => q + it.quantity, 0),
    0
  );

  /* ── Render ────────────────────────────────────────────────── */

  return (
    <div className="space-y-6">
      {/* ── Header ───────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5 text-foreground">
            <PackagePlus className="w-7 h-7 text-[#0B6E64]" />
            Facturas de compra
          </h1>
          <p className="text-muted-foreground mt-1">
            Registro de compras a proveedores y reposición de stock
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            onClick={() =>
              exportToCsv(
                `compras-medstock-${new Date().toISOString().slice(0, 10)}.csv`,
                ["N° Factura", "Fecha", "Proveedor", "RUT", "Despacho", "Neto", "IVA", "Total", "Estado"],
                invoices.map((inv) => [
                  inv.invoice_number,
                  inv.purchase_date,
                  inv.supplier_name,
                  inv.supplier_rut ?? "",
                  inv.shipping_cost ?? 0,
                  inv.subtotal,
                  inv.tax_amount,
                  inv.total_amount,
                  inv.status,
                ])
              )
            }
            className="gap-1.5"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </Button>
          {hasMinRole(profile?.role ?? "VIEWER", "USER") && (
            <Button onClick={openCreate} className="gap-2 shrink-0">
              <Plus className="w-4 h-4" />
              Nueva factura
            </Button>
          )}
        </div>
      </div>

      {/* ── Stats ────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            label: "Facturas del mes",
            value: thisMonthInvoices.length,
            tone: "bg-sky-50 text-sky-700 border-sky-200/80",
          },
          {
            label: "Invertido este mes",
            value: formatCLP(monthTotal),
            tone: "bg-[#E6F4F1] text-[#0B6E64] border-[#CBE5E1]",
          },
          {
            label: "Unidades recibidas",
            value: monthUnits,
            tone: "bg-amber-50 text-amber-700 border-amber-200/80",
          },
        ].map((stat) => (
          <Card key={stat.label} className="card-shine">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.label}
              </CardTitle>
              <div
                className={`w-9 h-9 rounded-lg border ${stat.tone} flex items-center justify-center`}
              >
                <PackagePlus className="w-4 h-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums tracking-tight">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Error global ─────────────────────────────────────── */}
      {(fetchError || actionError) && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {fetchError || actionError}
        </div>
      )}

      {/* ── Table ────────────────────────────────────────────── */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-3">
              <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
              <span className="text-muted-foreground text-sm">Cargando…</span>
            </div>
          ) : invoices.length === 0 ? (
            <div className="py-16 text-center">
              <FileInput className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">
                No hay facturas de compra registradas.
              </p>
              <p className="text-muted-foreground/60 text-xs mt-1">
                Crea la primera factura para comenzar a registrar compras.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>N° Factura</TableHead>
                  <TableHead>Proveedor</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-center">Productos</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => {
                  const isExpanded = expandedId === inv.id;
                  const totalUnits = inv.purchase_invoice_items.reduce(
                    (s, i) => s + i.quantity,
                    0
                  );

                  return (
                    <>
                      <TableRow
                        key={inv.id}
                        className="group cursor-pointer hover:bg-muted/30"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : inv.id)
                        }
                      >
                        {/* Expand toggle */}
                        <TableCell className="text-muted-foreground">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </TableCell>

                        {/* Invoice number */}
                        <TableCell className="font-mono font-semibold">
                          {inv.invoice_number}
                        </TableCell>

                        {/* Supplier */}
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span className="font-medium">{inv.supplier_name}</span>
                          </div>
                          {inv.supplier_rut && (
                            <p className="text-xs text-muted-foreground mt-0.5 ml-5">
                              RUT: {inv.supplier_rut}
                            </p>
                          )}
                        </TableCell>

                        {/* Date */}
                        <TableCell className="text-muted-foreground text-sm">
                          {new Date(inv.purchase_date + "T12:00:00").toLocaleDateString(
                            "es-CL"
                          )}
                        </TableCell>

                        {/* Units */}
                        <TableCell className="text-center text-sm text-muted-foreground">
                          {inv.purchase_invoice_items.length} ítem
                          {inv.purchase_invoice_items.length !== 1 ? "s" : ""}
                          {" · "}
                          {totalUnits} ud.
                        </TableCell>

                        {/* Total */}
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatCLP(Number(inv.total_amount))}
                        </TableCell>

                        {/* Status */}
                        <TableCell className="text-center">
                          {inv.status === "CONFIRMED" ? (
                            <Badge className="bg-[#E6F4F1] text-[#0B6E64] border-[#CBE5E1]">
                              Confirmada
                            </Badge>
                          ) : (
                            <Badge className="bg-red-50 text-red-700 border-red-200">
                              Anulada
                            </Badge>
                          )}
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-right">
                          <div
                            className="flex justify-end items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {inv.pdf_path && (
                              <a
                                href={`/api/purchases/${inv.id}/pdf`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Ver PDF de respaldo"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#0B6E64] hover:bg-[#E6F4F1] transition-colors"
                              >
                                <FileText className="w-4 h-4" />
                              </a>
                            )}
                            {isAdmin && inv.status === "CONFIRMED" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                                title="Anular factura"
                                onClick={() => {
                                  setActionError("");
                                  setCancelTarget(inv);
                                }}
                              >
                                <Ban className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>

                      {/* ── Expanded detail row ─────────────── */}
                      {isExpanded && (
                        <TableRow key={`${inv.id}-detail`} className="bg-muted/10">
                          <TableCell colSpan={8} className="py-0">
                            <div className="px-4 py-4 space-y-3">
                              {/* Meta & PDF backup bar */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {inv.notes ? (
                                  <p className="text-xs text-muted-foreground italic">
                                    Nota: {inv.notes}
                                  </p>
                                ) : (
                                  <span />
                                )}
                                <div className="flex items-center gap-2">
                                  {inv.pdf_path ? (
                                    <>
                                      <a
                                        href={`/api/purchases/${inv.id}/pdf`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 rounded-md border border-[#CBE5E1] bg-[#E6F4F1] px-2.5 py-1 text-xs font-medium text-[#0B6E64] hover:bg-[#D5ECE7] transition-colors"
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        Ver PDF
                                      </a>
                                      <a
                                        href={`/api/purchases/${inv.id}/pdf?download=1`}
                                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        Descargar
                                      </a>
                                    </>
                                  ) : (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={uploadingPdfId === inv.id}
                                      onClick={() => {
                                        setAttachingInvoiceId(inv.id);
                                        attachPdfInputRef.current?.click();
                                      }}
                                      className="h-7 gap-1.5 text-xs"
                                    >
                                      {uploadingPdfId === inv.id ? (
                                        <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                      ) : (
                                        <Paperclip className="w-3.5 h-3.5" />
                                      )}
                                      {uploadingPdfId === inv.id
                                        ? "Subiendo PDF…"
                                        : "Adjuntar respaldo PDF"}
                                    </Button>
                                  )}
                                </div>
                              </div>

                              {/* Items sub-table */}
                              <div className="rounded-lg border border-border/50 overflow-hidden">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr className="border-b border-border/50 bg-muted/20">
                                      <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">
                                        SKU
                                      </th>
                                      <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">
                                        Producto
                                      </th>
                                      <th className="text-left px-4 py-2 text-xs font-medium text-muted-foreground">
                                        Categoría
                                      </th>
                                      <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">
                                        Cant.
                                      </th>
                                      <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">
                                        Precio compra
                                      </th>
                                      <th className="text-right px-4 py-2 text-xs font-medium text-muted-foreground">
                                        Subtotal
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {inv.purchase_invoice_items.map((item) => {
                                      const prod = item.products as unknown as {
                                        name: string;
                                        sku: string | null;
                                        category: string;
                                      } | null;
                                      return (
                                        <tr
                                          key={item.id}
                                          className="border-b border-border/30 last:border-0 hover:bg-muted/10 align-top"
                                        >
                                          <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                                            <div>{prod?.sku ?? "—"}</div>
                                            {item.supplier_code && (
                                              <div className="text-[10px] text-slate-500">
                                                Prov: {item.supplier_code}
                                              </div>
                                            )}
                                          </td>
                                          <td className="px-4 py-2 font-medium">
                                            <div>{prod?.name ?? "Producto eliminado"}</div>
                                            {item.product_units && item.product_units.length > 0 && (
                                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                {item.product_units.map((u) => (
                                                  <span
                                                    key={u.id}
                                                    className="inline-flex items-center gap-1 rounded-md border border-[#CBE5E1] bg-[#E6F4F1] px-2 py-0.5 text-[11px] font-mono text-[#0B6E64]"
                                                  >
                                                    {u.serial_number && (
                                                      <span>S/N: {u.serial_number}</span>
                                                    )}
                                                    {u.lot_number && (
                                                      <span className="text-muted-foreground">
                                                        {u.serial_number ? "· " : ""}Lote: {u.lot_number}
                                                      </span>
                                                    )}
                                                    {u.expiration_date && (
                                                      <span className="text-amber-700">
                                                        · Venc: {u.expiration_date}
                                                      </span>
                                                    )}
                                                  </span>
                                                ))}
                                              </div>
                                            )}
                                          </td>
                                          <td className="px-4 py-2 text-muted-foreground text-xs">
                                            {CATEGORY_LABELS[prod?.category ?? ""] ??
                                              prod?.category ?? "—"}
                                          </td>
                                          <td className="px-4 py-2 text-right tabular-nums">
                                            {item.quantity}
                                          </td>
                                          <td className="px-4 py-2 text-right tabular-nums">
                                            {formatCLP(Number(item.unit_purchase_price))}
                                          </td>
                                          <td className="px-4 py-2 text-right tabular-nums font-medium">
                                            {formatCLP(
                                              item.quantity *
                                                Number(item.unit_purchase_price)
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                  <tfoot>
                                    {Number(inv.shipping_cost ?? 0) > 0 && (
                                      <tr className="bg-muted/15 border-t border-border/50">
                                        <td
                                          colSpan={5}
                                          className="px-4 py-2 text-right text-xs text-muted-foreground"
                                        >
                                          Despacho / Envío (IVA inc.)
                                        </td>
                                        <td className="px-4 py-2 text-right text-xs text-muted-foreground tabular-nums">
                                          {formatCLP(Number(inv.shipping_cost))}
                                        </td>
                                      </tr>
                                    )}
                                    <tr className="bg-muted/20 border-t border-border/50">
                                      <td
                                        colSpan={5}
                                        className="px-4 py-2 text-right text-xs text-muted-foreground"
                                      >
                                        Neto (sin IVA)
                                      </td>
                                      <td className="px-4 py-2 text-right text-xs text-muted-foreground tabular-nums">
                                        {formatCLP(Number(inv.subtotal))}
                                      </td>
                                    </tr>
                                    <tr className="bg-muted/20">
                                      <td
                                        colSpan={5}
                                        className="px-4 py-2 text-right text-xs text-muted-foreground"
                                      >
                                        IVA (19%)
                                      </td>
                                      <td className="px-4 py-2 text-right text-xs text-muted-foreground tabular-nums">
                                        {formatCLP(Number(inv.tax_amount))}
                                      </td>
                                    </tr>
                                    <tr className="bg-muted/30 border-t border-border/50">
                                      <td
                                        colSpan={5}
                                        className="px-4 py-2 text-right font-semibold text-sm"
                                      >
                                        Total IVA incluido
                                      </td>
                                      <td className="px-4 py-2 text-right font-bold tabular-nums">
                                        {formatCLP(Number(inv.total_amount))}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ── Create Dialog ─────────────────────────────────────── */}
      <Dialog open={showCreate} onOpenChange={(open) => !open && closeCreate()}>
        <DialogContent className="sm:max-w-[880px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PackagePlus className="w-5 h-5 text-[#0B6E64]" />
              Nueva Factura de Compra
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-6">
            {/* ── Carga automática: PDF o Timbre SII (PDF417) ── */}
            <div className="rounded-xl border border-dashed border-[#A6D3CD] bg-[#F2F9F8] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Carga automática de factura
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Sube el PDF de ISTEC o RespiLife para extraer productos, precios,
                    series, lotes y vencimientos automáticamente, o lee el timbre SII.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={parsingPdf}
                    onClick={() => pdfInputRef.current?.click()}
                    className="gap-1.5 border-[#0B6E64] bg-[#0B6E64] text-white hover:bg-[#095A52] hover:text-white"
                  >
                    {parsingPdf ? (
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <FileUp className="w-4 h-4" />
                    )}
                    {parsingPdf ? "Leyendo PDF…" : "Cargar PDF"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowScanner(true)}
                    className="gap-1.5 border-[#CFD9E0] bg-white text-[#0E1A22] hover:bg-[#EEF2F5]"
                  >
                    <QrCode className="w-4 h-4 text-[#0B6E64]" />
                    Leer código SII
                  </Button>
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handlePdfFile(file);
                    }}
                  />
                </div>
              </div>

              {pendingPdfFile && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-900">
                  <span className="flex items-center gap-1.5 truncate">
                    <Paperclip className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                    Respaldo PDF adjunto:{" "}
                    <span className="font-mono truncate">{pendingPdfFile.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingPdfFile(null)}
                    className="text-sky-700 hover:text-sky-950 shrink-0"
                    title="Quitar respaldo PDF"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {parseNotice && (
                <div className="rounded-lg border border-[#CBE5E1] bg-white px-3 py-2 text-xs text-[#0E1A22] space-y-1">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-[#0B6E64] shrink-0" />
                    <span>{parseNotice.message}</span>
                    {parseNotice.siiTotal ? (
                      <Badge
                        variant="outline"
                        className="ml-auto border-[#CBE5E1] bg-[#E6F4F1] text-[#0B6E64] text-[10px]"
                      >
                        Total factura: {formatCLP(parseNotice.siiTotal)}
                      </Badge>
                    ) : null}
                  </div>
                  {parseNotice.warnings?.map((w, idx) => (
                    <p key={idx} className="text-amber-700 pl-6">
                      • {w}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* ── Datos del proveedor ──────────────────────── */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground">
                Datos del proveedor
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                  <Label htmlFor="supplier_name">
                    Proveedor <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="supplier_name"
                    placeholder="Nombre del proveedor"
                    value={form.supplier_name}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, supplier_name: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="supplier_rut">RUT proveedor</Label>
                  <Input
                    id="supplier_rut"
                    placeholder="76.XXX.XXX-X"
                    value={form.supplier_rut}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, supplier_rut: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="invoice_number">
                    N° Factura <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="invoice_number"
                    placeholder="Ej: 58583"
                    value={form.invoice_number}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        invoice_number: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="purchase_date">
                    Fecha de compra <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="purchase_date"
                    type="date"
                    value={form.purchase_date}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        purchase_date: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="shipping_cost" className="flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-muted-foreground" />
                    Despacho / Envío (IVA inc.)
                  </Label>
                  <Input
                    id="shipping_cost"
                    type="number"
                    min={0}
                    step={1}
                    placeholder="$0"
                    value={form.shipping_cost || ""}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        shipping_cost: parseFloat(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="notes">Notas</Label>
                  <Input
                    id="notes"
                    placeholder="Observaciones opcionales…"
                    value={form.notes}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, notes: e.target.value }))
                    }
                  />
                </div>
              </div>
            </div>

            {/* ── Productos comprados ──────────────────────── */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  Productos comprados ({lineItems.length})
                </h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addLineItem}
                  className="gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar producto
                </Button>
              </div>

              {/* Line items header */}
              <div className="hidden sm:grid grid-cols-[105px_1fr_118px_64px_125px_32px] gap-2 px-2">
                <span className="text-xs text-muted-foreground">Marca</span>
                <span className="text-xs text-muted-foreground">Nombre producto</span>
                <span className="text-xs text-muted-foreground">Categoría</span>
                <span className="text-xs text-muted-foreground text-center">Cant.</span>
                <span className="text-xs text-muted-foreground text-right">
                  Compra (IVA inc.)
                </span>
                <span />
              </div>

              <div className="space-y-2.5">
                {lineItems.map((item) => {
                  const unitCount = item.units.filter(
                    (u) => u.serial_number || u.lot_number || u.expiration_date
                  ).length;

                  return (
                    <div
                      key={item._id}
                      className="rounded-lg border border-border/50 bg-muted/20 p-2.5 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-[105px_1fr_118px_64px_125px_32px] gap-2 items-center">
                        {/* Brand */}
                        <Select
                          value={item.brand}
                          onValueChange={(v) =>
                            updateLineItem(item._id, "brand", v ?? "ResMed")
                          }
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {BRANDS.map((b) => (
                              <SelectItem key={b} value={b}>
                                {b}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        {/* Product name */}
                        <Input
                          placeholder="Nombre del producto…"
                          className="h-9"
                          value={item.product_name}
                          onChange={(e) =>
                            updateLineItem(item._id, "product_name", e.target.value)
                          }
                        />

                        {/* Category */}
                        <Select
                          value={item.category}
                          onValueChange={(v) =>
                            updateLineItem(item._id, "category", v ?? "MASCARILLA")
                          }
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CATEGORIES.map((c) => (
                              <SelectItem key={c.key} value={c.key}>
                                {c.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        {/* Quantity */}
                        <Input
                          type="number"
                          min={1}
                          step={1}
                          placeholder="Cant."
                          className="h-9 text-center"
                          value={item.quantity}
                          onChange={(e) =>
                            updateLineItem(
                              item._id,
                              "quantity",
                              Math.max(1, parseInt(e.target.value) || 1)
                            )
                          }
                        />

                        {/* Unit purchase price (IVA inc.) */}
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          placeholder="$0"
                          className="h-9 text-right"
                          value={item.unit_purchase_price || ""}
                          onChange={(e) =>
                            updateLineItem(
                              item._id,
                              "unit_purchase_price",
                              parseFloat(e.target.value) || 0
                            )
                          }
                        />

                        {/* Remove */}
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => removeLineItem(item._id)}
                          disabled={lineItems.length === 1}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>

                      {/* Sub-bar: código proveedor + series / lotes */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/30">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          {item.supplier_code && (
                            <span className="font-mono rounded bg-white/5 px-1.5 py-0.5 text-[11px]">
                              Cód: {item.supplier_code}
                            </span>
                          )}
                          {item.unit_purchase_price > 0 && (
                            <span className="text-[11px]">
                              Neto aprox.: {formatCLP(Math.round(item.unit_purchase_price / 1.19))}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-[#0B6E64] hover:text-[#095A52] hover:bg-[#E6F4F1] gap-1"
                            onClick={() =>
                              updateLineItem(item._id, "showUnits", !item.showUnits)
                            }
                          >
                            <Hash className="w-3.5 h-3.5" />
                            {unitCount > 0
                              ? `Series / Lotes (${unitCount})`
                              : "Agregar serie / lote"}
                          </Button>
                          {item.showUnits && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => addUnitToItem(item._id)}
                            >
                              <Plus className="w-3 h-3" />
                              Unidad
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Editable units list */}
                      {item.showUnits && (
                        <div className="space-y-1.5 pt-1 pl-2 border-l-2 border-blue-500/30">
                          {item.units.length === 0 ? (
                            <div className="flex items-center justify-between text-xs text-muted-foreground py-1">
                              <span>Sin números de serie asignados aún.</span>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-7 text-xs gap-1"
                                onClick={() => addUnitToItem(item._id)}
                              >
                                <Plus className="w-3 h-3" />
                                Añadir serie
                              </Button>
                            </div>
                          ) : (
                            item.units.map((u, uIdx) => (
                              <div
                                key={u._uid}
                                className="grid grid-cols-1 sm:grid-cols-[24px_1fr_1fr_140px_28px] gap-1.5 items-center"
                              >
                                <span className="text-[11px] text-muted-foreground font-mono">
                                  #{uIdx + 1}
                                </span>
                                <Input
                                  placeholder="N° de Serie (ej. 2123241231999)"
                                  className="h-8 text-xs font-mono"
                                  value={u.serial_number}
                                  onChange={(e) =>
                                    updateItemUnit(
                                      item._id,
                                      u._uid,
                                      "serial_number",
                                      e.target.value
                                    )
                                  }
                                />
                                <Input
                                  placeholder="N° de Lote (opcional)"
                                  className="h-8 text-xs font-mono"
                                  value={u.lot_number}
                                  onChange={(e) =>
                                    updateItemUnit(
                                      item._id,
                                      u._uid,
                                      "lot_number",
                                      e.target.value
                                    )
                                  }
                                />
                                <Input
                                  type="date"
                                  title="Fecha de vencimiento"
                                  className="h-8 text-xs"
                                  value={u.expiration_date}
                                  onChange={(e) =>
                                    updateItemUnit(
                                      item._id,
                                      u._uid,
                                      "expiration_date",
                                      e.target.value
                                    )
                                  }
                                />
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() => removeItemUnit(item._id, u._uid)}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Totals summary */}
              {itemsTotal > 0 && (
                <div className="rounded-lg border border-border/50 bg-muted/10 p-3 space-y-1 text-sm">
                  {Number(form.shipping_cost) > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Despacho / Envío (IVA inc.)</span>
                      <span className="tabular-nums">
                        {formatCLP(Number(form.shipping_cost))}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground">
                    <span>Neto (sin IVA)</span>
                    <span className="tabular-nums">{formatCLP(itemsSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>IVA (19%)</span>
                    <span className="tabular-nums">{formatCLP(itemsTax)}</span>
                  </div>
                  <div className="flex justify-between font-semibold border-t border-border/50 pt-1 mt-1">
                    <span>Total IVA incluido</span>
                    <span className="tabular-nums text-[#0B6E64]">
                      {formatCLP(itemsTotal)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* ── Error / notice ───────────────────────────── */}
            {actionError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {actionError}
              </div>
            )}

            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#F2F9F8] border border-[#CBE5E1] text-[#0B6E64] text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Al guardar, el stock de cada producto se incrementará automáticamente y
              quedará registrado como movimiento de entrada.
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={closeCreate}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {saving ? "Guardando…" : "Registrar factura"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Cancel Confirmation Dialog ────────────────────────── */}
      <Dialog
        open={!!cancelTarget}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Ban className="w-5 h-5" />
              Anular factura
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 text-sm text-muted-foreground">
            <p>
              ¿Seguro que deseas anular la factura{" "}
              <span className="font-semibold text-foreground">
                {cancelTarget?.invoice_number}
              </span>{" "}
              de{" "}
              <span className="font-semibold text-foreground">
                {cancelTarget?.supplier_name}
              </span>
              ?
            </p>
            <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Esta acción revertirá el stock de todos los productos de esta
                factura y registrará movimientos de salida. No se puede deshacer.
              </span>
            </div>
            {actionError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {actionError}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setCancelTarget(null)}
              disabled={cancelling}
            >
              Mantener
            </Button>
            <Button
              variant="destructive"
              onClick={handleCancel}
              disabled={cancelling}
              className="gap-2"
            >
              {cancelling ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              {cancelling ? "Anulando…" : "Anular factura"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <input
        ref={attachPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && attachingInvoiceId) {
            handleAttachExistingPdf(attachingInvoiceId, file);
          }
        }}
      />

      <SiiBarcodeScanner
        open={showScanner}
        onClose={() => setShowScanner(false)}
        onDecoded={handleSiiTedDecoded}
      />
    </div>
  );
}
