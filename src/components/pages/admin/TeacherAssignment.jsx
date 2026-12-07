import { useMemo, useState, useEffect, useCallback } from 'react';
import {
  BadgeCheck,
  UserRoundCog,
  Slash,
  CheckCircle2,
  XCircle,
  Search,
  Layers,
  AlertCircle,
  Clock,
  MapPin,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CalendarClock
} from 'lucide-react';
import { AdminPageShell, ActionButton, SectionCard, StatusBadge, CustomSelect, Modal } from './AdminPageShell';
import TeacherAvailabilityEditor from '../teacher/TeacherAvailabilityEditor';
import api from '../../../services/api';
import { hasScheduleOverlap, isScheduleWithinAvailability, formatAvailabilityTime } from '../../../utils/validation';

const SHORT_DAYS = {
  Lunes: 'Lun',
  Martes: 'Mar',
  Miércoles: 'Mié',
  Jueves: 'Jue',
  Viernes: 'Vie',
  Sábado: 'Sáb'
};

export default function TeacherAssignment() {
  const [careers, setCareers] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [sections, setSections] = useState([]);
  const [pensums, setPensums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [periods, setPeriods] = useState([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');

  const selectedPeriodObj = useMemo(
    () => periods.find((p) => String(p.id_period) === String(selectedPeriodId)),
    [periods, selectedPeriodId]
  );
  const isPeriodActive = selectedPeriodObj?.period_status === 'Activo';

  const [sectionFilterTab, setSectionFilterTab] = useState('unassigned'); // 'unassigned' | 'all' | 'assigned'
  const [careerListFilter, setCareerListFilter] = useState('all'); // 'all' | String(id_career)
  const [collapsedCareers, setCollapsedCareers] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);
  const [notification, setNotification] = useState({ show: false, type: '', message: '' });

  const showNotification = (type, message) => {
    setNotification({ show: true, type, message });
    setTimeout(() => setNotification({ show: false, type: '', message: '' }), 4000);
  };

  const [form, setForm] = useState({
    id_career: '',
    id_semester: '',
    id_subject: '',
    id_section: '',
    id_teacher: '',
  });

  const fetchPeriodData = useCallback(async (periodId) => {
    if (!periodId) return null;
    const sectionsUrl = `/sections?id_period=${periodId}`;
    const [careersRes, semestersRes, teachersRes, sectionsRes, pensumsRes] = await Promise.all([
      api.get('/careers'),
      api.get('/semesters'),
      api.get(`/teachers?id_period=${periodId}`),
      api.get(sectionsUrl),
      api.get('/pensums').catch(() => ({ data: [] })),
    ]);

    return {
      rawCareers: Array.isArray(careersRes.data) ? careersRes.data : (Array.isArray(careersRes) ? careersRes : []),
      rawSemesters: Array.isArray(semestersRes.data) ? semestersRes.data : (Array.isArray(semestersRes) ? semestersRes : []),
      rawTeachers: Array.isArray(teachersRes.data) ? teachersRes.data : (Array.isArray(teachersRes) ? teachersRes : []),
      rawSections: Array.isArray(sectionsRes.data) ? sectionsRes.data : (Array.isArray(sectionsRes) ? sectionsRes : []),
      rawPensums: Array.isArray(pensumsRes.data) ? pensumsRes.data : (Array.isArray(pensumsRes) ? pensumsRes : []),
    };
  }, []);

  const applyPeriodData = useCallback((data) => {
    if (!data) return;
    setCareers(data.rawCareers);
    setSemesters(data.rawSemesters);
    setTeachers(data.rawTeachers);
    setSections(data.rawSections);
    setPensums(data.rawPensums);

    setForm((prev) => {
      const nextCareerId = prev.id_career || (data.rawCareers[0]?.id_career ? String(data.rawCareers[0].id_career) : '');
      return {
        id_career: nextCareerId,
        id_semester: prev.id_semester || '',
        id_subject: prev.id_subject || '',
        id_section: prev.id_section || '',
        id_teacher: prev.id_teacher || (data.rawTeachers[0]?.id_teacher ? String(data.rawTeachers[0].id_teacher) : ''),
      };
    });
  }, []);

  const reloadData = useCallback(async (periodId) => {
    if (!periodId) return;
    try {
      setLoading(true);
      const data = await fetchPeriodData(periodId);
      applyPeriodData(data);
    } catch (err) {
      console.error('Error reloading teacher assignment data:', err);
    } finally {
      setLoading(false);
    }
  }, [fetchPeriodData, applyPeriodData]);

  useEffect(() => {
    let cancelled = false;
    api.get('/periods')
      .then((res) => {
        if (cancelled) return;
        const rawPeriods = Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : []);
        setPeriods(rawPeriods);
        const active = rawPeriods.find((p) => p.is_active || p.period_status === 'Activo') || rawPeriods[0];
        if (active) {
          setSelectedPeriodId(String(active.id_period));
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPeriods([]);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedPeriodId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchPeriodData(selectedPeriodId);
        if (!cancelled) applyPeriodData(data);
      } catch (err) {
        if (!cancelled) console.error('Error loading teacher assignment data:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedPeriodId, fetchPeriodData, applyPeriodData]);

  // Global mapping across all active pensums: `${id_career}_${id_subject}` -> { id_semester, number_semester, name_semester }
  const { careerSubjectSemesterMap, subjectSemesterMap } = useMemo(() => {
    const activeByCareer = {};
    pensums.forEach((p) => {
      const cid = String(p.id_career || p.Career?.id_career || '');
      if (!cid) return;
      if (!activeByCareer[cid] || p.is_active) {
        activeByCareer[cid] = p;
      }
    });

    const globalMap = new Map();
    const currentCareerMap = new Map();

    Object.entries(activeByCareer).forEach(([cid, pensum]) => {
      (pensum.PensumSubjects || []).forEach((ps) => {
        const subId = ps.id_subject || ps.Subject?.id_subject;
        const sem = ps.Semester;
        if (!subId || !sem) return;

        const semInfo = {
          id_semester: sem.id_semester,
          number_semester: sem.number_semester,
          name_semester: sem.name_semester || `Semestre ${sem.number_semester}`
        };
        globalMap.set(`${cid}_${subId}`, semInfo);

        if (!form.id_career || cid === String(form.id_career)) {
          if (!currentCareerMap.has(subId)) {
            currentCareerMap.set(subId, new Set());
          }
          currentCareerMap.get(subId).add(sem.id_semester);
        }
      });
    });

    return { careerSubjectSemesterMap: globalMap, subjectSemesterMap: currentCareerMap };
  }, [pensums, form.id_career]);

  // Semesters matching the selected career's academic regime (Semestral vs Trimestral)
  const formSemesters = useMemo(() => {
    const selectedCareer = careers.find((c) => String(c.id_career) === String(form.id_career));
    if (!selectedCareer) return semesters;
    const isTrimestral = String(selectedCareer.academic_regime || '').toLowerCase() === 'trimestral';
    const targetType = isTrimestral ? 'Trimestre' : 'Semestre';
    const limit = Number(selectedCareer.total_semesters) || (isTrimestral ? 12 : 8);

    const filtered = semesters
      .filter((s) => {
        const matchesType = s.type_term
          ? s.type_term === targetType
          : (isTrimestral ? s.name_semester?.includes('Trimestre') : !s.name_semester?.includes('Trimestre'));
        return matchesType && Number(s.number_semester) <= limit;
      })
      .sort((a, b) => Number(a.number_semester) - Number(b.number_semester));

    return filtered.length > 0 ? filtered : semesters;
  }, [careers, form.id_career, semesters]);

  // Subjects that have sections created in the selected career
  const eligibleSubjects = useMemo(() => {
    if (!form.id_career) return [];
    const careerSections = sections.filter((sec) => sec.id_career === Number(form.id_career));

    const subjectMap = new Map();
    careerSections.forEach((sec) => {
      if (sec.Subject) {
        if (!subjectMap.has(sec.id_subject)) {
          subjectMap.set(sec.id_subject, {
            id_subject: sec.id_subject,
            name_subject: sec.Subject.name_subject,
            code_subject: sec.Subject.code_subject,
            totalSections: 0,
            unassignedCount: 0
          });
        }
        const item = subjectMap.get(sec.id_subject);
        item.totalSections += 1;
        if (!sec.id_teacher) {
          item.unassignedCount += 1;
        }
      }
    });

    let list = Array.from(subjectMap.values());

    if (form.id_semester) {
      list = list.filter((sub) => {
        const semSet = subjectSemesterMap.get(sub.id_subject);
        return semSet && semSet.has(Number(form.id_semester));
      });
    }

    return list.sort((a, b) => b.unassignedCount - a.unassignedCount || a.name_subject.localeCompare(b.name_subject));
  }, [sections, form.id_career, form.id_semester, subjectSemesterMap]);

  // Sections matching career, semester and subject
  const eligibleSections = useMemo(() => {
    if (!form.id_career) return [];
    return sections.filter((sec) => {
      const matchCareer = sec.id_career === Number(form.id_career);
      const matchSubject = form.id_subject ? sec.id_subject === Number(form.id_subject) : true;
      let matchSemester = true;
      if (form.id_semester) {
        const semSet = subjectSemesterMap.get(sec.id_subject);
        matchSemester = semSet ? semSet.has(Number(form.id_semester)) : true;
      }
      return matchCareer && matchSubject && matchSemester;
    });
  }, [sections, form.id_career, form.id_subject, form.id_semester, subjectSemesterMap]);

  // Cascading dropdown handlers
  const handleCareerChange = (id_career) => {
    setForm((prev) => ({
      ...prev,
      id_career,
      id_semester: '',
      id_subject: '',
      id_section: ''
    }));
  };

  const handleSemesterChange = (id_semester) => {
    setForm((prev) => ({
      ...prev,
      id_semester,
      id_subject: '',
      id_section: ''
    }));
  };

  const handleSubjectChange = (id_subject) => {
    const matchSections = sections.filter(
      (sec) => sec.id_subject === Number(id_subject) && sec.id_career === Number(form.id_career)
    );
    const firstUnassigned = matchSections.find((s) => !s.id_teacher) || matchSections[0];

    setForm((prev) => ({
      ...prev,
      id_subject,
      id_section: firstUnassigned ? String(firstUnassigned.id_section) : ''
    }));
  };

  // Quick select a section from the career-grouped list into the form
  const handleSelectSectionFromList = (sec) => {
    const semInfo = careerSubjectSemesterMap.get(`${String(sec.id_career)}_${String(sec.id_subject)}`);

    setForm({
      id_career: String(sec.id_career),
      id_semester: semInfo ? String(semInfo.id_semester) : '',
      id_subject: String(sec.id_subject),
      id_section: String(sec.id_section),
      id_teacher: sec.id_teacher ? String(sec.id_teacher) : (teachers[0]?.id_teacher ? String(teachers[0].id_teacher) : ''),
    });

    const formElement = document.getElementById('assignment-form-card');
    if (formElement) {
      formElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const selectedSectionObj = useMemo(() => {
    if (!form.id_section) return null;
    return sections.find((s) => s.id_section === Number(form.id_section)) || null;
  }, [sections, form.id_section]);

  const selectedTeacherObj = useMemo(() => {
    if (!form.id_teacher) return null;
    return teachers.find((t) => String(t.id_teacher) === String(form.id_teacher)) || null;
  }, [teachers, form.id_teacher]);

  const selectedTeacherBlocks = useMemo(() => {
    return Array.isArray(selectedTeacherObj?.TeacherAvailabilities)
      ? selectedTeacherObj.TeacherAvailabilities
      : [];
  }, [selectedTeacherObj]);

  const selectedTeacherAssignedSections = useMemo(() => {
    if (!form.id_teacher) return [];
    return sections.filter((s) => Number(s.id_teacher) === Number(form.id_teacher));
  }, [sections, form.id_teacher]);

  // Real-time schedule overlap collision detector
  const scheduleConflict = useMemo(() => {
    if (!form.id_teacher || !selectedSectionObj || !selectedSectionObj.schedule_info) return null;

    return sections.find(
      (sec) =>
        sec.id_section !== selectedSectionObj.id_section &&
        sec.id_teacher === Number(form.id_teacher) &&
        hasScheduleOverlap(sec.schedule_info, selectedSectionObj.schedule_info)
    ) || null;
  }, [sections, form.id_teacher, selectedSectionObj]);

  // Availability evaluation for the currently selected teacher + section
  const teacherAvailabilityEvaluation = useMemo(() => {
    if (!selectedTeacherObj || !selectedSectionObj || !selectedSectionObj.schedule_info) {
      return { status: 'neutral', hasAvailability: selectedTeacherBlocks.length > 0 };
    }
    const check = isScheduleWithinAvailability(selectedSectionObj.schedule_info, selectedTeacherBlocks);
    if (!check.hasAvailability) {
      return { status: 'unset', hasAvailability: false };
    }
    return {
      status: check.covered ? 'available' : 'unavailable',
      hasAvailability: true,
      uncoveredDays: check.uncoveredDays
    };
  }, [selectedTeacherObj, selectedSectionObj, selectedTeacherBlocks]);

  const isAvailabilityBlocked = teacherAvailabilityEvaluation.status === 'unavailable';
  const isAvailabilityUnset = teacherAvailabilityEvaluation.status === 'unset';

  // Ranked teacher options showing availability & schedule status for the selected section
  const rankedTeacherOptions = useMemo(() => {
    const decorated = teachers.map((t) => {
      const fullName = t.User
        ? `${t.User.first_name} ${t.User.first_lastname}`.trim()
        : `Docente ID: ${t.id_teacher}`;
      const blocks = Array.isArray(t.TeacherAvailabilities) ? t.TeacherAvailabilities : [];

      let rank = 2;
      let statusTag = blocks.length > 0 ? `(${blocks.length} bloq. disp.)` : '(Sin disp.)';

      if (selectedSectionObj?.schedule_info) {
        const clash = sections.find(
          (sec) =>
            sec.id_section !== selectedSectionObj.id_section &&
            sec.id_teacher === Number(t.id_teacher) &&
            hasScheduleOverlap(sec.schedule_info, selectedSectionObj.schedule_info)
        );

        if (clash) {
          rank = 4;
          statusTag = '[Choque de clase]';
        } else {
          const check = isScheduleWithinAvailability(selectedSectionObj.schedule_info, blocks);
          if (!check.hasAvailability) {
            rank = 2;
            statusTag = '[Sin disp. cargada]';
          } else if (check.covered) {
            rank = 1;
            statusTag = '[Disponible]';
          } else {
            rank = 3;
            statusTag = '[Fuera de disponibilidad]';
          }
        }
      }

      return {
        rank,
        fullName,
        value: String(t.id_teacher),
        label: `${fullName} — ${t.profession || 'Docente'} ${statusTag}`
      };
    });

    decorated.sort((a, b) => a.rank - b.rank || a.fullName.localeCompare(b.fullName));
    return [
      { value: '', label: 'Seleccione un docente...' },
      ...decorated.map(({ value, label }) => ({ value, label }))
    ];
  }, [teachers, sections, selectedSectionObj]);

  const handleSave = async () => {
    try {
      if (!isPeriodActive) {
        showNotification('error', `No se pueden asignar docentes en el período "${selectedPeriodObj?.name_period || ''}". Solo está permitido en períodos activos.`);
        return;
      }

      if (scheduleConflict) {
        showNotification('error', `Conflicto de horario: el docente ya dicta ${scheduleConflict.Subject?.name_subject || 'otra asignatura'} (Sec. ${scheduleConflict.section_code}) en ${scheduleConflict.schedule_info}.`);
        return;
      }

      if (isAvailabilityBlocked) {
        showNotification('error', `Bloqueado por disponibilidad: el docente no tiene disponibilidad horaria registrada para ${selectedSectionObj?.schedule_info || 'ese horario'} en este período.`);
        return;
      }

      const { id_section, id_teacher } = form;
      if (!id_section || !id_teacher) {
        showNotification('error', 'Por favor seleccione una sección y un docente.');
        return;
      }
      setSubmitting(true);

      const sectionObj = sections.find((s) => s.id_section === Number(id_section));
      if (!sectionObj) {
        showNotification('error', 'Sección no encontrada.');
        return;
      }

      const payload = {
        id_period: sectionObj.id_period,
        id_subject: sectionObj.id_subject,
        id_career: sectionObj.id_career,
        section_code: sectionObj.section_code,
        quota_max: sectionObj.quota_max,
        classroom: sectionObj.classroom,
        schedule_info: sectionObj.schedule_info,
        id_teacher: Number(id_teacher)
      };

      await api.put(`/sections/${id_section}`, payload);
      showNotification('success', 'Asignación de docente realizada con éxito.');
      await reloadData(selectedPeriodId);
    } catch (err) {
      console.error('Error updating section teacher:', err);
      showNotification('error', err.response?.data?.message || err.message || 'Error al guardar la asignación');
    } finally {
      setSubmitting(false);
    }
  };

  const assignedSections = useMemo(() => sections.filter((sec) => Boolean(sec.id_teacher)), [sections]);
  const unassignedSections = useMemo(() => sections.filter((sec) => !sec.id_teacher), [sections]);

  // Career summary counts for the quick career filter bar
  const careerSummaries = useMemo(() => {
    const map = new Map();
    sections.forEach((sec) => {
      const cid = String(sec.id_career || '0');
      if (!map.has(cid)) {
        map.set(cid, {
          id_career: cid,
          name_career: sec.Career?.name_career || 'Sin carrera',
          total: 0,
          unassigned: 0,
          assigned: 0
        });
      }
      const entry = map.get(cid);
      entry.total += 1;
      if (sec.id_teacher) entry.assigned += 1;
      else entry.unassigned += 1;
    });

    return Array.from(map.values()).sort(
      (a, b) => b.unassigned - a.unassigned || a.name_career.localeCompare(b.name_career)
    );
  }, [sections]);

  // Sections filtered by status tab, career filter, and search query
  const filteredSectionsForList = useMemo(() => {
    let list = sections;
    if (sectionFilterTab === 'unassigned') {
      list = unassignedSections;
    } else if (sectionFilterTab === 'assigned') {
      list = assignedSections;
    }

    if (careerListFilter !== 'all') {
      list = list.filter((sec) => String(sec.id_career) === String(careerListFilter));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (sec) =>
          (sec.Subject?.name_subject && sec.Subject.name_subject.toLowerCase().includes(q)) ||
          (sec.Career?.name_career && sec.Career.name_career.toLowerCase().includes(q)) ||
          (sec.section_code && sec.section_code.toLowerCase().includes(q)) ||
          (sec.classroom && sec.classroom.toLowerCase().includes(q)) ||
          (sec.Teacher?.User && `${sec.Teacher.User.first_name} ${sec.Teacher.User.first_lastname}`.toLowerCase().includes(q))
      );
    }
    return list;
  }, [sections, unassignedSections, assignedSections, sectionFilterTab, careerListFilter, searchQuery]);

  // Grouped by Career (each career shows its own pending/assigned counts and sections sorted by unassigned -> semester -> subject)
  const sectionsGroupedByCareer = useMemo(() => {
    const groupsMap = new Map();

    filteredSectionsForList.forEach((sec) => {
      const cid = String(sec.id_career || '0');
      if (!groupsMap.has(cid)) {
        const stats = careerSummaries.find((c) => c.id_career === cid);
        groupsMap.set(cid, {
          id_career: cid,
          name_career: sec.Career?.name_career || stats?.name_career || 'Sin carrera',
          totalInPeriod: stats?.total || 0,
          unassignedInPeriod: stats?.unassigned || 0,
          assignedInPeriod: stats?.assigned || 0,
          sections: []
        });
      }
      groupsMap.get(cid).sections.push(sec);
    });

    const groups = Array.from(groupsMap.values()).map((group) => {
      const sortedSections = [...group.sections].sort((a, b) => {
        const aAssigned = a.id_teacher ? 1 : 0;
        const bAssigned = b.id_teacher ? 1 : 0;
        if (aAssigned !== bAssigned) return aAssigned - bAssigned;

        const aSem = careerSubjectSemesterMap.get(`${group.id_career}_${a.id_subject}`)?.number_semester || 99;
        const bSem = careerSubjectSemesterMap.get(`${group.id_career}_${b.id_subject}`)?.number_semester || 99;
        if (aSem !== bSem) return aSem - bSem;

        const aName = a.Subject?.name_subject || '';
        const bName = b.Subject?.name_subject || '';
        return aName.localeCompare(bName) || String(a.section_code).localeCompare(String(b.section_code));
      });

      return { ...group, sections: sortedSections };
    });

    return groups.sort(
      (a, b) => b.unassignedInPeriod - a.unassignedInPeriod || a.name_career.localeCompare(b.name_career)
    );
  }, [filteredSectionsForList, careerSummaries, careerSubjectSemesterMap]);

  const toggleCareerCollapse = (careerId) => {
    setCollapsedCareers((prev) => ({
      ...prev,
      [careerId]: !prev[careerId]
    }));
  };

  if (loading && !sections.length) {
    return (
      <AdminPageShell
        eyebrow="Asignación docente"
        title="Asignación de docentes a secciones"
        subtitle="Cargando información..."
        metrics={[
          { label: 'Secciones del período', value: '...', hint: 'Cargando...', icon: Layers, tone: 'primary' },
          { label: 'Docentes registrados', value: '...', hint: 'Cargando...', icon: BadgeCheck, tone: 'success' },
          { label: 'Pendientes por asignar', value: '...', hint: 'Cargando...', icon: UserRoundCog, tone: 'warning' },
          { label: 'Conflictos', value: '0', hint: 'Cargando...', icon: Slash, tone: 'info' }
        ]}
      >
        <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
          <span>Cargando datos desde la base de datos...</span>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      eyebrow="Asignación docente"
      title="Flujo jerárquico de vinculación académica"
      subtitle="Asignación de docentes a secciones agrupadas por carrera, semestre y asignatura."
      metrics={[
        { label: 'Secciones del período', value: `${sections.length}`, hint: 'Secciones activas en el período', icon: Layers, tone: 'primary' },
        { label: 'Docentes registrados', value: `${teachers.length}`, hint: 'Cuerpo docente registrado', icon: BadgeCheck, tone: 'success' },
        { label: 'Pendientes por asignar', value: `${unassignedSections.length}`, hint: 'Secciones sin docente asignado', icon: UserRoundCog, tone: unassignedSections.length > 0 ? 'warning' : 'success' },
        { label: 'Conflictos', value: scheduleConflict ? '1' : '0', hint: 'Validación de choque de horario', icon: Slash, tone: scheduleConflict ? 'danger' : 'info' }
      ]}
    >
      {/* Selector de Período Académico */}
      <div style={{ marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px 16px' }}>
        <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.88rem' }}>Período académico:</span>
        <div style={{ flex: '1 1 220px', maxWidth: '340px', minWidth: 0 }}>
          <CustomSelect
            value={selectedPeriodId}
            onChange={(val) => {
              setSelectedPeriodId(String(val));
              setCareerListFilter('all');
            }}
            options={periods.map((p) => ({
              value: String(p.id_period),
              label: `${p.name_period} • ${p.period_type || 'Semestral'} (${p.period_status})`
            }))}
          />
        </div>
        {selectedPeriodObj && (
          <StatusBadge tone={isPeriodActive ? 'success' : 'danger'}>
            {isPeriodActive ? 'ACTIVO' : `NO ACTIVO (${selectedPeriodObj.period_status})`}
          </StatusBadge>
        )}
        <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
          Total de secciones: <strong>{sections.length}</strong>
        </span>
      </div>

      {!isPeriodActive && selectedPeriodObj && (
        <div style={{ padding: '12px 16px', marginBottom: '18px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '12px', color: '#92400e', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>
            El período seleccionado <strong>{selectedPeriodObj.name_period} ({selectedPeriodObj.period_type || 'Semestral'})</strong> no está activo (Estatus: {selectedPeriodObj.period_status}). La asignación y reasignación de docentes se encuentra <strong>bloqueada (Solo Lectura)</strong>.
          </span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '20px', alignItems: 'start' }}>
        {/* Formulario de Asignación */}
        <div id="assignment-form-card" className="enrollment-grid-summary" style={{ position: 'sticky', top: '20px' }}>
          <SectionCard
            title="Formulario de asignación"
            description="Selecciona la carrera, asignatura y sección para vincular al docente correspondiente."
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '14px' }}>
              {/* Carrera */}
              <label className="form-group" style={{ marginBottom: 0 }}>
                <span className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem', color: '#334155' }}>Carrera</span>
                <CustomSelect
                  value={form.id_career}
                  onChange={(value) => handleCareerChange(value)}
                  options={careers.map((c) => ({ value: String(c.id_career), label: c.name_career }))}
                />
              </label>

              {/* Semestre / Trimestre */}
              <label className="form-group" style={{ marginBottom: 0 }}>
                <span className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem', color: '#334155' }}>Semestre / Trimestre</span>
                <CustomSelect
                  value={form.id_semester}
                  onChange={(value) => handleSemesterChange(value)}
                  options={[
                    { value: '', label: 'Todos los términos' },
                    ...formSemesters.map((s) => ({ value: String(s.id_semester), label: s.name_semester }))
                  ]}
                />
              </label>

              {/* Asignatura */}
              <label className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
                <span className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem', color: '#334155' }}>Asignatura</span>
                <CustomSelect
                  value={form.id_subject}
                  onChange={(value) => handleSubjectChange(value)}
                  options={[
                    { value: '', label: 'Seleccione una asignatura...' },
                    ...eligibleSubjects.map((s) => ({
                      value: String(s.id_subject),
                      label: `${s.name_subject} (${s.totalSections} ${s.totalSections === 1 ? 'sección' : 'secciones'}${s.unassignedCount > 0 ? ` · ${s.unassignedCount} sin doc.` : ''})`
                    }))
                  ]}
                />
              </label>

              {/* Sección */}
              <label className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
                <span className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem', color: '#334155' }}>
                  Sección y Aula asignada
                </span>
                <CustomSelect
                  value={form.id_section}
                  onChange={(value) => {
                    const sec = sections.find((s) => s.id_section === Number(value));
                    setForm((prev) => ({
                      ...prev,
                      id_section: value,
                      id_subject: sec ? String(sec.id_subject) : prev.id_subject,
                      id_teacher: sec?.id_teacher ? String(sec.id_teacher) : prev.id_teacher
                    }));
                  }}
                  options={[
                    {
                      value: '',
                      label: eligibleSections.length === 0
                        ? (form.id_subject ? 'No hay secciones abiertas para esta asignatura' : 'Seleccione una asignatura primero...')
                        : 'Seleccione una sección...'
                    },
                    ...eligibleSections.map((sec) => {
                      const teacherName = sec.Teacher?.User
                        ? `${sec.Teacher.User.first_name} ${sec.Teacher.User.first_lastname}`
                        : null;
                      const teacherStatus = teacherName
                        ? `[Docente: ${teacherName}]`
                        : '[Sin docente]';

                      return {
                        value: String(sec.id_section),
                        label: `Sec. ${sec.section_code} · ${sec.classroom || 'Sin aula'} · ${sec.schedule_info || 'Sin horario'} ${teacherStatus}`
                      };
                    })
                  ]}
                />
              </label>

              {form.id_subject && eligibleSections.length === 0 && (
                <div style={{
                  gridColumn: '1 / -1',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#fefce8',
                  border: '1px solid #fef08a',
                  color: '#854d0e',
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <AlertCircle size={16} color="#854d0e" />
                  <span>Esta asignatura no tiene secciones registradas para el período actual. Puedes crear una sección en el módulo <strong>Secciones</strong>.</span>
                </div>
              )}

              {/* Docente */}
              <label className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
                <span className="form-label" style={{ fontWeight: 700, fontSize: '0.82rem', color: '#334155' }}>
                  Docente {selectedSectionObj?.schedule_info ? '· Ordenado por disponibilidad' : ''}
                </span>
                <CustomSelect
                  value={form.id_teacher}
                  onChange={(value) => setForm((prev) => ({ ...prev, id_teacher: value }))}
                  options={rankedTeacherOptions}
                />
              </label>

              {/* Resumen de disponibilidad del docente elegido + botón admin para editarla */}
              {selectedTeacherObj && (
                <div
                  style={{
                    gridColumn: '1 / -1',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <CalendarClock size={14} color="#051124" />
                      Disponibilidad en {selectedPeriodObj?.name_period || 'este período'}
                    </span>
                    <button
                      type="button"
                      disabled={selectedPeriodObj?.period_status === 'Culminado'}
                      onClick={() => setAvailabilityModalOpen(true)}
                      style={{
                        padding: '4px 9px',
                        borderRadius: '7px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        cursor: selectedPeriodObj?.period_status === 'Culminado' ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {selectedTeacherBlocks.length > 0 ? 'Editar disponibilidad' : 'Cargar disponibilidad'}
                    </button>
                  </div>

                  {selectedTeacherBlocks.length === 0 ? (
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      Sin bloques registrados para este período.
                    </span>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {selectedTeacherBlocks.map((b, idx) => (
                        <StatusBadge key={`${b.id_availability || idx}`} tone="success" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                          {SHORT_DAYS[b.day_of_week] || b.day_of_week} {formatAvailabilityTime(b.start_time, true)}–{formatAvailabilityTime(b.end_time, true)}
                        </StatusBadge>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {scheduleConflict && (
              <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '12px', background: '#fff1f2', border: '1px solid #fecdd3', color: '#b91c1c', fontSize: '0.84rem', lineHeight: 1.45, display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px', color: '#dc2626' }} />
                <span>
                  <strong>Conflicto de horario:</strong> el docente ya tiene asignada{' '}
                  <strong>{scheduleConflict.Subject?.name_subject || 'otra asignatura'}</strong> (Sec. {scheduleConflict.section_code}) en{' '}
                  <strong>{scheduleConflict.schedule_info}</strong>.
                </span>
              </div>
            )}

            {!scheduleConflict && isAvailabilityBlocked && (
              <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '12px', background: '#fff1f2', border: '1px solid #fecdd3', color: '#b91c1c', fontSize: '0.84rem', lineHeight: 1.45, display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px', color: '#dc2626' }} />
                <span>
                  <strong>Bloqueado por disponibilidad:</strong> la sección ({selectedSectionObj?.schedule_info}) está fuera de las horas disponibles registradas por este docente para{' '}
                  <strong>{selectedPeriodObj?.name_period}</strong>. Selecciona otro docente o actualiza su disponibilidad.
                </span>
              </div>
            )}

            {!scheduleConflict && isAvailabilityUnset && (
              <div style={{ marginTop: '14px', padding: '11px 13px', borderRadius: '12px', background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: '0.82rem', lineHeight: 1.45, display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
                <span>
                  <strong>Aviso:</strong> este docente aún no ha registrado su disponibilidad horaria para este período. Puedes asignarlo igualmente o cargarla desde el botón de arriba.
                </span>
              </div>
            )}

            {!scheduleConflict && teacherAvailabilityEvaluation.status === 'available' && (
              <div style={{ marginTop: '14px', padding: '10px 13px', borderRadius: '12px', background: '#f0fdf4', border: '1px solid #86efac', color: '#166534', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={15} style={{ flexShrink: 0, color: '#16a34a' }} />
                <span>
                  <strong>Disponible:</strong> el horario de esta sección coincide con la disponibilidad del docente.
                </span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '18px' }}>
              <ActionButton
                variant="accent"
                onClick={handleSave}
                loading={submitting}
                disabled={submitting || !form.id_section || !form.id_teacher || !isPeriodActive || Boolean(scheduleConflict) || isAvailabilityBlocked}
                title={
                  !isPeriodActive
                    ? 'No disponible: el período seleccionado no está activo'
                    : scheduleConflict
                      ? 'Resuelve el conflicto de horario del docente antes de guardar'
                      : isAvailabilityBlocked
                        ? 'El horario está fuera de la disponibilidad registrada del docente'
                        : 'Asignar docente a la sección'
                }
                style={{ width: '100%' }}
              >
                {submitting ? 'Guardando...' : 'Asignar docente a la sección'}
              </ActionButton>
            </div>
          </SectionCard>
        </div>

        {/* Listado y Resumen de Secciones del Período SEPARADO POR CARRERA */}
        <SectionCard
          title="Secciones por carrera"
          description="Filtra por estado o carrera y haz clic en una sección pendiente para asignarla directo."
        >
          {/* 1. Pestañas de estado */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
            <button
              type="button"
              onClick={() => setSectionFilterTab('unassigned')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                border: 'none',
                background: sectionFilterTab === 'unassigned' ? '#dc2626' : '#fee2e2',
                color: sectionFilterTab === 'unassigned' ? '#ffffff' : '#991b1b',
                transition: 'all 0.15s ease'
              }}
            >
              Sin docente ({unassignedSections.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionFilterTab('all')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                border: 'none',
                background: sectionFilterTab === 'all' ? '#051124' : '#f1f5f9',
                color: sectionFilterTab === 'all' ? '#ffffff' : '#475569',
                transition: 'all 0.15s ease'
              }}
            >
              Todas ({sections.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionFilterTab('assigned')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                border: 'none',
                background: sectionFilterTab === 'assigned' ? '#16a34a' : '#dcfce7',
                color: sectionFilterTab === 'assigned' ? '#ffffff' : '#166534',
                transition: 'all 0.15s ease'
              }}
            >
              Con docente ({assignedSections.length})
            </button>
          </div>

          {/* 2. Filtro rápido por Carrera con indicador de pendientes */}
          {careerSummaries.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
              <button
                type="button"
                onClick={() => setCareerListFilter('all')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 10px',
                  borderRadius: '99px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: careerListFilter === 'all' ? '1px solid #051124' : '1px solid #cbd5e1',
                  background: careerListFilter === 'all' ? '#051124' : '#ffffff',
                  color: careerListFilter === 'all' ? '#ffffff' : '#334155',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>Todas las carreras</span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    padding: '0 6px',
                    borderRadius: '99px',
                    background: careerListFilter === 'all' ? 'rgba(255,209,0,0.2)' : '#f1f5f9',
                    color: careerListFilter === 'all' ? '#ffd100' : '#475569'
                  }}
                >
                  {careerSummaries.length}
                </span>
              </button>

              {careerSummaries.map((car) => {
                const isActive = String(careerListFilter) === String(car.id_career);
                const hasPending = car.unassigned > 0;
                return (
                  <button
                    key={car.id_career}
                    type="button"
                    onClick={() => setCareerListFilter(isActive ? 'all' : car.id_career)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: '99px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: isActive
                        ? '1px solid #051124'
                        : (hasPending ? '1px solid #fca5a5' : '1px solid #bbf7d0'),
                      background: isActive ? '#051124' : '#ffffff',
                      color: isActive ? '#ffffff' : '#0f172a',
                      transition: 'all 0.15s ease',
                      maxWidth: '100%'
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '170px' }}>
                      {car.name_career}
                    </span>
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: '99px',
                        background: isActive
                          ? (hasPending ? 'rgba(248,113,113,0.28)' : 'rgba(74,222,128,0.25)')
                          : (hasPending ? '#fee2e2' : '#dcfce7'),
                        color: isActive
                          ? (hasPending ? '#fecaca' : '#bbf7d0')
                          : (hasPending ? '#b91c1c' : '#15803d')
                      }}
                    >
                      {hasPending ? `${car.unassigned} pend.` : 'Completa'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 3. Barra de búsqueda rápida */}
          <div style={{ position: 'relative', marginBottom: '14px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Buscar por carrera, materia, sección, aula o docente..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                fontSize: '0.84rem',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                outline: 'none',
                background: '#ffffff',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* 4. Grupos separados por carrera (acordeones limpios) */}
          {sectionsGroupedByCareer.length === 0 ? (
            <div style={{ padding: '28px 16px', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
              {sectionFilterTab === 'unassigned' && unassignedSections.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={28} color="#16a34a" />
                  <strong style={{ color: '#0f172a', fontSize: '0.92rem' }}>
                    Todas las secciones del período ya tienen docente asignado
                  </strong>
                  <button
                    type="button"
                    onClick={() => setSectionFilterTab('all')}
                    style={{
                      marginTop: '4px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#0f172a',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Ver todas las secciones ({sections.length})
                  </button>
                </div>
              ) : (
                <span>No se encontraron secciones para los filtros seleccionados.</span>
              )}
            </div>
          ) : (
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              {sectionsGroupedByCareer.map((group) => {
                const isCollapsed = Boolean(collapsedCareers[group.id_career]);
                const hasPending = group.unassignedInPeriod > 0;

                return (
                  <div
                    key={group.id_career}
                    style={{
                      border: '1px solid #dbe4f0',
                      borderRadius: '14px',
                      overflow: 'hidden',
                      background: '#ffffff',
                      flexShrink: 0
                    }}
                  >
                    {/* Cabecera de la carrera (siempre permite desplegar u ocultar) */}
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleCareerCollapse(group.id_career)}
                      style={{
                        width: '100%',
                        padding: '11px 14px',
                        background: hasPending ? '#fff7f7' : '#f8fafc',
                        border: 'none',
                        borderBottom: isCollapsed ? 'none' : '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        cursor: 'pointer',
                        textAlign: 'left',
                        flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: '1 1 180px' }}>
                        {isCollapsed
                          ? <ChevronRight size={16} color="#475569" style={{ flexShrink: 0 }} />
                          : <ChevronDown size={16} color="#475569" style={{ flexShrink: 0 }} />
                        }
                        <BookOpen size={15} color="#051124" style={{ flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0f172a', wordBreak: 'break-word' }}>
                            {group.name_career}
                          </strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {group.assignedInPeriod} de {group.totalInPeriod} asignadas · mostrando {group.sections.length}
                          </span>
                        </div>
                      </div>

                      <StatusBadge tone={hasPending ? 'danger' : 'success'} style={{ fontSize: '0.7rem' }}>
                        {hasPending
                          ? `${group.unassignedInPeriod} sin docente`
                          : 'Completa'}
                      </StatusBadge>
                    </button>

                    {/* Secciones de esta carrera */}
                    {!isCollapsed && (
                      <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {group.sections.map((sec) => {
                          const teacherUser = sec.Teacher?.User;
                          const isAssigned = Boolean(teacherUser || sec.id_teacher);
                          const isCurrentFormSection = String(sec.id_section) === String(form.id_section);
                          const semInfo = careerSubjectSemesterMap.get(`${group.id_career}_${sec.id_subject}`);

                          return (
                            <article
                              key={sec.id_section}
                              style={{
                                border: isCurrentFormSection ? '2px solid #ffd100' : '1px solid #e2e8f0',
                                borderRadius: '11px',
                                padding: '11px 12px',
                                background: isCurrentFormSection ? '#fefce8' : '#ffffff',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '7px',
                                transition: 'border 0.15s ease'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0, flex: '1 1 180px' }}>
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    padding: '2px 8px',
                                    borderRadius: '7px',
                                    fontSize: '0.74rem',
                                    fontWeight: 800,
                                    background: 'rgba(59, 130, 246, 0.12)',
                                    color: '#1d4ed8',
                                    border: '1px solid rgba(59, 130, 246, 0.25)'
                                  }}>
                                    Sec. {sec.section_code}
                                  </span>
                                  {semInfo && (
                                    <span style={{
                                      fontSize: '0.7rem',
                                      fontWeight: 700,
                                      padding: '2px 7px',
                                      borderRadius: '7px',
                                      background: '#f1f5f9',
                                      color: '#475569'
                                    }}>
                                      {semInfo.name_semester}
                                    </span>
                                  )}
                                  <strong style={{ color: '#0f172a', fontSize: '0.9rem', wordBreak: 'break-word' }}>
                                    {sec.Subject?.name_subject || 'Asignatura'}
                                  </strong>
                                </div>

                                <StatusBadge tone={isAssigned ? 'success' : 'danger'} style={{ fontSize: '0.68rem' }}>
                                  {isAssigned ? 'Asignada' : 'Sin docente'}
                                </StatusBadge>
                              </div>

                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', fontSize: '0.78rem', color: '#64748b' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <MapPin size={13} color="#f59e0b" />
                                  {sec.classroom || 'Sin aula'}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Clock size={13} color="#3b82f6" />
                                  {sec.schedule_info || 'Sin horario'}
                                </span>
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ fontSize: '0.8rem' }}>
                                  <span style={{ color: '#64748b', marginRight: '4px' }}>Docente:</span>
                                  {isAssigned ? (
                                    <strong style={{ color: '#16a34a' }}>
                                      {teacherUser ? `${teacherUser.first_name} ${teacherUser.first_lastname}` : `Docente #${sec.id_teacher}`}
                                    </strong>
                                  ) : (
                                    <span style={{ color: '#dc2626', fontWeight: 600 }}>
                                      Pendiente por asignar
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleSelectSectionFromList(sec)}
                                  disabled={!isPeriodActive}
                                  title={!isPeriodActive ? 'No disponible: el período seleccionado no está activo' : (isAssigned ? 'Reasignar docente' : 'Asignar docente')}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '5px 11px',
                                    borderRadius: '8px',
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    cursor: isPeriodActive ? 'pointer' : 'not-allowed',
                                    border: isAssigned ? '1px solid #cbd5e1' : 'none',
                                    background: !isPeriodActive ? '#f1f5f9' : (isAssigned ? '#f8fafc' : '#ffd100'),
                                    color: !isPeriodActive ? '#94a3b8' : '#051124',
                                    opacity: isPeriodActive ? 1 : 0.6
                                  }}
                                >
                                  {isAssigned ? 'Reasignar' : 'Asignar docente'}
                                  <ArrowRight size={13} />
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Modal para que el administrador edite la disponibilidad horaria del docente seleccionado */}
      <Modal
        open={availabilityModalOpen && Boolean(selectedTeacherObj)}
        title={`Disponibilidad horaria — ${selectedTeacherObj?.User ? `${selectedTeacherObj.User.first_name} ${selectedTeacherObj.User.first_lastname}` : 'Docente'}`}
        subtitle={`Configura los bloques disponibles para el período ${selectedPeriodObj?.name_period || ''}.`}
        onClose={() => setAvailabilityModalOpen(false)}
      >
        {selectedTeacherObj && (
          <TeacherAvailabilityEditor
            teacherId={selectedTeacherObj.id_teacher}
            periodId={selectedPeriodId}
            periodName={selectedPeriodObj?.name_period || ''}
            readOnly={selectedPeriodObj?.period_status === 'Culminado'}
            assignedSections={selectedTeacherAssignedSections}
            onSaved={() => {
              reloadData(selectedPeriodId);
            }}
          />
        )}
      </Modal>

      <style>{`@keyframes notifPop { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }`}</style>
      {notification.show && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 110,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(15, 23, 42, 0.4)',
            animation: 'notifPop 0.25s ease',
          }}
        >
          <div
            style={{
              width: 'min(360px, 90%)', background: '#ffffff', borderRadius: '24px',
              padding: '40px 32px 32px', textAlign: 'center',
              boxShadow: '0 30px 80px rgba(15, 23, 42, 0.28)', position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => setNotification({ show: false, type: '', message: '' })}
              style={{
                position: 'absolute', top: '14px', right: '14px', width: '34px', height: '34px',
                borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc',
                color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: '18px', fontWeight: 700
              }}
            >
              &times;
            </button>
            <div style={{
              width: '72px', height: '72px', borderRadius: '50%',
              background: notification.type === 'success'
                ? 'linear-gradient(135deg, #10b981, #059669)'
                : 'linear-gradient(135deg, #ef4444, #dc2626)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 20px', boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            }}>
              {notification.type === 'success'
                ? <CheckCircle2 size={36} color="#ffffff" strokeWidth={2.5} />
                : <XCircle size={36} color="#ffffff" strokeWidth={2.5} />
              }
            </div>
            <h3 style={{
              margin: '0 0 8px', fontSize: '1.2rem', fontWeight: 800,
              color: notification.type === 'success' ? '#065f46' : '#991b1b',
            }}>
              {notification.type === 'success' ? 'Asignado' : 'Error'}
            </h3>
            <p style={{ margin: '0 0 24px', color: '#64748b', fontSize: '0.95rem', lineHeight: 1.5 }}>
              {notification.message}
            </p>
            <ActionButton variant="accent" onClick={() => setNotification({ show: false, type: '', message: '' })}>
              Aceptar
            </ActionButton>
          </div>
        </div>
      )}
    </AdminPageShell>
  );
}
