import type jsPDF from "jspdf";
import { orgContactLines, orgDisplayName, type OrgBranding } from "@/lib/organization";

export type RGB = [number, number, number];

export const PDF_COLORS = {
  PRIMARY: [30, 64, 175] as RGB,
  PRIMARY_LIGHT: [219, 234, 254] as RGB,
  PRIMARY_SOFT_TEXT: [191, 219, 254] as RGB,
  TEXT_DARK: [15, 23, 42] as RGB,
  TEXT_MID: [71, 85, 105] as RGB,
  TEXT_LIGHT: [148, 163, 184] as RGB,
};

export const PDF_PAGE = { WIDTH: 210, MARGIN: 18, HEADER_H: 38, FOOTER_Y: 285 };

export const pdfCLP = (n: number) =>
  n.toLocaleString("es-CL", { style: "currency", currency: "CLP" });

export const pdfLongDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

/** Banda superior con el nombre de la organización y hasta 2 líneas de contacto. */
export function drawOrgHeader(doc: jsPDF, org: OrgBranding) {
  const { WIDTH, MARGIN, HEADER_H } = PDF_PAGE;
  doc.setFillColor(...PDF_COLORS.PRIMARY);
  doc.rect(0, 0, WIDTH, HEADER_H, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  const name = doc.splitTextToSize(orgDisplayName(org).toUpperCase(), 110)[0] as string;
  doc.text(name, MARGIN, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.PRIMARY_SOFT_TEXT);
  orgContactLines(org)
    .slice(0, 3)
    .forEach((line, i) => {
      const fitted = doc.splitTextToSize(line, 110)[0] as string;
      doc.text(fitted, MARGIN, 23.5 + i * 4.2);
    });
}

export function drawFooter(doc: jsPDF, text: string) {
  const { WIDTH, FOOTER_Y } = PDF_PAGE;
  doc.setFillColor(...PDF_COLORS.PRIMARY);
  doc.rect(0, FOOTER_Y, WIDTH, 12, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...PDF_COLORS.PRIMARY_SOFT_TEXT);
  doc.text(text, WIDTH / 2, FOOTER_Y + 7.5, { align: "center" });
}
