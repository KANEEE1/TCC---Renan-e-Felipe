"use client";

import { useState } from "react";
import { PlayCircle, X } from "lucide-react";

const YOUTUBE_VIDEO_ID = "vUpum87uSV8";

// Card com o vídeo de apresentação do sistema, mostrado no topo da tela inicial.
export function IntroVideo() {
  const [open, setOpen] = useState(false);

  return (
    <div className="px-4">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mb-5 flex w-full items-center gap-3 rounded-2xl border-2 border-indigo-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-indigo-300 hover:bg-indigo-50/50"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white">
          <PlayCircle size={22} />
        </span>
        <span>
          <span className="block font-semibold text-slate-900">Vídeo de apresentação</span>
          <span className="block text-sm text-slate-500">Veja como o sistema funciona em poucos minutos</span>
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setOpen(false)}
        >
          <div className="w-full max-w-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between text-white">
              <span className="font-semibold">Vídeo de apresentação</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              >
                <X size={18} />
              </button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
              <iframe
                className="h-full w-full"
                src={`https://www.youtube.com/embed/${YOUTUBE_VIDEO_ID}`}
                title="Vídeo de apresentação do sistema"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
