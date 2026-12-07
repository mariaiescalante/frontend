import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Copy, RotateCcw, Save, Sun, Sunset, Moon } from 'lucide-react';
import { ActionButton, StatusBadge } from '../admin/AdminPageShell';
import api from '../../../services/api';
import { normalizeDay, parseSchedule, timeStringToMinutes, formatAvailabilityTime } from '../../../utils/validation';

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const SHORT_DAYS = {
  Lunes: 'Lun',
  Martes: 'Mar',
  Miércoles: 'Mié',
  Jueves: 'Jue',
  Viernes: 'Vie',
  Sábado: 'Sáb'
};
const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]; // 7:00 AM -> 9:00 PM (slot 20 = 8p-9p)

function slotKey(day, hour) {
  return `${day}_${hour}`;
}

function formatHourAxis(hour24, short = false) {
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  if (short) return `${h12}${suffix === 'AM' ? 'a' : 'p'}`;
  return `${String(h12).padStart(2, '0')}:00 ${suffix}`;
}

function hourTo24h(hour24) {
  return `${String(hour24).padStart(2, '0')}:00`;
}

function blocksToSlotSet(blocks = []) {
  const set = new Set();
  blocks.forEach((blk) => {
    const day = normalizeDay(blk.day_of_week || blk.day || '');
    if (!DAYS.includes(day)) return;
    const startMin = timeStringToMinutes(blk.start_time || blk.start || '');
    const endMin = timeStringToMinutes(blk.end_time || blk.end || '');
    if (startMin === null || endMin === null || endMin <= startMin) return;
    const startH = Math.max(7, Math.floor(startMin / 60));
    const endH = Math.min(21, Math.ceil(endMin / 60));
    for (let h = startH; h < endH; h += 1) {
      set.add(slotKey(day, h));
    }
  });
  return set;
}

function slotSetToMergedBlocks(slotSet) {
  const blocks = [];
  DAYS.forEach((day) => {
    const selectedHours = HOURS.filter((h) => slotSet.has(slotKey(day, h)));
    if (selectedHours.length === 0) return;

    let runStart = selectedHours[0];
    let prev = selectedHours[0];

    for (let i = 1; i < selectedHours.length; i += 1) {
      const curr = selectedHours[i];
      if (curr === prev + 1) {
        prev = curr;
      } else {
        blocks.push({
          day_of_week: day,
          start_time: hourTo24h(runStart),
          end_time: hourTo24h(prev + 1)
        });
        runStart = curr;
        prev = curr;
      }
    }

    blocks.push({
      day_of_week: day,
      start_time: hourTo24h(runStart),
      end_time: hourTo24h(prev + 1)
    });
  });
  return blocks;
}

/**
 * Interactive weekly availability editor (reused by Teacher portal & Admin modal).
 */
export default function TeacherAvailabilityEditor({
  teacherId,
  periodId,
  periodName = '',
  readOnly = false,
  assignedSections = [],
  onSaved
}) {
  const [selectedSlots, setSelectedSlots] = useState(() => new Set());
  const [allPeriodsBlocks, setAllPeriodsBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 768px)');
    const onChange = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!teacherId || !periodId) return undefined;
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setFeedback(null);
        const res = await api.get(`/teachers/${teacherId}/availability`);
        if (cancelled) return;
        const allItems = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setAllPeriodsBlocks(allItems);
        const currentPeriodBlocks = allItems.filter((b) => String(b.id_period) === String(periodId));
        setSelectedSlots(blocksToSlotSet(currentPeriodBlocks));
      } catch (err) {
        if (!cancelled) {
          console.error('Error loading teacher availability:', err);
          setFeedback({ type: 'error', text: err.message || 'No se pudo cargar la disponibilidad horaria.' });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [teacherId, periodId]);

  // Previous period with saved availability (for 1-click copy)
  const copySourcePeriod = useMemo(() => {
    const grouped = new Map();
    allPeriodsBlocks.forEach((b) => {
      if (String(b.id_period) === String(periodId)) return;
      const pid = String(b.id_period);
      if (!grouped.has(pid)) {
        grouped.set(pid, {
          id_period: pid,
          name_period: b.AcademicPeriod?.name_period || `Período #${pid}`,
          blocks: []
        });
      }
      grouped.get(pid).blocks.push(b);
    });
    const list = Array.from(grouped.values()).sort((a, b) => Number(b.id_period) - Number(a.id_period));
    return list[0] || null;
  }, [allPeriodsBlocks, periodId]);

  // Map of assigned class hours for visual context
  const assignedSlotMap = useMemo(() => {
    const map = new Map();
    assignedSections.forEach((sec) => {
      const parsed = parseSchedule(sec.schedule_info || '');
      if (!parsed || parsed.end <= parsed.start) return;
      const startH = Math.max(7, Math.floor(parsed.start / 60));
      const endH = Math.min(21, Math.ceil(parsed.end / 60));
      parsed.days.forEach((day) => {
        for (let h = startH; h < endH; h += 1) {
          map.set(slotKey(day, h), `${sec.Subject?.name_subject || 'Clase'} (Sec. ${sec.section_code})`);
        }
      });
    });
    return map;
  }, [assignedSections]);

  const mergedBlocks = useMemo(() => slotSetToMergedBlocks(selectedSlots), [selectedSlots]);

  const toggleSlot = (day, hour) => {
    if (readOnly) return;
    setFeedback(null);
    const key = slotKey(day, hour);
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleWholeDay = (day) => {
    if (readOnly) return;
    setFeedback(null);
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      const dayKeys = HOURS.map((h) => slotKey(day, h));
      const allSelected = dayKeys.every((k) => next.has(k));
      dayKeys.forEach((k) => {
        if (allSelected) next.delete(k);
        else next.add(k);
      });
      return next;
    });
  };

  const applyPresetRange = (startHour, endHour, weekdaysOnly = true) => {
    if (readOnly) return;
    setFeedback(null);
    const targetDays = weekdaysOnly ? DAYS.slice(0, 5) : DAYS;
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      const keys = [];
      targetDays.forEach((d) => {
        for (let h = startHour; h < endHour; h += 1) {
          keys.push(slotKey(d, h));
        }
      });
      const allPresent = keys.every((k) => next.has(k));
      keys.forEach((k) => {
        if (allPresent) next.delete(k);
        else next.add(k);
      });
      return next;
    });
  };

  const handleCopyFromPrevious = () => {
    if (readOnly || !copySourcePeriod) return;
    setFeedback(null);
    setSelectedSlots(blocksToSlotSet(copySourcePeriod.blocks));
  };

  const handleClear = () => {
    if (readOnly) return;
    setFeedback(null);
    setSelectedSlots(new Set());
  };

  const handleSave = async () => {
    if (readOnly || !teacherId || !periodId) return;
    try {
      setSaving(true);
      setFeedback(null);
      const res = await api.put(`/teachers/${teacherId}/availability`, {
        id_period: Number(periodId),
        blocks: mergedBlocks
      });
      const saved = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
      setFeedback({
        type: 'success',
        text: saved.length > 0
          ? `Disponibilidad guardada correctamente (${selectedSlots.size} horas en ${saved.length} ${saved.length === 1 ? 'bloque' : 'bloques'}).`
          : 'Disponibilidad limpiada para este período.'
      });
      if (onSaved) onSaved(saved);
    } catch (err) {
      console.error('Error saving availability:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'No se pudo guardar la disponibilidad.'
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '28px', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
        Cargando disponibilidad horaria...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0, width: '100%' }}>
      {/* Quick preset actions */}
      {!readOnly && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b', marginRight: '2px' }}>
            Atajos (Lun–Vie):
          </span>
          <button
            type="button"
            onClick={() => applyPresetRange(7, 12, true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px',
              borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff',
              color: '#0f172a', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
            }}
          >
            <Sun size={13} color="#d97706" /> Mañana (7a–12p)
          </button>
          <button
            type="button"
            onClick={() => applyPresetRange(13, 18, true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px',
              borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff',
              color: '#0f172a', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
            }}
          >
            <Sunset size={13} color="#ea580c" /> Tarde (1p–6p)
          </button>
          <button
            type="button"
            onClick={() => applyPresetRange(18, 21, true)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px',
              borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff',
              color: '#0f172a', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
            }}
          >
            <Moon size={13} color="#4f46e5" /> Noche (6p–9p)
          </button>
          {copySourcePeriod && (
            <button
              type="button"
              onClick={handleCopyFromPrevious}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px',
                borderRadius: '8px', border: '1px solid #93c5fd', background: '#eff6ff',
                color: '#1d4ed8', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
              }}
            >
              <Copy size={13} /> Copiar de {copySourcePeriod.name_period}
            </button>
          )}
          {selectedSlots.size > 0 && (
            <button
              type="button"
              onClick={handleClear}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px',
                borderRadius: '8px', border: '1px solid #fecdd3', background: '#fff1f2',
                color: '#b91c1c', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer'
              }}
            >
              <RotateCcw size={12} /> Limpiar
            </button>
          )}
        </div>
      )}

      {/* Legend */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '0.73rem', color: '#64748b' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, color: '#15803d' }}>
            <span style={{ width: '11px', height: '11px', borderRadius: '3px', background: '#dcfce7', border: '1.5px solid #16a34a' }} />
            Disponible
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, color: '#64748b' }}>
            <span style={{ width: '11px', height: '11px', borderRadius: '3px', background: '#ffffff', border: '1px solid #cbd5e1' }} />
            No disponible
          </span>
          {assignedSlotMap.size > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, color: '#1d4ed8' }}>
              <span style={{ width: '11px', height: '11px', borderRadius: '3px', background: '#dbeafe', border: '1.5px solid #2563eb' }} />
              Clase asignada
            </span>
          )}
        </div>
        <span style={{ fontWeight: 700, color: '#0f172a' }}>
          {selectedSlots.size} {selectedSlots.size === 1 ? 'hora marcada' : 'horas marcadas'}
          {periodName ? ` · ${periodName}` : ''}
        </span>
      </div>

      {/* Responsive 7-column weekly grid (immune to legacy mobile grid flatteners) */}
      <div style={{ border: '1px solid #dbe4f0', borderRadius: '14px', overflow: 'hidden', background: '#ffffff' }}>
        {/* Header */}
        <div className="weekly-schedule-row-full" style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ padding: isMobile ? '7px 2px' : '9px 6px', fontSize: isMobile ? '0.6rem' : '0.7rem', fontWeight: 700, color: '#64748b', textAlign: 'center', borderRight: '1px solid #e2e8f0' }}>
            {isMobile ? 'Hr' : 'Hora'}
          </div>
          {DAYS.map((day, idx) => (
            <button
              key={day}
              type="button"
              disabled={readOnly}
              title={readOnly ? day : `Clic para marcar/desmarcar todo ${day}`}
              onClick={() => toggleWholeDay(day)}
              style={{
                padding: isMobile ? '7px 2px' : '9px 6px',
                fontSize: isMobile ? '0.68rem' : '0.78rem',
                fontWeight: 800,
                color: '#0f172a',
                textAlign: 'center',
                border: 'none',
                borderRight: idx < DAYS.length - 1 ? '1px solid #e2e8f0' : 'none',
                background: 'transparent',
                cursor: readOnly ? 'default' : 'pointer'
              }}
            >
              {isMobile ? SHORT_DAYS[day] : day}
            </button>
          ))}
        </div>

        {/* Rows */}
        {HOURS.map((hour, hIdx) => (
          <div
            key={hour}
            className="weekly-schedule-row-full"
            style={{
              borderBottom: hIdx < HOURS.length - 1 ? '1px solid #f1f5f9' : 'none'
            }}
          >
            <div
              style={{
                height: isMobile ? '30px' : '32px',
                padding: isMobile ? '0 3px' : '0 6px',
                fontSize: isMobile ? '0.58rem' : '0.68rem',
                fontWeight: 600,
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                background: '#fafcff',
                borderRight: '1px solid #e2e8f0'
              }}
            >
              {formatHourAxis(hour, isMobile)}
            </div>
            {DAYS.map((day, dIdx) => {
              const key = slotKey(day, hour);
              const isSelected = selectedSlots.has(key);
              const assignedLabel = assignedSlotMap.get(key);

              let cellBg = '#ffffff';
              let cellColor = '#94a3b8';
              if (assignedLabel && isSelected) {
                cellBg = '#dcfce7';
                cellColor = '#1d4ed8';
              } else if (isSelected) {
                cellBg = '#dcfce7';
                cellColor = '#15803d';
              } else if (assignedLabel) {
                cellBg = '#eff6ff';
                cellColor = '#1d4ed8';
              }

              return (
                <button
                  key={key}
                  type="button"
                  disabled={readOnly}
                  title={
                    assignedLabel
                      ? `${day} ${formatHourAxis(hour)} · Clase asignada: ${assignedLabel}${isSelected ? ' (Disponible)' : ''}`
                      : `${day} ${formatHourAxis(hour)} - ${formatHourAxis(hour + 1)} (${isSelected ? 'Disponible' : 'No disponible'})`
                  }
                  onClick={() => toggleSlot(day, hour)}
                  style={{
                    height: isMobile ? '30px' : '32px',
                    padding: '2px',
                    border: 'none',
                    borderRight: dIdx < DAYS.length - 1 ? '1px solid #f1f5f9' : 'none',
                    background: cellBg,
                    color: cellColor,
                    cursor: readOnly ? 'default' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: isMobile ? '0.58rem' : '0.68rem',
                    fontWeight: 700,
                    boxShadow: isSelected ? 'inset 0 0 0 1px rgba(22, 163, 74, 0.35)' : (assignedLabel ? 'inset 0 0 0 1px rgba(37, 99, 235, 0.35)' : 'none'),
                    transition: 'background-color 0.12s ease'
                  }}
                >
                  {assignedLabel ? (isMobile ? 'Cls' : 'Clase') : (isSelected ? '✓' : '')}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Readable summary chips */}
      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
          <Clock size={12} /> Resumen de bloques ({mergedBlocks.length})
        </span>
        {mergedBlocks.length === 0 ? (
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Sin horas marcadas. Toca las celdas verdes o usa los atajos de arriba para indicar tu disponibilidad.
          </span>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {mergedBlocks.map((b, idx) => (
              <StatusBadge key={`${b.day_of_week}-${idx}`} tone="success" style={{ fontSize: '0.72rem' }}>
                {SHORT_DAYS[b.day_of_week] || b.day_of_week} {formatAvailabilityTime(b.start_time, true)}–{formatAvailabilityTime(b.end_time, true)}
              </StatusBadge>
            ))}
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="alert"
          style={{
            padding: '10px 12px',
            borderRadius: '10px',
            background: feedback.type === 'success' ? '#f0fdf4' : '#fff1f2',
            border: feedback.type === 'success' ? '1px solid #86efac' : '1px solid #fecdd3',
            color: feedback.type === 'success' ? '#166534' : '#b91c1c',
            fontSize: '0.82rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          {feedback.type === 'success' && <CheckCircle2 size={15} style={{ flexShrink: 0 }} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {!readOnly && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <ActionButton
            variant="accent"
            onClick={handleSave}
            loading={saving}
            disabled={saving}
            style={{ width: isMobile ? '100%' : 'auto' }}
          >
            <Save size={15} /> {saving ? 'Guardando...' : 'Guardar disponibilidad'}
          </ActionButton>
        </div>
      )}
    </div>
  );
}
