import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dropship Panel",
    short_name: "Dropship",
    description: "Trendyol ve pazaryerleri için dropshipping yönetim paneli",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0d",
    theme_color: "#ea580c",
    lang: "tr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Bekleyen siparişler", url: "/orders?supplier_status=pending" },
      { name: "Müşteri soruları", url: "/questions" },
    ],
  };
}
