"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Users, Check } from "lucide-react";
import { Input } from "@/components/ui/input";

export type ClientOption = {
  id: string;
  full_name: string;
  rut: string | null;
  phone: string | null;
  email: string | null;
};

type Props = {
  onSelect: (client: ClientOption) => void;
};

export function ClientPicker({ onSelect }: Props) {
  const [supabase] = useState(() => createClient());
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    supabase
      .from("clients")
      .select("id, full_name, rut, phone, email")
      .order("full_name")
      .limit(200)
      .then(({ data }) => {
        if (data) setClients(data);
      });
  }, [supabase]);

  if (clients.length === 0) return null;

  const q = query.trim().toLowerCase();
  const matches = q
    ? clients
        .filter(
          (c) =>
            c.full_name.toLowerCase().includes(q) ||
            (c.rut?.toLowerCase().includes(q) ?? false) ||
            (c.phone?.toLowerCase().includes(q) ?? false)
        )
        .slice(0, 6)
    : clients.slice(0, 6);

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Users className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0B6E64]" />
          <Input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 160)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder="Autocompletar desde Clientes registrados (nombre o RUT)..."
            className="h-9 bg-[#F2F9F8] border-[#CBE5E1] pl-8 text-xs placeholder:text-[#4E616E]"
          />
        </div>
      </div>

      {open && matches.length > 0 && (
        <div className="absolute left-0 right-0 top-10 z-50 max-h-52 overflow-y-auto rounded-lg border border-border bg-white py-1 shadow-lg">
          {matches.map((c) => (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(c);
                setQuery(c.full_name);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#E6F4F1] transition-colors"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{c.full_name}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {[c.rut, c.phone, c.email].filter(Boolean).join(" · ") || "Sin datos adicionales"}
                </p>
              </div>
              <Check className="h-3.5 w-3.5 shrink-0 text-[#0B6E64] opacity-70" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
