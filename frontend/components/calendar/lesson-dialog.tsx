"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock, GraduationCap, MapPin, Tag, User, X } from "lucide-react";
import { TeacherPicker } from "@/components/calendar/teacher-picker";
import { api, ApiError } from "@/lib/api";
import { useSchedule, type ScheduleItem } from "@/components/schedule/schedule-context";
import { DateInput } from "@/components/ui/date-input";
import { endKeepingDuration, HALF_HOUR_TIMES, TimeInput } from "@/components/ui/time-input";

interface Teacher {
  id: string;
  name: string;
  ativo: boolean;
  disciplinas: { id: string; nome: string }[];
}

// A ocorrência clicada na agenda: dia da série (dataOriginal), onde ela acontece hoje e com quais valores.
export interface LessonOccurrence {
  dataOriginal: string;
  data: string;
  startTime: string;
  endTime: string;
  teacherId: string;
  teacher: string;
  // Professores que avisaram que não vão dar a aula desta ocorrência.
  unavailableTeacherIds: string[];
}

interface Props {
  lesson: ScheduleItem;
  occurrence: LessonOccurrence;
  onClose: () => void;
  // Chamado após salvar ou excluir; a agenda já foi recarregada pelo schedule-context.
  onSaved: () => void;
}

const TYPE_LABELS: Record<ScheduleItem["type"], string> = { aula: "Aula", plantao: "Plantão", aulao: "Aulão" };

// Na edição de uma aula a gestão muda a data, o horário e o professor só desta ocorrência (as demais semanas
// não mudam); disciplina, turma, sala e tipo aparecem apenas para consulta.
export function LessonDialog({ lesson, occurrence, onClose, onSaved }: Props) {
  const { updateOccurrence, cancelOccurrence } = useSchedule();

  const [date, setDate] = useState(occurrence.data);
  const [startTime, setStartTime] = useState(occurrence.startTime);
  const [endTime, setEndTime] = useState(occurrence.endTime);
  // Mudar o início leva o fim junto, mantendo a duração da aula.
  const changeStart = (next: string) => {
    if (next && next !== startTime) setEndTime(endKeepingDuration(startTime, endTime, next));
    setStartTime(next);
  };
  const [teacherId, setTeacherId] = useState(occurrence.teacherId);

  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<Teacher[]>("/teachers").then(setTeachers).catch(() => setError("Não foi possível carregar os professores."));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const subject = lesson.subjectId ? { id: lesson.subjectId, nome: lesson.subject } : null;
  const unavailable = useMemo(
    () => Object.fromEntries(occurrence.unavailableTeacherIds.map((id) => [id, "Disse que não pode nesta data"])),
    [occurrence.unavailableTeacherIds]
  );

  const handleSave = async () => {
    if (saving || deleting) return;
    if (!date) return setError("Informe a data da aula.");
    if (!teacherId) return setError("Selecione o professor.");
    if (!startTime || !endTime || endTime <= startTime) return setError("O horário de término deve ser depois do início.");
    setError(null);
    // Nada mudou: não há o que salvar.
    if (date === occurrence.data && startTime === occurrence.startTime && endTime === occurrence.endTime && teacherId === occurrence.teacherId) {
      return onClose();
    }
    setSaving(true);
    try {
      await updateOccurrence(lesson.id, occurrence.dataOriginal, { data: date, startTime, endTime, teacherId });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível salvar a aula.");
      setSaving(false);
    }
  };

  // Excluir cancela só a aula desta data; as demais semanas continuam.
  const handleDelete = async () => {
    if (deleting || saving) return;
    const when = new Date(`${occurrence.data}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    if (!confirm(`Excluir a aula de ${when}? As outras semanas não mudam.`)) return;
    setError(null);
    setDeleting(true);
    try {
      await cancelOccurrence(lesson.id, occurrence.dataOriginal);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível excluir a aula.");
      setDeleting(false);
    }
  };

  const inputClass = "rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Editar aula"
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end px-3 pt-3">
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 pb-4">
          <div className="flex items-center gap-3 border-b border-slate-200 pb-2">
            <span className={`h-4 w-4 shrink-0 rounded ${lesson.color}`} />
            <h2 className="text-2xl text-slate-800">{lesson.subject}</h2>
          </div>

          <div className="flex items-center gap-4">
            <CalendarDays size={18} className="shrink-0 text-slate-400" />
            <DateInput value={date} onChange={setDate} aria-label="Data" className={inputClass} />
          </div>
          <p className="-mt-3 pl-9 text-xs text-slate-400">A alteração vale só para esta aula; as outras semanas não mudam.</p>

          <div className="flex items-start gap-4">
            <Clock size={18} className="mt-2.5 shrink-0 text-slate-400" />
            <div className="flex flex-wrap items-center gap-2">
              <TimeInput
                value={startTime}
                onChange={changeStart}
                presets={HALF_HOUR_TIMES}
                aria-label="Início"
                autoFocus
                className={`${inputClass} w-20`}
              />
              <span className="text-slate-400">–</span>
              <TimeInput value={endTime} onChange={setEndTime} presets={HALF_HOUR_TIMES} aria-label="Fim" className={`${inputClass} w-20`} />
            </div>
          </div>

          <div className="flex items-start gap-4">
            <User size={18} className="mt-2.5 shrink-0 text-slate-400" />
            <TeacherPicker
              teachers={teachers}
              subject={subject}
              mode="single"
              selectedIds={teacherId ? [teacherId] : []}
              onChange={(ids) => setTeacherId(ids[0] ?? "")}
              unavailable={unavailable}
              nameFallback={(id) => (id === occurrence.teacherId ? occurrence.teacher : undefined)}
            />
          </div>

          <ul className="space-y-3 border-t border-slate-100 pt-4 text-sm text-slate-600">
            <li className="flex items-center gap-4">
              <GraduationCap size={18} className="shrink-0 text-slate-400" />
              {lesson.class}
            </li>
            {lesson.room && (
              <li className="flex items-center gap-4">
                <MapPin size={18} className="shrink-0 text-slate-400" />
                {lesson.room}
              </li>
            )}
            <li className="flex items-center gap-4">
              <Tag size={18} className="shrink-0 text-slate-400" />
              {TYPE_LABELS[lesson.type] ?? lesson.type}
            </li>
          </ul>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex items-center gap-2 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting || saving}
            className="rounded-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            {deleting ? "Excluindo..." : "Excluir esta aula"}
          </button>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || deleting}
              className="rounded-full bg-blue-600 px-5 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}
