export type ProductCategory =
  | "MASCARILLA"
  | "CPAP"
  | "TUBO_CALEFACCIONADO"
  | "OTROS";

export type ParsedUnitTrace = {
  serial_number: string;
  lot_number: string;
  expiration_date: string; // YYYY-MM-DD or ""
};

export type ParsedInvoiceItem = {
  supplier_code: string;
  product_name: string;
  brand: string;
  category: ProductCategory;
  quantity: number;
  unit_price_net: number;
  unit_purchase_price: number; // IVA incluido (CLP)
  units: ParsedUnitTrace[];
};

export type ParsedPurchaseInvoice = {
  provider: "ISTEC" | "RESPILIFE" | "GENERIC";
  invoice_number: string;
  supplier_name: string;
  supplier_rut: string;
  purchase_date: string; // YYYY-MM-DD
  subtotal_net: number;
  tax_amount: number;
  total_amount: number;
  shipping_cost_net: number;
  shipping_cost: number; // IVA incluido (CLP)
  shipping_description: string;
  items: ParsedInvoiceItem[];
  warnings: string[];
};

export type ParsedSiiTed = {
  supplier_rut: string;
  supplier_name: string;
  doc_type: string;
  invoice_number: string;
  purchase_date: string; // YYYY-MM-DD
  total_amount: number;
  first_item: string;
  receiver_rut: string;
};
