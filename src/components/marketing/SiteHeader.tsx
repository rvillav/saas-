"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "#modulos", label: "Módulos" },
  { href: "#como-funciona", label: "Cómo funciona" },
  { href: "#seguridad", label: "Seguridad" },
  { href: "#preguntas", label: "Preguntas" },
];

export function SiteHeader({ isLoggedIn }: { isLoggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 pt-[env(safe-area-inset-top)] transition-colors duration-200",
        scrolled
          ? "border-b border-[#DCE3E8] bg-white/90 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="MedStock, inicio">
          <Logo size="md" />
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm font-medium text-[#4E616E] transition-colors duration-150 hover:text-[#0E1A22]"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-4 md:flex">
          <Link
            href={isLoggedIn ? "/dashboard" : "/login"}
            className="text-sm font-semibold text-[#0E1A22] transition-colors duration-150 hover:text-[#0B6E64]"
          >
            {isLoggedIn ? "Ir al panel" : "Ingresar"}
          </Link>
          <a
            href="#demo"
            className="rounded-lg bg-[#0B6E64] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#095A52]"
          >
            Solicitar demo
          </a>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="text-[#0E1A22] md:hidden"
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={open}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#DCE3E8] bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#334652] hover:bg-[#F1F5F7]"
              >
                {l.label}
              </a>
            ))}
            <Link
              href={isLoggedIn ? "/dashboard" : "/login"}
              className="rounded-lg px-3 py-2.5 text-sm font-semibold text-[#0E1A22] hover:bg-[#F1F5F7]"
            >
              {isLoggedIn ? "Ir al panel" : "Ingresar"}
            </Link>
            <a
              href="#demo"
              onClick={() => setOpen(false)}
              className="mt-2 rounded-lg bg-[#0B6E64] px-3 py-2.5 text-center text-sm font-semibold text-white"
            >
              Solicitar demo
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
