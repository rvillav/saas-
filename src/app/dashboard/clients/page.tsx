"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  createClientRecord,
  updateClientRecord,
  deleteClientRecord,
} from "@/app/actions/clients";
import { useUserRole } from "@/components/RoleProvider";
import { hasMinRole } from "@/lib/roles";
import { formatCLP, formatDate } from "@/lib/format";
import { exportToCsv } from "@/lib/exportCsv";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import {
  Users,
  Plus,
  Search,
  Pencil,
  Trash2,
  Download,
  MessageCircle,
  History,
  Save,
  AlertCircle,
  Phone,
  Mail,
} from "lucide-react";

type ClientRow = {
  id: string;
  full_name: string;
  rut: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
};

type ClientHistory = {
  sales: Array<{ id: string; sale_number: number; total_amount: number; created_at: string }>;
  rentals: Array<{
    id: string;
    status: string;
    start_date: string;
    expected_return_date: string | null;
    serial_number: string | null;
    products: { name: string } | null;
  }>;
  quotes: Array<{ id: string; quote_number: string; total_amount: number; status: string; created_at: string }>;
};

const EMPTY_FORM = {
  full_name: "",
  rut: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
};

export default function ClientsPage() {
  const [supabase] = useState(() => createClient());
  const { profile } = useUserRole();
  const canWrite = profile ? hasMinRole(profile.role, "USER") : false;
  const isAdmin = profile ? hasMinRole(profile.role, "ADMIN") : false;

  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Create/Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ClientRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // History modal
  const [historyClient, setHistoryClient] = useState<ClientRow | null>(null);
  const [history, setHistory] = useState<ClientHistory | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchClients = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await supabase
      .from("clients")
      .select("*")
      .order("full_name");
    if (err) setError(err.message);
    else setClients((data ?? []) as ClientRow[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError(null);
    setShowModal(true);
  }

  function openEdit(c: ClientRow) {
    setEditing(c);
    setForm({
      full_name: c.full_name,
      rut: c.rut ?? "",
      phone: c.phone ?? "",
      email: c.email ?? "",
      address: c.address ?? "",
      notes: c.notes ?? "",
    });
    setError(null);
    setShowModal(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      full_name: form.full_name,
      rut: form.rut || null,
      phone: form.phone || null,
      email: form.email || null,
      address: form.address || null,
      notes: form.notes || null,
    };
    const res = editing
      ? await updateClientRecord(editing.id, payload)
      : await createClientRecord(payload);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setShowModal(false);
    fetchClients();
  }

  async function handleDelete(c: ClientRow) {
    if (!window.confirm(`¿Eliminar al cliente "${c.full_name}"?`)) return;
    const res = await deleteClientRecord(c.id);
    if (!res.ok) setError(res.error);
    else fetchClients();
  }

  async function openHistory(c: ClientRow) {
    setHistoryClient(c);
    setHistory(null);
    setLoadingHistory(true);

    const filterCol = c.rut?.trim() ? "client_rut" : "client_name";
    const filterVal = c.rut?.trim() ? c.rut.trim() : c.full_name;

    const [salesRes, rentalsRes, quotesRes] = await Promise.all([
      supabase
        .from("sales")
        .select("id, sale_number, total_amount, created_at")
        .ilike(filterCol, filterVal)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("rentals")
        .select("id, status, start_date, expected_return_date, serial_number, products(name)")
        .ilike(filterCol, filterVal)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("quotes")
        .select("id, quote_number, total_amount, status, created_at")
        .ilike(filterCol, filterVal)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    setHistory({
      sales: (salesRes.data ?? []) as ClientHistory["sales"],
      rentals: (rentalsRes.data ?? []) as unknown as ClientHistory["rentals"],
      quotes: (quotesRes.data ?? []) as ClientHistory["quotes"],
    });
    setLoadingHistory(false);
  }

  const filtered = clients.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.full_name.toLowerCase().includes(q) ||
      (c.rut?.toLowerCase().includes(q) ?? false) ||
      (c.phone?.toLowerCase().includes(q) ?? false) ||
      (c.email?.toLowerCase().includes(q) ?? false)
    );
  });

  function handleExportCsv() {
    exportToCsv(
      `clientes-medstock-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Nombre", "RUT", "Teléfono", "Email", "Dirección", "Notas"],
      filtered.map((c) => [c.full_name, c.rut, c.phone, c.email, c.address, c.notes])
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes y pacientes"
        description="Directorio centralizado para autocompletar ventas, cotizaciones y arriendos"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleExportCsv} className="gap-1.5">
              <Download className="h-4 w-4" />
              Exportar CSV
            </Button>
            {canWrite && (
              <Button onClick={openCreate} className="gap-1.5">
                <Plus className="h-4 w-4" />
                Nuevo cliente
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total clientes"
          value={clients.length}
          icon={Users}
          tone="emerald"
        />
        <StatCard
          label="Con teléfono / WhatsApp"
          value={clients.filter((c) => Boolean(c.phone)).length}
          icon={Phone}
          tone="blue"
        />
        <StatCard
          label="Con correo registrado"
          value={clients.filter((c) => Boolean(c.email)).length}
          icon={Mail}
          tone="cyan"
        />
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre, RUT, teléfono o email..."
          className="bg-white pl-9"
        />
      </div>

      {error && !showModal && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs font-semibold text-muted-foreground">Cliente / Paciente</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">RUT</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">Contacto</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">Notas</TableHead>
                <TableHead className="text-right text-xs font-semibold text-muted-foreground">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    Cargando clientes…
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    No hay clientes registrados aún.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((c) => (
                  <TableRow key={c.id} className="hover:bg-muted/30">
                    <TableCell>
                      <p className="font-semibold text-sm text-foreground">{c.full_name}</p>
                      {c.address && (
                        <p className="text-xs text-muted-foreground truncate max-w-xs">{c.address}</p>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {c.rut || "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {c.phone && <div className="font-medium text-foreground">{c.phone}</div>}
                      {c.email && <div className="text-muted-foreground">{c.email}</div>}
                      {!c.phone && !c.email && "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                      {c.notes || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-[#0B6E64] hover:bg-[#E6F4F1]"
                          title="Ver historial"
                          onClick={() => openHistory(c)}
                        >
                          <History className="h-4 w-4" />
                        </Button>
                        {c.phone && (
                          <a
                            href={buildWhatsAppUrl(
                              c.phone,
                              `Hola ${c.full_name}, te escribimos respecto a tus equipos e insumos médicos.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Escribir por WhatsApp"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-emerald-700 hover:bg-emerald-50 transition-colors"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </a>
                        )}
                        {canWrite && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            title="Editar"
                            onClick={() => openEdit(c)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title="Eliminar"
                            onClick={() => handleDelete(c)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Modal Crear / Editar */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 py-2">
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="c_name">Nombre completo o razón social *</Label>
              <Input
                id="c_name"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Ej: Juan Pérez González"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="c_rut">RUT</Label>
                <Input
                  id="c_rut"
                  value={form.rut}
                  onChange={(e) => setForm({ ...form, rut: e.target.value })}
                  placeholder="12.345.678-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c_phone">Teléfono / WhatsApp</Label>
                <Input
                  id="c_phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+56 9 1234 5678"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="c_email">Correo electrónico</Label>
                <Input
                  id="c_email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="paciente@correo.cl"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c_address">Dirección</Label>
                <Input
                  id="c_address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Comuna / ciudad"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c_notes">Notas clínicas / equipo habitual</Label>
              <Input
                id="c_notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Ej: Usa mascarilla AirFit N20 talla M, presión 10 cmH2O"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setShowModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} className="gap-1.5">
                <Save className="h-4 w-4" />
                {saving ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Historial del cliente */}
      <Dialog
        open={!!historyClient}
        onOpenChange={(open) => !open && setHistoryClient(null)}
      >
        <DialogContent className="sm:max-w-[640px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-[#0B6E64]" />
              Ficha e historial: {historyClient?.full_name}
            </DialogTitle>
            {historyClient?.notes && (
              <p className="text-xs text-muted-foreground">{historyClient.notes}</p>
            )}
          </DialogHeader>

          {loadingHistory ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Cargando historial…</p>
          ) : history ? (
            <div className="space-y-5">
              <div>
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground">
                  Arriendos ({history.rentals.length})
                </h4>
                {history.rentals.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sin arriendos registrados.</p>
                ) : (
                  <div className="divide-y divide-border rounded-lg border">
                    {history.rentals.map((r) => (
                      <div key={r.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <p className="font-semibold text-foreground">
                            {r.products?.name ?? "Equipo"}
                            {r.serial_number && (
                              <span className="ml-2 font-mono text-[#0B6E64]">S/N: {r.serial_number}</span>
                            )}
                          </p>
                          <p className="text-muted-foreground">
                            Inicio: {formatDate(r.start_date)}
                            {r.expected_return_date ? ` · Devolución: ${formatDate(r.expected_return_date)}` : ""}
                          </p>
                        </div>
                        <Badge variant="outline" className="text-[10px]">
                          {r.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground">
                  Ventas ({history.sales.length})
                </h4>
                {history.sales.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sin ventas registradas.</p>
                ) : (
                  <div className="divide-y divide-border rounded-lg border">
                    {history.sales.map((s) => (
                      <div key={s.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <span>
                          Venta N° {String(s.sale_number).padStart(4, "0")} · {formatDate(s.created_at)}
                        </span>
                        <span className="font-semibold tabular-nums">{formatCLP(Number(s.total_amount))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground">
                  Cotizaciones ({history.quotes.length})
                </h4>
                {history.quotes.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sin cotizaciones registradas.</p>
                ) : (
                  <div className="divide-y divide-border rounded-lg border">
                    {history.quotes.map((q) => (
                      <div key={q.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <span>
                          {q.quote_number} · {formatDate(q.created_at)}
                        </span>
                        <span className="font-semibold tabular-nums">{formatCLP(Number(q.total_amount))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
