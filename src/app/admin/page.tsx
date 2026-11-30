import Gate from "@/components/Gate";
import Admin from "@/components/admin/Admin";

export const metadata = { title: "Admin · Desafío Merengue 2026" };

export default function Page() {
  return (
    <Gate title="Panel de admin">
      <Admin />
    </Gate>
  );
}
