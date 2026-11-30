import Link from "next/link";

export default function Home() {
  return (
    <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, padding: 24, textAlign: "center" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/escudo.png" alt="Escudo del Real Merengual FC" style={{ width: 120 }} />
      <span className="kicker">Real Merengual FC presenta</span>
      <h1 className="display" style={{ margin: 0, fontSize: "clamp(48px, 12vw, 96px)", lineHeight: 0.95 }}>
        Desafío <span className="red">Merengue</span> <span className="gold">2026</span>
      </h1>
      <div style={{ display: "grid", gap: 10, width: "100%", maxWidth: 360, marginTop: 12 }}>
        <Link className="btn btn-red btn-lg" href="/mi-equipo">¿En qué equipo estoy?</Link>
        <Link className="btn" href="/tv">Pantalla de TV</Link>
        <Link className="btn" href="/control">Control del conductor</Link>
        <Link className="btn" href="/admin">Panel de admin</Link>
      </div>
    </main>
  );
}
