import { connection } from "next/server";
import { CATALOG_B, catalogXml } from "@/lib/demo/catalog";
import { isDemo } from "@/lib/demo/store";

/** Demo modunda örnek tedarikçi XML feed'i. */
export async function GET(request: Request) {
  await connection();
  if (!isDemo()) return new Response("Not found", { status: 404 });
  const b = new URL(request.url).searchParams.get("s") === "2";
  return new Response(b ? catalogXml(CATALOG_B) : catalogXml(), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
