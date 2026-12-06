import "server-only";
import { DemoMarketplaceClient } from "../demo/marketplace";
import { isDemo } from "../demo/store";
import { createAdminClient } from "../supabase/admin";
import type { AccountCredentials, MarketplaceAccount } from "../types";
import { HepsiburadaClient } from "./hepsiburada";
import { N11Client } from "./n11";
import { pendingClient } from "./pending";
import { TrendyolClient } from "./trendyol";
import { MarketplaceError, type MarketplaceClient } from "./types";

export { MarketplaceError };

export function buildClient(
  account: MarketplaceAccount,
  credentials: AccountCredentials,
): MarketplaceClient {
  if (isDemo()) return new DemoMarketplaceClient(account.id);
  switch (account.marketplace) {
    case "trendyol":
      return new TrendyolClient({
        sellerId: account.seller_id,
        credentials,
        settings: account.settings ?? {},
        environment: account.environment,
      });
    case "hepsiburada":
      return new HepsiburadaClient(account.seller_id, credentials, account.environment);
    case "n11":
      return new N11Client(credentials);
    case "ciceksepeti":
      return pendingClient("Çiçeksepeti", "resmî API dokümanı doğrulanınca açılacak.");
    case "amazon":
      return pendingClient("Amazon TR", "Selling Partner API geliştirici kaydı ve uygulama onayı gerekiyor.");
  }
}

/**
 * Hesabın API anahtarlarını service role ile okuyup istemci oluşturur.
 * userId kontrolü burada yapılır: başka kullanıcının hesabı asla dönmez.
 */
export async function getClientForAccount(accountId: string, userId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("marketplace_accounts")
    .select("*")
    .eq("id", accountId)
    .eq("user_id", userId)
    .single();
  if (error || !data) throw new MarketplaceError("Pazaryeri hesabı bulunamadı");
  const { credentials, ...account } = data as MarketplaceAccount & { credentials: AccountCredentials };
  return { account: account as MarketplaceAccount, client: buildClient(account as MarketplaceAccount, credentials ?? {}) };
}
