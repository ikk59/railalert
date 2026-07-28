import { Outlet } from "react-router-dom";
import TopBar from "@/components/TopBar";

export default function Layout() {
  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#f0f4f8] text-[#0f172a]">
      <TopBar />
      <main className="flex-1 overflow-auto p-4">
        <Outlet />
      </main>
    </div>
  );
}
