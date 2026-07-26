export default function LoadingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2" style={{ borderRadius: 4 }}>
        <div className="font-mono text-[11px] text-[#0066ff] mb-1">AI</div>
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 bg-[#0066ff] rounded-full animate-pulse" />
          <span className="w-1.5 h-1.5 bg-[#0066ff] rounded-full animate-pulse" style={{ animationDelay: "0.2s" }} />
          <span className="w-1.5 h-1.5 bg-[#0066ff] rounded-full animate-pulse" style={{ animationDelay: "0.4s" }} />
        </div>
      </div>
    </div>
  );
}
