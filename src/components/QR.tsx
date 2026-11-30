"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Código QR en SVG, fondo claro para que lo lea cualquier celular. */
export default function QR({ value, size = 260, pad = 12 }: { value: string; size?: number; pad?: number }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(value, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0A0A0C", light: "#F5F3EE" } })
      .then(setSvg)
      .catch(() => setSvg(""));
  }, [value]);
  return (
    <div
      role="img"
      aria-label={`Código QR: ${value}`}
      style={{ width: size, height: size, padding: pad, background: "#F5F3EE", flex: "none" }}
      dangerouslySetInnerHTML={{ __html: svg.replace("<svg", '<svg style="width:100%;height:100%;display:block"') }}
    />
  );
}
