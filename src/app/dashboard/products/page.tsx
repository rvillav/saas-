"use client";

import { createProduct, updateProduct, deleteProduct } from "@/app/actions/products";
import { createClient } from "@/lib/supabase/client";
import { useEffect, useState, useCallback } from "react";
import {
  Package,
  Plus,
  Search,
  X,
  Save,
  AlertCircle,
  Pencil,
  Trash2,
  Wind,
  Stethoscope,
  Thermometer,
  Layers,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Hash,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCLP } from "@/lib/format";

// ── Category config ──────────────────────────────────────────────────────────
const CATEGORIES = [
  {
    key: "MASCARILLA",
    label: "Mascarilla",
    color: "bg-violet-500/10 text-violet-500 border-violet-500/20",
    activeFilter: "bg-violet-500/20 text-violet-500 border-violet-500",
    icon: Wind,
  },
  {
    key: "CPAP",
    label: "CPAP",
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    activeFilter: "bg-blue-500/20 text-blue-500 border-blue-500",
    icon: Stethoscope,
  },
  {
    key: "TUBO_CALEFACCIONADO",
    label: "Tubo Calefaccionado",
    color: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    activeFilter: "bg-amber-500/20 text-amber-500 border-amber-500",
    icon: Thermometer,
  },
  {
    key: "OTROS",
    label: "Otros",
    color: "bg-slate-500/10 text-slate-500 border-slate-500/20",
    activeFilter: "bg-slate-500/20 text-slate-500 border-slate-500",
    icon: Layers,
  },
] as const;

type CategoryKey = (typeof CATEGORIES)[number]["key"];

function getCategoryConfig(key: string) {
  return CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[3];
}

// ── Types ────────────────────────────────────────────────────────────────────
type ProductUnit = {
  id: string;
  serial_number: string | null;
  lot_number: string | null;
  expiration_date: string | null;
  purchase_price: number;
  status: string;
  purchase_invoices: { invoice_number: string; supplier_name: string } | null;
};

type Product = {
  id: string;
  sku: string | null;
  brand: string | null;
  name: string;
  description: string | null;
  unit_price: number;
  purchase_price: number | null;
  current_stock: number;
  category: CategoryKey;
  product_units?: ProductUnit[];
};

type ModalMode = "create" | "edit";

const EMPTY_FORM = {
  sku: "",
  brand: "",
  name: "",
  description: "",
  unit_price: "",
  current_stock: "",
  category: "OTROS" as CategoryKey,
};

export default function ProductsPage() {
  const [supabase] = useState(() => createClient());
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("create");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unitsModalProduct, setUnitsModalProduct] = useState<Product | null>(null);

  // Sorting & Grouping states
  const [groupBy, setGroupBy] = useState<"NONE" | "CATEGORY" | "BRAND">("NONE");
  const [sortBy, setSortBy] = useState<keyof Product>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("products")
      .select(
        `*, product_units(id, serial_number, lot_number, expiration_date, purchase_price, status, purchase_invoices(invoice_number, supplier_name))`
      )
      .order("category")
      .order("name");
    if (error) setError(error.message);
    else setProducts((data ?? []) as unknown as Product[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  // ── Sorting handler ────────────────────────────────────────────────────────
  const handleSort = (column: keyof Product) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
  };

  // ── Render sortable header helper ──────────────────────────────────────────
  const renderSortableHeader = (column: keyof Product, label: string, align: "left" | "center" = "left") => {
    const isSorted = sortBy === column;
    return (
      <TableHead
        className={`cursor-pointer select-none hover:text-foreground hover:bg-muted/50 transition-colors ${
          align === "center" ? "text-center" : "text-left"
        }`}
        onClick={() => handleSort(column)}
      >
        <div className={`flex items-center gap-1.5 ${align === "center" ? "justify-center" : "justify-start"}`}>
          <span className="font-semibold text-xs uppercase tracking-wider">{label}</span>
          {isSorted ? (
            sortOrder === "asc" ? (
              <ArrowUp className="w-3.5 h-3.5 text-primary" />
            ) : (
              <ArrowDown className="w-3.5 h-3.5 text-primary" />
            )
          ) : (
            <ArrowUpDown className="w-3 h-3 text-muted-foreground/30" />
          )}
        </div>
      </TableHead>
    );
  };

  // ── Collapsible Groups Helpers ─────────────────────────────────────────────
  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [key]: prev[key] === false ? true : false,
    }));
  };

  const isExpanded = (key: string) => expandedGroups[key] !== false;

  // ── Filtering ─────────────────────────────────────────────────────────────
  const filtered = products.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku?.toLowerCase().includes(q) ?? false) ||
      (p.brand?.toLowerCase().includes(q) ?? false) ||
      (p.product_units?.some(
        (u) =>
          u.status !== "CANCELLED" &&
          ((u.serial_number?.toLowerCase().includes(q) ?? false) ||
            (u.lot_number?.toLowerCase().includes(q) ?? false))
      ) ?? false);
    const matchCat = filterCategory === "ALL" || p.category === filterCategory;
    return matchSearch && matchCat;
  });

  // ── Sorting Logic ─────────────────────────────────────────────────────────
  const sorted = [...filtered].sort((a, b) => {
    let valA = a[sortBy];
    let valB = b[sortBy];

    if (valA === null || valA === undefined) valA = "";
    if (valB === null || valB === undefined) valB = "";

    if (typeof valA === "string" && typeof valB === "string") {
      return sortOrder === "asc"
        ? valA.localeCompare(valB)
        : valB.localeCompare(valA);
    }

    if (typeof valA === "number" && typeof valB === "number") {
      return sortOrder === "asc" ? valA - valB : valB - valA;
    }

    const strA = String(valA).toLowerCase();
    const strB = String(valB).toLowerCase();
    return sortOrder === "asc"
      ? strA.localeCompare(strB)
      : strB.localeCompare(strA);
  });

  // ── Grouping Logic ────────────────────────────────────────────────────────
  type ProductGroup = {
    key: string;
    label: string;
    icon?: any;
    color?: string;
    products: Product[];
    totalStock: number;
    totalValue: number;
    totalCost: number;
  };

  const groups: ProductGroup[] = [];

  if (groupBy === "CATEGORY") {
    CATEGORIES.forEach((cat) => {
      const groupProducts = sorted.filter((p) => p.category === cat.key);
      if (groupProducts.length > 0) {
        const totalStock = groupProducts.reduce((sum, p) => sum + p.current_stock, 0);
        const totalValue = groupProducts.reduce((sum, p) => sum + p.unit_price * p.current_stock, 0);
        const totalCost = groupProducts.reduce((sum, p) => sum + (p.purchase_price ?? 0) * p.current_stock, 0);
        groups.push({
          key: cat.key,
          label: cat.label,
          icon: cat.icon,
          color: cat.color,
          products: groupProducts,
          totalStock,
          totalValue,
          totalCost,
        });
      }
    });
  } else if (groupBy === "BRAND") {
    const uniqueBrands = Array.from(new Set(sorted.map((p) => p.brand || "Sin Marca")));
    uniqueBrands.sort((a, b) => a.localeCompare(b));

    uniqueBrands.forEach((brand) => {
      const groupProducts = sorted.filter((p) => (p.brand || "Sin Marca") === brand);
      const totalStock = groupProducts.reduce((sum, p) => sum + p.current_stock, 0);
      const totalValue = groupProducts.reduce((sum, p) => sum + p.unit_price * p.current_stock, 0);
      const totalCost = groupProducts.reduce((sum, p) => sum + (p.purchase_price ?? 0) * p.current_stock, 0);
      
      groups.push({
        key: brand,
        label: brand,
        products: groupProducts,
        totalStock,
        totalValue,
        totalCost,
      });
    });
  }

  // ── Category counts ───────────────────────────────────────────────────────
  const counts = CATEGORIES.reduce<Record<string, number>>((acc, cat) => {
    acc[cat.key] = products.filter((p) => p.category === cat.key).length;
    return acc;
  }, {});

  // ── Inventory summary stats ───────────────────────────────────────────────
  const totalUnits = products.reduce((s, p) => s + p.current_stock, 0);
  const totalValue = products.reduce((s, p) => s + p.unit_price * p.current_stock, 0);
  const totalCost = products.reduce(
    (s, p) => s + (p.purchase_price ?? 0) * p.current_stock,
    0
  );

  // ── Modal helpers ─────────────────────────────────────────────────────────
  function openCreate() {
    setModalMode("create");
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setError(null);
    setShowModal(true);
  }

  function openEdit(product: Product) {
    setModalMode("edit");
    setEditingProduct(product);
    setForm({
      sku: product.sku ?? "",
      brand: product.brand ?? "",
      name: product.name,
      description: product.description ?? "",
      unit_price: String(product.unit_price),
      current_stock: String(product.current_stock),
      category: product.category,
    });
    setError(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setError(null);
  }

  async function handleDelete(product: Product) {
    if (!window.confirm(`¿Seguro que deseas eliminar "${product.name}"? Esta acción no se puede deshacer.`)) {
      return;
    }
    setLoading(true);
    setError(null);

    const res = await deleteProduct(product.id);
    if (!res.ok) {
      setError(res.error);
    } else {
      await fetchProducts();
    }
    setLoading(false);
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      sku: form.sku || null,
      brand: form.brand,
      name: form.name,
      description: form.description || null,
      unit_price: parseFloat(form.unit_price),
      current_stock: parseInt(form.current_stock),
      category: form.category,
    };

    if (modalMode === "create") {
      const res = await createProduct(payload);
      if (!res.ok) { setError(res.error); setSaving(false); return; }
    } else {
      if (!editingProduct) { setSaving(false); return; }
      const res = await updateProduct(editingProduct.id, payload);
      if (!res.ok) { setError(res.error); setSaving(false); return; }
    }

    closeModal();
    fetchProducts();
    setSaving(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Bodega</h1>
          <p className="text-muted-foreground mt-1">Gestiona el inventario activo y el catálogo</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="w-4 h-4" />
          Añadir a Bodega
        </Button>
      </div>

      {/* Inventory summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 bg-muted/20">
          <p className="text-xs text-muted-foreground font-medium">Productos distintos</p>
          <p className="text-2xl font-bold mt-1">{products.length}</p>
        </Card>
        <Card className="p-4 bg-blue-500/5 border-blue-500/20">
          <p className="text-xs text-blue-400 font-medium">Unidades en stock</p>
          <p className="text-2xl font-bold text-blue-400 mt-1">{totalUnits.toLocaleString("es-CL")}</p>
        </Card>
        <Card className="p-4 bg-amber-500/5 border-amber-500/20">
          <p className="text-xs text-amber-400 font-medium">Valor de compra</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">{formatCLP(totalCost)}</p>
          <p className="text-xs text-amber-400/60 mt-0.5">precio compra × stock</p>
        </Card>
        <Card className="p-4 bg-emerald-500/5 border-emerald-500/20">
          <p className="text-xs text-emerald-400 font-medium">Valor de venta</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{formatCLP(totalValue)}</p>
          <p className="text-xs text-emerald-400/60 mt-0.5">precio venta × stock</p>
        </Card>
      </div>

      {/* Category cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = filterCategory === cat.key;
          return (
            <button
              key={cat.key}
              onClick={() => setFilterCategory(isActive ? "ALL" : cat.key)}
              className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${
                isActive
                  ? cat.activeFilter
                  : "bg-card text-card-foreground hover:bg-muted/50 border-border"
              }`}
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                isActive ? "bg-current/10" : "bg-muted"
              }`}>
                <Icon className={`w-5 h-5 ${isActive ? "" : "text-muted-foreground"}`} />
              </div>
              <div>
                <p className={`text-xs font-semibold ${isActive ? "" : "text-muted-foreground"}`}>
                  {cat.label}
                </p>
                <p className={`text-xl font-bold ${isActive ? "" : ""}`}>
                  {counts[cat.key] ?? 0}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Search + active filter label + Grouping dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-1 items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre o SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {filterCategory !== "ALL" && (
            <Button
              variant="ghost"
              onClick={() => setFilterCategory("ALL")}
              className="gap-1.5 text-muted-foreground hover:text-foreground h-9"
            >
              <X className="w-3.5 h-3.5" />
              Limpiar filtro
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Label htmlFor="group-by" className="text-xs text-muted-foreground font-medium shrink-0">
            Agrupar por:
          </Label>
          <Select value={groupBy} onValueChange={(val) => setGroupBy(val as any)}>
            <SelectTrigger id="group-by" className="w-44 h-9 bg-card border-border">
              <SelectValue placeholder="Sin agrupar" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">Sin agrupar</SelectItem>
              <SelectItem value="CATEGORY">Categoría</SelectItem>
              <SelectItem value="BRAND">Marca</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {error && !showModal && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {/* Table / Grouped View */}
      {loading ? (
        <Card className="p-8 text-center border border-border bg-card/20">
          <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
          <p className="text-muted-foreground text-sm mt-3 font-medium">Cargando productos...</p>
        </Card>
      ) : sorted.length === 0 ? (
        <Card className="p-12 text-center border border-dashed border-border bg-card/25">
          <Package className="w-12 h-12 text-muted-foreground/60 mx-auto mb-3" />
          <p className="text-muted-foreground font-semibold text-sm">No se encontraron productos.</p>
          <p className="text-xs text-muted-foreground/60 mt-1">Prueba a cambiar los filtros de búsqueda o categoría.</p>
        </Card>
      ) : groupBy === "NONE" ? (
        <Card className="border border-border shadow-sm">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {renderSortableHeader("sku", "SKU")}
                  {renderSortableHeader("brand", "Marca")}
                  {renderSortableHeader("name", "Producto")}
                  {renderSortableHeader("category", "Categoría")}
                  {renderSortableHeader("unit_price", "Precio Unit.")}
                  {renderSortableHeader("current_stock", "Stock", "center")}
                  <TableHead className="text-center text-xs font-semibold uppercase tracking-wider">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((product) => {
                  const cat = getCategoryConfig(product.category);
                  const CatIcon = cat.icon;
                  return (
                    <TableRow key={product.id} className="group hover:bg-muted/20">
                      <TableCell className="font-mono text-muted-foreground text-xs">
                        {product.sku || "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {product.brand || "—"}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-sm">{product.name}</p>
                        {product.description && (
                          <p className="text-xs text-muted-foreground mt-0.5 max-w-xs truncate">
                            {product.description}
                          </p>
                        )}
                        {(() => {
                          const activeUnits = (product.product_units ?? []).filter(
                            (u) => u.status !== "CANCELLED"
                          );
                          if (activeUnits.length === 0) return null;
                          return (
                            <button
                              type="button"
                              onClick={() => setUnitsModalProduct(product)}
                              className="mt-1 inline-flex items-center gap-1 rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-medium text-blue-300 hover:bg-blue-500/20 transition-colors"
                            >
                              <Hash className="w-3 h-3" />
                              {activeUnits.length}{" "}
                              {activeUnits.length === 1 ? "serie / lote" : "series / lotes"}
                            </button>
                          );
                        })()}
                      </TableCell>
                      <TableCell>
                        <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${cat.color}`}>
                          <CatIcon className="w-3 h-3" />
                          {cat.label}
                        </div>
                      </TableCell>
                      <TableCell className="font-medium text-sm">
                        <div>
                          {Number(product.unit_price).toLocaleString("es-CL", {
                            style: "currency",
                            currency: "CLP",
                          })}
                        </div>
                        {product.purchase_price !== null && Number(product.purchase_price) > 0 && (
                          <div className="text-[11px] font-normal text-muted-foreground">
                            Compra: {formatCLP(Number(product.purchase_price))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <div
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                            product.current_stock <= 5
                              ? "bg-destructive/10 text-destructive border border-destructive/20"
                              : product.current_stock <= 20
                              ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                              : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                          }`}
                        >
                          {product.current_stock}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 hover:bg-muted"
                            onClick={() => openEdit(product)}
                            title="Editar"
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() => handleDelete(product)}
                            title="Eliminar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const isGrpExpanded = isExpanded(group.key);
            const GroupIcon = group.icon;
            
            return (
              <div key={group.key} className="space-y-2">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="w-full flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border bg-card hover:bg-muted/30 border-border transition-all text-left gap-3 focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <div className="flex items-center gap-3">
                    <div className="text-muted-foreground shrink-0">
                      {isGrpExpanded ? (
                        <ChevronDown className="w-5 h-5 transition-transform" />
                      ) : (
                        <ChevronRight className="w-5 h-5 transition-transform" />
                      )}
                    </div>
                    {GroupIcon && (
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${group.color || "bg-muted"}`}>
                        <GroupIcon className="w-4.5 h-4.5" />
                      </div>
                    )}
                    <div>
                      <h3 className="font-bold text-base flex items-center gap-2 flex-wrap">
                        {group.label}
                        <Badge variant="secondary" className="px-2 py-0 text-xs font-normal">
                          {group.products.length} {group.products.length === 1 ? "producto" : "productos"}
                        </Badge>
                      </h3>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-6 text-sm text-muted-foreground flex-wrap sm:flex-nowrap">
                    <div>
                      <span className="text-xs font-medium text-muted-foreground/60 block">Unidades</span>
                      <span className="font-bold text-foreground">{group.totalStock.toLocaleString("es-CL")}</span>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-muted-foreground/60 block">Valor compra</span>
                      <span className="font-bold text-foreground">{formatCLP(group.totalCost)}</span>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-muted-foreground/60 block">Valor venta</span>
                      <span className="font-bold text-foreground text-emerald-500">{formatCLP(group.totalValue)}</span>
                    </div>
                  </div>
                </button>

                {isGrpExpanded && (
                  <Card className="ml-0 sm:ml-4 overflow-hidden border border-border/80 shadow-sm">
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {renderSortableHeader("sku", "SKU")}
                            {renderSortableHeader("brand", "Marca")}
                            {renderSortableHeader("name", "Producto")}
                            {renderSortableHeader("category", "Categoría")}
                            {renderSortableHeader("unit_price", "Precio Unit.")}
                            {renderSortableHeader("current_stock", "Stock", "center")}
                            <TableHead className="text-center text-xs font-semibold uppercase tracking-wider">Acciones</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {group.products.map((product) => {
                            const cat = getCategoryConfig(product.category);
                            const CatIcon = cat.icon;
                            return (
                              <TableRow key={product.id} className="group hover:bg-muted/20">
                                <TableCell className="font-mono text-muted-foreground text-xs">
                                  {product.sku || "—"}
                                </TableCell>
                                <TableCell className="text-sm">
                                  {product.brand || "—"}
                                </TableCell>
                                <TableCell>
                                  <p className="font-medium text-sm">{product.name}</p>
                                  {product.description && (
                                    <p className="text-xs text-muted-foreground mt-0.5 max-w-xs truncate">
                                      {product.description}
                                    </p>
                                  )}
                                  {(() => {
                                    const activeUnits = (product.product_units ?? []).filter(
                                      (u) => u.status !== "CANCELLED"
                                    );
                                    if (activeUnits.length === 0) return null;
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => setUnitsModalProduct(product)}
                                        className="mt-1 inline-flex items-center gap-1 rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-medium text-blue-300 hover:bg-blue-500/20 transition-colors"
                                      >
                                        <Hash className="w-3 h-3" />
                                        {activeUnits.length}{" "}
                                        {activeUnits.length === 1 ? "serie / lote" : "series / lotes"}
                                      </button>
                                    );
                                  })()}
                                </TableCell>
                                <TableCell>
                                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${cat.color}`}>
                                    <CatIcon className="w-3 h-3" />
                                    {cat.label}
                                  </div>
                                </TableCell>
                                <TableCell className="font-medium text-sm">
                                  <div>
                                    {Number(product.unit_price).toLocaleString("es-CL", {
                                      style: "currency",
                                      currency: "CLP",
                                    })}
                                  </div>
                                  {product.purchase_price !== null && Number(product.purchase_price) > 0 && (
                                    <div className="text-[11px] font-normal text-muted-foreground">
                                      Compra: {formatCLP(Number(product.purchase_price))}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="text-center">
                                  <div
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                                      product.current_stock <= 5
                                        ? "bg-destructive/10 text-destructive border border-destructive/20"
                                        : product.current_stock <= 20
                                        ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                                        : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                                    }`}
                                  >
                                    {product.current_stock}
                                  </div>
                                </TableCell>
                                <TableCell className="text-center">
                                  <div className="flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 hover:bg-muted"
                                      onClick={() => openEdit(product)}
                                      title="Editar"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                      onClick={() => handleDelete(product)}
                                      title="Eliminar"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </Card>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {modalMode === "create" ? "Añadir a Bodega" : "Editar Ítem Bodega"}
            </DialogTitle>
            {modalMode === "edit" && editingProduct && (
              <p className="text-xs text-muted-foreground mt-1">
                ID: <span className="font-mono">{editingProduct.id.slice(0, 8)}…</span>
              </p>
            )}
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-4">
            {error && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Category picker */}
            <div>
              <Label className="mb-2 block">Categoría *</Label>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const isSelected = form.category === cat.key;
                  return (
                    <button
                      type="button"
                      key={cat.key}
                      onClick={() => setForm({ ...form, category: cat.key })}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-sm font-medium transition-all text-left ${
                        isSelected
                          ? cat.activeFilter
                          : "bg-muted/30 border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SKU + Brand */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sku">SKU</Label>
                <Input
                  id="sku"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="MED-001"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="brand">Marca *</Label>
                <Select value={form.brand} onValueChange={(val) => setForm({ ...form, brand: val || "" })}>
                  <SelectTrigger id="brand">
                    <SelectValue placeholder="Seleccionar marca...">
                      {(val) => val || "Seleccionar marca..."}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ResMed">ResMed</SelectItem>
                    <SelectItem value="Philips">Philips</SelectItem>
                    <SelectItem value="Yuwell">Yuwell</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Name */}
            <div className="space-y-2">
              <Label htmlFor="name">Nombre del Producto *</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                placeholder="Mascarilla Nasal"
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Descripción</Label>
              <textarea
                id="description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={2}
                placeholder="Descripción del producto..."
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-none"
              />
            </div>

            {/* Price + Stock */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="unit_price">Precio (IVA incl.) *</Label>
                <Input
                  id="unit_price"
                  value={form.unit_price}
                  onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                  type="number"
                  step="1"
                  min="0"
                  required
                  placeholder="0"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="current_stock">
                  {modalMode === "create" ? "Stock Inicial *" : "Stock Actual *"}
                </Label>
                <Input
                  id="current_stock"
                  value={form.current_stock}
                  onChange={(e) => setForm({ ...form, current_stock: e.target.value })}
                  type="number"
                  min="0"
                  required
                  placeholder="0"
                />
              </div>
            </div>

            {modalMode === "edit" && (
              <p className="text-xs text-amber-500 flex items-center gap-1.5 mt-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                Ajustar el stock aquí no registra un movimiento. Usa el módulo de Movimientos para trazabilidad.
              </p>
            )}

            <DialogFooter className="mt-6">
              <Button type="button" variant="ghost" onClick={closeModal}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-2" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {modalMode === "create" ? "Guardar" : "Actualizar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Series / Lotes Dialog */}
      <Dialog
        open={!!unitsModalProduct}
        onOpenChange={(open) => !open && setUnitsModalProduct(null)}
      >
        <DialogContent className="sm:max-w-[680px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Hash className="w-5 h-5 text-blue-400" />
              Series, Lotes y Vencimientos
            </DialogTitle>
            {unitsModalProduct && (
              <p className="text-xs text-muted-foreground">
                {unitsModalProduct.brand ? `${unitsModalProduct.brand} · ` : ""}
                {unitsModalProduct.name} ({unitsModalProduct.sku ?? "Sin SKU"})
              </p>
            )}
          </DialogHeader>

          {unitsModalProduct && (
            <div className="rounded-lg border border-border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">N° Serie</TableHead>
                    <TableHead className="text-xs">Lote</TableHead>
                    <TableHead className="text-xs">Vencimiento</TableHead>
                    <TableHead className="text-xs text-right">Valor compra</TableHead>
                    <TableHead className="text-xs">Factura</TableHead>
                    <TableHead className="text-xs">Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(unitsModalProduct.product_units ?? [])
                    .filter((u) => u.status !== "CANCELLED")
                    .map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="font-mono text-xs font-medium text-blue-300">
                          {u.serial_number || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {u.lot_number || "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {u.expiration_date || "Sin venc."}
                        </TableCell>
                        <TableCell className="text-xs text-right tabular-nums">
                          {formatCLP(Number(u.purchase_price))}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {u.purchase_invoices
                            ? `N° ${u.purchase_invoices.invoice_number}`
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="text-[10px] border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          >
                            {u.status === "IN_STOCK" ? "En bodega" : u.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
