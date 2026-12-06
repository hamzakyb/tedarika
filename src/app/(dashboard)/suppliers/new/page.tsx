import { IsoBars } from "@/components/three-d";
import { Card, PageHeader } from "@/components/ui";
import { SupplierForm } from "../supplier-form";

export default function NewSupplierPage() {
  return (
    <>
      <PageHeader
        visual={<IsoBars size={76} />}
        breadcrumbs={[{ href: "/suppliers", label: "Tedarikçiler" }]}
        title="Yeni tedarikçi"
        description="Önce feed adresini kaydedin; bir sonraki adımda feed'deki alanları panelle eşleştireceksiniz."
      />
      <Card><SupplierForm /></Card>
    </>
  );
}
