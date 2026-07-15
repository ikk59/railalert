import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import Panel from "./Panel";
import type { DistributionDataPoint } from "@/types/railway";

interface Props {
  data: DistributionDataPoint[];
  className?: string;
}

const COLORS = ["#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#64748b"];

export default function ForeignBodyDistributionChart({ data, className = "" }: Props) {
  return (
    <Panel title="异物类型分布" code="TYPE · DIST" className={`h-64 ${className}`}>
      <div className="flex h-full">
        <div className="flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={40}
                outerRadius={70}
                dataKey="count"
                nameKey="type"
                stroke="none"
              >
                {data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: "#1A2F50", border: "1px solid #2E4470", fontSize: 11 }}
                formatter={(value, name) => [`${value} 起`, name as string]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="w-32 flex flex-col justify-center gap-1.5 pr-2">
          {data.map((item, index) => (
            <div key={item.type} className="flex items-center gap-1.5 text-[10px]">
              <span className="w-2 h-2 rounded-sm shrink-0" style={{ background: COLORS[index % COLORS.length] }} />
              <span className="text-[#9ca3af] truncate">{item.type}</span>
              <span className="font-mono text-[#64748b] ml-auto">{item.percentage}%</span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}
