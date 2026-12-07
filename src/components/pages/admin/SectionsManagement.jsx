import { useEffect, useMemo, useState, useCallback } from 'react';
import { Layers3, PlusSquare, Search, AlertCircle, CalendarDays, LayoutGrid, CheckCircle2, Plus, Sparkles, ChevronDown } from 'lucide-react';
import { AdminPageShell, ActionButton, Modal, SectionCard, StatusBadge, fieldStyle, ProgressBar, CustomSelect, ConfirmDialog, Pagination } from './AdminPageShell';
import WeeklyScheduleGrid from './WeeklyScheduleGrid';
import api from '../../../services/api';
import { LIMITS, sanitizeIntRange, hasScheduleOverlap } from '../../../utils/validation';

const START_HOURS = [
  '07:00 AM',
  '08:00 AM',
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM'
];

const END_HOURS = [
  '08:00 AM',
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM',
  '09:00 PM',
  '10:00 PM'
];

function to12Hour(timeStr) {
  if (!timeStr) return '08:00 AM';
  const clean = timeStr.trim();
  if (/am|pm/i.test(clean)) {
    const m = clean.match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/);
    if (m) {
      return `${m[1].padStart(2, '0')}:${m[2]} ${m[3].toUpperCase()}`;
    }
    return clean.toUpperCase();
  }

  const m = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return clean;
  let h = parseInt(m[1], 10);
  const min = m[2];
  let suffix = 'AM';
  if (h >= 12) {
    suffix = 'PM';
    if (h > 12) h -= 12;
  } else if (h === 0) {
    h = 12;
  }
  return `${String(h).padStart(2, '0')}:${min} ${suffix}`;
}

function parseScheduleInfo(scheduleInfo) {
  let day = 'Lunes';
  let start = '08:00 AM';
  let end = '10:00 AM';

  if (!scheduleInfo) return { day, start, end };

  const match = scheduleInfo.match(/^([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\s+([^-\s]+(?:\s*[AaPp][Mm])?)\s*-\s*([^-\s]+(?:\s*[AaPp][Mm])?)$/);
  if (match) {
    day = match[1];
    start = to12Hour(match[2]);
    end = to12Hour(match[3]);
  }
  return { day, start, end };
}

function formatScheduleWithAMPM(scheduleInfo) {
  if (!scheduleInfo) return 'N/A';
  const { day, start, end } = parseScheduleInfo(scheduleInfo);
  return `${day} ${start} - ${end}`;
}

function timeToMinutes(tStr) {
  if (!tStr) return 0;
  const m = tStr.match(/^(\d{1,2}):(\d{2})(?:\s*([AaPp][Mm]))?$/);
  if (!m) return 0;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const suffix = m[3] ? m[3].toUpperCase() : null;

  if (suffix === 'PM' && h < 12) h += 12;
  else if (suffix === 'AM' && h === 12) h = 0;
  else if (!suffix && h >= 1 && h < 8) h += 12;

  return h * 60 + min;
}

const ITEMS_PER_PAGE = 9;

export default function SectionsManagement() {
  const [sections, setSections] = useState([]);
  const [careers, setCareers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [pensums, setPensums] = useState([]);
  const [loading, setLoading] = useState(true);

  const [subjectFilter, setSubjectFilter] = useState('Todas');
  const [careerFilter, setCareerFilter] = useState('Todas');
  const [semesterFilter, setSemesterFilter] = useState('Todos');
  const [sectionCodeFilter, setSectionCodeFilter] = useState('Todas');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'schedule'
  const [scheduleSectionTab, setScheduleSectionTab] = useState('A');
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedSections, setExpandedSections] = useState({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState(null);
  const [modalPeriodSections, setModalPeriodSections] = useState(null);
  const [gridSlotMessage, setGridSlotMessage] = useState('');
  const [query, setQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState({ open: false, id: null });
  const [submitting, setSubmitting] = useState(false);

  const [selectedPeriod, setSelectedPeriod] = useState('');

  const [form, setForm] = useState({
    id_period: '',
    id_subject: '',
    id_career: '',
    section_code: 'A',
    quota_max: 30,
    classroom: 'Aula 01',
    schedule_day: 'Lunes',
    schedule_start: '08:00 AM',
    schedule_end: '10:00 AM'
  });

  // Cargar datos de referencia una vez al montar
  useEffect(() => {
    async function init() {
      try {
        const [carRes, subRes, perRes, penRes] = await Promise.all([
          api.get('/careers'),
          api.get('/subjects'),
          api.get('/periods'),
          api.get('/pensums').catch(() => [])
        ]);
        setCareers(Array.isArray(carRes.data) ? carRes.data : carRes);
        setSubjects(Array.isArray(subRes.data) ? subRes.data : subRes);
        const perList = Array.isArray(perRes.data) ? perRes.data : perRes;
        setPeriods(perList);
        const penList = Array.isArray(penRes?.data) ? penRes.data : (Array.isArray(penRes) ? penRes : []);
        setPensums(penList);

        // Cargar aulas con fallback seguro por si el backend remoto aún no tiene el endpoint
        try {
          const classRes = await api.get('/classrooms');
          const classList = Array.isArray(classRes.data) ? classRes.data : (Array.isArray(classRes) ? classRes : []);
          if (classList.length > 0) {
            setClassrooms(classList);
          }
        } catch (classErr) {
          console.warn('Aulas no disponibles en esta instancia del backend, usando lista por defecto:', classErr?.message);
        }

        const active = perList.find(p => p.period_status === 'Activo') || perList[0];
        if (active) {
          setSelectedPeriod(String(active.id_period));
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error('Error fetching reference data:', err);
        setLoading(false);
      }
    }
    init();
  }, []);

  // Cuando cambia el período seleccionado, cargar secciones
  const loadSections = useCallback(async (periodId) => {
    if (!periodId) return;
    setLoading(true);
    try {
      const secRes = await api.get(`/sections?id_period=${periodId}`);
      setSections(Array.isArray(secRes.data) ? secRes.data : secRes);
    } catch (err) {
      console.error('Error fetching sections:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedPeriod) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const secRes = await api.get(`/sections?id_period=${selectedPeriod}`);
        if (!cancelled) {
          setSections(Array.isArray(secRes.data) ? secRes.data : secRes);
        }
      } catch (err) {
        if (!cancelled) console.error('Error fetching sections:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedPeriod]);

  // Si en el modal el usuario selecciona un período distinto al filtrado, cargar sus secciones reales
  useEffect(() => {
    if (!modalOpen || !form.id_period || String(form.id_period) === String(selectedPeriod)) {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const secRes = await api.get(`/sections?id_period=${form.id_period}`);
        if (!cancelled) {
          const list = Array.isArray(secRes.data) ? secRes.data : secRes;
          setModalPeriodSections({ periodId: String(form.id_period), items: list });
        }
      } catch (err) {
        if (!cancelled) console.error('Error fetching modal period sections:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modalOpen, form.id_period, selectedPeriod]);

  const activeModalSections = useMemo(() => {
    if (form.id_period && String(form.id_period) !== String(selectedPeriod)) {
      if (modalPeriodSections && modalPeriodSections.periodId === String(form.id_period)) {
        return modalPeriodSections.items;
      }
      return [];
    }
    return sections;
  }, [form.id_period, selectedPeriod, modalPeriodSections, sections]);

  // Mapa de pensum activo por carrera + ubicación de cada materia en su semestre/trimestre
  const { activePensumByCareer, subjectSemesterMap } = useMemo(() => {
    const byCareer = {};
    pensums.forEach((p) => {
      const cid = String(p.id_career || p.Career?.id_career || '');
      if (!cid) return;
      if (!byCareer[cid] || p.is_active) {
        byCareer[cid] = p;
      }
    });

    const subSemMap = {};
    Object.entries(byCareer).forEach(([cid, pensum]) => {
      const psList = Array.isArray(pensum.PensumSubjects) ? pensum.PensumSubjects : [];
      psList.forEach((ps) => {
        const subId = ps.id_subject || ps.Subject?.id_subject;
        const sem = ps.Semester;
        if (!subId || !sem) return;
        subSemMap[`${cid}_${subId}`] = {
          id_semester: sem.id_semester,
          number_semester: sem.number_semester,
          name_semester: sem.name_semester || `${pensum.Career?.academic_regime === 'Trimestral' ? 'Trimestre' : 'Semestre'} ${sem.number_semester}`
        };
      });
    });

    return { activePensumByCareer: byCareer, subjectSemesterMap: subSemMap };
  }, [pensums]);

  const getSectionSemesterInfo = useCallback((careerId, subjectId) => {
    if (!careerId || !subjectId) return null;
    return subjectSemesterMap[`${String(careerId)}_${String(subjectId)}`] || null;
  }, [subjectSemesterMap]);

  const getFirstSemesterForCareer = useCallback((careerId) => {
    if (!careerId || careerId === 'Todas') return 'Todos';
    const pensum = activePensumByCareer[String(careerId)];
    const psList = Array.isArray(pensum?.PensumSubjects) ? pensum.PensumSubjects : [];
    const nums = psList
      .map((ps) => Number(ps.Semester?.number_semester))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    return nums.length > 0 ? String(nums[0]) : 'Todos';
  }, [activePensumByCareer]);

  const handleSwitchToScheduleView = () => {
    setViewMode('schedule');
    setSubjectFilter('Todas');
    setSectionCodeFilter('Todas');

    let targetCareerId = careerFilter;
    if (targetCareerId === 'Todas' && careers.length > 0) {
      const careerWithSections = careers.find((car) =>
        sections.some((s) => String(s.id_career) === String(car.id_career))
      );
      targetCareerId = (careerWithSections || careers[0]).id_career;
      setCareerFilter(targetCareerId);
      setSemesterFilter(getFirstSemesterForCareer(targetCareerId));
      return;
    }

    if (targetCareerId !== 'Todas' && semesterFilter === 'Todos') {
      setSemesterFilter(getFirstSemesterForCareer(targetCareerId));
    }
  };

  // Opciones de Semestre/Trimestre para el filtro según la carrera elegida
  const semesterFilterOptions = useMemo(() => {
    const map = new Map();
    if (careerFilter !== 'Todas') {
      const pensum = activePensumByCareer[String(careerFilter)];
      const psList = Array.isArray(pensum?.PensumSubjects) ? pensum.PensumSubjects : [];
      psList.forEach((ps) => {
        if (ps.Semester?.number_semester) {
          const num = Number(ps.Semester.number_semester);
          if (!map.has(num)) {
            map.set(num, ps.Semester.name_semester || `Semestre ${num}`);
          }
        }
      });
    } else {
      Object.values(activePensumByCareer).forEach((pensum) => {
        const psList = Array.isArray(pensum?.PensumSubjects) ? pensum.PensumSubjects : [];
        psList.forEach((ps) => {
          if (ps.Semester?.number_semester) {
            const num = Number(ps.Semester.number_semester);
            if (!map.has(num)) {
              map.set(num, `Semestre / Trimestre ${num}`);
            }
          }
        });
      });
    }

    const sorted = Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([num, label]) => ({ value: String(num), label }));

    if (viewMode === 'schedule' && sorted.length > 0) {
      return sorted;
    }

    return [{ value: 'Todos', label: 'Todos los semestres' }, ...sorted];
  }, [careerFilter, activePensumByCareer, viewMode]);

  const selectedCareerObj = useMemo(() => {
    return careers.find((c) => String(c.id_career) === String(careerFilter)) || null;
  }, [careers, careerFilter]);

  const selectedSemesterLabel = useMemo(() => {
    const found = semesterFilterOptions.find((opt) => String(opt.value) === String(semesterFilter));
    return found && found.value !== 'Todos' ? found.label : null;
  }, [semesterFilterOptions, semesterFilter]);

  // Materias del pensum para la carrera + semestre actualmente filtrados (para barra de progreso)
  const filteredSemesterSubjects = useMemo(() => {
    if (careerFilter === 'Todas' || semesterFilter === 'Todos') return [];
    const pensum = activePensumByCareer[String(careerFilter)];
    const psList = Array.isArray(pensum?.PensumSubjects) ? pensum.PensumSubjects : [];
    const targetNum = Number(semesterFilter);
    return psList
      .filter((ps) => Number(ps.Semester?.number_semester) === targetNum && ps.Subject)
      .map((ps) => ps.Subject);
  }, [careerFilter, semesterFilter, activePensumByCareer]);

  // Materias filtradas para el dropdown de filtro (acotadas al semestre si está elegido)
  const subjectFilterOptions = useMemo(() => {
    const pool = filteredSemesterSubjects.length > 0 ? filteredSemesterSubjects : subjects;
    return [
      { value: 'Todas', label: 'Todas' },
      ...pool.map((sub) => ({ value: sub.id_subject, label: sub.name_subject }))
    ];
  }, [filteredSemesterSubjects, subjects]);

  const visibleSections = useMemo(() => {
    return sections.filter((section) => {
      const matchesSubject = subjectFilter === 'Todas' || String(section.id_subject) === String(subjectFilter);
      const matchesCareer = careerFilter === 'Todas' || String(section.id_career) === String(careerFilter);
      const matchesSectionCode = sectionCodeFilter === 'Todas' || String(section.section_code) === String(sectionCodeFilter);

      let matchesSemester = true;
      if (semesterFilter !== 'Todos') {
        const semInfo = getSectionSemesterInfo(section.id_career, section.id_subject);
        matchesSemester = semInfo ? Number(semInfo.number_semester) === Number(semesterFilter) : false;
      }

      const sectionName = section.Subject?.name_subject || '';
      const matchesQuery = `${section.section_code} ${sectionName} ${section.classroom || ''}`.toLowerCase().includes(query.toLowerCase());
      return matchesSubject && matchesCareer && matchesSectionCode && matchesSemester && matchesQuery;
    });
  }, [sections, subjectFilter, careerFilter, sectionCodeFilter, semesterFilter, query, getSectionSemesterInfo]);

  const totalPages = Math.max(1, Math.ceil(visibleSections.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedSections = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return visibleSections.slice(start, start + ITEMS_PER_PAGE);
  }, [visibleSections, safePage]);

  const pageRangeStart = visibleSections.length === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1;
  const pageRangeEnd = Math.min(safePage * ITEMS_PER_PAGE, visibleSections.length);

  const allPageExpanded =
    paginatedSections.length > 0 &&
    paginatedSections.every((sec) => Boolean(expandedSections[sec.id_section]));

  const toggleSectionCard = (sectionId) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };

  const handleToggleExpandAllPage = () => {
    if (allPageExpanded) {
      setExpandedSections({});
    } else {
      const next = {};
      paginatedSections.forEach((sec) => {
        next[sec.id_section] = true;
      });
      setExpandedSections(next);
    }
  };

  // Pestañas por sección para la Vista Horario (nunca mezcla Sec. A con Sec. B en la misma cuadrícula)
  const { availableScheduleTabs, scheduleTabCounts } = useMemo(() => {
    const counts = {};
    visibleSections.forEach((s) => {
      const code = String(s.section_code || 'A').trim().toUpperCase();
      counts[code] = (counts[code] || 0) + 1;
    });

    if (sectionCodeFilter !== 'Todas') {
      const code = String(sectionCodeFilter).trim().toUpperCase();
      return {
        availableScheduleTabs: [code],
        scheduleTabCounts: { [code]: counts[code] || 0 }
      };
    }

    const tabs = Object.keys(counts).sort((a, b) => a.localeCompare(b));
    if (tabs.length === 0) {
      return {
        availableScheduleTabs: ['A'],
        scheduleTabCounts: { A: 0 }
      };
    }

    return { availableScheduleTabs: tabs, scheduleTabCounts: counts };
  }, [visibleSections, sectionCodeFilter]);

  const activeScheduleTab = useMemo(() => {
    if (sectionCodeFilter !== 'Todas') {
      return String(sectionCodeFilter).trim().toUpperCase();
    }
    return availableScheduleTabs.includes(scheduleSectionTab)
      ? scheduleSectionTab
      : (availableScheduleTabs[0] || 'A');
  }, [sectionCodeFilter, availableScheduleTabs, scheduleSectionTab]);

  const scheduleTabSections = useMemo(() => {
    return visibleSections.filter(
      (s) => String(s.section_code || 'A').trim().toUpperCase() === activeScheduleTab
    );
  }, [visibleSections, activeScheduleTab]);

  const nextUnusedSectionCode = useMemo(() => {
    return ['A', 'B', 'C', 'D', 'E', 'F'].find((code) => !availableScheduleTabs.includes(code)) || null;
  }, [availableScheduleTabs]);

  const effectiveSectionCode = viewMode === 'schedule' ? activeScheduleTab : sectionCodeFilter;

  // Progreso de planificación del semestre filtrado (cuántas materias ya tienen sección abierta)
  const semesterPlanningStatus = useMemo(() => {
    if (filteredSemesterSubjects.length === 0) return null;
    const scheduledIds = new Set(
      sections
        .filter((s) => {
          if (String(s.id_career) !== String(careerFilter)) return false;
          if (effectiveSectionCode !== 'Todas' && String(s.section_code || '').trim().toUpperCase() !== String(effectiveSectionCode).trim().toUpperCase()) return false;
          return true;
        })
        .map((s) => Number(s.id_subject))
    );

    const scheduled = filteredSemesterSubjects.filter((sub) => scheduledIds.has(Number(sub.id_subject)));
    const pending = filteredSemesterSubjects.filter((sub) => !scheduledIds.has(Number(sub.id_subject)));

    return {
      total: filteredSemesterSubjects.length,
      scheduledCount: scheduled.length,
      pending
    };
  }, [filteredSemesterSubjects, sections, careerFilter, effectiveSectionCode]);

  const currentSchedule = `${form.schedule_day} ${form.schedule_start} - ${form.schedule_end}`;

  const isInvalidTimeRange = useMemo(() => {
    return timeToMinutes(form.schedule_end) <= timeToMinutes(form.schedule_start);
  }, [form.schedule_start, form.schedule_end]);

  const currentDurationHours = useMemo(() => {
    const diffMin = timeToMinutes(form.schedule_end) - timeToMinutes(form.schedule_start);
    if (diffMin < 60) return 2;
    return Math.max(1, Math.min(6, Math.round(diffMin / 60)));
  }, [form.schedule_start, form.schedule_end]);

  // 1. Conflicto físico de aula (bloqueante)
  const conflictSection = useMemo(() => {
    if (!form.classroom || !form.schedule_day || !form.schedule_start || !form.schedule_end) return null;
    const targetRoom = String(form.classroom).trim().toLowerCase();
    return activeModalSections.find((s) => {
      if (editingSection && s.id_section === editingSection.id_section) return false;
      if (String(s.classroom || '').trim().toLowerCase() === targetRoom) {
        return hasScheduleOverlap(s.schedule_info, currentSchedule);
      }
      return false;
    }) || null;
  }, [activeModalSections, form.classroom, form.schedule_day, form.schedule_start, form.schedule_end, currentSchedule, editingSection]);

  // Semestre al que pertenece la materia seleccionada en el modal (según el pensum de la carrera elegida)
  const formSubjectSemester = useMemo(() => {
    return getSectionSemesterInfo(form.id_career, form.id_subject);
  }, [form.id_career, form.id_subject, getSectionSemesterInfo]);

  // 2. Conflicto de cohorte: misma carrera + misma letra de sección (+ mismo semestre cuando existe en pensum)
  const cohortConflictSection = useMemo(() => {
    if (!form.id_career || !form.section_code || !form.schedule_day || !form.schedule_start || !form.schedule_end) return null;

    return activeModalSections.find((s) => {
      if (editingSection && s.id_section === editingSection.id_section) return false;
      if (String(s.id_career) !== String(form.id_career)) return false;
      if (String(s.section_code).trim().toUpperCase() !== String(form.section_code).trim().toUpperCase()) return false;

      if (formSubjectSemester) {
        const otherSem = getSectionSemesterInfo(s.id_career, s.id_subject);
        if (otherSem && Number(otherSem.number_semester) !== Number(formSubjectSemester.number_semester)) {
          return false;
        }
      }

      return hasScheduleOverlap(s.schedule_info, currentSchedule);
    }) || null;
  }, [activeModalSections, editingSection, form.id_career, form.section_code, form.schedule_day, form.schedule_start, form.schedule_end, formSubjectSemester, currentSchedule, getSectionSemesterInfo]);

  // 3. Validación de sección duplicada: misma carrera + misma materia + misma letra de sección en el período
  const takenCodesForModalSubject = useMemo(() => {
    const set = new Set();
    if (!form.id_career || !form.id_subject) return set;
    activeModalSections.forEach((s) => {
      if (editingSection && s.id_section === editingSection.id_section) return;
      if (String(s.id_career) !== String(form.id_career)) return;
      if (String(s.id_subject) !== String(form.id_subject)) return;
      if (s.section_code) set.add(String(s.section_code).trim().toUpperCase());
    });
    return set;
  }, [activeModalSections, editingSection, form.id_career, form.id_subject]);

  const duplicateSection = useMemo(() => {
    if (!form.id_career || !form.id_subject || !form.section_code) return null;
    const targetCode = String(form.section_code).trim().toUpperCase();
    return activeModalSections.find((s) => {
      if (editingSection && s.id_section === editingSection.id_section) return false;
      return (
        String(s.id_career) === String(form.id_career) &&
        String(s.id_subject) === String(form.id_subject) &&
        String(s.section_code || '').trim().toUpperCase() === targetCode
      );
    }) || null;
  }, [activeModalSections, editingSection, form.id_career, form.id_subject, form.section_code]);

  const nextFreeCodeForModalSubject = useMemo(() => {
    return ['A', 'B', 'C', 'D', 'E', 'F'].find((code) => !takenCodesForModalSubject.has(code)) || null;
  }, [takenCodesForModalSubject]);

  // Pestañas por sección dentro del modal (misma mecánica limpia que la Vista Horario principal)
  const { modalSectionTabs, modalTabCounts } = useMemo(() => {
    const counts = {};
    activeModalSections.forEach((s) => {
      if (editingSection && s.id_section === editingSection.id_section) return;
      if (String(s.id_career) !== String(form.id_career)) return;
      if (formSubjectSemester) {
        const otherSem = getSectionSemesterInfo(s.id_career, s.id_subject);
        if (otherSem && Number(otherSem.number_semester) !== Number(formSubjectSemester.number_semester)) {
          return;
        }
      }
      const code = String(s.section_code || 'A').trim().toUpperCase();
      counts[code] = (counts[code] || 0) + 1;
    });

    const tabSet = new Set(Object.keys(counts));
    if (form.section_code) tabSet.add(String(form.section_code).trim().toUpperCase());
    if (nextFreeCodeForModalSubject) tabSet.add(nextFreeCodeForModalSubject);
    if (tabSet.size === 0) tabSet.add('A');

    return {
      modalSectionTabs: Array.from(tabSet).sort((a, b) => a.localeCompare(b)),
      modalTabCounts: counts
    };
  }, [activeModalSections, editingSection, form.id_career, form.section_code, formSubjectSemester, nextFreeCodeForModalSubject, getSectionSemesterInfo]);

  const hasAnyModalConflict = Boolean(conflictSection || cohortConflictSection || duplicateSection);

  // Secciones relevantes para mostrar en la mini-malla en vivo dentro del modal:
  // muestra TODOS los bloques de la misma cohorte (carrera + semestre + sección) Y TODOS los que ocupan el aula seleccionada
  const modalPreviewSections = useMemo(() => {
    const targetRoom = String(form.classroom || '').trim().toLowerCase();
    const result = [];
    const seenIds = new Set();

    // 1) Bloques de la misma cohorte (carrera + semestre + sección)
    activeModalSections.forEach((s) => {
      if (editingSection && s.id_section === editingSection.id_section) return;
      if (String(s.id_career) !== String(form.id_career)) return;
      if (String(s.section_code).trim().toUpperCase() !== String(form.section_code).trim().toUpperCase()) return;

      if (formSubjectSemester) {
        const otherSem = getSectionSemesterInfo(s.id_career, s.id_subject);
        if (otherSem && Number(otherSem.number_semester) !== Number(formSubjectSemester.number_semester)) {
          return;
        }
      }

      seenIds.add(s.id_section);
      result.push({ ...s, _blockReason: 'cohort' });
    });

    // 2) Todos los bloques que ocupan el aula elegida actualmente (aunque sean de otra carrera/semestre/sección)
    if (targetRoom) {
      activeModalSections.forEach((s) => {
        if (editingSection && s.id_section === editingSection.id_section) return;
        if (seenIds.has(s.id_section)) return;
        if (String(s.classroom || '').trim().toLowerCase() !== targetRoom) return;

        seenIds.add(s.id_section);
        const clashesNow = hasScheduleOverlap(s.schedule_info, currentSchedule);
        result.push({ ...s, _blockReason: 'classroom', _isClassroomClash: clashesNow });
      });
    }

    return result;
  }, [activeModalSections, editingSection, form.id_career, form.section_code, form.classroom, formSubjectSemester, currentSchedule, getSectionSemesterInfo]);

  // Busca el primer espacio libre (Lunes-Sábado 07:00 AM - 08:00 PM) sin choques de cohorte ni de aula
  const handleFindFirstFreeSlot = () => {
    const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const duration = currentDurationHours;

    for (const day of days) {
      for (let h = 7; h <= 20 - duration; h += 1) {
        const startLabel = START_HOURS[h - 7];
        const endLabel = END_HOURS[h + duration - 8];
        if (!startLabel || !endLabel) continue;
        const candidate = `${day} ${startLabel} - ${endLabel}`;
        const clashes = modalPreviewSections.some((s) => hasScheduleOverlap(s.schedule_info, candidate));
        if (!clashes) {
          setGridSlotMessage('');
          setForm((prev) => ({
            ...prev,
            schedule_day: day,
            schedule_start: startLabel,
            schedule_end: endLabel
          }));
          return;
        }
      }
    }

    setGridSlotMessage('No se encontró un bloque libre con esta duración y aula. Prueba cambiar de aula o reducir las horas.');
  };

  // Opciones de materia dentro del modal: acotadas al pensum activo de la carrera elegida (con su semestre)
  const modalSubjectOptions = useMemo(() => {
    const pensum = activePensumByCareer[String(form.id_career)];
    const psList = Array.isArray(pensum?.PensumSubjects) ? pensum.PensumSubjects : [];
    const seen = new Set();
    const ordered = [];

    [...psList]
      .sort((a, b) => Number(a.Semester?.number_semester || 99) - Number(b.Semester?.number_semester || 99))
      .forEach((ps) => {
        const sub = ps.Subject;
        if (!sub || seen.has(sub.id_subject)) return;
        seen.add(sub.id_subject);
        const semPrefix = ps.Semester?.number_semester ? `[${pensum.Career?.academic_regime === 'Trimestral' ? 'Trim' : 'Sem'} ${ps.Semester.number_semester}] ` : '';
        ordered.push({ value: sub.id_subject, label: `${semPrefix}${sub.name_subject}` });
      });

    // Si la carrera tiene pensum, solo mostramos sus materias (respetando la materia actual si estamos editando una heredada)
    if (ordered.length > 0) {
      if (editingSection && editingSection.id_subject && !seen.has(editingSection.id_subject)) {
        const legacySub = subjects.find((s) => String(s.id_subject) === String(editingSection.id_subject));
        if (legacySub) {
          ordered.push({ value: legacySub.id_subject, label: legacySub.name_subject });
        }
      }
      return ordered;
    }

    // Fallback si la carrera aún no tiene pensum cargado
    return subjects.map((sub) => ({ value: sub.id_subject, label: sub.name_subject }));
  }, [activePensumByCareer, form.id_career, subjects, editingSection]);

  const getFirstPensumSubjectForCareer = useCallback((careerId) => {
    const pensum = activePensumByCareer[String(careerId)];
    const psList = Array.isArray(pensum?.PensumSubjects) ? pensum.PensumSubjects : [];
    const sorted = [...psList]
      .filter((ps) => ps.Subject)
      .sort((a, b) => Number(a.Semester?.number_semester || 99) - Number(b.Semester?.number_semester || 99));
    return sorted[0]?.Subject?.id_subject || (subjects[0]?.id_subject || '');
  }, [activePensumByCareer, subjects]);

  const selectedClassroomObj = useMemo(() => {
    return classrooms.find(c => c.name_classroom === form.classroom || c.code_classroom === form.classroom);
  }, [classrooms, form.classroom]);

  const selectedPeriodObj = periods.find(p => String(p.id_period) === String(selectedPeriod));
  const isCulminado = selectedPeriodObj?.period_status === 'Culminado';

  const currentSubjectName = useMemo(() => {
    const found = subjects.find((s) => String(s.id_subject) === String(form.id_subject));
    return found?.name_subject || 'Nueva sección';
  }, [subjects, form.id_subject]);

  const isOverCapacity = selectedClassroomObj && Number(form.quota_max) > Number(selectedClassroomObj.capacity);

  const openCreateModalWithDefaults = (overrides = {}) => {
    const defaultCareer = overrides.id_career ?? (careerFilter !== 'Todas' ? careerFilter : (careers[0]?.id_career || ''));
    const defaultSubject =
      overrides.id_subject ??
      (semesterPlanningStatus?.pending?.[0]?.id_subject) ??
      (subjectFilter !== 'Todas' ? subjectFilter : getFirstPensumSubjectForCareer(defaultCareer));

    // Si no se forzó una letra explícita y la letra por defecto ya existe para esa materia, elegir la primera libre
    let defaultSectionCode =
      overrides.section_code ??
      (effectiveSectionCode !== 'Todas' ? effectiveSectionCode : 'A');

    if (!overrides.section_code && defaultCareer && defaultSubject) {
      const takenForDefault = new Set(
        sections
          .filter(
            (s) =>
              String(s.id_career) === String(defaultCareer) &&
              String(s.id_subject) === String(defaultSubject)
          )
          .map((s) => String(s.section_code || '').trim().toUpperCase())
      );
      if (takenForDefault.has(String(defaultSectionCode).trim().toUpperCase())) {
        const firstFree = ['A', 'B', 'C', 'D', 'E', 'F'].find((c) => !takenForDefault.has(c));
        if (firstFree) defaultSectionCode = firstFree;
      }
    }

    setGridSlotMessage('');
    setEditingSection(null);
    setForm({
      id_period: selectedPeriod,
      id_subject: defaultSubject,
      id_career: defaultCareer,
      section_code: defaultSectionCode,
      quota_max: 30,
      classroom: classrooms[0]?.name_classroom || 'Aula 01',
      schedule_day: overrides.schedule_day || 'Lunes',
      schedule_start: overrides.schedule_start || '08:00 AM',
      schedule_end: overrides.schedule_end || '10:00 AM'
    });
    setModalOpen(true);
  };

  const handleNewSection = () => {
    openCreateModalWithDefaults();
  };

  const handleEmptyGridSlotClick = (day, startTime, endTime) => {
    if (isCulminado) return;
    openCreateModalWithDefaults({
      section_code: activeScheduleTab,
      schedule_day: day,
      schedule_start: startTime,
      schedule_end: endTime
    });
  };

  const handleEditSection = (section) => {
    setGridSlotMessage('');
    setEditingSection(section);
    const { day, start, end } = parseScheduleInfo(section.schedule_info);

    setForm({
      id_period: section.id_period,
      id_subject: section.id_subject,
      id_career: section.id_career,
      section_code: section.section_code,
      quota_max: section.quota_max,
      classroom: section.classroom || (classrooms[0]?.name_classroom || 'Aula 01'),
      schedule_day: day,
      schedule_start: start,
      schedule_end: end
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      if (isInvalidTimeRange) {
        alert('La hora de culminación debe ser posterior a la hora de inicio.');
        return;
      }

      if (duplicateSection) {
        alert(`Sección duplicada: ya existe la sección ${form.section_code} de "${currentSubjectName}" en esta carrera y período académico. Selecciona otra letra de sección o edita la existente.`);
        return;
      }

      if (conflictSection) {
        alert(`Conflicto de Aula: El aula "${form.classroom}" ya está asignada en el horario ${currentSchedule} a la sección ${conflictSection.section_code} de ${conflictSection.Subject?.name_subject || 'otra asignatura'}. Por favor selecciona otra aula o cambia el horario.`);
        return;
      }

      if (cohortConflictSection) {
        alert(`Conflicto de Horario en ${formSubjectSemester?.name_semester || 'la carrera'} (Sección ${form.section_code}): ya existe "${cohortConflictSection.Subject?.name_subject || 'otra asignatura'}" en ${formatScheduleWithAMPM(cohortConflictSection.schedule_info)}. Elige un bloque libre para evitar choques.`);
        return;
      }

      const payload = {
        id_period: Number(form.id_period),
        id_subject: Number(form.id_subject),
        id_career: Number(form.id_career),
        section_code: form.section_code.trim(),
        quota_max: Number(form.quota_max),
        classroom: form.classroom,
        schedule_info: currentSchedule
      };

      if (!payload.id_period || !payload.id_subject || !payload.id_career || !payload.section_code || !payload.quota_max) {
        alert('Por favor complete todos los campos obligatorios.');
        return;
      }

      if (!Number.isInteger(payload.quota_max) || payload.quota_max < LIMITS.CAPACITY_MIN || payload.quota_max > LIMITS.CAPACITY_MAX) {
        alert(`Los cupos máximos deben ser un número entero entre ${LIMITS.CAPACITY_MIN} y ${LIMITS.CAPACITY_MAX}.`);
        return;
      }

      setSubmitting(true);
      if (editingSection) {
        await api.put(`/sections/${editingSection.id_section}`, payload);
      } else {
        await api.post('/sections', payload);
      }

      setModalOpen(false);
      setModalPeriodSections(null);
      setScheduleSectionTab(payload.section_code.toUpperCase());
      loadSections(selectedPeriod);
    } catch (err) {
      console.error('Error saving section:', err);
      alert(err.message || 'Error al guardar la sección');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id) => {
    setConfirmDelete({ open: true, id });
  };

  const executeDelete = async () => {
    const { id } = confirmDelete;
    if (!id) return;

    try {
      await api.delete(`/sections/${id}`);
      setConfirmDelete({ open: false, id: null });
      loadSections(selectedPeriod);
    } catch (err) {
      console.error('Error deleting section:', err);
      alert(err.message || 'Error al eliminar la sección');
    }
  };

  if (loading) {
    return (
      <AdminPageShell
        eyebrow="Gestión de secciones"
        title="Secciones académicas y cupos"
        subtitle="Cargando secciones..."
        metrics={[
          { label: 'Secciones activas', value: '...', hint: 'Cargando...', icon: Layers3, tone: 'primary' },
          { label: 'Cupos asignados', value: '...', hint: 'Cargando...', icon: Layers3, tone: 'info' }
        ]}
      >
        <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
          <span>Cargando datos desde el servidor...</span>
        </div>
      </AdminPageShell>
    );
  }

  // Count active sections and total quotas
  const activeCount = sections.length;
  const totalQuotas = sections.reduce((acc, s) => acc + s.quota_max, 0);

  return (
    <AdminPageShell
      eyebrow="Gestión de secciones"
      title="Secciones académicas y cupos"
      subtitle="Consulta, apertura y edición de secciones con cupos, horarios y aulas asignadas."
      actions={
        <div className="sections-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div
            role="tablist"
            aria-label="Modo de visualización de secciones"
            className="sections-view-toggle"
            style={{
              display: 'inline-flex',
              padding: '3px',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.2)'
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'cards'}
              onClick={() => setViewMode('cards')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '9px',
                border: 'none',
                background: viewMode === 'cards' ? '#ffffff' : 'transparent',
                color: viewMode === 'cards' ? '#051124' : '#e2e8f0',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <LayoutGrid size={14} /> Tarjetas
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'schedule'}
              onClick={handleSwitchToScheduleView}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '9px',
                border: 'none',
                background: viewMode === 'schedule' ? '#ffffff' : 'transparent',
                color: viewMode === 'schedule' ? '#051124' : '#e2e8f0',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <CalendarDays size={14} /> Vista Horario
            </button>
          </div>
          <ActionButton variant="accent" onClick={handleNewSection} disabled={isCulminado}>
            <PlusSquare size={16} /> Abrir sección
          </ActionButton>
        </div>
      }
      metrics={[
        { label: 'Secciones', value: activeCount.toString(), hint: `Aulas abiertas en el período seleccionado`, icon: Layers3, tone: 'primary' },
        { label: 'Cupos máximos', value: totalQuotas.toString(), hint: 'Matrícula total disponible', icon: Layers3, tone: 'info' }
      ]}
    >
      <SectionCard
        title="Filtros de secciones"
        description="Refina por período, carrera, semestre, sección o materia para visualizar y planificar sin choques."
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 175px), 1fr))', gap: '12px' }}>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Período Académico</span>
            <CustomSelect
              value={selectedPeriod}
              onChange={(val) => {
                setSelectedPeriod(String(val));
                setCurrentPage(1);
                setExpandedSections({});
              }}
              options={periods.map(p => ({ value: String(p.id_period), label: p.name_period }))}
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Carrera</span>
            <CustomSelect
              value={careerFilter}
              onChange={(value) => {
                setCareerFilter(value);
                setSemesterFilter(viewMode === 'schedule' ? getFirstSemesterForCareer(value) : 'Todos');
                setSubjectFilter('Todas');
                setCurrentPage(1);
                setExpandedSections({});
              }}
              options={
                viewMode === 'schedule'
                  ? careers.map((car) => ({ value: car.id_career, label: car.name_career }))
                  : [
                      { value: 'Todas', label: 'Todas' },
                      ...careers.map((car) => ({ value: car.id_career, label: car.name_career }))
                    ]
              }
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Semestre / Trimestre</span>
            <CustomSelect
              value={semesterFilter}
              onChange={(value) => {
                setSemesterFilter(String(value));
                setSubjectFilter('Todas');
                setCurrentPage(1);
                setExpandedSections({});
              }}
              options={semesterFilterOptions}
            />
          </label>
          {viewMode === 'cards' && (
            <label className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label">Sección</span>
              <CustomSelect
                value={sectionCodeFilter}
                onChange={(value) => {
                  setSectionCodeFilter(String(value));
                  setCurrentPage(1);
                  setExpandedSections({});
                }}
                options={[
                  { value: 'Todas', label: 'Todas' },
                  ...['A', 'B', 'C', 'D', 'E', 'F'].map((code) => ({ value: code, label: `Sección ${code}` }))
                ]}
              />
            </label>
          )}
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Materia</span>
            <CustomSelect
              value={subjectFilter}
              onChange={(value) => {
                setSubjectFilter(value);
                setCurrentPage(1);
                setExpandedSections({});
              }}
              options={subjectFilterOptions}
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Buscar</span>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '14px', top: '14px', color: '#94a3b8', pointerEvents: 'none' }} />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Sección, materia o aula"
                style={{ ...fieldStyle, minHeight: '44px', lineHeight: 1.2, paddingLeft: '42px' }}
              />
            </div>
          </label>
        </div>

        {/* Barra de progreso del semestre filtrado + accesos rápidos a materias faltantes */}
        {semesterPlanningStatus && (
          <div
            style={{
              marginTop: '14px',
              padding: '12px 14px',
              borderRadius: '12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <CheckCircle2 size={15} style={{ color: semesterPlanningStatus.pending.length === 0 ? '#16a34a' : '#2563eb' }} />
                Planificación del término: {semesterPlanningStatus.scheduledCount} de {semesterPlanningStatus.total} materias con sección abierta
                {effectiveSectionCode !== 'Todas' ? ` (Sec. ${effectiveSectionCode})` : ''}
              </span>
              {semesterPlanningStatus.pending.length === 0 && (
                <StatusBadge tone="success" style={{ fontSize: '0.72rem' }}>
                  Semestre completo
                </StatusBadge>
              )}
            </div>

            {semesterPlanningStatus.pending.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>Faltan por programar:</span>
                {semesterPlanningStatus.pending.map((sub) => (
                  <button
                    key={sub.id_subject}
                    type="button"
                    disabled={isCulminado}
                    onClick={() => openCreateModalWithDefaults({ id_subject: sub.id_subject })}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 9px',
                      borderRadius: '8px',
                      border: '1px dashed #94a3b8',
                      background: '#ffffff',
                      color: '#0f172a',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: isCulminado ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <Plus size={12} style={{ color: '#2563eb' }} /> {sub.name_subject}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {viewMode === 'schedule' ? (
        <SectionCard
          title={`Horario · ${selectedCareerObj?.name_career || 'Carrera'}${selectedSemesterLabel ? ` · ${selectedSemesterLabel}` : ''} · Sección ${activeScheduleTab}`}
          description={`Mostrando ${scheduleTabSections.length} ${scheduleTabSections.length === 1 ? 'bloque programado' : 'bloques programados'} exclusivos de esta carrera, término y sección.`}
          actions={
            <div
              role="tablist"
              aria-label="Pestañas por sección"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}
            >
              {availableScheduleTabs.map((code) => {
                const isActive = code === activeScheduleTab;
                const count = scheduleTabCounts[code] || 0;
                return (
                  <button
                    key={code}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setScheduleSectionTab(code)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '10px',
                      border: isActive ? '1px solid #051124' : '1px solid #cbd5e1',
                      background: isActive ? '#051124' : '#ffffff',
                      color: isActive ? '#ffffff' : '#334155',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>Sección {code}</span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        padding: '1px 6px',
                        borderRadius: '99px',
                        background: isActive ? 'rgba(255, 209, 0, 0.22)' : '#f1f5f9',
                        color: isActive ? '#ffd100' : '#475569'
                      }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

              {sectionCodeFilter === 'Todas' && nextUnusedSectionCode && !isCulminado && (
                <button
                  type="button"
                  onClick={() => openCreateModalWithDefaults({ section_code: nextUnusedSectionCode })}
                  title={`Abrir primera materia en Sección ${nextUnusedSectionCode}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 10px',
                    borderRadius: '10px',
                    border: '1px dashed #94a3b8',
                    background: '#f8fafc',
                    color: '#334155',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={13} /> Sec. {nextUnusedSectionCode}
                </button>
              )}
            </div>
          }
        >
          <WeeklyScheduleGrid
            sections={scheduleTabSections}
            disabled={isCulminado}
            onEmptySlotClick={handleEmptyGridSlotClick}
            onSectionClick={handleEditSection}
          />
        </SectionCard>
      ) : (
        <div>
          {visibleSections.length > 0 && (
            <div className="sections-cards-toolbar">
              <span style={{ fontSize: '0.84rem', color: '#64748b', fontWeight: 600 }}>
                Mostrando <strong style={{ color: '#0f172a' }}>{pageRangeStart}–{pageRangeEnd}</strong> de{' '}
                <strong style={{ color: '#0f172a' }}>{visibleSections.length}</strong>{' '}
                {visibleSections.length === 1 ? 'sección' : 'secciones'}
              </span>
              {paginatedSections.length > 1 && (
                <button
                  type="button"
                  className="section-card-mobile-expand-toggle"
                  onClick={handleToggleExpandAllPage}
                >
                  {allPageExpanded ? 'Contraer todas' : 'Expandir todas'}
                </button>
              )}
            </div>
          )}

          {visibleSections.length === 0 ? (
            <div style={{ padding: '42px 20px', textAlign: 'center', color: '#64748b', background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: '16px' }}>
              No se encontraron secciones con los filtros seleccionados.
            </div>
          ) : (
            <section className="sections-cards-grid">
              {paginatedSections.map((section) => {
                const teacherUser = section.Teacher?.User;
                const teacherName = teacherUser ? `${teacherUser.first_name || ''} ${teacherUser.first_lastname || ''}`.trim() : 'Sin asignar';
                const careerName = section.Career?.name_career || 'General';
                const semInfo = getSectionSemesterInfo(section.id_career, section.id_subject);
                const isExpanded = Boolean(expandedSections[section.id_section]);
                const formattedSchedule = formatScheduleWithAMPM(section.schedule_info);

                return (
                  <article
                    key={section.id_section}
                    className={`section-card-item${isExpanded ? ' is-expanded' : ''}`}
                  >
                    <button
                      type="button"
                      className="section-card-header-btn"
                      aria-expanded={isExpanded}
                      onClick={() => toggleSectionCard(section.id_section)}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <StatusBadge tone="success">Sec. {section.section_code}</StatusBadge>
                          {semInfo && <StatusBadge tone="info">{semInfo.name_semester}</StatusBadge>}
                          <span className="section-card-desktop-meta" style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
                            {section.AcademicPeriod?.name_period}
                          </span>
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
                          {section.Subject?.name_subject}
                        </h3>

                        {/* Introducción compacta visible en móvil (antes de expandir) */}
                        <div className="section-card-mobile-preview">
                          <span style={{ color: '#051124', fontWeight: 600 }}>{careerName}</span>
                          <span>·</span>
                          <span>{formattedSchedule}</span>
                          <span>·</span>
                          <span>{section.classroom || 'Sin aula'}</span>
                        </div>

                        {/* Metadatos visibles siempre en escritorio */}
                        <p className="section-card-desktop-meta" style={{ margin: 0, color: '#051124', fontSize: '0.88rem', fontWeight: 600 }}>
                          {careerName}
                        </p>
                        <p className="section-card-desktop-meta" style={{ margin: 0, color: '#64748b', fontSize: '0.84rem' }}>
                          Profesor: {teacherName}
                        </p>
                      </div>

                      <div className="section-card-desktop-icon">
                        <Layers3 size={20} />
                      </div>
                      <span className="section-card-chevron" aria-hidden="true">
                        <ChevronDown size={16} />
                      </span>
                    </button>

                    <div className="section-card-details">
                      <div className="section-card-mobile-only-meta">
                        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          Período: <strong style={{ color: '#0f172a' }}>{section.AcademicPeriod?.name_period || 'N/A'}</strong>
                        </span>
                        <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                          Profesor: <strong style={{ color: '#0f172a' }}>{teacherName}</strong>
                        </span>
                      </div>

                      <div className="section-card-info-grid">
                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.76rem', textTransform: 'uppercase', fontWeight: 700 }}>Horario</span>
                          <strong style={{ display: 'block', fontSize: '0.86rem', color: '#0f172a' }}>{formattedSchedule}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.76rem', textTransform: 'uppercase', fontWeight: 700 }}>Aula</span>
                          <strong style={{ display: 'block', fontSize: '0.86rem', color: '#0f172a' }}>{section.classroom || 'N/A'}</strong>
                        </div>
                      </div>

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.84rem', color: '#64748b' }}>
                          <span>Cupos Máximos</span>
                          <strong style={{ color: '#0f172a' }}>{section.quota_max}</strong>
                        </div>
                        <ProgressBar value={100} tone="primary" />
                      </div>

                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: 'auto' }}>
                        <ActionButton variant="secondary" onClick={() => handleEditSection(section)} disabled={isCulminado}>
                          Editar
                        </ActionButton>
                        <ActionButton variant="ghost" onClick={() => handleDelete(section.id_section)} disabled={isCulminado}>
                          Cerrar sección
                        </ActionButton>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={(nextPage) => {
              setCurrentPage(nextPage);
              setExpandedSections({});
            }}
          />
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editingSection ? "Editar sección" : "Abrir nueva sección"}
        subtitle="Configura la sección y verifica visualmente en el horario en vivo que no choque con el aula ni con el mismo semestre."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <ActionButton variant="ghost" onClick={() => setModalOpen(false)} disabled={submitting}>Cancelar</ActionButton>
            <ActionButton
              variant="accent"
              onClick={handleSave}
              loading={submitting}
              disabled={isInvalidTimeRange || hasAnyModalConflict}
              title={
                duplicateSection
                  ? `Ya existe la sección ${form.section_code} de esta materia`
                  : hasAnyModalConflict
                    ? 'Resuelve el choque de horario o aula antes de guardar'
                    : ''
              }
            >
              {submitting ? 'Guardando...' : 'Guardar sección'}
            </ActionButton>
          </>
        }
      >
        <div className="section-modal-planner-grid">
          {/* Columna izquierda: formulario */}
          <div className="section-modal-form-grid">
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: '1 / -1' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>Carrera</span>
              <CustomSelect
                value={form.id_career}
                onChange={(value) => {
                  setGridSlotMessage('');
                  const nextPensum = activePensumByCareer[String(value)];
                  const nextPsList = Array.isArray(nextPensum?.PensumSubjects) ? nextPensum.PensumSubjects : [];
                  const subjectInNextPensum = nextPsList.some(
                    (ps) => String(ps.id_subject || ps.Subject?.id_subject) === String(form.id_subject)
                  );
                  const nextSubject =
                    nextPsList.length > 0 && !subjectInNextPensum
                      ? getFirstPensumSubjectForCareer(value)
                      : form.id_subject;
                  setForm({ ...form, id_career: value, id_subject: nextSubject });
                }}
                options={careers.map(c => ({ value: c.id_career, label: c.name_career }))}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: '1 / -1' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>
                Materia {formSubjectSemester ? `· ${formSubjectSemester.name_semester}` : ''}
              </span>
              <CustomSelect
                value={form.id_subject}
                onChange={value => setForm({ ...form, id_subject: value })}
                options={modalSubjectOptions}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>Código de Sección</span>
              <CustomSelect
                value={form.section_code}
                onChange={value => {
                  setGridSlotMessage('');
                  setForm({ ...form, section_code: value });
                }}
                options={['A', 'B', 'C', 'D', 'E', 'F'].map((c) => ({
                  value: c,
                  label: takenCodesForModalSubject.has(c) ? `${c} (Ya existe)` : c
                }))}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>Cupos Máximos</span>
              <input
                className="form-input"
                inputMode="numeric"
                maxLength={3}
                value={form.quota_max}
                onChange={e => setForm({ ...form, quota_max: sanitizeIntRange(e.target.value, LIMITS.CAPACITY_MIN, LIMITS.CAPACITY_MAX) })}
                placeholder="1 a 100 cupos"
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: '1 / -1' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>Período Académico</span>
              <CustomSelect
                value={form.id_period}
                onChange={value => setForm({ ...form, id_period: value })}
                options={periods.map(p => ({ value: p.id_period, label: p.name_period }))}
              />
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: '1 / -1' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>Horario (Día y Bloque de Horas)</span>
              <div className="section-modal-time-grid">
                <div className="section-modal-time-day">
                  <CustomSelect
                    value={form.schedule_day}
                    onChange={value => setForm({ ...form, schedule_day: value })}
                    options={['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'].map(d => ({ value: d, label: d }))}
                  />
                </div>
                <CustomSelect
                  value={form.schedule_start}
                  onChange={value => setForm({ ...form, schedule_start: value })}
                  options={START_HOURS.map(t => ({ value: t, label: t }))}
                />
                <CustomSelect
                  value={form.schedule_end}
                  onChange={value => setForm({ ...form, schedule_end: value })}
                  options={END_HOURS.map(t => ({ value: t, label: t }))}
                />
              </div>
            </div>

            {isInvalidTimeRange && (
              <div style={{
                gridColumn: '1 / -1',
                padding: '9px 12px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '10px',
                color: '#b91c1c',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <AlertCircle size={15} style={{ flexShrink: 0, color: '#dc2626' }} />
                <span><strong>Horario Inválido:</strong> La hora fin ({form.schedule_end}) debe ser mayor al inicio ({form.schedule_start}).</span>
              </div>
            )}

            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: '1 / -1' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>Aula / Espacio Asignado</span>
              <CustomSelect
                value={form.classroom}
                onChange={value => setForm({ ...form, classroom: value })}
                options={classrooms.length > 0 ? classrooms.map(c => ({
                  value: c.name_classroom,
                  label: `${c.name_classroom} - ${c.building} (Cap: ${c.capacity} | ${c.classroom_type})`
                })) : [
                  ...['Aula 01', 'Aula 02', 'Aula 03', 'Aula 04', 'Aula 05', 'Aula 06', 'Aula 07'].map(a => ({ value: a, label: a })),
                  ...['Lab 01', 'Lab 02', 'Lab 03', 'Lab 04'].map(a => ({ value: a, label: a }))
                ]}
              />
            </label>

            {duplicateSection && (
              <div style={{
                gridColumn: '1 / -1',
                padding: '10px 12px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: '10px',
                color: '#b91c1c',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '8px',
                flexWrap: 'wrap'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', flex: '1 1 200px' }}>
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#dc2626' }} />
                  <span>
                    <strong>Sección duplicada:</strong> ya existe la <strong>Sección {form.section_code}</strong> de{' '}
                    <strong>{currentSubjectName}</strong> en este período ({formatScheduleWithAMPM(duplicateSection.schedule_info)}).
                  </span>
                </div>
                {nextFreeCodeForModalSubject && (
                  <button
                    type="button"
                    onClick={() => {
                      setGridSlotMessage('');
                      setForm((prev) => ({ ...prev, section_code: nextFreeCodeForModalSubject }));
                    }}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '7px',
                      border: '1px solid #dc2626',
                      background: '#ffffff',
                      color: '#b91c1c',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    Usar Sec. {nextFreeCodeForModalSubject}
                  </button>
                )}
              </div>
            )}

            {conflictSection && (
              <div style={{
                gridColumn: '1 / -1',
                padding: '10px 12px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: '10px',
                color: '#b91c1c',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#dc2626' }} />
                <span><strong>Conflicto de Aula:</strong> &quot;{form.classroom}&quot; ya está ocupada en {currentSchedule} por Sec. <strong>{conflictSection.section_code}</strong> de <strong>{conflictSection.Subject?.name_subject || 'otra asignatura'}</strong>.</span>
              </div>
            )}

            {cohortConflictSection && (
              <div style={{
                gridColumn: '1 / -1',
                padding: '10px 12px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: '10px',
                color: '#b91c1c',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#dc2626' }} />
                <span>
                  <strong>Choque bloqueado ({formSubjectSemester?.name_semester || 'Carrera'} · Sec. {form.section_code}):</strong>{' '}
                  ya existe <strong>{cohortConflictSection.Subject?.name_subject || 'otra asignatura'}</strong> en{' '}
                  <strong>{formatScheduleWithAMPM(cohortConflictSection.schedule_info)}</strong> (aunque sea en otra aula o edificio). Cambia el horario o usa &quot;Primer espacio libre&quot;.
                </span>
              </div>
            )}

            {isOverCapacity && (
              <div style={{
                gridColumn: '1 / -1',
                padding: '10px 12px',
                background: 'rgba(255, 209, 0, 0.15)',
                border: '1px solid rgba(255, 209, 0, 0.35)',
                borderRadius: '10px',
                color: '#854d0e',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#854d0e' }} />
                <span><strong>Aforo superado:</strong> {form.quota_max} cupos exceden la capacidad de {selectedClassroomObj.capacity} puestos del aula.</span>
              </div>
            )}
          </div>

          {/* Columna derecha: vista previa visual del horario en vivo con pestañas por sección */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
            <div className="section-modal-preview-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: '0.76rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em', wordBreak: 'break-word' }}>
                  {formSubjectSemester ? formSubjectSemester.name_semester : 'Carrera'} · Sec. {form.section_code} · {form.classroom}
                </span>
                <span style={{ fontSize: '0.71rem', color: '#64748b' }}>
                  {modalPreviewSections.length} {modalPreviewSections.length === 1 ? 'bloque ocupado visible' : 'bloques ocupados visibles'}
                </span>
              </div>
              <button
                type="button"
                className="section-modal-free-slot-btn"
                onClick={handleFindFirstFreeSlot}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Sparkles size={13} style={{ color: '#2563eb' }} /> Primer espacio libre
              </button>
            </div>

            {/* Pestañas por sección sincronizadas con el Código de Sección del formulario */}
            <div
              role="tablist"
              aria-label="Secciones en vista previa"
              style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}
            >
              {modalSectionTabs.map((code) => {
                const isActive = String(form.section_code).trim().toUpperCase() === code;
                const isTakenForSubject = takenCodesForModalSubject.has(code);
                const count = modalTabCounts[code] || 0;
                return (
                  <button
                    key={code}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    title={
                      isTakenForSubject
                        ? `Sección ${code} ya existe para ${currentSubjectName}`
                        : `Ver horario de Sección ${code}`
                    }
                    onClick={() => {
                      setGridSlotMessage('');
                      setForm((prev) => ({ ...prev, section_code: code }));
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 9px',
                      borderRadius: '8px',
                      border: isActive
                        ? (isTakenForSubject ? '1px solid #dc2626' : '1px solid #051124')
                        : '1px solid #cbd5e1',
                      background: isActive
                        ? (isTakenForSubject ? '#dc2626' : '#051124')
                        : (isTakenForSubject ? '#fff1f2' : '#ffffff'),
                      color: isActive
                        ? '#ffffff'
                        : (isTakenForSubject ? '#b91c1c' : '#334155'),
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.14s ease'
                    }}
                  >
                    <span>Sec. {code}</span>
                    <span
                      style={{
                        fontSize: '0.66rem',
                        padding: '0 5px',
                        borderRadius: '99px',
                        background: isActive ? 'rgba(255,255,255,0.2)' : '#f1f5f9',
                        color: isActive ? '#ffffff' : '#475569'
                      }}
                    >
                      {count}
                    </span>
                    {isTakenForSubject && (
                      <span style={{ fontSize: '0.62rem', opacity: 0.9 }}>· Ya existe</span>
                    )}
                  </button>
                );
              })}
            </div>

            {gridSlotMessage && (
              <div
                style={{
                  padding: '7px 10px',
                  borderRadius: '8px',
                  background: '#fff1f2',
                  border: '1px solid #fecdd3',
                  color: '#b91c1c',
                  fontSize: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <AlertCircle size={13} style={{ flexShrink: 0 }} />
                <span>{gridSlotMessage}</span>
              </div>
            )}

            <WeeklyScheduleGrid
              compact
              preventOccupiedClick
              preferredDurationHours={currentDurationHours}
              sections={modalPreviewSections}
              previewBlock={
                !isInvalidTimeRange
                  ? {
                      title: currentSubjectName,
                      section_code: form.section_code,
                      classroom: form.classroom,
                      schedule_info: currentSchedule,
                      hasConflict: Boolean(conflictSection || cohortConflictSection)
                    }
                  : null
              }
              onBlockedSlotClick={(ev) => {
                setGridSlotMessage(
                  `No puedes colocarla ahí: choca con ${ev.title} (Sec. ${ev.code} · ${ev.schedule}${ev.blockReason === 'classroom' ? ` · ${ev.classroom}` : ''}).`
                );
              }}
              onEmptySlotClick={(day, startTime, endTime) => {
                const candidate = `${day} ${startTime} - ${endTime}`;
                const clash = modalPreviewSections.find((s) => hasScheduleOverlap(s.schedule_info, candidate));
                if (clash) {
                  setGridSlotMessage(
                    `No puedes colocarla en ${candidate}: choca con ${clash.Subject?.name_subject || 'otra materia'} (${formatScheduleWithAMPM(clash.schedule_info)}).`
                  );
                  return;
                }
                setGridSlotMessage('');
                setForm((prev) => ({
                  ...prev,
                  schedule_day: day,
                  schedule_start: startTime,
                  schedule_end: endTime
                }));
              }}
            />
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDelete.open}
        title="Cerrar / Eliminar sección"
        message="¿Está seguro de que desea cerrar/eliminar esta sección?"
        confirmText="Eliminar"
        variant="danger"
        onConfirm={executeDelete}
        onCancel={() => setConfirmDelete({ open: false, id: null })}
      />
    </AdminPageShell>
  );
}
