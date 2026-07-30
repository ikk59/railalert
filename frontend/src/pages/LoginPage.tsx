import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

export default function LoginPage() {
  const { login, token } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (token) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username, password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center justify-center h-screen w-screen bg-[#0f172a]">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#0066ff] opacity-5 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-[#059669] opacity-5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-sm mx-4">
        <div className="border border-[#1e293b] bg-[#0f172a] p-8">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-2 h-2 bg-[#0066ff]" />
              <span className="text-[#64748b] font-mono text-[11px] tracking-widest uppercase">
                RAILWAY AI SYSTEM
              </span>
            </div>
            <h1 className="text-[#f8fafc] text-xl font-display font-semibold tracking-tight">
              铁路轨道异常检测系统
            </h1>
            <p className="text-[#64748b] font-mono text-[11px] mt-1">v4.3.2 — 管理员登录</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-[#94a3b8] font-mono text-[11px] tracking-wider uppercase mb-2">
                用户名
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
                className="w-full bg-[#1e293b] border border-[#334155] text-[#f8fafc] px-3 py-2.5 font-mono text-sm focus:outline-none focus:border-[#0066ff] transition-colors"
                placeholder="请输入用户名"
              />
            </div>

            <div>
              <label className="block text-[#94a3b8] font-mono text-[11px] tracking-wider uppercase mb-2">
                密码
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="w-full bg-[#1e293b] border border-[#334155] text-[#f8fafc] px-3 py-2.5 font-mono text-sm focus:outline-none focus:border-[#0066ff] transition-colors"
                placeholder="请输入密码"
              />
            </div>

            {error && (
              <div className="border border-[#dc2626]/40 bg-[#dc2626]/10 px-3 py-2">
                <p className="text-[#fca5a5] font-mono text-xs">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0066ff] hover:bg-[#0052cc] disabled:opacity-50 text-[#f8fafc] font-mono text-sm tracking-wider uppercase py-2.5 transition-colors cursor-pointer"
            >
              {loading ? "验证中..." : "登 录"}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-[#1e293b]">
            <p className="text-[#475569] font-mono text-[10px] text-center">
              AUTHORIZED PERSONNEL ONLY
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
