import { ImageResponse } from "next/og";
import { SITE_TAGLINE } from "@/lib/site";

export const alt = "MedStock — Inventario, ventas y arriendos para empresas médicas";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "radial-gradient(circle at 80% 10%, #1e3a8a 0%, #05060f 55%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              background: "linear-gradient(135deg, #3b82f6, #4f46e5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 40,
              fontWeight: 700,
            }}
          >
            M
          </div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>MedStock</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, maxWidth: 950 }}>
            Deja de cuadrar tu stock de equipos médicos en planillas
          </div>
          <div style={{ fontSize: 30, color: "#94a3b8" }}>{SITE_TAGLINE}</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 24, color: "#67e8f9" }}>
          <span>Compras</span>·<span>Bodega</span>·<span>Ventas</span>·<span>Cotizaciones</span>·<span>Arriendos</span>·
          <span>Caja</span>
        </div>
      </div>
    ),
    size
  );
}
