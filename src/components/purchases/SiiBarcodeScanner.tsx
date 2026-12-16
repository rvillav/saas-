"use client";

import { useEffect, useRef, useState } from "react";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";
import { Camera, ImageUp, QrCode, X, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { parseSiiTedXml } from "@/lib/purchases/siiTedParser";
import type { ParsedSiiTed } from "@/lib/purchases/types";

type Props = {
  open: boolean;
  onClose: () => void;
  onDecoded: (ted: ParsedSiiTed) => void;
};

function createPdf417Reader() {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.PDF_417]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

export function SiiBarcodeScanner({ open, onClose, onDecoded }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState("");
  const [manualRaw, setManualRaw] = useState("");
  const [readingImage, setReadingImage] = useState(false);

  function stopCamera() {
    if (controlsRef.current) {
      controlsRef.current.stop();
      controlsRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    if (!open) {
      stopCamera();
      setError("");
      setManualRaw("");
    }
    return () => stopCamera();
  }, [open]);

  function handleDecodedText(raw: string) {
    const ted = parseSiiTedXml(raw);
    if (!ted) {
      setError(
        "El código leído no corresponde a un Timbre Electrónico SII (<TED>) válido."
      );
      return;
    }
    stopCamera();
    onDecoded(ted);
    onClose();
  }

  async function startCamera() {
    setError("");
    try {
      const reader = createPdf417Reader();
      setCameraActive(true);
      // Esperar al render del elemento <video>
      await new Promise((r) => setTimeout(r, 80));
      if (!videoRef.current) {
        setCameraActive(false);
        return;
      }
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result) => {
          if (result) {
            handleDecodedText(result.getText());
          }
        }
      );
      controlsRef.current = controls;
    } catch {
      setCameraActive(false);
      setError(
        "No se pudo acceder a la cámara. Verifica los permisos del navegador o sube una foto del timbre SII."
      );
    }
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setReadingImage(true);
    const url = URL.createObjectURL(file);
    try {
      const reader = createPdf417Reader();
      const result = await reader.decodeFromImageUrl(url);
      handleDecodedText(result.getText());
    } catch {
      setError(
        "No se pudo detectar el código PDF417 en la imagen. Asegúrate de que el timbre SII esté nítido y bien enfocado."
      );
    } finally {
      URL.revokeObjectURL(url);
      setReadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-blue-400" />
            Lector de Timbre Electrónico SII (PDF417)
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Escanea el código de barras 2D (PDF417) de la factura para autocompletar
            proveedor, RUT, N° de factura, fecha y validar el monto total.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {!cameraActive ? (
              <Button
                type="button"
                variant="outline"
                onClick={startCamera}
                className="gap-2"
              >
                <Camera className="w-4 h-4" />
                Usar cámara
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                onClick={stopCamera}
                className="gap-2"
              >
                <X className="w-4 h-4" />
                Detener cámara
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              disabled={readingImage}
              onClick={() => fileInputRef.current?.click()}
              className="gap-2"
            >
              <ImageUp className="w-4 h-4" />
              {readingImage ? "Leyendo imagen…" : "Subir foto del código"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageUpload}
            />
          </div>

          {cameraActive && (
            <div className="relative rounded-xl overflow-hidden border border-border bg-black aspect-video">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                muted
                playsInline
              />
              <div className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 h-20 border-2 border-blue-400/80 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              <span className="absolute bottom-2 inset-x-0 text-center text-[11px] text-white/80">
                Apunta al código de barras rectangular del SII
              </span>
            </div>
          )}

          {/* Soporte para lector de barras USB / pistola 2D */}
          <div className="space-y-1.5 pt-2 border-t border-border/50">
            <label className="text-xs text-muted-foreground">
              ¿Tienes lector de código de barras 2D USB? Haz clic aquí y escanea:
            </label>
            <div className="flex gap-2">
              <Input
                placeholder="<TED version=&quot;1.0&quot;>...</TED>"
                value={manualRaw}
                onChange={(e) => {
                  const val = e.target.value;
                  setManualRaw(val);
                  if (val.includes("</TED>")) {
                    handleDecodedText(val);
                  }
                }}
                className="text-xs font-mono"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!manualRaw.trim()}
                onClick={() => handleDecodedText(manualRaw)}
                className="gap-1 shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Leer
              </Button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
