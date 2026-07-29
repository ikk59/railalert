import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { ZoomIn, ZoomOut, Compass, RotateCcw } from "lucide-react";
import type { PatrolTask } from "../types";
import { UPBOUND_LINE, DOWNBOUND_LINE } from "../lineGeometry";

interface GisLeafletMapProps {
  tasks: PatrolTask[];
  selectedTask: PatrolTask | null;
  onSelectTask: (task: PatrolTask) => void;
}

const FIT_BOUNDS: [[number, number], [number, number]] = [
  [22.58, 108.05],
  [22.98, 108.75],
];

export const GisLeafletMap: React.FC<GisLeafletMapProps> = ({
  tasks,
  selectedTask,
  onSelectTask,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const trackLinesGroupRef = useRef<L.LayerGroup | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const lastFlownIdRef = useRef<string | null>(null);

  const [mileageSearch] = useState("K139+000");
  const [zoomLevel, setZoomLevel] = useState(100);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const outerBounds = L.latLngBounds([22.6, 108.1], [22.98, 108.6]);

      const map = L.map(mapContainerRef.current, {
        center: [22.825, 108.34],
        zoom: 12.8,
        minZoom: 11,
        maxZoom: 17,
        maxBounds: outerBounds,
        maxBoundsViscosity: 0.9,
        zoomControl: false,
        attributionControl: false,
      });

      const tileUrl =
        "https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}";
      tileLayerRef.current = L.tileLayer(tileUrl, {
        maxZoom: 19,
        subdomains: "1234",
      }).addTo(map);

      trackLinesGroupRef.current = L.layerGroup().addTo(map);
      markersGroupRef.current = L.layerGroup().addTo(map);

      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !trackLinesGroupRef.current) return;
    trackLinesGroupRef.current.clearLayers();

    const upLineCoords = UPBOUND_LINE;
    const downLineCoords = DOWNBOUND_LINE;

    const freightRingCoords: [number, number][] = [
      [22.755, 108.15],
      [22.751, 108.19],
      [22.752, 108.23],
      [22.7538, 108.2612],
      [22.762, 108.31],
      [22.775, 108.36],
      [22.805, 108.42],
      [22.842, 108.465],
      [22.875, 108.485],
    ];

    const yardSiding1: [number, number][] = [
      [22.7528, 108.245],
      [22.7535, 108.2612],
      [22.7548, 108.28],
    ];
    const yardSiding2: [number, number][] = [
      [22.7548, 108.245],
      [22.7541, 108.2612],
      [22.7528, 108.28],
    ];

    const airportLineCoords: [number, number][] = [
      [22.8601, 108.4358],
      [22.835, 108.418],
      [22.795, 108.385],
      [22.75, 108.345],
      [22.712, 108.31],
      [22.68, 108.285],
      [22.645, 108.235],
      [22.605, 108.17],
    ];

    const crossover1: [number, number][] = [
      [22.8273, 108.3188],
      [22.8273 - 0.0028, 108.3188 - 0.0012],
    ];
    const crossover2: [number, number][] = [
      [22.8601, 108.4358],
      [22.8601 - 0.0022, 108.4358 - 0.0018],
    ];
    const crossover3: [number, number][] = [
      [22.875, 108.485],
      [22.875 - 0.0028, 108.485 - 0.0012],
    ];

    L.polyline(upLineCoords, {
      color: "#2563eb",
      weight: 5,
      opacity: 0.95,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(trackLinesGroupRef.current);

    L.polyline(downLineCoords, {
      color: "#9333ea",
      weight: 5,
      opacity: 0.95,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(trackLinesGroupRef.current);

    L.polyline(freightRingCoords, {
      color: "#d97706",
      weight: 4,
      dashArray: "8, 6",
      opacity: 0.9,
    }).addTo(trackLinesGroupRef.current);

    L.polyline(yardSiding1, { color: "#f59e0b", weight: 2.5, opacity: 0.85 }).addTo(
      trackLinesGroupRef.current,
    );
    L.polyline(yardSiding2, { color: "#f59e0b", weight: 2.5, opacity: 0.85 }).addTo(
      trackLinesGroupRef.current,
    );

    L.polyline(airportLineCoords, {
      color: "#059669",
      weight: 4,
      dashArray: "6, 6",
      opacity: 0.9,
    }).addTo(trackLinesGroupRef.current);

    L.polyline(crossover1, { color: "#475569", weight: 3, opacity: 0.8 }).addTo(
      trackLinesGroupRef.current,
    );
    L.polyline(crossover2, { color: "#475569", weight: 3, opacity: 0.8 }).addTo(
      trackLinesGroupRef.current,
    );
    L.polyline(crossover3, { color: "#475569", weight: 3, opacity: 0.8 }).addTo(
      trackLinesGroupRef.current,
    );

    mapInstanceRef.current.fitBounds(L.latLngBounds(FIT_BOUNDS), { padding: [30, 40] });

    const stations = [
      { name: "K005+000 石埠 (西向枢纽接轨点)", lat: 22.725, lng: 108.08, isJunction: true, type: "junction" },
      { name: "K030+000 南宁站 (特等主客站)", lat: 22.8273, lng: 108.3188, isJunction: true, type: "major" },
      { name: "K045+000 凤岭北 (S弯精检复杂区)", lat: 22.851, lng: 108.395, isJunction: false, type: "minor" },
      { name: "K055+000 南宁东站 (特等高铁枢纽)", lat: 22.8601, lng: 108.4358, isJunction: true, type: "major" },
      { name: "K070+000 三塘/五塘 (货运环线汇流点)", lat: 22.875, lng: 108.485, isJunction: true, type: "junction" },
      { name: "K095+000 六景郁江特大桥 (跨江长桥区)", lat: 22.915, lng: 108.61, isJunction: false, type: "bridge" },
      { name: "K120+000 宾阳 (湘桂干线接轨点)", lat: 22.955, lng: 108.72, isJunction: true, type: "junction" },
      { name: "BR-015 南宁南站 (特等货运编组场)", lat: 22.7538, lng: 108.2612, isJunction: true, type: "yard" },
      { name: "AP-030 吴圩国际机场 T2 航站楼站", lat: 22.68, lng: 108.285, isJunction: true, type: "airport" },
      { name: "AP-055 扶绥南站 (南崇高铁专线)", lat: 22.605, lng: 108.17, isJunction: false, type: "minor" },
    ];

    stations.forEach((st) => {
      let nodeColor = "#ffffff";
      const radius = st.isJunction ? 7 : 5;

      if (st.type === "major") nodeColor = "#3b82f6";
      else if (st.type === "yard") nodeColor = "#f59e0b";
      else if (st.type === "airport") nodeColor = "#10b981";
      else if (st.type === "junction") nodeColor = "#8b5cf6";
      else if (st.type === "bridge") nodeColor = "#ef4444";

      const stMarker = L.circleMarker([st.lat, st.lng], {
        radius: radius,
        fillColor: nodeColor,
        fillOpacity: 1,
        color: "#0f172a",
        weight: st.isJunction ? 3 : 2,
      });

      stMarker.bindTooltip(st.name, {
        permanent: true,
        direction: "top",
        className: "station-tooltip font-bold text-xs shadow-sm",
      });
      stMarker.addTo(trackLinesGroupRef.current!);
    });
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !markersGroupRef.current) return;
    markersGroupRef.current.clearLayers();

    tasks.forEach((task) => {
      const isSelected = selectedTask?.id === task.id;

      let iconHtml: string;
      if (task.roleType === "DRONE") {
        iconHtml = `
          <div style="
            position: relative;
            transform: translate(-50%, -50%);
            background: white;
            border: 2px solid #2563eb;
            border-radius: 9999px;
            padding: 4px 10px;
            box-shadow: 0 4px 12px rgba(37,99,235,0.25);
            display: inline-flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
            white-space: nowrap;
            ${isSelected ? "scale: 1.15;" : ""}
          ">
            <span style="width: 8px; height: 8px; border-radius: 9999px; background: #2563eb; display: inline-block;"></span>
            <span style="font-weight: 800; font-size: 11px; color: #1e293b;">${task.assigneeName}</span>
            <span style="font-size: 10px; font-weight: 700; background: #dbeafe; color: #1d4ed8; padding: 1px 6px; border-radius: 9999px;">
              ${task.lineType}
            </span>
          </div>
        `;
      } else {
        iconHtml = `
          <div style="
            position: relative;
            transform: translate(-50%, -50%);
            background: white;
            border: 2px solid #10b981;
            border-radius: 9999px;
            padding: 4px 10px;
            box-shadow: 0 4px 12px rgba(16,185,129,0.25);
            display: inline-flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
            white-space: nowrap;
            ${isSelected ? "scale: 1.15;" : ""}
          ">
            <span style="width: 8px; height: 8px; border-radius: 9999px; background: #10b981; display: inline-block;"></span>
            <span style="font-weight: 800; font-size: 11px; color: #1e293b;">巡检工: ${task.assigneeName}</span>
          </div>
        `;
      }

      const customIcon = L.divIcon({
        className: "custom-railway-marker",
        html: iconHtml,
        iconSize: [0, 0],
      });

      const marker = L.marker([task.lat, task.lng], { icon: customIcon });
      marker.on("click", () => onSelectTask(task));
      marker.addTo(markersGroupRef.current!);
    });
  }, [tasks, selectedTask, onSelectTask]);

  useEffect(() => {
    if (
      selectedTask &&
      mapInstanceRef.current &&
      selectedTask.id !== lastFlownIdRef.current
    ) {
      lastFlownIdRef.current = selectedTask.id;
      mapInstanceRef.current.flyTo([selectedTask.lat, selectedTask.lng], 15, {
        duration: 1,
      });
    }
  }, [selectedTask]);

  const handleZoomIn = () => {
    mapInstanceRef.current?.zoomIn();
    setZoomLevel((prev) => Math.min(prev + 10, 200));
  };

  const handleZoomOut = () => {
    mapInstanceRef.current?.zoomOut();
    setZoomLevel((prev) => Math.max(prev - 10, 50));
  };

  const handleRecenter = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.flyToBounds(L.latLngBounds(FIT_BOUNDS), {
      padding: [30, 40],
      duration: 0.8,
    });
  };

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-slate-100">
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      <div className="absolute top-4 left-4 z-20 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200/90 shadow-md px-3 py-2 flex items-center space-x-3 text-xs font-bold text-slate-700">
        <div className="flex items-center space-x-1.5 px-1.5 py-0.5 bg-slate-100 rounded text-[11px] font-black text-slate-800">
          <span>南宁铁路枢纽</span>
        </div>
        <div className="flex items-center space-x-1">
          <span className="w-3 h-1 bg-blue-600 rounded-full inline-block"></span>
          <span>柳南上行线</span>
        </div>
        <div className="flex items-center space-x-1">
          <span className="w-3 h-1 bg-purple-600 rounded-full inline-block"></span>
          <span>柳南下行线</span>
        </div>
        <div className="flex items-center space-x-1">
          <span className="w-3 h-1 bg-amber-600 border border-dashed border-amber-800 rounded-full inline-block"></span>
          <span>南宁南货运支线</span>
        </div>
        <div className="flex items-center space-x-1">
          <span className="w-3 h-1 bg-emerald-600 border border-dashed border-emerald-800 rounded-full inline-block"></span>
          <span>吴圩机场高铁线</span>
        </div>
        <div className="flex items-center space-x-1">
          <span className="w-3 h-0.5 bg-slate-600 inline-block"></span>
          <span>站内渡线道岔</span>
        </div>
      </div>

      <div className="absolute top-4 right-4 z-20 flex items-center space-x-1.5 bg-white/95 backdrop-blur-md p-1.5 rounded-xl border border-slate-200/90 shadow-md">
        <button
          onClick={handleZoomIn}
          title="放大"
          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={handleZoomOut}
          title="缩小"
          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={handleRecenter}
          title="重置"
          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
        >
          <Compass className="w-4 h-4" />
        </button>
        <button
          onClick={handleRecenter}
          title="刷新"
          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-slate-200 my-auto" />

        <div className="flex items-center space-x-1.5 px-2 py-1 bg-slate-100 rounded-lg text-xs font-mono font-bold text-slate-700">
          <span>{mileageSearch}</span>
          <span className="text-[10px] text-slate-400">· {zoomLevel}%</span>
        </div>
      </div>

      {selectedTask && (
        <div className="absolute bottom-4 left-4 z-20 w-80 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl p-4 text-xs font-sans">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-ping"></span>
              <span className="font-black text-sm text-slate-800">
                {selectedTask.assigneeName}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-mono font-bold text-[10px]">
              {selectedTask.mileageRange}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400 font-bold mb-1">续航电池</p>
              <p className="font-extrabold text-base text-emerald-600 font-mono">
                {selectedTask.batteryPct ?? 67}%
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400 font-bold mb-1">巡检速度</p>
              <p className="font-extrabold text-base text-slate-800 font-mono">
                {selectedTask.speedKmH ?? 53.8}{" "}
                <span className="text-xs font-sans text-slate-500">km/h</span>
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400 font-bold mb-1">轨道 / 环境</p>
              <p className="font-extrabold text-base text-blue-600 font-mono">
                {selectedTask.tempC ?? 24}{" "}
                <span className="text-xs font-sans text-slate-500">℃</span>
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400 font-bold mb-1">通信链路</p>
              <p className="font-extrabold text-base text-purple-600 font-mono">
                {selectedTask.signalStrength || "5G · 98%"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
