"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent } from "react";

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

// De 30 em 30 minutos, de 00:00 a 23:30: sugestões para eventos e aulas avulsas, que podem ser em qualquer horário.
export const HALF_HOUR_TIMES = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 === 0 ? "00" : "30"}`
);

// Altura máxima da lista de sugestões (max-h-56), usada para decidir se ela abre abaixo ou acima do campo.
const LIST_MAX_HEIGHT = 224;

function toMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(total: number) {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// Fim depois de mudar o início, mantendo a duração do intervalo atual (1 h se ele estiver inválido), até 23:59.
export function endKeepingDuration(start: string, end: string, nextStart: string) {
  const duration = start && end && end > start ? toMinutes(end) - toMinutes(start) : 60;
  return fromMinutes(Math.min(toMinutes(nextStart) + duration, 23 * 60 + 59));
}

function formatDigits(digits: string) {
  const d = digits.slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

function toTime(digits: string) {
  const padded = digits.padEnd(4, "0");
  const hh = Math.min(23, parseInt(padded.slice(0, 2), 10));
  const mm = Math.min(59, parseInt(padded.slice(2, 4), 10));
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

// Input de horário digitado como texto, sempre 24h (ex.: 12:21), em vez do <input type="time">
// nativo: o seletor nativo segue o idioma do navegador/SO (podendo vir em 12h com AM/PM) e o
// atributo `lang` no elemento não é respeitado por todos os navegadores (o Chrome ignora).
export function TimeInput({ value, onChange, className = "", presets, disabled, ...rest }: TimeInputProps) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [listStyle, setListStyle] = useState<CSSProperties | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // O clique que dá foco ao campo seleciona o horário inteiro; o mouseup desse mesmo clique não pode desfazer a
  // seleção (o navegador moveria o cursor para onde o clique caiu).
  const focusingClick = useRef(false);

  useEffect(() => setText(value), [value]);

  // Enquanto o horário está incompleto, a lista mostra só as sugestões que começam com o que foi digitado.
  const typed = text.replace(/\D/g, "");
  const visible = presets && typed.length > 0 && typed.length < 4 ? presets.filter((t) => t.replace(":", "").startsWith(typed)) : presets;
  const showList = open && !!visible && visible.length > 0;

  // Posição fixa, calculada a partir do campo: dentro de um diálogo com rolagem, uma lista absoluta seria cortada.
  useLayoutEffect(() => {
    if (!showList) return;
    const place = () => {
      const rect = inputRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom;
      const above = spaceBelow < LIST_MAX_HEIGHT + 8 && rect.top > spaceBelow;
      setListStyle({
        left: rect.left,
        width: Math.max(rect.width, 80),
        ...(above ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 })
      });
    };
    // A rolagem da própria lista não muda a posição do campo; só a da página ou do diálogo.
    const onScroll = (event: Event) => {
      if (event.target !== listRef.current) place();
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [showList]);

  // Ao abrir, a lista já rola até o horário atual (só na abertura, para não atrapalhar quem está rolando).
  const listReady = showList && listStyle !== null;
  useEffect(() => {
    const list = listRef.current;
    if (!listReady || !list) return;
    const current = list.querySelector<HTMLElement>('[data-current="true"]');
    if (current) list.scrollTop = current.offsetTop - list.clientHeight / 2 + current.offsetHeight / 2;
  }, [listReady]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    let digits = raw.replace(/\D/g, "");
    if (digits.length > 4) {
      // O campo já estava completo e o cursor não estava no fim: recomeça a partir do que acabou de ser digitado,
      // em vez de descartar os dígitos novos.
      const caret = event.target.selectionStart ?? raw.length;
      const inserted = raw.slice(Math.max(0, caret - (raw.length - text.length)), caret).replace(/\D/g, "");
      digits = (inserted || digits).slice(0, 4);
    }
    setText(formatDigits(digits));
    if (presets) setOpen(true);
    if (digits.length === 4) onChange(toTime(digits));
  };

  const handleBlur = () => {
    setOpen(false);
    const digits = text.replace(/\D/g, "");
    if (digits.length === 0) {
      onChange("");
      setText("");
      return;
    }
    const final = toTime(digits);
    setText(final);
    onChange(final);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!presets) return;
    if (event.key === "ArrowDown") setOpen(true);
    if ((event.key === "Escape" || event.key === "Enter") && open) {
      // Fecha só a lista, sem fechar o diálogo nem enviar o formulário.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  const selectPreset = (time: string) => {
    setText(time);
    onChange(time);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        placeholder="00:00"
        value={text}
        disabled={disabled}
        onChange={handleChange}
        onMouseDown={() => {
          focusingClick.current = document.activeElement !== inputRef.current;
        }}
        onMouseUp={(event) => {
          if (focusingClick.current) event.preventDefault();
          focusingClick.current = false;
        }}
        // Com o horário inteiro selecionado, o que for digitado substitui o valor, sem precisar apagar antes.
        onFocus={(event) => event.currentTarget.select()}
        onClick={() => presets && !disabled && setOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        className={className}
        {...rest}
      />
      {listReady && (
        <div
          ref={listRef}
          style={listStyle ?? undefined}
          // Clicar na lista (inclusive na barra de rolagem) não tira o foco do campo.
          onMouseDown={(event) => event.preventDefault()}
          className="fixed z-[70] max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {(visible ?? []).map((time) => (
            <button
              key={time}
              type="button"
              tabIndex={-1}
              data-current={time === value}
              // onMouseDown (não onClick) pra selecionar antes do onBlur do input fechar a lista.
              onMouseDown={(event) => {
                event.preventDefault();
                selectPreset(time);
              }}
              className={`block w-full cursor-pointer px-3 py-1.5 text-left text-sm hover:bg-slate-100 ${
                time === value ? "bg-blue-50 font-medium text-blue-700" : "text-slate-700"
              }`}
            >
              {time}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
