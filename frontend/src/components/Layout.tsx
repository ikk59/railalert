import { Outlet } from "react-router-dom";
import TopBar from "@/components/TopBar";
import SideNav from "@/components/SideNav";

export default function Layout() {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#152238] text-[#e5e7eb]">
      <div className="flex flex-col flex-1">
        <TopBar />
        <div className="flex flex-1 overflow-hidden">
          <SideNav />
          <main className="flex-1 overflow-auto p-4">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}