import { formatRut, KNOWN_SUPPLIERS_BY_RUT, normalizeRutKey } from "./siiTedParser";
import type {
  ParsedInvoiceItem,
  ParsedPurchaseInvoice,
  ParsedUnitTrace,
  ProductCategory,
} from "./types";

const SHIPPING_REGEX = /\b(chilexpress|courier|despacho|envio|envío|flete|starken|bluexpress)\b/i;

function parseClpNumber(raw: string): number {
  const cleaned = raw.replace(/\$/g, "").replace(/\s+/g, "").replace(/\./g, "").replace(/,\d+$/, "");
  const n = parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : 0;
}

function parseClpQty(raw: string): number {
  const cleaned = raw.replace(/\./g, "").replace(",", ".");
  const n = Math.round(parseFloat(cleaned));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function parseChileanDate(raw: string): string {
  const m = raw.trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (!m) return "";
  const dd = m[1].padStart(2, "0");
  const mm = m[2].padStart(2, "0");
  const yyyy = m[3];
  return `${yyyy}-${mm}-${dd}`;
}

export function inferBrand(text: string): string {
  if (/resmed/i.test(text)) return "ResMed";
  if (/philips|respironics|dreamwear|dreamstation/i.test(text)) return "Philips";
  if (/yuwell|\byf-?\d+/i.test(text)) return "Yuwell";
  return "Otros";
}

export function inferCategory(text: string): ProductCategory {
  if (/heated\s*tube|climateline|tubo\s*calef|manguera\s*calef/i.test(text)) {
    return "TUBO_CALEFACCIONADO";
  }
  if (/arn[eé]s|filtro|c[aá]mara|humidificador|adaptador|fuente|bolso/i.test(text)) {
    return "OTROS";
  }
  if (/mascarilla|mask|buconasal|nasal|oronasal|almohadilla/i.test(text)) {
    return "MASCARILLA";
  }
  if (/cpap|airsense|aircurve|bipap|dreamstation|auto\s*set/i.test(text)) {
    return "CPAP";
  }
  return "OTROS";
}

function cleanProductName(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/\s*-\s*(Yuwell|Philips\s*Respironics|Philips|ResMed)\s*$/i, "")
    .trim();
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function netToGross(net: number): number {
  return Math.round(net * 1.19);
}

/* ─── ISTEC Parser ──────────────────────────────────────────────────────── */

function parseIstecInvoice(text: string): ParsedPurchaseInvoice {
  const warnings: string[] = [];
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const invoiceNumMatch = normalized.match(/FACTURA\s+ELECTR[OÓ]NICA[\s\S]{0,60}?N[º°]:\s*([\d.]+)/i)
    ?? normalized.match(/N[º°]:\s*([\d.]+)/i);
  const invoice_number = invoiceNumMatch ? invoiceNumMatch[1].replace(/\./g, "") : "";

  const dateMatch = normalized.match(/Fecha:\s*(\d{2}\/\d{2}\/\d{4})/i);
  const purchase_date = dateMatch ? parseChileanDate(dateMatch[1]) : "";

  const netMatch = normalized.match(/Monto\s+Neto\s+\$?\s*([\d.]+)/i);
  const taxMatch = normalized.match(/IVA\s+19(?:[.,]00)?%\s+\$?\s*([\d.]+)/i);
  const totalMatch = normalized.match(/\bTotal\s+\$?\s*([\d.]+)/i);

  const subtotal_net = netMatch ? parseClpNumber(netMatch[1]) : 0;
  const tax_amount = taxMatch ? parseClpNumber(taxMatch[1]) : 0;
  const total_amount = totalMatch ? parseClpNumber(totalMatch[1]) : 0;

  // ── 1. Extraer tabla de ítems ([CODE] Descripción ... Cant Unidades $ Precio $ Importe)
  const items: ParsedInvoiceItem[] = [];
  let shipping_cost_net = 0;
  let shipping_description = "";

  // Delimitar sección entre "Descripción" y "Monto Neto" / "Timbre Electrónico" / "Producto Cantidad Serie"
  const descStartIdx = normalized.search(/Descripci[oó]n\s+Cantidad/i);
  const afterDescStart = descStartIdx !== -1 ? normalized.slice(descStartIdx) : normalized;
  const relEndIdx = afterDescStart.search(/Monto\s+Neto|Timbre\s+Electr[oó]nico|Producto\s+Cantidad\s+Serie/i);
  const itemsSection = relEndIdx !== -1 ? afterDescStart.slice(0, relEndIdx) : afterDescStart;

  // Cada ítem en ISTEC comienza con [CODIGO].
  // En PDFs extraídos por fila visual (unpdf), los precios aparecen en la misma
  // línea que la cantidad ("3,00 $ 41.000 $ 123.000") y "Unidades" (y texto
  // envuelto como "-Philips Respironics") queda en la línea siguiente.
  // También soportamos el orden OCR ("3,00\nUnidades $ 41.000 $ 123.000").
  const blockRegex = /\[([^\]]+)\]([\s\S]*?)(?=\[[^\]]+\]|$)/g;
  const pricePattern = /(\d+(?:,\d+)?)\s*(?:Unidades\s*)?\$\s*([\d.]+)\s+\$\s*([\d.]+)/i;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(itemsSection)) !== null) {
    const code = match[1].trim();
    const blockBody = match[2];
    const priceMatch = blockBody.match(pricePattern);
    if (!priceMatch) continue;

    const quantity = parseClpQty(priceMatch[1]);
    const unitNet = parseClpNumber(priceMatch[2]);

    // Construir la descripción quitando el bloque de cantidad/precios y "Unidades"
    const rawDesc = blockBody
      .replace(priceMatch[0], " ")
      .replace(/\bUnidades\b/gi, " ")
      .replace(/Monto\s+Neto[\s\S]*$/i, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!rawDesc) continue;

    if (SHIPPING_REGEX.test(code) || SHIPPING_REGEX.test(rawDesc)) {
      shipping_cost_net += unitNet * quantity;
      shipping_description = shipping_description
        ? `${shipping_description} + ${rawDesc}`
        : rawDesc;
      continue;
    }

    const brand = inferBrand(rawDesc);
    const category = inferCategory(rawDesc);
    const product_name = cleanProductName(rawDesc);

    items.push({
      supplier_code: code,
      product_name: product_name || rawDesc,
      brand,
      category,
      quantity,
      unit_price_net: unitNet,
      unit_purchase_price: netToGross(unitNet),
      units: [],
    });
  }

  // ── 2. Extraer tabla de trazabilidad (Producto | Cantidad | Serie | Lote | Vencimiento)
  const traceStartMatch = normalized.match(/Producto\s+Cantidad\s+Serie\s+Lote\s+Vencimiento/i);
  if (traceStartMatch && traceStartMatch.index !== undefined) {
    const afterHeader = normalized.slice(traceStartMatch.index + traceStartMatch[0].length);
    const traceEndIdx = afterHeader.search(/T[eé]rminos\s+de\s+pago|ISTEC\s+INNOVA|Page:\s*\d/i);
    const traceSection = traceEndIdx !== -1 ? afterHeader.slice(0, traceEndIdx) : afterHeader;

    const traceLines = traceSection
      .split("\n")
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean);

    const rowEndRegex =
      /^(.*?)\s+(\d+,\d{2})\s+([A-Z0-9\-]{4,})\s+([A-Z0-9\-]+)\s+(\d{2}\/\d{2}\/\d{4}|Sin\s+fecha\s+de\s+vencimiento)$/i;

    let pendingName = "";
    for (const line of traceLines) {
      const m = line.match(rowEndRegex);
      if (!m) {
        pendingName = pendingName ? `${pendingName} ${line}` : line;
        continue;
      }

      const prodText = `${pendingName} ${m[1]}`.replace(/\s+/g, " ").trim();
      pendingName = "";

      const serialRaw = m[3].trim();
      const lotRaw = m[4].trim();
      const expRaw = m[5].trim();

      const unit: ParsedUnitTrace = {
        serial_number: serialRaw === "-" ? "" : serialRaw,
        lot_number: lotRaw === "-" ? "" : lotRaw,
        expiration_date: /sin\s+fecha/i.test(expRaw) ? "" : parseChileanDate(expRaw),
      };

      const normProd = normalizeForMatch(cleanProductName(prodText));
      const targetItem =
        items.find((it) => normalizeForMatch(it.product_name) === normProd) ??
        items
          .filter((it) => {
            const normItem = normalizeForMatch(it.product_name);
            return normProd.includes(normItem) || normItem.includes(normProd);
          })
          .sort(
            (a, b) =>
              normalizeForMatch(b.product_name).length -
              normalizeForMatch(a.product_name).length
          )[0];

      if (targetItem) {
        targetItem.units.push(unit);
      } else if (unit.serial_number) {
        warnings.push(`Serie ${unit.serial_number} no pudo asociarse automáticamente a un producto.`);
      }
    }
  }

  if (items.length === 0) {
    warnings.push("No se detectaron líneas de productos en la factura de ISTEC. Verifica o ingrésalos manualmente.");
  }

  return {
    provider: "ISTEC",
    invoice_number,
    supplier_name: "ISTEC INNOVA SERVICE TECNOLOGIA SPA",
    supplier_rut: "77.926.760-1",
    purchase_date,
    subtotal_net,
    tax_amount,
    total_amount,
    shipping_cost_net,
    shipping_cost: netToGross(shipping_cost_net),
    shipping_description,
    items,
    warnings,
  };
}

/* ─── RespiLife Parser ──────────────────────────────────────────────────── */

function parseRespilifeInvoice(text: string): ParsedPurchaseInvoice {
  const warnings: string[] = [];
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const invoiceNumMatch = normalized.match(/N[º°]:\s*([\d.]+)/i);
  const invoice_number = invoiceNumMatch ? invoiceNumMatch[1].replace(/\./g, "") : "";

  const dateMatch =
    normalized.match(/Fecha\s+de\s+Emisi[oó]n:\s*(\d{2}-\d{2}-\d{4})/i) ??
    normalized.match(/(\d{4}-\d{2}-\d{2})/);
  let purchase_date = "";
  if (dateMatch) {
    purchase_date = dateMatch[1].includes("-") && dateMatch[1].indexOf("-") === 2
      ? parseChileanDate(dateMatch[1])
      : dateMatch[1];
  }

  const netMatch = normalized.match(/Monto\s+Neto\s+\$?\s*([\d.]+)/i);
  const taxMatch = normalized.match(/I\.?V\.?A\.?\s*19%\s+\$?\s*([\d.]+)/i);
  const totalMatches = [...normalized.matchAll(/\bTotal\s+\$\s*([\d.]+)/gi)];
  const totalMatch = totalMatches[totalMatches.length - 1]
    ?? normalized.match(/RESUMEN\s+DEL\s+DOCUMENTO[\s\S]*?\bTotal\s+\$?\s*([\d.]+)/i);

  const subtotal_net = netMatch ? parseClpNumber(netMatch[1]) : 0;
  const tax_amount = taxMatch ? parseClpNumber(taxMatch[1]) : 0;
  const total_amount = totalMatch ? parseClpNumber(totalMatch[1]) : subtotal_net + tax_amount;

  const items: ParsedInvoiceItem[] = [];
  let shipping_cost_net = 0;
  let shipping_description = "";

  // Extraer sección entre "DETALLE DEL DOCUMENTO" y "REFERENCIAS"
  const startIdx = normalized.search(/DETALLE\s+DEL\s+DOCUMENTO/i);
  const endIdx = normalized.search(/\bREFERENCIAS\b/i);
  const detailSection =
    startIdx !== -1
      ? normalized.slice(startIdx, endIdx > startIdx ? endIdx : undefined)
      : normalized;

  const lines = detailSection
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(
      (l) =>
        l.length > 0 &&
        !/^DETALLE\s+DEL\s+DOCUMENTO$/i.test(l) &&
        !/^(Codigo|Serial\s+Number|N\s+de\s+Lote|Fecha\s+Venc)/i.test(l)
    );

  for (const line of lines) {
    // Cada fila válida termina en: <Cantidad> <Precio Neto> <Total>
    const tailMatch = line.match(/^(.*?)\s+(\d+)\s+([\d.]+)\s+([\d.]+)$/);
    if (!tailMatch) continue;

    const head = tailMatch[1].trim();
    const quantity = parseInt(tailMatch[2], 10) || 1;
    const unitNet = parseClpNumber(tailMatch[3]);

    // Primer token es el código (ej. 37608, 37296, COURIER)
    const tokens = head.split(/\s+/);
    if (tokens.length < 2) continue;

    const supplierCode = tokens[0];
    let idx = 1;
    let serialNumber = "";
    let lotNumber = "";
    let expirationDate = "";

    // Buscar si hay fecha DD-MM-YYYY o DD/MM/YYYY entre los primeros tokens
    const dateTokenIdx = tokens.findIndex(
      (t, i) => i >= 1 && i <= 4 && /^\d{2}[-\/]\d{2}[-\/]\d{4}$/.test(t)
    );

    if (dateTokenIdx !== -1) {
      expirationDate = parseChileanDate(tokens[dateTokenIdx]);
      const between = tokens.slice(1, dateTokenIdx);
      if (between.length >= 2) {
        serialNumber = between[0];
        lotNumber = between[1];
      } else if (between.length === 1) {
        // Si tiene >= 10 dígitos suele ser Serial, si no Lote
        if (between[0].length >= 10) serialNumber = between[0];
        else lotNumber = between[0];
      }
      idx = dateTokenIdx + 1;
    } else {
      // Sin fecha de vencimiento: revisar tokens puramente numéricos/alfanuméricos antes del nombre
      // Ej: "37296 101895313 RESMED ClimateLineAir Heated Tube" -> 101895313 es N de Lote (o Serial si hay dos)
      const numericPrefix: string[] = [];
      while (idx < tokens.length && /^[0-9]{4,}$/.test(tokens[idx])) {
        numericPrefix.push(tokens[idx]);
        idx++;
      }
      if (numericPrefix.length >= 2) {
        serialNumber = numericPrefix[0];
        lotNumber = numericPrefix[1];
      } else if (numericPrefix.length === 1) {
        if (numericPrefix[0].length >= 11) {
          serialNumber = numericPrefix[0];
        } else {
          lotNumber = numericPrefix[0];
        }
      }
    }

    const rawName = tokens.slice(idx).join(" ").trim();
    if (!rawName) continue;

    if (SHIPPING_REGEX.test(supplierCode) || SHIPPING_REGEX.test(rawName)) {
      shipping_cost_net += unitNet * quantity;
      shipping_description = shipping_description
        ? `${shipping_description} + ${rawName}`
        : rawName;
      continue;
    }

    const brand = inferBrand(rawName);
    const category = inferCategory(rawName);
    const units: ParsedUnitTrace[] =
      serialNumber || lotNumber || expirationDate
        ? [
            {
              serial_number: serialNumber,
              lot_number: lotNumber,
              expiration_date: expirationDate,
            },
          ]
        : [];

    items.push({
      supplier_code: supplierCode,
      product_name: rawName,
      brand,
      category,
      quantity,
      unit_price_net: unitNet,
      unit_purchase_price: netToGross(unitNet),
      units,
    });
  }

  if (items.length === 0) {
    warnings.push("No se detectaron líneas de productos en la factura de RespiLife. Verifica o ingrésalos manualmente.");
  }

  return {
    provider: "RESPILIFE",
    invoice_number,
    supplier_name: "RESPILIFE CHILE SPA",
    supplier_rut: "76.528.811-8",
    purchase_date,
    subtotal_net,
    tax_amount,
    total_amount,
    shipping_cost_net,
    shipping_cost: netToGross(shipping_cost_net),
    shipping_description,
    items,
    warnings,
  };
}

/* ─── Generic Fallback Parser ───────────────────────────────────────────── */

function parseGenericInvoice(text: string): ParsedPurchaseInvoice {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rutMatch = normalized.match(/R\.?U\.?T\.?:\s*([\d.]+-[\dkK])/i);
  const rawRut = rutMatch ? rutMatch[1] : "";
  const formattedRut = rawRut ? formatRut(rawRut) : "";
  const supplierName = rawRut ? KNOWN_SUPPLIERS_BY_RUT[normalizeRutKey(rawRut)] ?? "" : "";

  const invMatch = normalized.match(/N[º°]:\s*([\d.]+)/i);
  const dateMatch = normalized.match(/(\d{2}[\/\-]\d{2}[\/\-]\d{4})/);
  const totalMatch = normalized.match(/\bTotal\s+\$?\s*([\d.]+)/i);

  return {
    provider: "GENERIC",
    invoice_number: invMatch ? invMatch[1].replace(/\./g, "") : "",
    supplier_name: supplierName,
    supplier_rut: formattedRut,
    purchase_date: dateMatch ? parseChileanDate(dateMatch[1]) : "",
    subtotal_net: 0,
    tax_amount: 0,
    total_amount: totalMatch ? parseClpNumber(totalMatch[1]) : 0,
    shipping_cost_net: 0,
    shipping_cost: 0,
    shipping_description: "",
    items: [],
    warnings: [
      "Proveedor no reconocido automáticamente (soportados: ISTEC y RespiLife). Se extrajo la cabecera disponible; revisa y completa los productos manualmente.",
    ],
  };
}

/* ─── Main Entrypoint ───────────────────────────────────────────────────── */

export function parsePurchaseInvoiceText(text: string): ParsedPurchaseInvoice {
  if (/77\.?926\.?760-1|ISTEC\s+INNOVA|istec\.cl/i.test(text)) {
    return parseIstecInvoice(text);
  }
  if (/76\.?528\.?811-8|RESPILIFE/i.test(text)) {
    return parseRespilifeInvoice(text);
  }
  return parseGenericInvoice(text);
}
