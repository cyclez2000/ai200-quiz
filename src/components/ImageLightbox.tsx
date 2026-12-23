import React, { useEffect, useState } from "react";
import { X, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

interface ImageLightboxProps {
  src: string | null;
  caption?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  src,
  caption,
  onClose,
}) => {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setScale(1);
  }, [src]);

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") setScale((s) => Math.min(2.5, +(s + 0.25).toFixed(2)));
      if (e.key === "-") setScale((s) => Math.max(0.75, +(s - 0.25).toFixed(2)));
      if (e.key === "0") setScale(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="truncate text-sm font-medium text-slate-200">
          {caption || "原题高清截图 · 按 ESC 关闭"}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.75, +(s - 0.25).toFixed(2)))}
            className="rounded-lg bg-white/10 p-2 hover:bg-white/20"
            title="缩小 (-)"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="font-mono-tech min-w-[52px] text-center text-xs text-slate-300">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, +(s + 0.25).toFixed(2)))}
            className="rounded-lg bg-white/10 p-2 hover:bg-white/20"
            title="放大 (+)"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setScale(1)}
            className="rounded-lg bg-white/10 p-2 hover:bg-white/20"
            title="重置缩放 (0)"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-2 rounded-lg bg-white/15 p-2 hover:bg-white/25"
            title="关闭 (ESC)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-auto p-6">
        <div
          className="rounded-xl bg-white p-3 shadow-2xl transition-transform duration-150"
          style={{ transform: `scale(${scale})`, transformOrigin: "center center" }}
          onClick={(e) => e.stopPropagation()}
        >
          <img
            src={src}
            alt={caption || "Exam exhibit"}
            className="max-h-[82vh] max-w-[92vw] object-contain"
          />
        </div>
      </div>
    </div>
  );
};
