// Trend scoring + the seasonal retail calendar. Calendar trends are real recurring dates (computed, not
// researched), labelled source "calendar". Demand/competition numbers from it are heuristics and the UI says so.
import type { ArtStyle, TrendScores } from "../types";

export const TREND_WEIGHTS: Record<keyof TrendScores, number> = { demand: 0.25, competition: 0.15, audience: 0.1, seasonality: 0.15, profit: 0.15, organic: 0.1, ipRisk: 0.1 };

export function trendTotal(s: TrendScores) {
  const v =
    s.demand * TREND_WEIGHTS.demand +
    (100 - s.competition) * TREND_WEIGHTS.competition +
    s.audience * TREND_WEIGHTS.audience +
    s.seasonality * TREND_WEIGHTS.seasonality +
    s.profit * TREND_WEIGHTS.profit +
    s.organic * TREND_WEIGHTS.organic +
    (100 - s.ipRisk) * TREND_WEIGHTS.ipRisk;
  return Math.round(Math.max(0, Math.min(100, v)));
}

export const CATEGORIES: { name: string; style: ArtStyle; audience: number; organic: number }[] = [
  { name: "Automotive and motorsports", style: "racing", audience: 70, organic: 72 },
  { name: "Wildlife streetwear", style: "wildlife_badge", audience: 62, organic: 66 },
  { name: "Vintage collegiate", style: "vintage_collegiate", audience: 78, organic: 64 },
  { name: "Gym and bodybuilding", style: "gym_block", audience: 80, organic: 82 },
  { name: "Entrepreneurship and finance", style: "finance_type", audience: 60, organic: 74 },
  { name: "Outdoor heritage", style: "outdoor_heritage", audience: 72, organic: 68 },
  { name: "Motivational graphics", style: "motivational_stack", audience: 75, organic: 70 },
  { name: "Occupation-based humor", style: "occupation_humor", audience: 82, organic: 76 },
  { name: "Pet owners", style: "pet_owner", audience: 85, organic: 84 },
  { name: "Original anime-inspired artwork", style: "comic_burst", audience: 68, organic: 80 },
  { name: "Premium typography", style: "premium_type", audience: 55, organic: 58 },
  { name: "Seasonal collections", style: "retro_sunset", audience: 74, organic: 70 },
];

interface CalEvent { title: string; category: string; keywords: string[]; date: (y: number) => Date; windowDays: number; demand: number; competition: number }
const nthDow = (y: number, m: number, dow: number, n: number) => {
  const d = new Date(Date.UTC(y, m, 1));
  const off = (dow - d.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(y, m, 1 + off + (n - 1) * 7));
};
export const CALENDAR: CalEvent[] = [
  { title: "New Year fitness resolutions", category: "Gym and bodybuilding", keywords: ["gym shirt", "workout tee", "new year new me"], date: (y) => new Date(Date.UTC(y, 0, 2)), windowDays: 30, demand: 82, competition: 74 },
  { title: "Valentine's Day pet & couple gifts", category: "Pet owners", keywords: ["dog mom shirt", "valentine gift", "cat dad"], date: (y) => new Date(Date.UTC(y, 1, 14)), windowDays: 21, demand: 70, competition: 70 },
  { title: "St. Patrick's Day", category: "Seasonal collections", keywords: ["st patricks shirt", "lucky tee"], date: (y) => new Date(Date.UTC(y, 2, 17)), windowDays: 18, demand: 66, competition: 78 },
  { title: "Spring trail season", category: "Outdoor heritage", keywords: ["hiking shirt", "national outdoors", "trail tee"], date: (y) => new Date(Date.UTC(y, 3, 15)), windowDays: 45, demand: 64, competition: 55 },
  { title: "Nurses Week (May 6–12)", category: "Occupation-based humor", keywords: ["nurse shirt", "nurse week gift", "funny nurse tee"], date: (y) => new Date(Date.UTC(y, 4, 6)), windowDays: 21, demand: 78, competition: 72 },
  { title: "Mother's Day", category: "Pet owners", keywords: ["dog mom", "cat mom", "mothers day gift"], date: (y) => nthDow(y, 4, 0, 2), windowDays: 25, demand: 84, competition: 80 },
  { title: "Graduation season", category: "Vintage collegiate", keywords: ["graduation shirt", "class of", "senior tee"], date: (y) => new Date(Date.UTC(y, 4, 25)), windowDays: 35, demand: 72, competition: 68 },
  { title: "Father's Day", category: "Automotive and motorsports", keywords: ["dad shirt", "garage dad", "car guy gift"], date: (y) => nthDow(y, 5, 0, 3), windowDays: 25, demand: 86, competition: 78 },
  { title: "Summer / beach", category: "Seasonal collections", keywords: ["summer shirt", "beach tee", "sunset graphic"], date: (y) => new Date(Date.UTC(y, 6, 1)), windowDays: 60, demand: 70, competition: 76 },
  { title: "National Dog Day (Aug 26)", category: "Pet owners", keywords: ["dog lover shirt", "dog dad"], date: (y) => new Date(Date.UTC(y, 7, 26)), windowDays: 18, demand: 68, competition: 62 },
  { title: "Back to school / teachers", category: "Occupation-based humor", keywords: ["teacher shirt", "back to school"], date: (y) => new Date(Date.UTC(y, 7, 15)), windowDays: 30, demand: 80, competition: 82 },
  { title: "Fall outdoor & hunting season", category: "Wildlife streetwear", keywords: ["mountain shirt", "wildlife tee", "fall outdoors"], date: (y) => new Date(Date.UTC(y, 9, 1)), windowDays: 45, demand: 66, competition: 58 },
  { title: "Halloween", category: "Original anime-inspired artwork", keywords: ["halloween shirt", "spooky tee"], date: (y) => new Date(Date.UTC(y, 9, 31)), windowDays: 30, demand: 76, competition: 84 },
  { title: "Black Friday / holiday gifting", category: "Premium typography", keywords: ["gift for him", "gift for her", "graphic tee gift"], date: (y) => new Date(Date.UTC(y, 10, 27)), windowDays: 40, demand: 92, competition: 88 },
  { title: "Small Business Saturday", category: "Entrepreneurship and finance", keywords: ["entrepreneur shirt", "small business owner"], date: (y) => nthDow(y, 10, 6, 4), windowDays: 21, demand: 58, competition: 48 },
];

const DAY = 86400_000;
/** Seasonality 0-100 relative to today with a production/listing lead time (POD needs ~2–4 weeks). */
export function seasonality(peak: Date, windowDays: number, today = new Date(), leadDays = 21) {
  const days = (peak.getTime() - today.getTime()) / DAY;
  if (days < -3) return 0; // passed
  if (days <= leadDays + windowDays) return Math.round(100 - Math.max(0, days - leadDays) * (60 / windowDays));
  return Math.max(5, Math.round(40 - (days - leadDays - windowDays) / 4));
}

export function upcomingEvents(today = new Date(), horizonDays = 120) {
  const out: { ev: CalEvent; peak: Date; score: number }[] = [];
  for (const y of [today.getUTCFullYear(), today.getUTCFullYear() + 1]) {
    for (const ev of CALENDAR) {
      const peak = ev.date(y);
      const d = (peak.getTime() - today.getTime()) / DAY;
      if (d >= -3 && d <= horizonDays) out.push({ ev, peak, score: seasonality(peak, ev.windowDays, today) });
    }
  }
  return out.sort((a, b) => a.peak.getTime() - b.peak.getTime());
}
