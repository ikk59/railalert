import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import Panel from "./Panel";
import type { TrendDataPoint } from "@/types/railway";

interface Props {
  data: TrendDataPoint[];
  className?: string;
}

const LEVEL_COLORS = {
  紧急告警: "#ef4444",
  重要告警: "#f97316",
  一般告警: "#fbbf24",
  total: "#06b6d4",
};

export default function AlertTrendChart({ data, className = "" }: Props) {
  return (
    <Panel title="告警频率趋势" code="ALERT · TREND" className={`h-64 ${className}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2E4470" />
          <XAxis dataKey="time" stroke="#64748B" fontSize={10} />
          <YAxis stroke="#64748B" fontSize={10} />
          <Tooltip
            contentStyle={{ backgroundColor: "#1A2F50", border: "1px solid #2E4470", fontSize: 11 }}
            labelStyle={{ color: "#9CA3AF" }}
          />
          <Legend wrapperStyle={{ fontSize: 10 }} />
          <Line type="monotone" dataKey="total" stroke={LEVEL_COLORS.total} strokeWidth={2} name="总计" dot={false} />
          <Line type="monotone" dataKey="紧急告警" stroke={LEVEL_COLORS.紧急告警} strokeWidth={1.5} dot={false} />
          <Line type="monotone" dataKey="重要告警" stroke={LEVEL_COLORS.重要告警} strokeWidth={1.5} dot={false} />
          <Line type="monotone" dataKey="一般告警" stroke={LEVEL_COLORS.一般告警} strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </Panel>
  );
}
