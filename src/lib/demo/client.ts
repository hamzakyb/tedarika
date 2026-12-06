/**
 * Demo modu için bellekte çalışan, Supabase JS istemcisinin bu projede
 * kullanılan kısmını taklit eden basit sorgu oluşturucu.
 * Gerçek veritabanı yerine geçmez; yalnızca arayüzü denemek içindir.
 */
import { DEMO_EMAIL, DEMO_USER_ID, getStore, type Row } from "./store";

type Rel = { table: string; kind: "one" | "many"; local: string; foreign: string };
const RELATIONS: Record<string, Record<string, Rel>> = {
  products: {
    suppliers: { table: "suppliers", kind: "one", local: "supplier_id", foreign: "id" },
    listings: { table: "listings", kind: "many", local: "id", foreign: "product_id" },
  },
  listings: { products: { table: "products", kind: "one", local: "product_id", foreign: "id" } },
  orders: { order_items: { table: "order_items", kind: "many", local: "id", foreign: "order_id" } },
  order_items: {
    products: { table: "products", kind: "one", local: "product_id", foreign: "id" },
    suppliers: { table: "suppliers", kind: "one", local: "supplier_id", foreign: "id" },
    orders: { table: "orders", kind: "one", local: "order_id", foreign: "id" },
  },
};

const CASCADE: Record<string, [string, string][]> = {
  suppliers: [["products", "supplier_id"]],
  products: [["listings", "product_id"]],
  marketplace_accounts: [["listings", "account_id"], ["category_mappings", "account_id"], ["orders", "account_id"]],
  orders: [["order_items", "order_id"]],
};

const DEFAULTS: Record<string, Record<string, unknown>> = {
  suppliers: { field_mapping: {}, active: true, feed_format: "xml" },
  products: { images: [], currency: "TRY", stock: 0, vat_rate: 20, attributes: {}, is_active: true, cost_price: 0 },
  marketplace_accounts: { settings: {}, credentials: {}, active: true, environment: "prod" },
  listings: { status: "draft", price_locked: false },
  orders: { supplier_status: "pending", currency: "TRY", total_amount: 0 },
  pricing_rules: { active: true, priority: 0, rounding: "0.90", stock_buffer: 0, min_stock: 1 },
  category_mappings: { attributes: [] },
  notifications: { read_at: null },
  jobs: { status: "queued", progress: 0, attempts: 0, max_attempts: 3, total: null, last_error: null, result: null },
  returns: { supplier_status: "pending", items: [] },
  team_members: { status: "invited", role: "operator" },
};

/** "a, b(c, d(e)), f!inner(g)" -> üst düzey parçalar */
function splitTop(s: string) {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

type Embed = { name: string; inner: boolean; select: string };
function parseEmbeds(select: string): Embed[] {
  return splitTop(select)
    .map((p) => p.match(/^(\w+)(!\w+)?\(([\s\S]*)\)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ name: m[1], inner: m[2] === "!inner", select: m[3] }));
}

function attach(table: string, row: Row, select: string): Row {
  const out: Row = { ...row };
  for (const e of parseEmbeds(select)) {
    const rel = RELATIONS[table]?.[e.name];
    if (!rel) continue;
    const target = getStore()[rel.table] ?? [];
    if (rel.kind === "one") {
      const hit = target.find((t) => t[rel.foreign] === row[rel.local]);
      out[e.name] = hit ? attach(rel.table, hit, e.select) : null;
    } else {
      out[e.name] = target.filter((t) => t[rel.foreign] === row[rel.local]).map((t) => attach(rel.table, t, e.select));
    }
  }
  return out;
}

function tableRows(table: string): Row[] {
  const store = getStore();
  if (table === "product_category_counts") {
    const map = new Map<string, Row>();
    for (const p of store.products ?? []) {
      if (!p.is_active || !p.category_name) continue;
      const key = String(p.category_name);
      const r = map.get(key) ?? { id: key, user_id: p.user_id, category_name: key, product_count: 0, in_stock: 0 };
      (r.product_count as number)++;
      if (Number(p.stock) > 0) (r.in_stock as number)++;
      map.set(key, r);
    }
    return [...map.values()];
  }
  return (store[table] ??= []);
}

const like = (v: unknown, pattern: string) => {
  const re = new RegExp("^" + pattern.split("%").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$", "i");
  return re.test(String(v ?? ""));
};
const parseList = (v: string) => v.replace(/^\(|\)$/g, "").split(",").map((x) => x.trim().replace(/^"|"$/g, ""));

type Filter = { col: string; test: (v: unknown) => boolean };
type Result = { data: unknown; error: { message: string } | null; count: number | null };

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectStr = "*";
  private returning = false;
  private countMode = false;
  private head = false;
  private filters: Filter[] = [];
  private orFilters: ((r: Row) => boolean)[] = [];
  private orderBy: { col: string; asc: boolean; nullsFirst?: boolean }[] = [];
  private from_ = 0;
  private to_ = Infinity;
  private mode: "many" | "single" | "maybe" = "many";
  private payload: Record<string, unknown>[] = [];
  private onConflict: string[] = [];

  constructor(private table: string) {}

  select(cols = "*", opts?: { count?: string; head?: boolean }) {
    if (this.op === "select") this.selectStr = cols;
    else this.returning = true;
    if (opts?.count) this.countMode = true;
    if (opts?.head) this.head = true;
    return this;
  }
  insert(v: Record<string, unknown> | Record<string, unknown>[]) {
    this.op = "insert";
    this.payload = Array.isArray(v) ? v : [v];
    return this;
  }
  upsert(v: Record<string, unknown> | Record<string, unknown>[], opts?: { onConflict?: string }) {
    this.op = "upsert";
    this.payload = Array.isArray(v) ? v : [v];
    this.onConflict = (opts?.onConflict ?? "id").split(",").map((x) => x.trim());
    return this;
  }
  update(v: Record<string, unknown>) {
    this.op = "update";
    this.payload = [v];
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }

  private add(col: string, test: (v: unknown) => boolean) {
    this.filters.push({ col, test });
    return this;
  }
  eq(c: string, v: unknown) { return this.add(c, (x) => String(x) === String(v)); }
  neq(c: string, v: unknown) { return this.add(c, (x) => String(x) !== String(v)); }
  gt(c: string, v: unknown) { return this.add(c, (x) => x != null && (x as number) > (v as number)); }
  gte(c: string, v: unknown) { return this.add(c, (x) => x != null && (x as number) >= (v as number)); }
  lt(c: string, v: unknown) { return this.add(c, (x) => x != null && (x as number) < (v as number)); }
  lte(c: string, v: unknown) { return this.add(c, (x) => x != null && (x as number) <= (v as number)); }
  in(c: string, arr: unknown[]) { const s = new Set(arr.map(String)); return this.add(c, (x) => s.has(String(x))); }
  ilike(c: string, p: string) { return this.add(c, (x) => like(x, p)); }
  is(c: string, v: null) {
    return this.add(c, (x) => (Array.isArray(x) ? x.length === 0 : x == v));
  }
  not(c: string, op: string, v: unknown) {
    if (op === "is") return this.add(c, (x) => x != v);
    if (op === "in") { const s = new Set(parseList(String(v))); return this.add(c, (x) => !s.has(String(x))); }
    if (op === "eq") return this.add(c, (x) => String(x) !== String(v));
    return this;
  }
  or(expr: string) {
    const parts = splitTop(expr).map((p) => {
      const [col, op, ...rest] = p.split(".");
      const val = rest.join(".");
      return (r: Row) => (op === "ilike" ? like(r[col], val) : op === "eq" ? String(r[col]) === val : false);
    });
    this.orFilters.push((r) => parts.some((f) => f(r)));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orderBy.push({ col, asc: opts?.ascending ?? true, nullsFirst: opts?.nullsFirst });
    return this;
  }
  range(from: number, to: number) { this.from_ = from; this.to_ = to; return this; }
  limit(n: number) { this.to_ = this.from_ + n - 1; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }

  private matches(row: Row) {
    return this.filters.every((f) => f.col.includes(".") || f.test(row[f.col])) && this.orFilters.every((f) => f(row));
  }

  private selectRows(): Row[] {
    const embeds = parseEmbeds(this.selectStr);
    let rows = tableRows(this.table).map((r) => attach(this.table, r, this.selectStr));
    rows = rows.filter((r) => this.matches(r));
    // gömülü filtreler: "listings.status"
    for (const f of this.filters.filter((x) => x.col.includes("."))) {
      const [rel, col] = f.col.split(".");
      rows = rows.map((r) => {
        const v = r[rel];
        if (Array.isArray(v)) return { ...r, [rel]: (v as Row[]).filter((x) => f.test(x[col])) };
        if (v && typeof v === "object") return { ...r, [rel]: f.test((v as Row)[col]) ? v : null };
        return r;
      });
    }
    for (const e of embeds.filter((x) => x.inner)) {
      rows = rows.filter((r) => (Array.isArray(r[e.name]) ? (r[e.name] as Row[]).length > 0 : r[e.name] != null));
    }
    for (const o of [...this.orderBy].reverse()) {
      rows.sort((a, b) => {
        const av = a[o.col], bv = b[o.col];
        if (av == null && bv == null) return 0;
        if (av == null) return o.nullsFirst ? -1 : 1;
        if (bv == null) return o.nullsFirst ? 1 : -1;
        const c = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv), "tr");
        return o.asc ? c : -c;
      });
    }
    return rows;
  }

  private stamp(table: string, v: Record<string, unknown>): Row {
    const now = new Date().toISOString();
    return {
      ...(DEFAULTS[table] ?? {}),
      user_id: DEMO_USER_ID,
      created_at: now,
      updated_at: now,
      ...(table === "jobs" ? { run_at: now } : {}),
      ...v,
      id: (v.id as string) ?? crypto.randomUUID(),
    } as Row;
  }

  private cascadeDelete(table: string, ids: Set<string>) {
    for (const [child, fk] of CASCADE[table] ?? []) {
      const rows = tableRows(child);
      const gone = new Set(rows.filter((r) => ids.has(String(r[fk]))).map((r) => r.id));
      if (gone.size) {
        getStore()[child] = rows.filter((r) => !gone.has(r.id));
        this.cascadeDelete(child, gone);
      }
    }
  }

  private run(): Result {
    const rows = tableRows(this.table);
    let affected: Row[] = [];

    if (this.op === "select") {
      const all = this.selectRows();
      const count = this.countMode ? all.length : null;
      if (this.head) return { data: null, error: null, count };
      const page = all.slice(this.from_, this.to_ === Infinity ? undefined : this.to_ + 1);
      return this.finish(page, count);
    }
    if (this.op === "insert") {
      affected = this.payload.map((v) => this.stamp(this.table, v));
      rows.push(...affected);
    }
    if (this.op === "upsert") {
      for (const v of this.payload) {
        const hit = rows.find((r) => this.onConflict.every((c) => String(r[c]) === String(v[c])));
        if (hit) {
          Object.assign(hit, v, { updated_at: new Date().toISOString() });
          affected.push(hit);
        } else {
          const row = this.stamp(this.table, v);
          rows.push(row);
          affected.push(row);
        }
      }
    }
    if (this.op === "update") {
      for (const r of rows) {
        if (this.matches(r)) {
          Object.assign(r, this.payload[0], { updated_at: new Date().toISOString() });
          affected.push(r);
        }
      }
    }
    if (this.op === "delete") {
      affected = rows.filter((r) => this.matches(r));
      const ids = new Set(affected.map((r) => r.id));
      getStore()[this.table] = rows.filter((r) => !ids.has(r.id));
      this.cascadeDelete(this.table, ids);
    }
    return this.returning ? this.finish(affected, null) : { data: null, error: null, count: null };
  }

  private finish(rows: Row[], count: number | null): Result {
    const clone = JSON.parse(JSON.stringify(rows));
    if (this.mode === "single") {
      return clone.length ? { data: clone[0], error: null, count } : { data: null, error: { message: "Kayıt bulunamadı" }, count };
    }
    if (this.mode === "maybe") return { data: clone[0] ?? null, error: null, count };
    return { data: clone, error: null, count };
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return new Promise<Result>((resolve) => resolve(this.run())).then(ok, fail);
  }
}

export function createDemoClient() {
  const claims = { sub: DEMO_USER_ID, email: DEMO_EMAIL };
  return {
    from: (table: string) => new Query(table),
    auth: {
      getClaims: async () => ({ data: { claims }, error: null }),
      getUser: async () => ({ data: { user: { id: DEMO_USER_ID, email: DEMO_EMAIL } }, error: null }),
      signInWithPassword: async () => ({ data: {}, error: null }),
      signUp: async () => ({ data: { session: {} }, error: null }),
      signOut: async () => ({ error: null }),
      exchangeCodeForSession: async () => ({ data: {}, error: null }),
    },
  };
}
