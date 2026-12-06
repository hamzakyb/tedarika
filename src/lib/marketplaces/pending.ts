import "server-only";
import { MarketplaceError, type MarketplaceClient } from "./types";

/**
 * Henüz bağlanmamış pazaryerleri. Hesap eklenebilir; entegrasyon açılınca bu sınıf değiştirilir.
 *  - Çiçeksepeti: resmî API dokümanına erişilemedi (403), adresler doğrulanmadı.
 *  - Amazon TR: Selling Partner API, geliştirici kaydı ve OAuth uygulama onayı gerektirir.
 */
export function pendingClient(name: string, why: string): MarketplaceClient {
  const fail = async (): Promise<never> => {
    throw new MarketplaceError(`${name} entegrasyonu henüz aktif değil: ${why}`);
  };
  return {
    testConnection: fail,
    createProducts: fail,
    checkBatch: fail,
    checkApproval: fail,
    updatePriceStock: fail,
    fetchOrders: fail,
    searchCategories: fail,
    getCategoryAttributes: fail,
    getAttributeValues: fail,
    searchBrands: fail,
  };
}
