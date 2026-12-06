import { History, Mail, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { PageHero } from "@/components/hero";
import { PuzzleCube } from "@/components/three-d";
import { Alert, Badge, Card, EmptyState, Input, Select, TBody, THead, Table, Td, Th } from "@/components/ui";
import { dateTime, daysAgoIso, relativeTime } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { ROLE_LABEL, ROLE_RANK, type Role } from "@/lib/types";
import { inviteMember, updateMember } from "../feature-actions";

const ROLE_INFO: { role: Role; text: string }[] = [
  { role: "owner", text: "Her şey: ödeme ve hesap silme dahil. Yönetici atayabilir." },
  { role: "admin", text: "Pazaryeri hesapları, fiyat kuralları, tedarikçiler, ayarlar ve ekip." },
  { role: "operator", text: "Günlük işler: siparişler, iadeler, sorular, ürün gönderme, senkron." },
  { role: "viewer", text: "Yalnızca görüntüler; hiçbir şeyi değiştiremez (ör. muhasebe)." },
];

type Member = { id: string; email: string; role: Role; status: string; created_at: string; member_id: string | null };

export default async function TeamPage() {
  const ctx = await requireUser();
  const isAdmin = ROLE_RANK[ctx.role] >= ROLE_RANK.admin;
  const [{ data: membersData }, { data: audit }] = await Promise.all([
    ctx.supabase.from("team_members").select("*").eq("owner_id", ctx.userId).order("created_at"),
    isAdmin ? ctx.supabase.from("audit_logs").select("*").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ]);
  const members = (membersData ?? []) as Member[];
  const weekAgo = daysAgoIso(7);

  return (
    <>
      <PageHero
        accent="blue"
        title="Ekip"
        description="Çalışanlarınızı davet edin ve rollerine göre yetki verin. Kimin ne yaptığı denetim kaydında tutulur."
        visual={<PuzzleCube size={100} />}
        stats={[
          { label: "Aktif üye", value: members.filter((m) => m.status === "active").length + 1 },
          { label: "Bekleyen davet", value: members.filter((m) => m.status === "invited").length, tone: "orange" },
          { label: "Son 7 gün işlem", value: (audit ?? []).filter((a) => a.created_at >= weekAgo).length, tone: "blue" },
        ]}
      />

      {!isAdmin && (
        <div className="mb-6"><Alert tone="info" title={`Rolünüz: ${ROLE_LABEL[ctx.role]}`}>Ekibi yalnızca sahip ve yöneticiler düzenleyebilir.</Alert></div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Üyeler" flush>
            <ul className="stagger divide-y divide-zinc-100">
              <li className="flex flex-wrap items-center gap-3 px-5 py-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-amber-400 text-sm font-bold uppercase text-white">{ctx.email.slice(0, 2)}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-zinc-900">{ctx.role === "owner" ? ctx.email : "Çalışma alanı sahibi"}</div>
                  <div className="text-xs text-zinc-500">{ctx.role === "owner" ? "Siz" : ""}</div>
                </div>
                <Badge tone="violet">{ROLE_LABEL.owner}</Badge>
              </li>
              {members.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-sm font-semibold uppercase text-zinc-600">{m.email.slice(0, 2)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-zinc-900">{m.email}{m.email === ctx.email && <span className="ml-1 text-xs text-zinc-500">(siz)</span>}</div>
                    <div className="text-xs text-zinc-500">{m.status === "invited" ? <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" aria-hidden />Davet bekliyor · {relativeTime(m.created_at)}</span> : m.status === "disabled" ? "Devre dışı" : `Katıldı · ${relativeTime(m.created_at)}`}</div>
                  </div>
                  {isAdmin ? (
                    <div className="flex items-center gap-2">
                      <ActionForm action={updateMember} submit="Kaydet" variant="secondary" size="sm" inline>
                        <input type="hidden" name="id" value={m.id} />
                        <select name="role" defaultValue={m.role} aria-label="Rol" className="h-8 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
                          {(["admin", "operator", "viewer"] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                        </select>
                        {m.status !== "invited" && (
                          <select name="status" defaultValue={m.status} aria-label="Durum" className="h-8 rounded-lg border border-zinc-300 bg-surface px-2 text-sm">
                            <option value="active">Aktif</option>
                            <option value="disabled">Devre dışı</option>
                          </select>
                        )}
                      </ActionForm>
                      <ActionForm action={updateMember} submit={<Trash2 aria-label="Kaldır" />} variant="ghost" size="sm" inline confirm={`${m.email} ekipten kaldırılsın mı?`}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="remove" value="1" />
                      </ActionForm>
                    </div>
                  ) : (
                    <Badge tone={m.role === "admin" ? "violet" : m.role === "operator" ? "blue" : "gray"}>{ROLE_LABEL[m.role]}</Badge>
                  )}
                </li>
              ))}
            </ul>
            {!members.length && <EmptyState icon={UserPlus} title="Henüz ekip üyesi yok" description="Sağdaki formdan çalışanınızı davet edin." />}
          </Card>

          {isAdmin && (
            <Card title="Denetim kaydı" icon={History} description="Son 100 işlem: kim, neyi, ne zaman yaptı" flush>
              {audit?.length ? (
                <Table>
                  <THead><tr><Th>Zaman</Th><Th>Kişi</Th><Th>İşlem</Th></tr></THead>
                  <TBody>
                    {audit.map((a) => (
                      <tr key={a.id} className="hover:bg-zinc-50">
                        <Td className="whitespace-nowrap"><span title={dateTime(a.created_at)}>{relativeTime(a.created_at)}</span></Td>
                        <Td className="max-w-48 truncate text-zinc-600">{a.actor_email ?? "—"}</Td>
                        <Td className="text-zinc-900">{a.action}</Td>
                      </tr>
                    ))}
                  </TBody>
                </Table>
              ) : (
                <EmptyState icon={History} title="Henüz kayıt yok" />
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {isAdmin && (
            <Card title="Üye davet et" icon={UserPlus}>
              <ActionForm action={inviteMember} submit="Davet et">
                <Input label="E-posta" name="email" type="email" required placeholder="calisan@firma.com" />
                <Select label="Rol" name="role" defaultValue="operator">
                  {(ctx.role === "owner" ? (["admin", "operator", "viewer"] as Role[]) : (["operator", "viewer"] as Role[])).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </Select>
                <p className="text-xs text-zinc-500">Davet edilen kişi bu e-postayla kayıt olup giriş yaptığında otomatik olarak ekibinize katılır.</p>
              </ActionForm>
            </Card>
          )}
          <Card title="Roller" icon={ShieldCheck}>
            <ul className="space-y-3 text-sm">
              {ROLE_INFO.map((r) => (
                <li key={r.role}>
                  <div className="font-medium text-zinc-900">{ROLE_LABEL[r.role]}</div>
                  <div className="text-zinc-500">{r.text}</div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
