export function cx(...c: unknown[]) {
  return c.filter((x): x is string => typeof x === "string" && x.length > 0).join(" ");
}
