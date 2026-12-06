import { Storefront } from "@/components/three-d";
import { Card, PageHeader } from "@/components/ui";
import { AccountForm } from "../account-form";

export default function NewAccountPage() {
  return (
    <>
      <PageHeader visual={<Storefront size={76} />} breadcrumbs={[{ href: "/marketplaces", label: "Pazaryerleri" }]} title="Mağaza bağla" description="Kaydettikten sonra “Bağlantıyı test et” ile bilgilerin doğruluğunu kontrol edin." />
      <Card><AccountForm /></Card>
    </>
  );
}
