/**
 * GET /api/holidays?year=2026
 *
 * Real Cambodian public holidays from the Nager.Date API (no key needed), used
 * for demand planning and the events panel. Never invented.
 */
import { fetchJson, json, q, send, type ApiRequest, type ApiResponse } from "./_lib/http.js";
import type { Holiday, HolidaysResponse } from "../shared/api-types.js";

interface NagerHoliday {
  date: string;
  localName: string;
  name: string;
  countryCode: string;
  global?: boolean;
  counties?: string[] | null;
  types?: string[];
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const year = Number(q(req, "year")) || new Date().getFullYear();
  const generatedAt = new Date().toISOString();
  const base = {
    provider: "nager" as const,
    generatedAt,
    year,
    attribution: "Holiday data © Nager.Date (public domain)",
  };

  const result = await fetchJson<NagerHoliday[]>(`https://date.nager.at/api/v3/PublicHolidays/${year}/KH`, {
    timeoutMs: 7000,
  });

  if (!result.ok || !Array.isArray(result.data)) {
    const payload: HolidaysResponse = {
      ...base,
      configured: true,
      detail: `holiday provider error: ${result.ok ? "unexpected payload" : result.error}`,
      holidays: [],
    };
    send(res, json(payload, 200, "s-maxage=300"));
    return;
  }

  const holidays: Holiday[] = result.data
    .map((h) => ({
      date: h.date,
      name: h.name,
      nameEn: h.name,
      localName: h.localName ?? null,
      type: h.types?.[0] ?? (h.global ? "Public" : "Observance"),
      nationwide: h.global !== false,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const payload: HolidaysResponse = {
    ...base,
    configured: true,
    detail: `${holidays.length} public holidays in ${year}`,
    holidays,
  };

  send(res, json(payload, 200, "s-maxage=86400, stale-while-revalidate=604800"));
}
