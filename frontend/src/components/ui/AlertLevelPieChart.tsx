import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import Panel from "./Panel";
import type { LevelStatsDataPoint } from "@/types/railway";

interface Props {
  data: LevelStatsDataPoint[];
  className?: string;
}

const LEVEL_COLORS: Record<string, string> = {
  紧急告警: "#ef4444",
  重要告警: "#f97316",
  一般告警: "#fbbf24",
};

export default function AlertLevelPieChart({ data, className = "" }: Props) {
  return (
    <Panel title="告警等级占比" code="LEVEL · STATS" className={`h-64 ${className}`}>
      <div className="flex h-full">
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                outerRadius={70}
                dataKey="count"
                nameKey="level"
                stroke="none"
                label={(props) => {
                  const item = data[props.index ?? 0];
                  return item ? `${item.level.replace("告警", "")} ${item.percentage}%` : "";
                }}
                labelLine={false}
              >
                {data.map((entry) => (
                  <Cell key={entry.level} fill={LEVEL_COLORS[entry.level] || "#64748b"} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: "#1A2F50", border: "1px solid #2E4470", fontSize: 11 }}
                formatter={(value, name) => [`${value} 起`, name as string]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="w-28 flex flex-col justify-center gap-2 pr-2">
          {data.map((item) => (
            <div key={item.level} className="flex items-center gap-1.5 text-[10px]">
              <span
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ background: LEVEL_COLORS[item.level] || "#64748b" }}
              />
              <span className="text-[#9ca3af]">{item.level.replace("告警", "")}</span>
              <span className="font-mono text-[#64748b] ml-auto">{item.count}</span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}
