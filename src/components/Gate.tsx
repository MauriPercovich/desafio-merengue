"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

/** Pide la contraseña del admin antes de mostrar /tv, /control y /admin. */
export default function Gate({ children, title }: { children: React.ReactNode; title: string }) {
  const [ok, setOk] = useState<boolean | null>(null);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    api<{ ok: boolean }>("/api/auth").then((r) => setOk(r.ok)).catch(() => setOk(false));
  }, []);

  if (ok === null) return <div style={{ minHeight: "100dvh" }} />;
  if (ok) return <>{children}</>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    try {
      await api("/api/auth", { password: pw });
      setOk(true);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <main style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 360, display: "flex", flexDirection: "column", gap: 14 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/escudo.png" alt="" style={{ width: 72, alignSelf: "center" }} />
        <span className="kicker" style={{ textAlign: "center" }}>Desafío Merengue 2026</span>
        <h1 className="display" style={{ margin: 0, fontSize: 40, textAlign: "center" }}>{title}</h1>
        <label className="field">
          Contraseña
          <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </label>
        {err && <div className="error-box">{err}</div>}
        <button className="btn btn-red btn-lg" type="submit">Entrar</button>
      </form>
    </main>
  );
}
