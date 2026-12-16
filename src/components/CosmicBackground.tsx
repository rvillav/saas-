"use client";

/**
 * Fondo arquitectónico limpio para páginas de autenticación o marketing.
 * Sin orbes neón ni animaciones de distractor.
 */
export function CosmicBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F6F8FA]"
      aria-hidden="true"
    >
      <div
        className="absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% -10%, rgba(11, 110, 100, 0.08), transparent 70%)",
        }}
      />
      <div className="absolute inset-0 bg-clinical-grid opacity-55" />
    </div>
  );
}
