"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";

// Mantém sempre o formato brasileiro (dd/mm/aaaa) na tela, independente do idioma do
// navegador/SO: o <input type="date"> nativo exibe seu valor no formato local do sistema
// (ex.: mm/dd/aaaa em inglês dos EUA), e o atributo `lang` no elemento não é respeitado por
// todos os navegadores (o Chrome, por exemplo, ignora).
export function isoToBr(iso: string) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function formatDigits(digits: string) {
  const d = digits.slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

function digitsToIso(digits: string) {
  if (digits.length < 8) return null;
  return `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}

// Lógica de máscara compartilhada entre este input compacto e o card maior do PeriodPicker.
export function useDateMask(value: string, onChange: (value: string) => void) {
  const [text, setText] = useState(isoToBr(value));

  useEffect(() => setText(isoToBr(value)), [value]);

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    setText(formatDigits(digits));
    const iso = digitsToIso(digits);
    if (iso) onChange(iso);
  };

  const handleBlur = () => {
    const digits = text.replace(/\D/g, "");
    if (digits.length === 0) {
      onChange("");
      return;
    }
    if (digits.length < 8) setText(isoToBr(value));
  };

  return { text, handleChange, handleBlur };
}

interface DateInputProps {
  // ISO "YYYY-MM-DD" ou ""
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  "aria-label"?: string;
  disabled?: boolean;
  className?: string;
}

export function DateInput({ value, onChange, min, max, className = "", disabled, ...rest }: DateInputProps) {
  const { text, handleChange, handleBlur } = useDateMask(value, onChange);
  const nativeRef = useRef<HTMLInputElement>(null);

  // Abre o calendário nativo ao clicar no campo ou no ícone. Navegadores sem showPicker (ou que recusem a chamada)
  // seguem só com a digitação, sem erro na tela.
  const openPicker = () => {
    if (disabled) return;
    try {
      nativeRef.current?.showPicker?.();
    } catch {
      // Sem calendário nativo: o campo continua aceitando a data digitada.
    }
  };

  return (
    <span className="relative inline-flex items-center gap-1">
      <input
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/aaaa"
        value={text}
        disabled={disabled}
        onChange={(event) => handleChange(event.target.value)}
        onClick={openPicker}
        onBlur={handleBlur}
        className={className}
        {...rest}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label="Abrir calendário"
        onClick={openPicker}
        className="flex shrink-0 cursor-pointer items-center text-slate-400 transition-colors hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <CalendarDays size={16} />
      </button>
      {/* Só usado pra abrir o calendário nativo; a leitura do valor (sempre "YYYY-MM-DD") não
          sofre o mesmo problema de formato que a EXIBIÇÃO do input, por isso serve aqui mesmo
          escondido. */}
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden
        min={min}
        max={max}
        value={value || ""}
        onChange={(event) => onChange(event.target.value)}
        className="pointer-events-none absolute inset-0 opacity-0"
      />
    </span>
  );
}
