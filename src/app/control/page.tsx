import Gate from "@/components/Gate";
import Control from "@/components/host/Control";

export const metadata = { title: "Conductor · Desafío Merengue 2026" };

export default function Page() {
  return (
    <Gate title="Control del conductor">
      <Control />
    </Gate>
  );
}
