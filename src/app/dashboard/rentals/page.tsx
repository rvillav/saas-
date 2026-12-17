"use client";

import { createRental, returnRental, deleteRental } from "@/app/actions/rentals";
import { createClient } from "@/lib/supabase/client";
import { useEffect, useState, useCallback } from "react";
import { useOrganization, useUserRole } from "@/components/RoleProvider";
import { orgOrFallback } from "@/lib/organization";
import { hasMinRole } from "@/lib/roles";
import { friendlyError } from "@/lib/errors";
import {
  KeyRound,
  Plus,
  X,
  Save,
  AlertCircle,
  User,
  Phone,
  Mail,
  RotateCcw,
  Clock,
  CheckCircle2,
  XCircle,
  Download,
  Eye,
  Trash2,
  MessageCircle,
  Hash,
} from "lucide-react";
import { downloadRentalPdf, previewRentalPdf } from "@/lib/pdf/generateRentalPdf";
import { exportToCsv } from "@/lib/exportCsv";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { ClientPicker } from "@/components/clients/ClientPicker";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Rental = {
  id: string;
  client_name: string;
  client_rut: string | null;
  client_phone: string | null;
  client_email: string | null;
  quantity: number;
  daily_rate: number;
  start_date: string;
  expected_return_date: string | null;
  actual_return_date: string | null;
  status: "ACTIVE" | "RETURNED" | "OVERDUE" | "CANCELLED";
  notes: string | null;
  serial_number?: string | null;
  created_at: string;
  products: { name: string } | null;
};

type RentalUnit = {
  id: string;
  serial_number: string | null;
  lot_number: string | null;
  status: string;
};

type Product = {
  id: string;
  name: string;
  unit_price: number;
  current_stock: number;
  product_units?: RentalUnit[];
};

const PAGE_SIZE = 25;

const statusConfig: Record<
  string,
  { label: string; color: string; icon: typeof Clock }
> = {
  ACTIVE: {
    label: "Activo",
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    icon: Clock,
  },
  RETURNED: {
    label: "Devuelto",
    color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    icon: CheckCircle2,
  },
  OVERDUE: {
    label: "Vencido",
    color: "bg-destructive/10 text-destructive border-destructive/20",
    icon: AlertCircle,
  },
  CANCELLED: {
    label: "Cancelado",
    color: "bg-muted text-muted-foreground border-border",
    icon: XCircle,
  },
};

export default function RentalsPage() {
  const [supabase] = useState(() => createClient());
  const { profile } = useUserRole();
  const canWrite = profile ? hasMinRole(profile.role, "USER") : false;
  const isAdmin = profile ? hasMinRole(profile.role, "ADMIN") : false;
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Rental | null>(null);
  const [filter, setFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const organization = orgOrFallback(useOrganization());
  const [page, setPage] = useState(0);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [clientForm, setClientForm] = useState({
    name: "",
    rut: "",
    phone: "",
    email: "",
  });

  const fetchRentals = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from("rentals")
      .select(`id, client_name, client_rut, client_phone, client_email, quantity, daily_rate, start_date, expected_return_date, actual_return_date, status, notes, serial_number, created_at, products (name)`)
      .order("created_at", { ascending: false });

    if (filter !== "ALL") {
      query = query.eq("status", filter);
    }

    const { data, error } = await query;
    if (error) setError(friendlyError(error.message));
    else setRentals((data as unknown as Rental[]) ?? []);
    setLoading(false);
  }, [supabase, filter]);

  const fetchProducts = useCallback(async () => {
    const { data } = await supabase
      .from("products")
      .select("id, name, unit_price, current_stock, product_units(id, serial_number, lot_number, status)")
      .order("name");
    setProducts((data ?? []) as unknown as Product[]);
  }, [supabase]);

  useEffect(() => {
    fetchRentals();
    fetchProducts();
  }, [fetchRentals, fetchProducts])

  const WEEKLY_RATE = 50000;

  function weeksBetween(start: string, end: string | null): number {
    const s = new Date(start);
    const e = end ? new Date(end) : new Date();
    const diff = Math.ceil(
      (e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24 * 7)
    );
    return Math.max(1, diff);
  }

  async function handleCreate(formData: FormData) {
    setSaving(true);
    setError(null);

    const res = await createRental({
      product_id: (formData.get("product_id") as string) || selectedProductId,
      client_name: clientForm.name || (formData.get("client_name") as string),
      client_rut: clientForm.rut || (formData.get("client_rut") as string) || null,
      client_phone: clientForm.phone || (formData.get("client_phone") as string) || null,
      client_email: clientForm.email || (formData.get("client_email") as string) || null,
      quantity: parseInt(formData.get("quantity") as string),
      weeks: parseInt(formData.get("weeks") as string),
      notes: (formData.get("notes") as string) || null,
      unit_id: selectedUnitId || null,
    });

    if (!res.ok) {
      setError(res.error);
    } else {
      setSelectedProductId("");
      setSelectedUnitId("");
      setClientForm({ name: "", rut: "", phone: "", email: "" });
      setShowModal(false);
      fetchRentals();
      fetchProducts();
    }
    setSaving(false);
  }

  function handleExportCsv() {
    exportToCsv(
      `arriendos-medstock-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Cliente", "RUT", "Teléfono", "Equipo", "N° Serie", "Cantidad", "Inicio", "Devolución esperada", "Estado"],
      rentals.map((r) => [
        r.client_name,
        r.client_rut,
        r.client_phone,
        r.products?.name ?? "Equipo",
        r.serial_number ?? "",
        r.quantity,
        r.start_date,
        r.expected_return_date ?? "",
        statusConfig[r.status]?.label ?? r.status,
      ])
    );
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);

    const res = await deleteRental(deleteTarget.id);
    setDeleting(false);

    if (!res.ok) {
      setError(res.error);
      setDeleteTarget(null);
      return;
    }
    setDeleteTarget(null);
    fetchRentals();
    fetchProducts();
  }

  async function handleReturn(rentalId: string) {
    setSaving(true);
    setError(null);

    const res = await returnRental(rentalId);

    if (!res.ok) {
      setError(res.error);
    } else {
      setShowReturnModal(null);
      fetchRentals();
      fetchProducts();
    }
    setSaving(false);
  }

  const activeCount = rentals.filter((r) => r.status === "ACTIVE").length;
  const overdueCount = rentals.filter((r) => r.status === "OVERDUE").length;
  const totalPages = Math.ceil(rentals.length / PAGE_SIZE);
  const paginated = rentals.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Arriendos</h1>
          <p className="text-muted-foreground mt-1">
            Gestión de arriendos de equipos médicos
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExportCsv} className="gap-1.5">
            <Download className="w-4 h-4" />
            Exportar CSV
          </Button>
          {canWrite && (
            <Button onClick={() => setShowModal(true)} className="gap-2">
              <Plus className="w-4 h-4" />
              Nuevo arriendo
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-muted/20">
          <p className="text-xs text-muted-foreground font-medium">Total</p>
          <p className="text-2xl font-bold mt-1">{rentals.length}</p>
        </Card>
        <Card className="p-4 bg-blue-500/5 border-blue-500/20">
          <p className="text-xs text-blue-500 font-medium">Activos</p>
          <p className="text-2xl font-bold text-blue-500 mt-1">{activeCount}</p>
        </Card>
        <Card className="p-4 bg-destructive/5 border-destructive/20">
          <p className="text-xs text-destructive font-medium">Vencidos</p>
          <p className="text-2xl font-bold text-destructive mt-1">{overdueCount}</p>
        </Card>
        <Card className="p-4 bg-emerald-500/5 border-emerald-500/20">
          <p className="text-xs text-emerald-500 font-medium">Devueltos</p>
          <p className="text-2xl font-bold text-emerald-500 mt-1">
            {rentals.filter((r) => r.status === "RETURNED").length}
          </p>
        </Card>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { key: "ALL", label: "Todos" },
          { key: "ACTIVE", label: "Activos" },
          { key: "OVERDUE", label: "Vencidos" },
          { key: "RETURNED", label: "Devueltos" },
          { key: "CANCELLED", label: "Cancelados" },
        ].map((tab) => (
          <Button
            key={tab.key}
            variant={filter === tab.key ? "default" : "secondary"}
            size="sm"
            onClick={() => { setFilter(tab.key); setPage(0); }}
            className="rounded-full"
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>Equipo</TableHead>
                <TableHead>Período</TableHead>
                <TableHead>Tarifa</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-center">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center">
                    <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
                  </TableCell>
                </TableRow>
              ) : rentals.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center">
                    <KeyRound className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-50" />
                    <p className="text-muted-foreground text-sm">
                      No hay arriendos registrados.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((rental) => {
                  const weeks = weeksBetween(rental.start_date, rental.actual_return_date ?? rental.expected_return_date);
                  const totalCost = weeks * rental.daily_rate;
                  const cfg = statusConfig[rental.status];
                  const StatusIcon = cfg.icon;

                  return (
                    <TableRow key={rental.id}>
                      <TableCell>
                        <p className="font-medium">{rental.client_name}</p>
                        {rental.client_rut && (
                          <p className="text-xs text-muted-foreground">{rental.client_rut}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{rental.products?.name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">x{rental.quantity}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm">
                          {new Date(rental.start_date).toLocaleDateString("es-CL")}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {rental.expected_return_date
                            ? `→ ${new Date(rental.expected_return_date).toLocaleDateString("es-CL")}`
                            : "Sin fecha límite"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">
                          ${rental.daily_rate.toLocaleString("es-CL")}/sem
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {weeks} sem = ${totalCost.toLocaleString("es-CL")}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${cfg.color}`}>
                          <StatusIcon className="w-3.5 h-3.5" />
                          {cfg.label}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              previewRentalPdf({
                                clientName: rental.client_name,
                                clientRut: rental.client_rut,
                                clientPhone: rental.client_phone,
                                clientEmail: rental.client_email,
                                productName: rental.products?.name ?? "Equipo",
                                serialNumber: rental.serial_number,
                                quantity: rental.quantity,
                                dailyRate: rental.daily_rate,
                                startDate: rental.start_date,
                                expectedReturnDate: rental.expected_return_date,
                                actualReturnDate: rental.actual_return_date,
                                status: rental.status,
                                notes: rental.notes,
                                organization,
                                createdAt: rental.created_at,
                              })
                            }
                            title="Ver PDF"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              downloadRentalPdf({
                                clientName: rental.client_name,
                                clientRut: rental.client_rut,
                                clientPhone: rental.client_phone,
                                clientEmail: rental.client_email,
                                productName: rental.products?.name ?? "Equipo",
                                serialNumber: rental.serial_number,
                                quantity: rental.quantity,
                                dailyRate: rental.daily_rate,
                                startDate: rental.start_date,
                                expectedReturnDate: rental.expected_return_date,
                                actualReturnDate: rental.actual_return_date,
                                status: rental.status,
                                notes: rental.notes,
                                organization,
                                createdAt: rental.created_at,
                              })
                            }
                            title="Descargar PDF"
                          >
                            <Download className="w-4 h-4" />
                          </Button>
                          {(rental.status === "ACTIVE" || rental.status === "OVERDUE") && rental.client_phone && (
                            <a
                              href={buildWhatsAppUrl(
                                rental.client_phone,
                                `Hola ${rental.client_name}, te recordamos el arriendo de ${rental.products?.name ?? "tu equipo"}${rental.serial_number ? ` (S/N: ${rental.serial_number})` : ""}${rental.expected_return_date ? ` con fecha de devolución ${rental.expected_return_date}` : ""}.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Recordar por WhatsApp"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-emerald-700 hover:bg-emerald-50 transition-colors"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                          {rental.status === "ACTIVE" && canWrite && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setShowReturnModal(rental.id)}
                              className="text-emerald-500 border-emerald-500/20 hover:bg-emerald-500/10 gap-1.5"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Devolver
                            </Button>
                          )}
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => { setError(null); setDeleteTarget(rental); }}
                              title="Eliminar arriendo"
                              className="text-destructive hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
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
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, rentals.length)} de {rentals.length}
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
        <DialogContent className="sm:max-w-[600px] max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nuevo Arriendo</DialogTitle>
          </DialogHeader>

          <form action={handleCreate} className="space-y-6 py-4">
            <div className="space-y-4 p-4 rounded-xl bg-muted/30 border">
              <p className="text-xs font-semibold text-muted-foreground">
                Datos del cliente
              </p>
              <ClientPicker
                onSelect={(c) =>
                  setClientForm({
                    name: c.full_name,
                    rut: c.rut ?? "",
                    phone: c.phone ?? "",
                    email: c.email ?? "",
                  })
                }
              />
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 sm:col-span-1 space-y-2">
                  <Label>Nombre *</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      name="client_name"
                      required
                      value={clientForm.name}
                      onChange={(e) => setClientForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Juan Pérez"
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 space-y-2">
                  <Label>RUT</Label>
                  <Input
                    name="client_rut"
                    value={clientForm.rut}
                    onChange={(e) => setClientForm((f) => ({ ...f, rut: e.target.value }))}
                    placeholder="12.345.678-9"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Teléfono</Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      name="client_phone"
                      value={clientForm.phone}
                      onChange={(e) => setClientForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+56 9 1234 5678"
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      name="client_email"
                      type="email"
                      value={clientForm.email}
                      onChange={(e) => setClientForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="email@ejemplo.cl"
                      className="pl-9"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4 p-4 rounded-xl bg-muted/30 border">
              <p className="text-xs font-semibold text-muted-foreground">
                Equipo y período
              </p>
              <div className="space-y-2">
                <Label>Equipo *</Label>
                <Select
                  name="product_id"
                  required
                  value={selectedProductId}
                  onValueChange={(v) => {
                    setSelectedProductId(v ?? "");
                    setSelectedUnitId("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar equipo...">
                      {(val: string | null) => {
                        if (!val) return "Seleccionar equipo...";
                        const p = products.find((pr) => pr.id === val);
                        return p ? p.name : val;
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} (Stock: {p.current_stock})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(() => {
                const chosen = products.find((p) => p.id === selectedProductId);
                const avail = (chosen?.product_units ?? []).filter(
                  (u) => u.status === "IN_STOCK" && (u.serial_number || u.lot_number)
                );
                if (avail.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-[#0B6E64]" />
                      Número de serie a entregar (se imprimirá en el contrato PDF)
                    </Label>
                    <Select value={selectedUnitId} onValueChange={(v) => setSelectedUnitId(v ?? "")}>
                      <SelectTrigger>
                        <SelectValue placeholder="Sin serie asignada (opcional)">
                          {(val: string | null) => {
                            if (!val) return "Sin serie asignada (opcional)";
                            const u = avail.find((x) => x.id === val);
                            return u ? (u.serial_number ? `S/N: ${u.serial_number}` : `Lote: ${u.lot_number}`) : val;
                          }}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Sin serie asignada</SelectItem>
                        {avail.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.serial_number ? `S/N: ${u.serial_number}` : `Lote: ${u.lot_number}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Cantidad *</Label>
                  <Input name="quantity" type="number" min="1" defaultValue="1" required />
                </div>
                <div className="space-y-2">
                  <Label>Semanas *</Label>
                  <Select name="weeks" required defaultValue="1">
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar..." />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((w) => (
                        <SelectItem key={w} value={String(w)}>
                          {w} semana{w > 1 ? "s" : ""} — ${(WEEKLY_RATE * w).toLocaleString("es-CL")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
                <p className="text-xs font-medium text-[#0B6E64]">
                  💰 Tarifa fija: <span className="font-semibold">${WEEKLY_RATE.toLocaleString("es-CL")}/semana</span> por equipo. La fecha de inicio es hoy y la devolución se calcula automáticamente.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notas</Label>
              <Textarea
                name="notes"
                rows={2}
                placeholder="Observaciones del arriendo..."
                className="resize-none"
              />
            </div>

            <DialogFooter className="mt-6">
              <Button type="button" variant="ghost" onClick={() => setShowModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-2" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                Crear Arriendo
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="w-5 h-5" />
              Eliminar arriendo
            </DialogTitle>
            <DialogDescription>
              ¿Seguro que deseas eliminar el arriendo de{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.client_name}
              </span>
              ?
              {deleteTarget && ["ACTIVE", "OVERDUE"].includes(deleteTarget.status) && (
                <span className="block mt-1 text-amber-500">
                  Este arriendo está activo — el stock del equipo se restaurará automáticamente.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {error}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
              className="gap-2"
            >
              {deleting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              {deleting ? "Eliminando…" : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!showReturnModal} onOpenChange={(open) => !open && setShowReturnModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center mx-auto mb-4 mt-2">
              <RotateCcw className="w-6 h-6 text-emerald-500" />
            </div>
            <DialogTitle className="text-center">Confirmar Devolución</DialogTitle>
            <DialogDescription className="text-center pt-2">
              ¿Confirmas que el equipo ha sido devuelto? El stock se restaurará automáticamente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-center mt-4">
            <Button variant="outline" onClick={() => setShowReturnModal(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => showReturnModal && handleReturn(showReturnModal)}
              disabled={saving}
              className="bg-emerald-500 hover:bg-emerald-600 text-white"
            >
              {saving ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                "Confirmar"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
