type Tone = "cyan" | "emerald" | "amber" | "red" | "orange" | "yellow" | "neutral";

const map: Record<Tone, string> = {
  cyan: "#0066ff",
  emerald: "#059669",
  amber: "#d97706",
  red: "#dc2626",
  orange: "#ea580c",
  yellow: "#eab308",
  neutral: "#94a3b8",
};

interface Props {
  tone?: Tone;
  pulse?: boolean;
  size?: number;
  label?: string;
  className?: string;
}

export default function StatusLight({
  tone = "emerald",
  pulse = false,
  size = 8,
  label,
  className = "",
}: Props) {
  const color = map[tone];
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span
        className="relative inline-flex"
        style={{ width: size, height: size }}
      >
        {pulse && (
          <span
            className="anim-pulse absolute inset-0 rounded-full"
            style={{ background: color }}
          />
        )}
        <span
          className="relative rounded-full"
          style={{
            width: size,
            height: size,
            background: color,
            boxShadow: `0 0 6px ${color}80, 0 0 2px ${color}`,
          }}
        />
      </span>
      {label && (
        <span
          className="font-mono text-[13px] uppercase tracking-wider"
          style={{ color: color }}
        >
          {label}
        </span>
      )}
    </span>
  );
}
