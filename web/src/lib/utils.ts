export { cn } from "cn"

/**
 * Chuẩn hóa chuỗi tiếng Việt không dấu để tìm kiếm nhanh (VD: "ha noi", "python backend").
 */
export function removeVietnameseTones(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function expandSearchHaystack(normalized: string): string {
  let out = normalized;
  if (out.includes("ho chi minh") || out.includes("tp hcm") || out.includes("tphcm")) {
    out += " ho chi minh tp hcm tphcm hcm sai gon";
  }
  if (out.includes("ha noi")) {
    out += " ha noi hn";
  }
  return out;
}

/**
 * Tìm kiếm tiếng Việt không dấu, hỗ trợ nhiều từ khóa rời nhau (VD: "python ha noi", "nguyen khoa").
 */
export function matchesSearchQuery(
  query: string,
  ...fields: Array<string | string[] | null | undefined>
): boolean {
  const cleanQ = removeVietnameseTones(query || "");
  if (!cleanQ) return true;
  const tokens = cleanQ.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const rawJoined = fields
    .map((f) => (Array.isArray(f) ? f.join(" ") : f || ""))
    .join(" ");
  const haystack = expandSearchHaystack(removeVietnameseTones(rawJoined));
  return tokens.every((tok) => haystack.includes(tok));
}
