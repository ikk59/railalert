export default function LoadingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-[#1a2f50] border border-[#2e4470] px-3 py-2" style={{ borderRadius: 4 }}>
        <div className="font-mono text-[10px] text-[#06b6d4] mb-1">AI</div>
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" />
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" style={{ animationDelay: "0.2s" }} />
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" style={{ animationDelay: "0.4s" }} />
        </div>
      </div>
    </div>
  );
}
