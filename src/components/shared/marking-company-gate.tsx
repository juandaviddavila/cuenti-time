"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuthStore } from "@/store/auth-store";

interface CompanyOption {
  id: string;
  name: string;
}

/**
 * Asks the platform administrator for a company before opening the camera.
 * Company accounts go straight through with `companyId` undefined.
 */
export function MarkingCompanyGate({
  children,
}: {
  children: (companyId: string | undefined) => ReactNode;
}) {
  const mustChoose = useAuthStore(
    ({ user }) => user?.role === "SAAS_SUPER_ADMIN" && !user.companyId
  );
  const [companies, setCompanies] = useState<CompanyOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [companyId, setCompanyId] = useState("");

  useEffect(() => {
    if (!mustChoose) return;
    fetch("/api/companies?pageSize=100")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error())))
      .then((body: { data?: CompanyOption[] }) => setCompanies(body.data ?? []))
      .catch(() => setFailed(true));
  }, [mustChoose]);

  if (!mustChoose) return <>{children(undefined)}</>;
  if (companyId) return <>{children(companyId)}</>;

  return (
    <div className="flex justify-center p-4 pt-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>¿En qué empresa va a marcar?</CardTitle>
          <CardDescription>Solo se compararán los rostros de esa empresa.</CardDescription>
        </CardHeader>
        <CardContent>
          {failed ? (
            <p role="alert" className="text-sm text-destructive">
              No se pudieron cargar las empresas. Recargue la página.
            </p>
          ) : (
            <Select value={companyId} onValueChange={setCompanyId} disabled={!companies}>
              <SelectTrigger aria-label="Empresa">
                <SelectValue placeholder={companies ? "Seleccione una empresa" : "Cargando..."} />
              </SelectTrigger>
              <SelectContent>
                {companies?.map((company) => (
                  <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
