export default function Offline() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-4xl" aria-hidden>📦</div>
      <h1 className="text-xl font-semibold">Bağlantı yok</h1>
      <p className="max-w-xs text-sm text-zinc-500">İnternete bağlanınca panel kaldığınız yerden açılır. Siparişler ve stoklar sunucuda güncellenmeye devam eder.</p>
    </main>
  );
}
