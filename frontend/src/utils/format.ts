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
