import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "purchase-invoices";
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: "ID de factura inválido." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "No autenticado." }, { status: 401 });
  }

  const { data: invoice, error: invError } = await supabase
    .from("purchase_invoices")
    .select("id, invoice_number, pdf_path")
    .eq("id", id)
    .maybeSingle();

  if (invError || !invoice) {
    return NextResponse.json({ ok: false, error: "Factura no encontrada." }, { status: 404 });
  }

  if (!invoice.pdf_path) {
    return NextResponse.json(
      { ok: false, error: "Esta factura no tiene un PDF adjunto." },
      { status: 404 }
    );
  }

  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";

  const { data: signed, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(invoice.pdf_path, 300, {
      download: download ? `factura-${invoice.invoice_number}.pdf` : false,
    });

  if (signError || !signed?.signedUrl) {
    return NextResponse.json(
      { ok: false, error: "No se pudo generar el enlace seguro al PDF." },
      { status: 500 }
    );
  }

  return NextResponse.redirect(signed.signedUrl);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: "ID de factura inválido." }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: "No autenticado." }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("users")
      .select("organization_id, role")
      .eq("id", user.id)
      .single();

    if (!profile || !["USER", "ADMIN", "SUPER_ADMIN"].includes(profile.role)) {
      return NextResponse.json(
        { ok: false, error: "Sin permiso para adjuntar PDFs." },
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
        { ok: false, error: "Solo se permiten archivos PDF." },
        { status: 400 }
      );
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { ok: false, error: "El PDF supera el límite de 10 MB." },
        { status: 400 }
      );
    }

    const storagePath = `${profile.organization_id}/${id}.pdf`;
    const buffer = await file.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, buffer, {
        contentType: "application/pdf",
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json(
        { ok: false, error: `Error al guardar el PDF: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const { error: rpcError } = await supabase.rpc("attach_purchase_invoice_pdf", {
      p_invoice_id: id,
      p_pdf_path: storagePath,
    });

    if (rpcError) {
      return NextResponse.json(
        { ok: false, error: rpcError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, pdf_path: storagePath });
  } catch (err) {
    console.error("[purchases/pdf] error:", err);
    return NextResponse.json(
      { ok: false, error: "Error inesperado al guardar el PDF." },
      { status: 500 }
    );
  }
}
