import Captain from "@/components/phone/Captain";

export const metadata = { title: "Capitán · Desafío Merengue 2026" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Captain token={token} />;
}
