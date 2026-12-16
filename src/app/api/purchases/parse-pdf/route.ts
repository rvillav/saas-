import { NextResponse } from "next/server";
import { getDocumentProxy } from "unpdf";
import { createClient } from "@/lib/supabase/server";
import { parsePurchaseInvoiceText } from "@/lib/purchases/invoicePdfParser";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

type PositionedItem = {
  str: string;
  x: number;
  y: number;
};

/**
 * Reconstruye el texto del PDF fila por fila agrupando elementos por coordenada Y
 * (tolerancia de 3pt) y ordenándolos de izquierda a derecha por X.
 * Esto mantiene intactas las tablas de ISTEC y RespiLife sin desordenar columnas.
 */
async function extractStructuredPdfText(data: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(data);
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if (!("str" in raw)) continue;
      const str = raw.str.trim();
      if (!str) continue;
      const transform = raw.transform as number[];
      items.push({
        str,
        x: transform[4] ?? 0,
        y: transform[5] ?? 0,
      });
    }

    // Ordenar de arriba a abajo (Y descendente) y luego izquierda a derecha (X ascendente)
    items.sort((a, b) => b.y - a.y || a.x - b.x);

    const rows: PositionedItem[][] = [];
    for (const item of items) {
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(lastRow[0].y - item.y) <= 3.5) {
        lastRow.push(item);
      } else {
        rows.push([item]);
      }
    }

    const lines = rows.map((row) => {
      row.sort((a, b) => a.x - b.x);
      return row.map((i) => i.str).join(" ");
    });

    pageTexts.push(lines.join("\n"));
  }

  return pageTexts.join("\n\n");
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ ok: false, error: "No autenticado." }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile || !["USER", "ADMIN", "SUPER_ADMIN"].includes(profile.role)) {
      return NextResponse.json(
        { ok: false, error: "Sin permiso para cargar facturas." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Debes adjuntar un archivo PDF." },
        { status: 400 }
      );
    }

    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json(
        { ok: false, error: "El archivo debe ser un documento PDF." },
        { status: 400 }
      );
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { ok: false, error: "El PDF supera el límite de 10 MB." },
        { status: 400 }
      );
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    const text = await extractStructuredPdfText(buffer);

    if (!text.trim()) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "El PDF no contiene texto seleccionable (puede ser una imagen escaneada). Puedes usar el lector de código SII o ingresar los datos manualmente.",
        },
        { status: 422 }
      );
    }

    const parsed = parsePurchaseInvoiceText(text);
    return NextResponse.json({ ok: true, data: parsed });
  } catch (err) {
    console.error("[parse-pdf] error:", err);
    return NextResponse.json(
      { ok: false, error: "No se pudo leer el archivo PDF. Verifica que no esté dañado o protegido." },
      { status: 500 }
    );
  }
}
