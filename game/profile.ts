import {
  DEFAULT_PROFILES,
  defaultProfileForSeat,
  type BottomStyle,
  type FootwearStyle,
  type PlayerProfile,
  type RacketStyle,
  type ShirtStyle,
} from "./match";

export {
  DEFAULT_PROFILES,
  defaultProfileForSeat,
  type BottomStyle,
  type FootwearStyle,
  type PlayerProfile,
  type RacketStyle,
  type ShirtStyle,
};

export const SHIRT_STYLES: { id: ShirtStyle; label: string }[] = [
  { id: "club", label: "Áo CLB" },
  { id: "polo", label: "Áo Polo" },
  { id: "tank", label: "Ba lỗ" },
  { id: "sleeveless", label: "Sát nách" },
  { id: "shirtless", label: "Cởi trần" },
];

export const SHIRT_COLORS = [
  "#9cd467",
  "#e65c6c",
  "#f4f6f0",
  "#2a3136",
  "#f4b942",
  "#4fa8e8",
  "#f1959b",
  "#b482e8",
];

export const BOTTOM_STYLES: { id: BottomStyle; label: string }[] = [
  { id: "shorts", label: "Quần đùi" },
  { id: "stripe", label: "Kẻ sọc" },
  { id: "jogger", label: "Quần lửng" },
  { id: "skirt", label: "Chân váy" },
];

export const BOTTOM_COLORS = [
  "#2e3f47",
  "#1f2428",
  "#7cb84d",
  "#d96e7d",
  "#3b6ea8",
  "#eae6dc",
];

export const FOOTWEAR_OPTIONS: {
  id: FootwearStyle;
  label: string;
  base: string;
  accent: string;
  kind: "pro" | "honeycomb" | "flipflop" | "barefoot";
}[] = [
  { id: "pro_red", label: "Giày Đỏ", base: "#f6f3ea", accent: "#e8535c", kind: "pro" },
  { id: "pro_neon", label: "Giày Neon", base: "#252e33", accent: "#c7f95c", kind: "pro" },
  { id: "pro_blue", label: "Giày Xanh", base: "#eef5fa", accent: "#48b1f0", kind: "pro" },
  { id: "honeycomb", label: "Dép tổ ong", base: "#e8e0c5", accent: "#a89d7a", kind: "honeycomb" },
  { id: "flipflop", label: "Dép tông", base: "#4f8fa6", accent: "#f0c869", kind: "flipflop" },
  { id: "barefoot", label: "Chân đất", base: "", accent: "", kind: "barefoot" },
];

export const RACKET_OPTIONS: {
  id: RacketStyle;
  label: string;
  frame: string;
  grip: string;
  trail: string;
}[] = [
  { id: "classic", label: "Cổ điển", frame: "#cbef92", grip: "#efd1a1", trail: "#e6ffd4" },
  { id: "carbon_red", label: "Carbon Đỏ", frame: "#ff5c6c", grip: "#23282d", trail: "#ff9ca8" },
  { id: "gold", label: "Hoàng kim", frame: "#ffd65c", grip: "#f4f2ea", trail: "#ffe680" },
  { id: "cyan", label: "Băng lam", frame: "#5be7ff", grip: "#23323b", trail: "#9cf2ff" },
  { id: "purple", label: "Tử điện", frame: "#cc8cff", grip: "#2a2335", trail: "#e3b8ff" },
  { id: "sakura", label: "Sakura", frame: "#ff9ec7", grip: "#f7eff2", trail: "#ffcce2" },
];

const VALID_SHIRT = new Set<ShirtStyle>(["club", "polo", "tank", "sleeveless", "shirtless"]);
const VALID_BOTTOM = new Set<BottomStyle>(["shorts", "stripe", "jogger", "skirt"]);
const VALID_FOOTWEAR = new Set<FootwearStyle>([
  "pro_red",
  "pro_neon",
  "pro_blue",
  "honeycomb",
  "flipflop",
  "barefoot",
]);
const VALID_RACKET = new Set<RacketStyle>([
  "classic",
  "carbon_red",
  "gold",
  "cyan",
  "purple",
  "sakura",
]);

function safeHex(c: unknown, fallback: string): string {
  return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback;
}

export function sanitizeProfile(raw: unknown, fallbackSeat = 0): PlayerProfile {
  const def = defaultProfileForSeat(fallbackSeat, false);
  if (!raw || typeof raw !== "object") return def;
  const r = raw as Partial<PlayerProfile>;
  const cleanName =
    typeof r.name === "string"
      ? r.name.replace(/[\r\n\t]+/g, " ").trim().slice(0, 14)
      : "";

  return {
    name: cleanName || def.name,
    shirtStyle: VALID_SHIRT.has(r.shirtStyle as ShirtStyle)
      ? (r.shirtStyle as ShirtStyle)
      : def.shirtStyle,
    shirtColor: safeHex(r.shirtColor, def.shirtColor),
    bottomStyle: VALID_BOTTOM.has(r.bottomStyle as BottomStyle)
      ? (r.bottomStyle as BottomStyle)
      : def.bottomStyle,
    bottomColor: safeHex(r.bottomColor, def.bottomColor),
    footwear: VALID_FOOTWEAR.has(r.footwear as FootwearStyle)
      ? (r.footwear as FootwearStyle)
      : def.footwear,
    racket: VALID_RACKET.has(r.racket as RacketStyle)
      ? (r.racket as RacketStyle)
      : def.racket,
  };
}

export function getFootwearMeta(id: FootwearStyle) {
  return FOOTWEAR_OPTIONS.find((f) => f.id === id) ?? FOOTWEAR_OPTIONS[0];
}

export function getRacketMeta(id: RacketStyle) {
  return RACKET_OPTIONS.find((r) => r.id === id) ?? RACKET_OPTIONS[0];
}
