import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/server-auth";
import { REPORT_ROLES } from "@/lib/attendance/access";
import { PageHeader } from "@/components/shared/page-header";
import { WeeklyHoursClient } from "./weekly-hours-client";

export default async function WeeklyHoursPage() {
  const session = await getServerSession();
  if (!session) redirect("/login");

  if (!REPORT_ROLES.includes(session.role)) {
    return (
      <PageHeader
        title="Horas trabajadas de la semana"
        description="Su rol no tiene acceso a este informe."
      />
    );
  }

  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
      <WeeklyHoursClient userName={session.name} />
    </Suspense>
  );
}
