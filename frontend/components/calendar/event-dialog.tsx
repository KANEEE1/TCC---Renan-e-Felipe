"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarCheck, ClipboardCheck, Clock, GraduationCap, MapPin, Trophy, UserCheck, Users, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { TeacherPicker, type PickerTeacher } from "@/components/calendar/teacher-picker";
import { EVENT_TYPES, toHHMM, type EventType, type MeetingDTO } from "@/components/meetings/meeting-types";
import { DateInput } from "@/components/ui/date-input";
import { endKeepingDuration, HALF_HOUR_TIMES, TimeInput } from "@/components/ui/time-input";

interface Option {
  id: string;
  name: string;
}

interface ClassOption {
  id: string;
  nome: string;
}

interface Props {
  // Em modo edição, o evento existente; sem ele, cria um novo.
  event?: MeetingDTO | null;
  // Data inicial ao criar (o dia em foco na agenda).
  defaultDate: Date;
  onClose: () => void;
  onSaved: () => void;
}

function toDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

// Aula comum e aulão exigem a matéria; ela é escolhida na criação e não muda depois. Por isso, na edição, o tipo
// só troca dentro do mesmo grupo (Aula comum ↔ Aulão, Reunião ↔ Simulado).
const TYPES_WITH_SUBJECT: EventType[] = ["AULA", "AULAO"];
const needsSubject = (type: EventType) => TYPES_WITH_SUBJECT.includes(type);

export function EventDialog({ event, defaultDate, onClose, onSaved }: Props) {
  const isEdit = !!event;

  const [title, setTitle] = useState(event?.titulo ?? "");
  const [type, setType] = useState<EventType>(event?.tipo ?? "REUNIAO");
  const [date, setDate] = useState(event ? event.data.slice(0, 10) : toDateInput(defaultDate));
  // Padrão: próximo horário cheio, com 1h de duração.
  const nextHour = Math.min(new Date().getHours() + 1, 22);
  const [startTime, setStartTime] = useState(event ? toHHMM(event.horarioInicio) : `${pad(nextHour)}:00`);
  const [endTime, setEndTime] = useState(event ? toHHMM(event.horarioFim) : `${pad(nextHour + 1)}:00`);
  // Mudar o início leva o fim junto, mantendo a duração (como no Google Agenda).
  const changeStart = (next: string) => {
    if (next && next !== startTime) setEndTime(endKeepingDuration(startTime, endTime, next));
    setStartTime(next);
  };
  const [location, setLocation] = useState(event?.local ?? "");
  const [participantIds, setParticipantIds] = useState<string[]>(event?.participantes.map((p) => p.userId) ?? []);
  const [noTeachers, setNoTeachers] = useState(event?.semProfessores ?? false);
  const [classIds, setClassIds] = useState<string[]>(event?.turmas.map((t) => t.id) ?? []);
  const [needsAttendance, setNeedsAttendance] = useState(event?.exigePresenca ?? false);
  // Simulado: corretores (lançam as notas; lista separada dos participantes, que aplicam a prova), prazo e nota máxima.
  const [graderIds, setGraderIds] = useState<string[]>(event?.corretores?.map((c) => c.userId) ?? []);
  const [deadline, setDeadline] = useState(event?.prazoCorrecao?.slice(0, 10) ?? "");
  const [maxScore, setMaxScore] = useState(event?.pontuacaoMaxima != null ? String(event.pontuacaoMaxima) : "");

  const [users, setUsers] = useState<Option[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<ClassOption[]>([]);
  const [subjectId, setSubjectId] = useState(event?.disciplina?.id ?? "");
  const [teachers, setTeachers] = useState<PickerTeacher[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<Option[]>("/meetings/participant-options").then(setUsers).catch(() => setError("Não foi possível carregar os professores."));
    api.get<PickerTeacher[]>("/teachers").then(setTeachers).catch(() => setTeachers([]));
    api.get<ClassOption[]>("/classes").then(setClasses).catch(() => setError("Não foi possível carregar as turmas."));
    if (!event) api.get<ClassOption[]>("/disciplinas").then(setSubjects).catch(() => setError("Não foi possível carregar as matérias."));
  }, [event]);

  // Só a aula comum tem presença: 1 professor e ao menos 1 turma. Depois que a aula começa, presença,
  // professor e turmas ficam travados (o backend responde 409).
  const attendance = type === "AULA" && needsAttendance;
  const simulado = type === "SIMULADO";
  const started = isEdit && event.tipo === "AULA" && new Date(`${event.data.slice(0, 10)}T${toHHMM(event.horarioInicio)}:00`) <= new Date();
  const lockAttendance = started;
  const lockPeople = started && event.exigePresenca;

  const toggleAttendance = (checked: boolean) => {
    setNeedsAttendance(checked);
    if (!checked) return;
    setNoTeachers(false);
    // Fica só um professor (o primeiro já escolhido).
    setParticipantIds((prev) => prev.filter((id) => teachers.some((t) => t.id === id)).slice(0, 1));
  };

  const userName = (id: string) => users.find((u) => u.id === id)?.name ?? event?.participantes.find((p) => p.userId === id)?.name ?? "...";
  const subject = useMemo(() => {
    if (!needsSubject(type)) return null;
    if (isEdit) return event.disciplina;
    const found = subjects.find((s) => s.id === subjectId);
    return found ? { id: found.id, nome: found.nome } : null;
  }, [type, isEdit, event, subjects, subjectId]);
  // Quem já recusou este evento não é recomendado de novo.
  const declined = useMemo(
    () => Object.fromEntries((event?.participantes ?? []).filter((p) => p.status === "RECUSADO").map((p) => [p.userId, "Recusou este evento"])),
    [event]
  );

  const toggleClass = (id: string) => setClassIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = async () => {
    if (saving) return;
    if (!title.trim()) return setError("Informe um título.");
    if (!date) return setError("Informe a data.");
    if (!startTime || !endTime || endTime <= startTime) return setError("O horário de término deve ser depois do início.");
    if (!isEdit && needsSubject(type) && !subjectId) return setError("Informe a matéria da aula.");

    const hasTeacher = participantIds.some((id) => teachers.some((t) => t.id === id));
    if (attendance) {
      if (participantIds.length !== 1 || !hasTeacher) return setError("Escolha exatamente um professor para a aula com presença.");
      if (classIds.length === 0) return setError("Escolha ao menos uma turma para a aula com presença.");
    }
    if (!hasTeacher && !noTeachers) return setError("Inclua pelo menos um professor ou marque que o evento não precisa de professores.");
    // Mesmas regras (e mensagens) do backend.
    const score = Number(maxScore.replace(",", "."));
    if (simulado) {
      if (classIds.length === 0) return setError("Um simulado precisa de ao menos uma turma.");
      if (graderIds.length === 0) return setError("Escolha ao menos um corretor para o simulado.");
      if (!deadline) return setError("Informe o prazo da correção do simulado.");
      if (deadline < date) return setError("O prazo da correção não pode ser antes da data do simulado.");
      if (!maxScore.trim() || !Number.isFinite(score)) return setError("Informe a pontuação máxima do simulado.");
      if (score <= 0) return setError("A pontuação máxima precisa ser maior que zero.");
    }

    setError(null);
    setSaving(true);
    try {
      const payload = {
        titulo: title.trim(),
        tipo: type,
        data: date,
        horarioInicio: startTime,
        horarioFim: endTime,
        local: location.trim() || undefined,
        participanteIds: participantIds,
        semProfessores: attendance ? false : noTeachers,
        turmaIds: classIds,
        exigePresenca: attendance,
        ...(simulado ? { corretorIds: graderIds, prazoCorrecao: deadline, pontuacaoMaxima: score } : {})
      };
      if (event) await api.put(`/meetings/${event.id}`, payload);
      else await api.post("/meetings", { ...payload, disciplinaId: needsSubject(type) ? subjectId : undefined });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível salvar o evento.");
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!event || deleting || !confirm("Tem certeza que deseja excluir este evento?")) return;
    setError(null);
    setDeleting(true);
    try {
      await api.delete(`/meetings/${event.id}`);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível excluir o evento.");
      setDeleting(false);
    }
  };

  const inputClass = "rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Editar evento" : "Novo evento"}
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end px-3 pt-3">
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 pb-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Adicionar título"
            autoFocus
            className="w-full border-0 border-b border-slate-200 pb-2 text-2xl text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />

          <div className="flex flex-wrap gap-2">
            {EVENT_TYPES.map((t) => {
              const locked = isEdit && needsSubject(t.value) !== needsSubject(event.tipo);
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  disabled={locked}
                  title={locked ? "Não é possível mudar para este tipo depois de criado o evento" : undefined}
                  className={`rounded-full border px-3 py-1 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    type === t.value ? t.chipActive : t.chip
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {type === "AULA" && (
            <div className="flex items-start gap-4">
              <ClipboardCheck size={18} className="mt-0.5 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <label className={`flex items-center gap-2 text-sm text-slate-800 ${lockAttendance ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
                  <input
                    type="checkbox"
                    checked={needsAttendance}
                    disabled={lockAttendance}
                    onChange={(e) => toggleAttendance(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Essa aula precisa de presença
                </label>
                <p className="mt-0.5 text-xs text-slate-400">O professor registra a presença do início da aula até o fim do dia, como nas aulas da grade.</p>
                {lockAttendance && (
                  <p className="mt-1 text-xs text-amber-700">
                    A aula já começou: a presença{event.exigePresenca ? ", o professor, as turmas e o horário" : ""} não pode mais ser alterada.
                  </p>
                )}
                {attendance && !lockAttendance && <p className="mt-1 text-xs text-slate-500">Escolha exatamente um professor e ao menos uma turma.</p>}
              </div>
            </div>
          )}

          {needsSubject(type) && (
            <div className="flex items-center gap-4">
              <BookOpen size={18} className="shrink-0 text-slate-400" />
              {isEdit ? (
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800">{event.disciplina?.nome ?? "Sem matéria"}</p>
                  <p className="text-xs text-slate-400">A matéria não pode ser alterada.</p>
                </div>
              ) : (
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  aria-label="Matéria"
                  className={`${inputClass} flex-1`}
                >
                  <option value="">Selecione a matéria</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="flex items-center gap-4">
            <Clock size={18} className="shrink-0 text-slate-400" />
            <div className="flex flex-wrap items-center gap-2">
              <DateInput value={date} onChange={setDate} disabled={lockPeople} aria-label="Data" className={inputClass} />
              <TimeInput
                value={startTime}
                onChange={changeStart}
                presets={HALF_HOUR_TIMES}
                disabled={lockPeople}
                aria-label="Início"
                className={`${inputClass} w-20`}
              />
              <span className="text-slate-400">–</span>
              <TimeInput
                value={endTime}
                onChange={setEndTime}
                presets={HALF_HOUR_TIMES}
                disabled={lockPeople}
                aria-label="Fim"
                className={`${inputClass} w-20`}
              />
            </div>
          </div>

          <div className="flex items-start gap-4">
            <Users size={18} className="mt-2.5 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <div
                aria-disabled={noTeachers || lockPeople}
                className={noTeachers || lockPeople ? "pointer-events-none opacity-50" : undefined}
              >
                <TeacherPicker
                  teachers={teachers}
                  subject={subject}
                  mode={attendance ? "single" : "multiple"}
                  selectedIds={participantIds}
                  onChange={setParticipantIds}
                  unavailable={declined}
                  extraPeople={attendance ? [] : users}
                  nameFallback={userName}
                />
              </div>
              <label className={`mt-2 flex items-center gap-2 text-sm text-slate-600 ${attendance ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
                <input
                  type="checkbox"
                  checked={noTeachers}
                  disabled={attendance}
                  onChange={(e) => setNoTeachers(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Este evento não precisa de professores
              </label>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <GraduationCap size={18} className="mt-1.5 shrink-0 text-slate-400" />
            <div className="flex flex-1 flex-wrap gap-1.5">
              {classes.length === 0 && (
                <span className="py-1 text-sm text-slate-400">{attendance || simulado ? "Turmas (obrigatório)" : "Turmas (opcional)"}</span>
              )}
              {classes.map((c) => {
                const active = classIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleClass(c.id)}
                    disabled={lockPeople}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      active ? "border-blue-200 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {c.nome}
                  </button>
                );
              })}
            </div>
          </div>

          {simulado && (
            <>
              <div className="flex items-start gap-4">
                <UserCheck size={18} className="mt-2.5 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="mb-1 text-sm text-slate-800">Corretores</p>
                  <p className="mb-2 text-xs text-slate-400">
                    Professores que lançam as notas. Podem ser diferentes de quem aplica a prova (participantes).
                  </p>
                  <TeacherPicker
                    teachers={teachers}
                    mode="multiple"
                    selectedIds={graderIds}
                    onChange={setGraderIds}
                    nameFallback={(id) => event?.corretores?.find((c) => c.userId === id)?.name}
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                <CalendarCheck size={18} className="shrink-0 text-slate-400" />
                <label className="flex flex-1 flex-wrap items-center gap-2 text-sm text-slate-700">
                  Prazo da correção
                  <DateInput
                    value={deadline}
                    onChange={setDeadline}
                    min={date || undefined}
                    aria-label="Prazo da correção"
                    className={inputClass}
                  />
                </label>
              </div>

              <div className="flex items-start gap-4">
                <Trophy size={18} className="mt-2 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                    Pontuação máxima
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={maxScore}
                      onChange={(e) => setMaxScore(e.target.value)}
                      placeholder="Ex.: 90"
                      aria-label="Pontuação máxima"
                      className={`${inputClass} w-28`}
                    />
                  </label>
                  {isEdit && (
                    <p className="mt-1 text-xs text-slate-400">
                      Com notas lançadas, a pontuação, as turmas, a data e o horário não mudam mais.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          <div className="flex items-center gap-4">
            <MapPin size={18} className="shrink-0 text-slate-400" />
            <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Adicionar local" className={`${inputClass} flex-1`} />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex items-center gap-2 border-t border-slate-100 px-6 py-4">
          {isEdit && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || saving}
              className="rounded-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60"
            >
              {deleting ? "Excluindo..." : "Excluir"}
            </button>
          )}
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
