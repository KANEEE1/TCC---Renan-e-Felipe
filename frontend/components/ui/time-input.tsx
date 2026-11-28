"use client";

import { useEffect, useRef, useState } from "react";

interface TimeInputProps {
  // "HH:MM" ou ""
  value: string;
  onChange: (value: string) => void;
  id?: string;
  "aria-label"?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  // Horários sugeridos (ex.: de 30 em 30 min), num dropdown estilizado; qualquer valor digitado também é aceito.
  presets?: string[];
}

function formatDigits(digits: string) {
  const d = digits.slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

// Input de horário digitado como texto, sempre 24h (ex.: 12:21), em vez do <input type="time">
// nativo: o seletor nativo segue o idioma do navegador/SO (podendo vir em 12h com AM/PM) e o
// atributo `lang` no elemento não é respeitado por todos os navegadores (o Chrome ignora).
export function TimeInput({ value, onChange, className = "", presets, disabled, ...rest }: TimeInputProps) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => setText(value), [value]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    setText(formatDigits(digits));
    if (digits.length === 4) {
      const hh = Math.min(23, parseInt(digits.slice(0, 2), 10));
      const mm = Math.min(59, parseInt(digits.slice(2, 4), 10));
      onChange(`${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`);
    }
  };

  const handleBlur = () => {
    const digits = text.replace(/\D/g, "");
    if (digits.length === 0) {
      onChange("");
      setText("");
      return;
    }
    const padded = digits.padEnd(4, "0");
    const hh = Math.min(23, parseInt(padded.slice(0, 2), 10));
    const mm = Math.min(59, parseInt(padded.slice(2, 4), 10));
    const final = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    setText(final);
    onChange(final);
  };

  const selectPreset = (time: string) => {
    setText(time);
    onChange(time);
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <input
        type="text"
        inputMode="numeric"
        placeholder="00:00"
        value={text}
        disabled={disabled}
        onChange={(event) => handleChange(event.target.value)}
        onFocus={() => presets && setOpen(true)}
        onBlur={handleBlur}
        className={className}
        {...rest}
      />
      {open && presets && (
        <div className="absolute bottom-full z-30 mb-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {presets.map((time) => (
            <button
              key={time}
              type="button"
              // onMouseDown (não onClick) pra selecionar antes do onBlur do input fechar a lista.
              onMouseDown={(event) => {
                event.preventDefault();
                selectPreset(time);
              }}
              className="block w-full cursor-pointer px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100"
            >
              {time}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
