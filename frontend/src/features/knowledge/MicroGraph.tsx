import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import type { KnowledgeNeighbor } from "@/types/railway";
import { CATEGORY_COLORS } from "./constants";

interface Props {
  centerId: string;
  nodes: KnowledgeNeighbor[];
  edges: { source: string; target: string; weight: number }[];
  onNodeClick: (id: string) => void;
}

export default function MicroGraph({ centerId, nodes, edges, onNodeClick }: Props) {
  const uniqueNodes = useMemo(() => {
    const seen = new Map<string, KnowledgeNeighbor>();
    for (const n of nodes) {
      if (n.id !== centerId && !seen.has(n.id)) {
        seen.set(n.id, n);
      }
    }
    return Array.from(seen.values());
  }, [nodes, centerId]);

  if (uniqueNodes.length === 0) {
    return <div className="py-8 text-center text-[#64748b] text-xs font-mono">暂无关联节点</div>;
  }

  const nodeIds = new Set([centerId, ...uniqueNodes.map((n) => n.id)]);

  const option = {
    tooltip: {
      confine: true,
      backgroundColor: "#1A2F50",
      borderColor: "#2E4470",
      textStyle: { color: "#E5E7EB", fontSize: 11 },
      formatter: (params: { dataType: string; data: Record<string, unknown> }) => {
        if (params.dataType === "node") {
          const d = params.data as { title: string; category: string; refs: number; weight: number };
          return `${d.title}<br/>分类: ${d.category}<br/>引用: ${d.refs} 次<br/>关联强度: ${d.weight}`;
        }
        return `关联强度: ${(params.data as { weight: number }).weight}`;
      },
    },
    series: [
      {
        type: "graph",
        layout: "force",
        roam: false,
        animation: false,
        force: { repulsion: 150, edgeLength: [60, 120], gravity: 0.15 },
        data: [
          {
            id: centerId,
            name: "当前",
            symbolSize: 20,
            itemStyle: { color: "#06B6D4" },
            label: { show: true, fontSize: 10, color: "#06B6D4", fontWeight: "bold" },
            title: "当前条目",
            category: "center",
            refs: 0,
            weight: 0,
          },
          ...uniqueNodes.map((n) => ({
            id: n.id,
            name: n.title.slice(0, 12),
            symbolSize: Math.max(10, 10 + n.refs * 3),
            category: n.category,
            itemStyle: { color: CATEGORY_COLORS[n.category] ?? "#64748B" },
            label: { show: true, fontSize: 8, color: "#9CA3AF" },
            title: n.title,
            refs: n.refs,
            weight: n.weight,
          })),
        ],
        edges: edges
          .filter((e) => nodeIds.has(e.target))
          .map((e) => ({
            source: centerId,
            target: e.target,
            lineStyle: { width: Math.max(1, e.weight * 2), color: "#2E4470" },
          })),
        emphasis: {
          focus: "adjacency",
          lineStyle: { width: 2 },
        },
      },
    ],
  };

  return (
    <ReactECharts
      option={option}
      style={{ height: "100%", width: "100%" }}
      onEvents={{
        click: (params: { dataType?: string; data?: Record<string, unknown> }) => {
          if (params.dataType === "node" && params.data && typeof (params.data as { id: string }).id === "string") {
            const clickedId = (params.data as { id: string }).id;
            if (clickedId !== centerId) {
              onNodeClick(clickedId);
            }
          }
        },
      }}
    />
  );
}
