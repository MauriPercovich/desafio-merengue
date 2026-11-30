import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/supabase-server";

/**
 * Devuelve una URL firmada para subir el archivo DIRECTO a Supabase Storage
 * (así no pasa por Vercel, que limita el tamaño del cuerpo).
 */
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { filename } = await req.json();
  const clean = String(filename || "archivo").toLowerCase().replace(/[^a-z0-9.\-_]/g, "-").slice(-60);
  const path = `${Date.now()}-${clean}`;
  const { data, error } = await db().storage.from("media").createSignedUploadUrl(path);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const { data: pub } = db().storage.from("media").getPublicUrl(path);
  return NextResponse.json({ path, token: data.token, signedUrl: data.signedUrl, publicUrl: pub.publicUrl });
}
