"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signout } from "@/app/actions/auth";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Package,
  ArrowDownUp,
  KeyRound,
  FileText,
  ShoppingCart,
  LogOut,
  Menu,
  X,
  Shield,
  Inbox,
  ChevronDown,
  Wallet,
  Receipt,
  BarChart3,
  Clock,
  TrendingUp,
  PackagePlus,
  Users,
} from "lucide-react";
import { CommandPalette } from "@/components/dashboard/CommandPalette";
import { useState, useEffect } from "react";
import {
  RoleProvider,
  useUserRole,
  RoleBadge,
} from "@/components/RoleProvider";
import type { AppRole } from "@/lib/roles";
import { hasMinRole } from "@/lib/roles";
import { Logo } from "@/components/brand/Logo";
import { orgDisplayName } from "@/lib/organization";

/* ─── Types ──────────────────────────────────────────────────────────────── */

type NavLeaf = {
  kind: "leaf";
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  minRole?: AppRole;
};

type NavGroup = {
  kind: "group";
  label: string;
  icon: typeof LayoutDashboard;
  minRole?: AppRole;
  children: NavLeaf[];
};

type NavEntry = NavLeaf | NavGroup;

/* ─── Navigation Structure ───────────────────────────────────────────────── */

const navEntries: NavEntry[] = [
  {
    kind: "leaf",
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    kind: "group",
    label: "Inventario",
    icon: Package,
    children: [
      { kind: "leaf", label: "Compras", href: "/dashboard/purchases", icon: PackagePlus },
      { kind: "leaf", label: "Bodega", href: "/dashboard/products", icon: Package },
      { kind: "leaf", label: "Préstamos", href: "/dashboard/loans", icon: Clock },
      { kind: "leaf", label: "Solicitudes", href: "/dashboard/requests", icon: Inbox },
      { kind: "leaf", label: "Movimientos", href: "/dashboard/movements", icon: ArrowDownUp },
    ],
  },
  {
    kind: "group",
    label: "Comercial",
    icon: ShoppingCart,
    children: [
      { kind: "leaf", label: "Clientes", href: "/dashboard/clients", icon: Users },
      { kind: "leaf", label: "Ventas", href: "/dashboard/sales", icon: ShoppingCart },
      { kind: "leaf", label: "Cotizaciones", href: "/dashboard/quotes", icon: FileText },
      { kind: "leaf", label: "Arriendos", href: "/dashboard/rentals", icon: KeyRound },
      { kind: "leaf", label: "Gastos y Pagos", href: "/dashboard/expenses", icon: Receipt },
    ],
  },
  {
    kind: "group",
    label: "Caja",
    icon: Wallet,
    children: [
      { kind: "leaf", label: "Resumen de Caja", href: "/dashboard/cashbox", icon: BarChart3 },
      { kind: "leaf", label: "Movimientos de Caja", href: "/dashboard/cashbox/transactions", icon: Receipt },
    ],
  },
  {
    kind: "leaf",
    label: "Reportes",
    href: "/dashboard/reports",
    icon: TrendingUp,
  },
  {
    kind: "leaf",
    label: "Administración",
    href: "/dashboard/admin",
    icon: Shield,
    minRole: "ADMIN",
  },
];

function getBreadcrumb(pathname: string): { section?: string; page: string } {
  for (const entry of navEntries) {
    if (entry.kind === "leaf") {
      if (
        pathname === entry.href ||
        (entry.href !== "/dashboard" && pathname.startsWith(entry.href))
      ) {
        return { page: entry.label };
      }
    } else {
      for (const child of entry.children) {
        if (pathname === child.href || pathname.startsWith(child.href + "/")) {
          return { section: entry.label, page: child.label };
        }
      }
    }
  }
  return { page: "Dashboard" };
}

/* ─── NavLeafItem ─────────────────────────────────────────────────────── */

function NavLeafItem({
  item,
  pathname,
  indented,
  onClick,
}: {
  item: NavLeaf;
  pathname: string;
  indented?: boolean;
  onClick?: () => void;
}) {
  const isActive =
    pathname === item.href ||
    (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));

  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-lg text-sm font-medium transition-colors duration-150",
        indented ? "px-3.5 py-2 pl-10" : "px-3.5 py-2.5",
        isActive
          ? "bg-[#E6F4F1] text-[#0B6E64] font-semibold"
          : "text-[#4E616E] hover:bg-[#F1F5F7] hover:text-[#0E1A22]"
      )}
    >
      <item.icon className="h-4 w-4 shrink-0" />
      {item.label}
    </Link>
  );
}

/* ─── NavGroupItem ────────────────────────────────────────────────────── */

function NavGroupItem({
  group,
  pathname,
  userRole,
  onLeafClick,
}: {
  group: NavGroup;
  pathname: string;
  userRole?: AppRole;
  onLeafClick?: () => void;
}) {
  const visibleChildren = group.children.filter((child) => {
    if (!child.minRole) return true;
    if (!userRole) return false;
    return hasMinRole(userRole, child.minRole);
  });

  const anyChildActive = visibleChildren.some(
    (child) =>
      pathname === child.href ||
      (child.href !== "/dashboard" && pathname.startsWith(child.href + "/"))
  );

  const [open, setOpen] = useState(anyChildActive);

  useEffect(() => {
    if (anyChildActive && !open) setOpen(true);
  }, [anyChildActive]); // eslint-disable-line react-hooks/exhaustive-deps

  if (visibleChildren.length === 0) return null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors duration-150",
          anyChildActive
            ? "text-[#0B6E64] font-semibold"
            : "text-[#4E616E] hover:bg-[#F1F5F7] hover:text-[#0E1A22]"
        )}
      >
        <group.icon className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left">{group.label}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 transition-transform duration-150",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="mt-0.5 space-y-0.5 pb-1">
          {visibleChildren.map((child) => (
            <NavLeafItem
              key={child.href}
              item={child}
              pathname={pathname}
              indented
              onClick={onLeafClick}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── DashboardShell ─────────────────────────────────────────────────── */

function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { profile, organization, loading: roleLoading } = useUserRole();
  const initials = (profile?.full_name ?? "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  const visibleEntries = navEntries.filter((entry) => {
    if (!entry.minRole) return true;
    if (!profile) return false;
    return hasMinRole(profile.role, entry.minRole);
  });

  const crumb = getBreadcrumb(pathname);

  return (
    <div className="flex min-h-screen bg-[#F6F8FA] text-[#0E1A22]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-dvh w-64 flex-col border-r border-[#DCE3E8] bg-white transition-transform duration-200 lg:sticky",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 border-b border-[#E8EEF1] px-5 pb-4 pt-[calc(1rem_+_env(safe-area-inset-top))]">
          <Link href="/dashboard" aria-label="Ir al dashboard">
            <Logo size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="ml-auto text-[#526471] hover:text-[#0E1A22] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Organization & Role */}
        {profile && !roleLoading && (
          <div className="border-b border-[#E8EEF1] px-5 py-3.5">
            {organization && (
              <p className="truncate text-xs font-semibold text-[#526471]">
                {orgDisplayName(organization)}
              </p>
            )}
            <p className="mt-0.5 truncate text-sm font-semibold text-[#0E1A22]">
              {profile.full_name}
            </p>
            <div className="mt-2">
              <RoleBadge role={profile.role} />
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleEntries.map((entry) => {
            if (entry.kind === "leaf") {
              return (
                <NavLeafItem
                  key={entry.href}
                  item={entry}
                  pathname={pathname}
                  onClick={() => setSidebarOpen(false)}
                />
              );
            }
            return (
              <NavGroupItem
                key={entry.label}
                group={entry}
                pathname={pathname}
                userRole={profile?.role}
                onLeafClick={() => setSidebarOpen(false)}
              />
            );
          })}
        </nav>

        {/* Logout */}
        <div className="border-t border-[#E8EEF1] px-3 pb-[calc(1rem_+_env(safe-area-inset-bottom))] pt-3">
          <form action={signout}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#526471] transition-colors duration-150 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      {/* Main content */}
      <main className="relative flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-[#DCE3E8] bg-white/90 px-4 pb-3.5 pt-[calc(0.875rem_+_env(safe-area-inset-top))] backdrop-blur-md sm:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="text-[#4E616E] transition-colors hover:text-[#0E1A22] lg:hidden"
            aria-label="Abrir navegación"
          >
            <Menu className="h-6 w-6" />
          </button>

          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-sm">
            {crumb.section && (
              <>
                <span className="text-[#647885]">{crumb.section}</span>
                <span className="text-[#B8C5CE]">/</span>
              </>
            )}
            <span className="font-semibold text-[#0E1A22]">{crumb.page}</span>
          </div>

          <div className="flex-1" />

          <CommandPalette />

          {profile && (
            <div className="flex items-center gap-3">
              <div className="hidden text-right leading-tight sm:block">
                <p className="max-w-[220px] truncate text-sm font-semibold text-[#0E1A22]">
                  {profile.full_name}
                </p>
                {organization && (
                  <p className="max-w-[220px] truncate text-xs text-[#526471]">
                    {orgDisplayName(organization)}
                  </p>
                )}
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBE5E1] bg-[#E6F4F1] text-xs font-bold text-[#0B6E64]">
                {initials || "?"}
              </div>
            </div>
          )}
        </header>

        {/* Page content */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleProvider>
      <DashboardShell>{children}</DashboardShell>
    </RoleProvider>
  );
}
