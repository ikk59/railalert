import { Component, lazy, Suspense, type ReactNode } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";

const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const AlertsPage = lazy(() => import("@/pages/AlertsPage"));
const InspectionsPage = lazy(() => import("@/pages/InspectionsPage"));
const AIPage = lazy(() => import("@/pages/AIPage"));
const KnowledgePage = lazy(() => import("@/pages/KnowledgePage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center h-full py-20">
          <div className="text-center">
            <p className="text-[#dc2626] font-mono text-sm mb-2">[ 组件渲染异常 ]</p>
            <button
              className="px-3 py-1.5 text-xs border border-[#e2e8f0] hover:bg-[#f1f5f9] cursor-pointer"
              onClick={() => this.setState({ hasError: false })}
            >
              重试
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageFallback() {
  return (
    <div className="flex items-center justify-center h-full py-20">
      <div className="text-[#64748b] font-mono text-[13px]">[ 加载中... ]</div>
    </div>
  );
}

export default function App() {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#0f172a]">
        <div className="text-[#64748b] font-mono text-[13px]">[ 初始化... ]</div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Suspense fallback={<PageFallback />}><LoginPage /></Suspense>} />
      {!token ? (
        <Route path="*" element={<Navigate to="/login" replace />} />
      ) : (
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><DashboardPage /></Suspense></ErrorBoundary>} />
          <Route path="/alerts" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><AlertsPage /></Suspense></ErrorBoundary>} />
          <Route path="/inspections" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><InspectionsPage /></Suspense></ErrorBoundary>} />
          <Route path="/ai" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><AIPage /></Suspense></ErrorBoundary>} />
          <Route path="/knowledge" element={<ErrorBoundary><Suspense fallback={<PageFallback />}><KnowledgePage /></Suspense></ErrorBoundary>} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      )}
    </Routes>
  );
}
