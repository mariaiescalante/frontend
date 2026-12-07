import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { parseSchedule } from '../../../utils/validation';

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const SHORT_DAYS = {
  Lunes: 'Lun',
  Martes: 'Mar',
  Miércoles: 'Mié',
  Jueves: 'Jue',
  Viernes: 'Vie',
  Sábado: 'Sáb'
};

const BLOCK_PALETTE = [
  { bg: '#eff6ff', border: '#93c5fd', accent: '#1d4ed8', text: '#1e3a8a' },
  { bg: '#f0fdf4', border: '#86efac', accent: '#15803d', text: '#14532d' },
  { bg: '#eef2ff', border: '#a5b4fc', accent: '#4338ca', text: '#312e81' },
  { bg: '#ecfeff', border: '#67e8f9', accent: '#0e7490', text: '#164e63' },
  { bg: '#f5f3ff', border: '#c4b5fd', accent: '#6d28d9', text: '#4c1d95' },
  { bg: '#fff7ed', border: '#fdba74', accent: '#c2410c', text: '#7c2d12' },
  { bg: '#fdf2f8', border: '#f9a8d4', accent: '#be185d', text: '#831843' },
  { bg: '#f8fafc', border: '#94a3b8', accent: '#334155', text: '#0f172a' }
];

function formatHourLabel(hour24, short = false) {
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  if (short) return `${h12}${suffix === 'AM' ? 'a' : 'p'}`;
  return `${String(h12).padStart(2, '0')}:00 ${suffix}`;
}

function hour24ToSelectValue(hour24) {
  const clamped = Math.max(7, Math.min(22, hour24));
  const suffix = clamped >= 12 ? 'PM' : 'AM';
  const h12 = clamped % 12 === 0 ? 12 : clamped % 12;
  return `${String(h12).padStart(2, '0')}:00 ${suffix}`;
}

function getPaletteForKey(key) {
  const str = String(key || '0');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) % 997;
  }
  return BLOCK_PALETTE[Math.abs(hash) % BLOCK_PALETTE.length];
}

function useIsMobileViewport() {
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

  return isMobile;
}

/**
 * Assigns side-by-side layout columns to overlapping events within the same day
 * (used in full schedule mode).
 */
function layoutDayEvents(dayEvents) {
  if (dayEvents.length === 0) return [];

  const sorted = [...dayEvents].sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const clusters = [];

  sorted.forEach((ev) => {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster && ev.start < lastCluster.maxEnd) {
      lastCluster.events.push(ev);
      lastCluster.maxEnd = Math.max(lastCluster.maxEnd, ev.end);
    } else {
      clusters.push({ events: [ev], maxEnd: ev.end });
    }
  });

  const laidOut = [];

  clusters.forEach((cluster) => {
    const colEnds = [];
    const assigned = cluster.events.map((ev) => {
      let colIdx = colEnds.findIndex((endMin) => endMin <= ev.start);
      if (colIdx === -1) {
        colIdx = colEnds.length;
        colEnds.push(ev.end);
      } else {
        colEnds[colIdx] = ev.end;
      }
      return { ...ev, colIdx };
    });

    const totalCols = Math.max(1, colEnds.length);
    assigned.forEach((ev) => {
      const overlapsOther = assigned.some(
        (other) => other.uid !== ev.uid && ev.start < other.end && ev.end > other.start
      );
      laidOut.push({
        ...ev,
        totalCols,
        hasOverlap: overlapsOther
      });
    });
  });

  return laidOut;
}

/**
 * Merges consecutive hourly states of the same visual group into full-height spans
 * so multi-hour blocks have room for clean 2-3 line wrapped labels even on small screens.
 */
function mergeDayCellSpans(cellStates) {
  const spans = [];
  let i = 0;
  while (i < cellStates.length) {
    const startCell = cellStates[i];
    if (startCell.kind === 'free') {
      i += 1;
      continue;
    }
    let endIdx = i;
    while (
      endIdx + 1 < cellStates.length &&
      cellStates[endIdx + 1].kind === startCell.kind &&
      cellStates[endIdx + 1].groupKey === startCell.groupKey
    ) {
      endIdx += 1;
    }
    spans.push({
      startIdx: i,
      spanCount: endIdx - i + 1,
      cell: startCell
    });
    i = endIdx + 1;
  }
  return spans;
}

/**
 * Lightweight weekly timetable grid (Lunes - Sábado) that stays 100% complete and
 * readable on both desktop and small phone screens without horizontal cut-offs.
 */
export default function WeeklyScheduleGrid({
  sections = [],
  previewBlock = null,
  preferredDurationHours = 2,
  preventOccupiedClick = false,
  compact = false,
  disabled = false,
  onEmptySlotClick,
  onBlockedSlotClick,
  onSectionClick
}) {
  const isMobile = useIsMobileViewport();
  const useShortLabels = compact || isMobile;
  const rowHeight = compact ? (isMobile ? 28 : 30) : (isMobile ? 36 : 48);
  const gridRowClass = compact ? 'weekly-schedule-row-compact' : 'weekly-schedule-row-full';

  const {
    startHour,
    endHour,
    eventsByDay,
    existingByDay,
    parsedPreview,
    fullOverlapCount,
    hasClassroomBlocks
  } = useMemo(() => {
    let minHour = 7;
    let maxHour = compact ? 19 : 20;
    let foundClassroomBlock = false;
    const rawByDay = {};
    const existingOnlyByDay = {};

    DAYS.forEach((d) => {
      rawByDay[d] = [];
      existingOnlyByDay[d] = [];
    });

    sections.forEach((sec) => {
      const parsed = parseSchedule(sec.schedule_info || '');
      if (!parsed || parsed.end <= parsed.start) return;
      minHour = Math.min(minHour, Math.floor(parsed.start / 60));
      maxHour = Math.max(maxHour, Math.ceil(parsed.end / 60));

      const blockReason = sec._blockReason || 'cohort';
      if (blockReason === 'classroom') foundClassroomBlock = true;

      parsed.days.forEach((day) => {
        if (!rawByDay[day]) return;
        const ev = {
          uid: `sec-${sec.id_section}-${day}`,
          isPreview: false,
          section: sec,
          blockReason,
          title: sec.Subject?.name_subject || 'Asignatura',
          code: sec.section_code || '',
          classroom: sec.classroom || '',
          career: sec.Career?.name_career || '',
          schedule: sec.schedule_info || '',
          start: parsed.start,
          end: parsed.end,
          colorKey: sec.id_subject || sec.Subject?.name_subject || sec.id_section,
          isClassroomClash: Boolean(sec._isClassroomClash)
        };
        rawByDay[day].push(ev);
        existingOnlyByDay[day].push(ev);
      });
    });

    let previewParsed = null;
    if (previewBlock && previewBlock.schedule_info) {
      const parsed = parseSchedule(previewBlock.schedule_info);
      if (parsed && parsed.end > parsed.start) {
        minHour = Math.min(minHour, Math.floor(parsed.start / 60));
        maxHour = Math.max(maxHour, Math.ceil(parsed.end / 60));
        previewParsed = parsed;
      }
    }

    minHour = Math.max(6, minHour);
    maxHour = Math.min(22, Math.max(minHour + 6, maxHour));

    const laidByDay = {};
    let totalOverlaps = 0;
    if (!compact) {
      DAYS.forEach((day) => {
        const laid = layoutDayEvents(rawByDay[day]);
        laidByDay[day] = laid;
        if (laid.some((ev) => ev.hasOverlap)) {
          totalOverlaps += laid.filter((ev) => ev.hasOverlap).length;
        }
      });
    }

    return {
      startHour: minHour,
      endHour: maxHour,
      eventsByDay: laidByDay,
      existingByDay: existingOnlyByDay,
      parsedPreview: previewParsed,
      fullOverlapCount: totalOverlaps,
      hasClassroomBlocks: foundClassroomBlock
    };
  }, [sections, previewBlock, compact]);

  const hours = useMemo(() => {
    const arr = [];
    for (let h = startHour; h < endHour; h += 1) {
      arr.push(h);
    }
    return arr;
  }, [startHour, endHour]);

  const totalGridHeight = hours.length * rowHeight;
  const gridStartMin = startHour * 60;

  // In compact modal mode, ONLY flag red conflict if the user's active preview block collides
  const showConflictBadge = compact
    ? Boolean(previewBlock?.hasConflict)
    : (fullOverlapCount > 0 || Boolean(previewBlock?.hasConflict));

  // Sorted list for the compact mobile legend/detail below full schedule
  const mobileLegendItems = useMemo(() => {
    if (compact || !isMobile || sections.length === 0) return [];
    const dayOrder = { Lunes: 1, Martes: 2, Miércoles: 3, Jueves: 4, Viernes: 5, Sábado: 6 };
    return [...sections]
      .map((sec) => {
        const parsed = parseSchedule(sec.schedule_info || '');
        const firstDay = parsed?.days?.[0] || '';
        const palette = getPaletteForKey(sec.id_subject || sec.Subject?.name_subject || sec.id_section);
        return {
          sec,
          palette,
          sortDay: dayOrder[firstDay] || 99,
          sortStart: parsed?.start || 9999
        };
      })
      .sort((a, b) => a.sortDay - b.sortDay || a.sortStart - b.sortStart);
  }, [compact, isMobile, sections]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '8px' : '10px', minWidth: 0, width: '100%' }}>
      {/* Legend & conflict status bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '6px 10px',
          fontSize: useShortLabels ? '0.7rem' : '0.78rem',
          color: '#64748b'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {!compact && (
            <span>
              {isMobile
                ? 'Toca un hueco libre para crear o un bloque para editar.'
                : 'Haz clic en un espacio libre para crear una sección ahí, o en un bloque para editarlo.'}
            </span>
          )}
          {compact && (
            <>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#1e3a8a', fontWeight: 600 }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: '#dbeafe', border: '1px solid #3b82f6' }} />
                Semestre/Sec.
              </span>
              {hasClassroomBlocks && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#475569', fontWeight: 600 }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: '#e2e8f0', border: '1px solid #64748b' }} />
                  Aula ocupada
                </span>
              )}
              {previewBlock && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700, color: showConflictBadge ? '#be123c' : '#854d0e' }}>
                  <span
                    style={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '2px',
                      background: showConflictBadge ? '#fecdd3' : '#fef08a',
                      border: showConflictBadge ? '1.5px solid #dc2626' : '1.5px dashed #ca8a04'
                    }}
                  />
                  Tu bloque
                </span>
              )}
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {showConflictBadge ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 8px',
                borderRadius: '99px',
                background: '#fee2e2',
                border: '1px solid #f87171',
                color: '#b91c1c',
                fontWeight: 800,
                fontSize: useShortLabels ? '0.66rem' : '0.74rem'
              }}
            >
              <AlertTriangle size={12} /> Choque detectado
            </span>
          ) : (
            previewBlock && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 8px',
                  borderRadius: '99px',
                  background: '#f0fdf4',
                  border: '1px solid #86efac',
                  color: '#15803d',
                  fontWeight: 700,
                  fontSize: useShortLabels ? '0.66rem' : '0.74rem'
                }}
              >
                <CheckCircle2 size={12} /> Sin choques
              </span>
            )
          )}
        </div>
      </div>

      {/* Complete 6-day grid fitting 100% width cleanly on both desktop and phones */}
      <div
        style={{
          width: '100%',
          border: showConflictBadge && compact ? '1.5px solid #f87171' : '1px solid #dbe4f0',
          borderRadius: compact || isMobile ? '12px' : '16px',
          background: '#ffffff',
          overflow: 'hidden'
        }}
      >
        {/* Day Headers */}
        <div
          className={gridRowClass}
          style={{
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0'
          }}
        >
          <div
            style={{
              padding: useShortLabels ? '6px 2px' : '10px 6px',
              fontSize: useShortLabels ? '0.58rem' : '0.7rem',
              fontWeight: 700,
              color: '#64748b',
              textAlign: 'center',
              textTransform: 'uppercase',
              borderRight: '1px solid #e2e8f0'
            }}
          >
            {useShortLabels ? 'Hr' : 'Hora'}
          </div>
          {DAYS.map((day, idx) => (
            <div
              key={day}
              style={{
                padding: useShortLabels ? '6px 2px' : '10px 6px',
                fontSize: useShortLabels ? '0.68rem' : '0.8rem',
                fontWeight: 800,
                color: '#0f172a',
                textAlign: 'center',
                borderRight: idx < DAYS.length - 1 ? '1px solid #e2e8f0' : 'none'
              }}
            >
              {useShortLabels ? SHORT_DAYS[day] : day}
            </div>
          ))}
        </div>

        {/* Grid Body */}
        {compact ? (
          /* COMPACT MODE: Full-width merged blocks (clean multi-line wrapped labels, zero squished strips) */
          <div
            className={gridRowClass}
            style={{
              position: 'relative'
            }}
          >
            {/* Time axis */}
            <div style={{ borderRight: '1px solid #e2e8f0', background: '#fafcff' }}>
              {hours.map((h, idx) => (
                <div
                  key={h}
                  style={{
                    height: `${rowHeight}px`,
                    padding: '0 3px',
                    fontSize: '0.58rem',
                    fontWeight: 600,
                    color: '#64748b',
                    textAlign: 'right',
                    borderBottom: idx < hours.length - 1 ? '1px solid #f1f5f9' : 'none',
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end'
                  }}
                >
                  {formatHourLabel(h, true)}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {DAYS.map((day, dayIdx) => {
              const existingDayEvents = existingByDay[day] || [];

              const cellStates = hours.map((h) => {
                const slotStartMin = h * 60;
                const slotEndMin = (h + 1) * 60;

                const blocking = existingDayEvents.filter(
                  (ev) => slotStartMin < ev.end && slotEndMin > ev.start
                );
                const cohortEvents = blocking.filter((ev) => ev.blockReason !== 'classroom');
                const classroomEvents = blocking.filter((ev) => ev.blockReason === 'classroom');

                const isPreviewHour = Boolean(
                  parsedPreview &&
                  parsedPreview.days.includes(day) &&
                  slotStartMin < parsedPreview.end &&
                  slotEndMin > parsedPreview.start
                );

                let kind = 'free';
                let groupKey = '';
                if (isPreviewHour && (blocking.length > 0 || previewBlock?.hasConflict)) {
                  kind = 'preview-conflict';
                  groupKey = 'preview-conflict';
                } else if (isPreviewHour) {
                  kind = 'preview-ok';
                  groupKey = 'preview-ok';
                } else if (cohortEvents.length > 0) {
                  kind = 'cohort';
                  groupKey = `cohort-${cohortEvents.map((e) => e.uid).sort().join('|')}`;
                } else if (classroomEvents.length > 0) {
                  kind = 'classroom';
                  groupKey = `classroom-${classroomEvents.map((e) => e.uid).sort().join('|')}`;
                }

                return {
                  h,
                  slotStartMin,
                  slotEndMin,
                  blocking,
                  cohortEvents,
                  classroomEvents,
                  isPreviewHour,
                  kind,
                  groupKey
                };
              });

              const mergedSpans = mergeDayCellSpans(cellStates);

              return (
                <div
                  key={day}
                  style={{
                    position: 'relative',
                    height: `${totalGridHeight}px`,
                    borderRight: dayIdx < DAYS.length - 1 ? '1px solid #e2e8f0' : 'none',
                    background: '#ffffff'
                  }}
                >
                  {/* Base clickable hourly slots */}
                  {cellStates.map((cell, idx) => {
                    const desiredDuration = Math.max(1, Math.min(6, Math.round(preferredDurationHours || 2)));
                    const desiredEndMin = Math.min(22 * 60, (cell.h + desiredDuration) * 60);
                    let fittedEndMin = desiredEndMin;
                    if (cell.blocking.length === 0 && preventOccupiedClick) {
                      const nextBlocking = existingDayEvents
                        .filter((ev) => ev.start >= cell.slotEndMin && ev.start < desiredEndMin)
                        .sort((a, b) => a.start - b.start)[0];
                      if (nextBlocking) {
                        fittedEndMin = nextBlocking.start;
                      }
                    }

                    const slotStartLabel = hour24ToSelectValue(cell.h);
                    const slotEndLabel = hour24ToSelectValue(Math.max(cell.h + 1, Math.floor(fittedEndMin / 60)));
                    const isOccupied = cell.blocking.length > 0;

                    return (
                      <button
                        key={cell.h}
                        type="button"
                        disabled={disabled}
                        title={
                          isOccupied
                            ? `Ocupado (${day} ${slotStartLabel})`
                            : `${day} ${slotStartLabel} - ${slotEndLabel} (Libre — toca para ubicar aquí)`
                        }
                        onClick={() => {
                          if (disabled) return;
                          if (isOccupied && preventOccupiedClick) {
                            if (onBlockedSlotClick) {
                              onBlockedSlotClick(cell.cohortEvents[0] || cell.blocking[0], day, slotStartLabel);
                            }
                            return;
                          }
                          if (onEmptySlotClick) {
                            onEmptySlotClick(day, slotStartLabel, slotEndLabel);
                          }
                        }}
                        className={!disabled && !isOccupied && onEmptySlotClick ? 'weekly-grid-slot-btn' : ''}
                        style={{
                          display: 'block',
                          width: '100%',
                          height: `${rowHeight}px`,
                          padding: 0,
                          border: 'none',
                          borderBottom: idx < hours.length - 1 ? '1px solid #f1f5f9' : 'none',
                          background: 'transparent',
                          cursor: isOccupied && preventOccupiedClick
                            ? 'not-allowed'
                            : (!disabled && onEmptySlotClick ? 'pointer' : 'default'),
                          boxSizing: 'border-box'
                        }}
                      />
                    );
                  })}

                  {/* Full-height merged visual blocks (multi-line readable!) */}
                  {mergedSpans.map(({ startIdx, spanCount, cell }) => {
                    const topPx = startIdx * rowHeight + 2;
                    const heightPx = spanCount * rowHeight - 4;
                    const isOccupied = cell.blocking.length > 0;

                    let bg = '#eff6ff';
                    let border = '1px solid #bfdbfe';
                    let accent = '#2563eb';
                    let textColor = '#1e3a8a';
                    let primaryText = '';
                    let secondaryText = '';
                    let extraBadge = '';
                    let tooltip = '';

                    if (cell.kind === 'preview-conflict') {
                      bg = '#fee2e2';
                      border = '1.5px solid #ef4444';
                      accent = '#dc2626';
                      textColor = '#991b1b';
                      primaryText = 'Choque';
                      secondaryText = previewBlock?.title || '';
                      if (cell.blocking.length > 1) extraBadge = `+${cell.blocking.length}`;
                      const names = cell.blocking.map((e) => `${e.title} (Sec. ${e.code} · ${e.classroom})`).join(', ');
                      tooltip = `¡CHOQUE! ${previewBlock?.title || 'Nueva sección'} choca con: ${names || 'otra sección'}`;
                    } else if (cell.kind === 'preview-ok') {
                      bg = '#fef9c3';
                      border = '1.5px dashed #ca8a04';
                      accent = '#ca8a04';
                      textColor = '#713f12';
                      primaryText = previewBlock?.title || 'Tu bloque';
                      secondaryText = previewBlock?.classroom || '';
                      tooltip = `Tu bloque: ${previewBlock?.title || 'Nueva sección'} (${previewBlock?.schedule_info})`;
                    } else if (cell.kind === 'cohort') {
                      const primary = cell.cohortEvents[0];
                      bg = '#eff6ff';
                      border = '1px solid #bfdbfe';
                      accent = '#2563eb';
                      textColor = '#1e3a8a';
                      primaryText = primary.title;
                      secondaryText = primary.classroom || '';
                      if (cell.cohortEvents.length > 1) extraBadge = `+${cell.cohortEvents.length - 1}`;
                      tooltip = cell.cohortEvents
                        .map((e) => `${e.title} (Sec. ${e.code} · ${e.schedule} · ${e.classroom || 'Sin aula'})`)
                        .join(' | ');
                    } else if (cell.kind === 'classroom') {
                      const primary = cell.classroomEvents[0];
                      bg = 'repeating-linear-gradient(-45deg, #f8fafc, #f8fafc 4px, #e2e8f0 4px, #e2e8f0 8px)';
                      border = '1px solid #cbd5e1';
                      accent = '#64748b';
                      textColor = '#334155';
                      primaryText = 'Aula ocup.';
                      secondaryText = primary.title;
                      if (cell.classroomEvents.length > 1) extraBadge = `+${cell.classroomEvents.length - 1}`;
                      tooltip = `Aula ocupada: ${primary.title} (Sec. ${primary.code} · ${primary.career} · ${primary.schedule})`;
                    }

                    return (
                      <div
                        key={`${day}-${startIdx}-${cell.groupKey}`}
                        title={tooltip}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isOccupied && preventOccupiedClick && onBlockedSlotClick) {
                            onBlockedSlotClick(
                              cell.cohortEvents[0] || cell.blocking[0],
                              day,
                              hour24ToSelectValue(cell.h)
                            );
                          }
                        }}
                        style={{
                          position: 'absolute',
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          left: '2px',
                          right: '2px',
                          background: bg,
                          border,
                          borderLeft: `3px solid ${accent}`,
                          borderRadius: '6px',
                          padding: '3px 4px',
                          boxSizing: 'border-box',
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'flex-start',
                          gap: '1px',
                          zIndex: cell.kind.startsWith('preview') ? 4 : 2,
                          cursor: isOccupied && preventOccupiedClick ? 'not-allowed' : 'default'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '2px', minWidth: 0 }}>
                          <span
                            className="weekly-block-title-wrap"
                            style={{
                              fontSize: isMobile ? '0.56rem' : '0.62rem',
                              fontWeight: 700,
                              color: textColor,
                              lineHeight: 1.15,
                              WebkitLineClamp: spanCount >= 2 ? 2 : 1
                            }}
                          >
                            {primaryText}
                          </span>
                          {extraBadge && (
                            <span
                              style={{
                                fontSize: '0.52rem',
                                fontWeight: 800,
                                padding: '0 3px',
                                borderRadius: '4px',
                                background: 'rgba(255,255,255,0.9)',
                                color: textColor,
                                flexShrink: 0
                              }}
                            >
                              {extraBadge}
                            </span>
                          )}
                        </div>
                        {spanCount >= 2 && secondaryText && (
                          <span
                            style={{
                              fontSize: isMobile ? '0.52rem' : '0.56rem',
                              color: textColor,
                              opacity: 0.8,
                              lineHeight: 1.1,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {secondaryText}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ) : (
          /* FULL MODE: Fits 100% width cleanly on both desktop and phone with readable multi-line blocks */
          <div
            className={gridRowClass}
            style={{
              position: 'relative'
            }}
          >
            {/* Time axis column */}
            <div style={{ borderRight: '1px solid #e2e8f0', background: '#fafcff' }}>
              {hours.map((h, idx) => (
                <div
                  key={h}
                  style={{
                    height: `${rowHeight}px`,
                    padding: isMobile ? '2px 3px' : '4px 6px',
                    fontSize: isMobile ? '0.58rem' : '0.68rem',
                    fontWeight: 600,
                    color: '#64748b',
                    textAlign: 'right',
                    borderBottom: idx < hours.length - 1 ? '1px solid #f1f5f9' : 'none',
                    boxSizing: 'border-box'
                  }}
                >
                  {formatHourLabel(h, isMobile)}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {DAYS.map((day, dayIdx) => {
              const dayEvents = eventsByDay[day] || [];
              const existingDayEvents = existingByDay[day] || [];

              return (
                <div
                  key={day}
                  style={{
                    position: 'relative',
                    height: `${totalGridHeight}px`,
                    borderRight: dayIdx < DAYS.length - 1 ? '1px solid #e2e8f0' : 'none',
                    background: '#ffffff'
                  }}
                >
                  {/* Clickable hourly slots */}
                  {hours.map((h, hIdx) => {
                    const slotStartMin = h * 60;
                    const slotOneHourEndMin = (h + 1) * 60;
                    const desiredDuration = Math.max(1, Math.min(6, Math.round(preferredDurationHours || 2)));
                    const desiredEndMin = Math.min(22 * 60, (h + desiredDuration) * 60);

                    const blockingEventAtHour = existingDayEvents.find(
                      (ev) => slotStartMin < ev.end && slotOneHourEndMin > ev.start
                    );

                    const slotStartLabel = hour24ToSelectValue(h);
                    const slotEndLabel = hour24ToSelectValue(Math.max(h + 1, Math.floor(desiredEndMin / 60)));
                    const isSlotOccupied = Boolean(blockingEventAtHour);

                    return (
                      <button
                        key={h}
                        type="button"
                        disabled={disabled || !onEmptySlotClick}
                        title={
                          disabled || !onEmptySlotClick
                            ? `${day} ${slotStartLabel}`
                            : `Crear sección en ${day} ${slotStartLabel} - ${slotEndLabel}`
                        }
                        onClick={() => {
                          if (!disabled && onEmptySlotClick) {
                            onEmptySlotClick(day, slotStartLabel, slotEndLabel);
                          }
                        }}
                        className={!disabled && onEmptySlotClick && !isSlotOccupied ? 'weekly-grid-slot-btn' : ''}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '100%',
                          height: `${rowHeight}px`,
                          padding: 0,
                          border: 'none',
                          borderBottom: hIdx < hours.length - 1 ? '1px solid #f1f5f9' : 'none',
                          background: 'transparent',
                          cursor: !disabled && onEmptySlotClick ? 'pointer' : 'default',
                          boxSizing: 'border-box',
                          color: 'transparent'
                        }}
                      >
                        {!disabled && onEmptySlotClick && !isSlotOccupied && !isMobile && (
                          <Plus size={13} className="weekly-grid-slot-plus" />
                        )}
                      </button>
                    );
                  })}

                  {/* Positioned section blocks */}
                  {dayEvents.map((ev) => {
                    const topPx = ((ev.start - gridStartMin) / 60) * rowHeight;
                    const heightPx = Math.max(isMobile ? 28 : 34, ((ev.end - ev.start) / 60) * rowHeight);
                    const widthPct = 100 / ev.totalCols;
                    const leftPct = ev.colIdx * widthPct;
                    const isConflict = ev.hasOverlap || ev.isClassroomClash;

                    const palette = getPaletteForKey(ev.colorKey);
                    const bg = isConflict ? '#fee2e2' : palette.bg;
                    const border = isConflict ? '1.5px solid #ef4444' : `1px solid ${palette.border}`;
                    const accent = isConflict ? '#dc2626' : palette.accent;
                    const textColor = isConflict ? '#7f1d1d' : palette.text;

                    const tooltipText = `${ev.title} · Sec. ${ev.code} · ${ev.schedule} · ${ev.classroom || 'Sin aula'}${ev.career ? ` · ${ev.career}` : ''}${isConflict ? ' [CHOQUE]' : ''}`;

                    return (
                      <div
                        key={ev.uid}
                        title={tooltipText}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (ev.section && onSectionClick) {
                            onSectionClick(ev.section);
                          }
                        }}
                        style={{
                          position: 'absolute',
                          top: `${topPx + 2}px`,
                          height: `${heightPx - 4}px`,
                          left: `calc(${leftPct}% + ${isMobile ? '1px' : '2px'})`,
                          width: `calc(${widthPct}% - ${isMobile ? '2px' : '4px'})`,
                          background: bg,
                          border,
                          borderLeft: `${isMobile ? '2.5px' : '3px'} solid ${accent}`,
                          borderRadius: isMobile ? '5px' : '8px',
                          padding: isMobile ? '2px 3px' : '5px 7px',
                          boxSizing: 'border-box',
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'flex-start',
                          gap: isMobile ? '1px' : '2px',
                          zIndex: isConflict ? 4 : 2,
                          cursor: onSectionClick ? 'pointer' : 'default',
                          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '3px', minWidth: 0 }}>
                          <strong
                            className="weekly-block-title-wrap"
                            style={{
                              fontSize: isMobile ? '0.58rem' : '0.73rem',
                              color: textColor,
                              lineHeight: 1.15,
                              WebkitLineClamp: isMobile ? (heightPx >= 64 ? 3 : 2) : 2
                            }}
                          >
                            {ev.title}
                          </strong>
                          {!isMobile && ev.code && (
                            <span
                              style={{
                                fontSize: '0.62rem',
                                fontWeight: 800,
                                padding: '1px 4px',
                                borderRadius: '4px',
                                background: 'rgba(255,255,255,0.75)',
                                color: accent,
                                flexShrink: 0
                              }}
                            >
                              {ev.code}
                            </span>
                          )}
                        </div>

                        {heightPx >= (isMobile ? 54 : 52) && (
                          <span
                            style={{
                              fontSize: isMobile ? '0.52rem' : '0.66rem',
                              color: textColor,
                              opacity: 0.85,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              lineHeight: 1.1
                            }}
                          >
                            {isConflict ? `⚠ ${ev.classroom || 'Choque'}` : (ev.classroom || 'Sin aula')}
                          </span>
                        )}

                        {!isMobile && heightPx >= 72 && (
                          <span
                            style={{
                              fontSize: '0.62rem',
                              color: textColor,
                              opacity: 0.72,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {ev.schedule}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mobile readable legend/index directly beneath the full weekly grid */}
      {mobileLegendItems.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            paddingTop: '4px'
          }}
        >
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Detalle de bloques ({mobileLegendItems.length})
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {mobileLegendItems.map(({ sec, palette }) => (
              <button
                key={sec.id_section}
                type="button"
                onClick={() => onSectionClick && onSectionClick(sec)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  border: `1px solid ${palette.border}`,
                  borderLeft: `4px solid ${palette.accent}`,
                  background: palette.bg,
                  textAlign: 'left',
                  cursor: onSectionClick ? 'pointer' : 'default'
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: 'block', fontSize: '0.8rem', color: palette.text, lineHeight: 1.25 }}>
                    {sec.Subject?.name_subject || 'Asignatura'}
                  </strong>
                  <span style={{ display: 'block', fontSize: '0.71rem', color: '#475569', marginTop: '2px' }}>
                    {sec.schedule_info} · {sec.classroom || 'Sin aula'}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: '99px',
                    background: '#ffffff',
                    color: palette.accent,
                    border: `1px solid ${palette.border}`,
                    flexShrink: 0
                  }}
                >
                  Sec. {sec.section_code}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
