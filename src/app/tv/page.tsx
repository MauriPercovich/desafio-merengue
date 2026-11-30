import Gate from "@/components/Gate";
import TV from "@/components/tv/TV";

export const metadata = { title: "TV · Desafío Merengue 2026" };

export default function Page() {
  return (
    <Gate title="Pantalla de TV">
      <TV />
    </Gate>
  );
}
