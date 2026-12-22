"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { updateDemoRequestStatus } from "@/app/actions/demo";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import {
  Sparkles,
  Mail,
  Phone,
  Building2,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type DemoStatus = "NEW" | "CONTACTED" | "WON" | "LOST";

type DemoRequest = {
  id: string;
  full_name: string;
  company: string;
  email: string;
  phone: string | null;
  company_type: string | null;
  message: string | null;
  status: DemoStatus;
  created_at: string;
};

const STATUS_META: Record<
  DemoStatus,
  { label: string; badgeClass: string }
> = {
  NEW: {
    label: "Nuevo",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  CONTACTED: {
    label: "Contactado",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  WON: {
    label: "Ganado",
    badgeClass: "bg-[#E6F4F1] text-[#0B6E64] border-[#CBE5E1]",
  },
  LOST: {
    label: "Perdido",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export function DemoRequestsPanel() {
  const [supabase] = useState(() => createClient());
  const [requests, setRequests] = useState<DemoRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<DemoStatus | "ALL">("ALL");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("demo_requests")
      .select(
        "id, full_name, company, email, phone, company_type, message, status, created_at"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setFeedback({ type: "error", text: error.message });
    } else {
      setRequests((data as DemoRequest[]) ?? []);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  async function handleStatusChange(id: string, nextStatus: DemoStatus) {
    setUpdatingId(id);
    setFeedback(null);
    const res = await updateDemoRequestStatus(id, nextStatus);
    if (!res.ok) {
      setFeedback({ type: "error", text: res.error });
    } else {
      setRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r))
      );
      setFeedback({
        type: "ok",
        text: `Estado actualizado a "${STATUS_META[nextStatus].label}".`,
      });
      setTimeout(() => setFeedback(null), 3000);
    }
    setUpdatingId(null);
  }

  const filtered =
    filter === "ALL"
      ? requests
      : requests.filter((r) => r.status === filter);

  const newCount = requests.filter((r) => r.status === "NEW").length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0B6E64]" />
              Solicitudes de demo
              {newCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800">
                  {newCount} nueva{newCount > 1 ? "s" : ""}
                </span>
              )}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Leads enviados desde la landing pública (visible solo para Super
              Administradores)
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { key: "ALL", label: `Todas (${requests.length})` },
                { key: "NEW", label: "Nuevas" },
                { key: "CONTACTED", label: "Contactadas" },
                { key: "WON", label: "Ganadas" },
                { key: "LOST", label: "Perdidas" },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.key}
                type="button"
                size="sm"
                variant={filter === tab.key ? "default" : "secondary"}
                onClick={() => setFilter(tab.key)}
                className="h-7 rounded-full text-xs"
              >
                {tab.label}
              </Button>
            ))}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={fetchRequests}
              title="Actualizar solicitudes"
              className="h-7 w-7"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {feedback && (
          <div
            className={`p-3 rounded-lg text-sm flex items-center gap-2 border ${
              feedback.type === "ok"
                ? "bg-[#E6F4F1] border-[#CBE5E1] text-[#0B6E64]"
                : "bg-destructive/10 border-destructive/20 text-destructive"
            }`}
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Contacto</TableHead>
                <TableHead>Empresa</TableHead>
                <TableHead>Mensaje</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No hay solicitudes de demo en este estado.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((req) => {
                  const meta = STATUS_META[req.status] ?? STATUS_META.NEW;
                  return (
                    <TableRow key={req.id}>
                      <TableCell>
                        <p className="font-medium text-sm text-foreground">
                          {req.full_name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-muted-foreground">
                          <a
                            href={`mailto:${req.email}`}
                            className="inline-flex items-center gap-1 hover:text-[#0B6E64] transition-colors"
                          >
                            <Mail className="w-3 h-3" />
                            {req.email}
                          </a>
                          {req.phone && (
                            <a
                              href={buildWhatsAppUrl(
                                req.phone,
                                `Hola ${req.full_name}, te contactamos de MedStock por tu solicitud de demo para ${req.company}.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#0B6E64] hover:underline font-medium"
                              title="Contactar por WhatsApp"
                            >
                              <Phone className="w-3 h-3" />
                              {req.phone}
                            </a>
                          )}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          {req.company}
                        </div>
                        {req.company_type && (
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {req.company_type}
                          </p>
                        )}
                      </TableCell>

                      <TableCell className="max-w-[260px]">
                        {req.message ? (
                          <p
                            className="text-xs text-muted-foreground line-clamp-2 flex items-start gap-1.5"
                            title={req.message}
                          >
                            <MessageSquare className="w-3 h-3 shrink-0 mt-0.5" />
                            <span>{req.message}</span>
                          </p>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>

                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(req.created_at).toLocaleDateString("es-CL")}
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-2 min-w-[140px]">
                          <Select
                            value={req.status}
                            onValueChange={(val) =>
                              val && handleStatusChange(req.id, val as DemoStatus)
                            }
                            disabled={updatingId === req.id}
                          >
                            <SelectTrigger
                              className={`h-8 text-xs font-semibold border ${meta.badgeClass}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(
                                ["NEW", "CONTACTED", "WON", "LOST"] as const
                              ).map((st) => (
                                <SelectItem key={st} value={st}>
                                  {STATUS_META[st].label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {updatingId === req.id && (
                            <div className="w-3.5 h-3.5 border-2 border-primary/30 border-t-primary rounded-full animate-spin shrink-0" />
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
      </CardContent>
    </Card>
  );
}
