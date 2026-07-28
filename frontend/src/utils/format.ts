/** 时间戳（秒）→ HH:MM:SS */
export function formatTime(ts: number): string {
  return new Date(ts * 1000).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** ISO 时间串 → "MM-DD HH:MM"（取第 5~16 字符，T 替换为空格） */
export function formatIsoMinute(iso?: string): string {
  return iso?.slice(5, 16).replace("T", " ") ?? "";
}

/** 解析 "YYYY-MM-DD HH:MM" / "YYYY-MM-DD HH:MM:SS" 为 Date（与后端 _parse_dt 对齐） */
export function parseDt(value: string): Date {
  const s = value.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return new Date(NaN);
  const [, y, mo, d, h, mi, se] = m;
  return new Date(+y, +mo - 1, +d, +h, +mi, se ? +se : 0);
}
