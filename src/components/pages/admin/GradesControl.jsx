import { useMemo, useState, useEffect, useRef } from 'react';
import { Award, FilePenLine, ShieldCheck, Save, Search, RotateCcw, ChevronDown, BookOpen, CheckCircle2, XCircle, AlertTriangle, Unlock } from 'lucide-react';
import { AdminPageShell, ActionButton, SectionCard, StatusBadge, CustomSelect, ConfirmDialog, fieldStyle } from './AdminPageShell';
import api from '../../../services/api';
import { sanitizeGradeInput } from '../../../utils/validation';

export default function GradesControl() {
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savingStudentKey, setSavingStudentKey] = useState(null);
  const [expandedStudents, setExpandedStudents] = useState({});
  const [periods, setPeriods] = useState([]);
  const [careers, setCareers] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [selectedCareer, setSelectedCareer] = useState('all');
  const [sectionId, setSectionId] = useState('all');
  const [selectedStudentId, setSelectedStudentId] = useState('all');
  const [studentQuery, setStudentQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [allSections, setAllSections] = useState([]);
  const [allDetails, setAllDetails] = useState([]);
  const [allRegistrations, setAllRegistrations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [confirmClosedEdit, setConfirmClosedEdit] = useState({
    open: false,
    rows: [],
    successMsg: '',
    studentKey: null
  });
  const [notification, setNotification] = useState({ show: false, type: '', message: '' });
  const notifTimerRef = useRef(null);

  const closeNotification = () => {
    if (notifTimerRef.current) {
      clearTimeout(notifTimerRef.current);
      notifTimerRef.current = null;
    }
    setNotification({ show: false, type: '', message: '' });
  };

  const showNotification = (type, message) => {
    if (notifTimerRef.current) {
      clearTimeout(notifTimerRef.current);
    }
    setNotification({ show: true, type, message });
    notifTimerRef.current = setTimeout(() => {
      setNotification({ show: false, type: '', message: '' });
      notifTimerRef.current = null;
    }, 3500);
  };

  useEffect(() => {
    return () => {
      if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    };
  }, []);

  // Cargar períodos, carreras, inscripciones, detalles y usuarios al montar
  useEffect(() => {
    async function init() {
      try {
        const [perRes, carRes, detRes, regRes, userRes] = await Promise.all([
          api.get('/periods'),
          api.get('/careers'),
          api.get('/registration-details'),
          api.get('/registrations?limit=500'),
          api.get('/users?limit=500')
        ]);
        const perList = Array.isArray(perRes.data) ? perRes.data : (Array.isArray(perRes) ? perRes : []);
        const carList = Array.isArray(carRes.data) ? carRes.data : (Array.isArray(carRes) ? carRes : []);
        setPeriods(perList);
        setCareers(carList);
        setAllDetails(Array.isArray(detRes) ? detRes : (detRes?.data || []));
        setAllRegistrations(Array.isArray(regRes) ? regRes : (regRes?.data || []));
        setAllUsers(Array.isArray(userRes) ? userRes : (userRes?.data || []));

        const active = perList.find((p) => p.period_status === 'Activo') || perList[0];
        setSelectedPeriod(String(active?.id_period || ''));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  // Cuando cambia el período, cargar secciones de ese período
  useEffect(() => {
    if (!selectedPeriod) return;
    async function loadSections() {
      setLoading(true);
      try {
        const secRes = await api.get(`/sections?id_period=${selectedPeriod}`);
        setAllSections(Array.isArray(secRes) ? secRes : (secRes?.data || []));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadSections();
  }, [selectedPeriod]);

  const selectedPeriodObj = useMemo(() => {
    return periods.find((p) => String(p.id_period) === String(selectedPeriod)) || null;
  }, [periods, selectedPeriod]);

  // Carreras filtradas por el régimen del período seleccionado (o que ya tengan secciones en este período)
  const availableCareers = useMemo(() => {
    const periodRegime = String(selectedPeriodObj?.period_type || '').trim().toLowerCase();
    const sectionCareerIds = new Set(allSections.map((s) => Number(s.id_career)).filter(Boolean));
    return careers.filter((c) => {
      if (sectionCareerIds.has(Number(c.id_career))) return true;
      if (!periodRegime) return true;
      return String(c.academic_regime || 'Semestral').trim().toLowerCase() === periodRegime;
    });
  }, [careers, allSections, selectedPeriodObj]);

  // Carrera efectiva válida dentro del período actual
  const effectiveCareer = useMemo(() => {
    if (selectedCareer === 'all') return 'all';
    const stillExists = availableCareers.some((c) => String(c.id_career) === String(selectedCareer));
    return stillExists ? selectedCareer : 'all';
  }, [availableCareers, selectedCareer]);

  // Secciones filtradas por carrera
  const filteredSections = useMemo(() => {
    if (effectiveCareer === 'all') return allSections;
    return allSections.filter((s) => String(s.id_career) === String(effectiveCareer));
  }, [allSections, effectiveCareer]);

  // Sección efectiva válida dentro de las secciones filtradas
  const effectiveSectionId = useMemo(() => {
    if (sectionId === 'all') return 'all';
    const currentStillValid = filteredSections.some((s) => String(s.id_section) === String(sectionId));
    return currentStillValid ? sectionId : 'all';
  }, [filteredSections, sectionId]);

  const selectedSection = useMemo(() => {
    if (effectiveSectionId === 'all') return null;
    return filteredSections.find((s) => String(s.id_section) === String(effectiveSectionId)) || null;
  }, [filteredSections, effectiveSectionId]);

  // Construir filas de notas para las secciones filtradas (una sección específica o todas las filtradas por período/carrera)
  const scopedGrades = useMemo(() => {
    const targetSections = selectedSection ? [selectedSection] : filteredSections;
    if (targetSections.length === 0) return [];

    const sectionMap = new Map(targetSections.map((s) => [Number(s.id_section), s]));
    const details = allDetails.filter((d) => sectionMap.has(Number(d.id_section)));

    return details.map((d) => {
      const sec = sectionMap.get(Number(d.id_section));
      const reg = allRegistrations.find((r) => Number(r.id_registration) === Number(d.id_registration));
      const studentId = d.Registration?.id_student || reg?.id_student || d.Registration?.Student?.id_student || reg?.Student?.id_student || null;
      const studentUser =
        d.Registration?.Student?.User ||
        reg?.Student?.User ||
        allUsers.find(
          (u) =>
            (studentId && (Number(u.Student?.id_student) === Number(studentId) || Number(u.id_student) === Number(studentId))) ||
            (reg?.Student?.id_user && Number(u.id_user) === Number(reg.Student.id_user))
        );

      const cedula =
        studentUser?.document_id ||
        d.Registration?.Student?.User?.document_id ||
        reg?.Student?.User?.document_id ||
        'Sin CI';
      const firstName =
        studentUser?.first_name ||
        d.Registration?.Student?.User?.first_name ||
        reg?.Student?.User?.first_name ||
        '';
      const lastName =
        studentUser?.first_lastname ||
        d.Registration?.Student?.User?.first_lastname ||
        reg?.Student?.User?.first_lastname ||
        '';
      const fullName = `${firstName} ${lastName}`.trim() || 'Desconocido';
      const studentKey = studentId ? `st_${studentId}` : `doc_${cedula}_${fullName}`;

      return {
        id: d.id_detail,
        studentKey,
        cedula,
        name: fullName,
        sectionId: Number(d.id_section),
        sectionCode: sec?.section_code || '--',
        subjectName: sec?.Subject?.name_subject || 'Sin asignatura',
        careerName: sec?.Career?.name_career || 'Sin carrera',
        careerRegime: sec?.Career?.academic_regime || selectedPeriodObj?.period_type || 'Semestral',
        c1: Number(d.corte_1) || 0,
        c2: Number(d.corte_2) || 0,
        c3: Number(d.corte_3) || 0,
        c4: Number(d.corte_4) || 0,
        final: Number(d.final_note) || 0,
        status: d.subject_status,
        grade_status: d.grade_status,
        isClosed: d.grade_status === 'Confirmada'
      };
    });
  }, [selectedSection, filteredSections, allDetails, allRegistrations, allUsers, selectedPeriodObj]);

  const [gradeEdits, setGradeEdits] = useState({});

  const grades = useMemo(() => {
    return scopedGrades.map((row) => {
      const edit = gradeEdits[row.id];
      if (!edit) return { ...row, hasPendingEdit: false };
      const merged = { ...row, ...edit, hasPendingEdit: true };
      const n1 = Number(merged.c1) || 0;
      const n2 = Number(merged.c2) || 0;
      const n3 = Number(merged.c3) || 0;
      const n4 = Number(merged.c4) || 0;
      merged.final = (n1 + n2 + n3 + n4) / 4;
      return merged;
    });
  }, [scopedGrades, gradeEdits]);

  // Lista única de estudiantes disponibles en el alcance actual (período + carrera + sección)
  const studentOptions = useMemo(() => {
    const map = new Map();
    grades.forEach((g) => {
      if (!map.has(g.studentKey)) {
        map.set(g.studentKey, {
          value: g.studentKey,
          label: `${g.name} (${g.cedula})`
        });
      }
    });
    const sorted = Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'es'));
    return [{ value: 'all', label: `Todos los estudiantes (${sorted.length})` }, ...sorted];
  }, [grades]);

  // Estudiante efectivo válido dentro del alcance actual
  const effectiveStudentId = useMemo(() => {
    if (selectedStudentId === 'all') return 'all';
    const exists = studentOptions.some((opt) => opt.value === selectedStudentId);
    return exists ? selectedStudentId : 'all';
  }, [studentOptions, selectedStudentId]);

  // Filtrado final por estudiante, buscador rápido y estado de nota
  const visibleGrades = useMemo(() => {
    const normalizedQuery = studentQuery.trim().toLowerCase();
    return grades.filter((row) => {
      if (effectiveStudentId !== 'all' && row.studentKey !== effectiveStudentId) {
        return false;
      }
      if (statusFilter === 'approved' && Number(row.final) < 9.5) {
        return false;
      }
      if (statusFilter === 'risk' && Number(row.final) >= 9.5) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = `${row.name} ${row.cedula} ${row.subjectName} ${row.sectionCode} ${row.careerName}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [grades, effectiveStudentId, statusFilter, studentQuery]);

  const isPeriodActive = selectedPeriodObj?.period_status === 'Activo';
  const isSelectedSectionClosed =
    Boolean(selectedSection) &&
    grades.length > 0 &&
    grades.every((g) => g.isClosed);

  const editableVisibleGrades = useMemo(
    () => (isPeriodActive ? visibleGrades : []),
    [visibleGrades, isPeriodActive]
  );

  const modifiedVisibleGrades = useMemo(
    () => editableVisibleGrades.filter((row) => row.hasPendingEdit),
    [editableVisibleGrades]
  );

  // Agrupar calificaciones visibles por estudiante (1 sola fila colapsable por estudiante)
  const groupedStudents = useMemo(() => {
    const groups = new Map();

    visibleGrades.forEach((row) => {
      if (!groups.has(row.studentKey)) {
        groups.set(row.studentKey, {
          studentKey: row.studentKey,
          name: row.name,
          cedula: row.cedula,
          careerName: row.careerName,
          careerRegime: row.careerRegime,
          subjects: []
        });
      }
      groups.get(row.studentKey).subjects.push(row);
    });

    return Array.from(groups.values())
      .map((group) => {
        const sortedSubjects = [...group.subjects].sort((a, b) =>
          a.subjectName.localeCompare(b.subjectName, 'es')
        );
        const totalFinal = sortedSubjects.reduce((acc, s) => acc + (Number(s.final) || 0), 0);
        const avg = sortedSubjects.length > 0 ? totalFinal / sortedSubjects.length : 0;
        const approvedCount = sortedSubjects.filter((s) => Number(s.final) >= 9.5).length;
        const riskCount = sortedSubjects.length - approvedCount;
        const pendingCount = sortedSubjects.filter((s) => s.hasPendingEdit).length;
        const closedCount = sortedSubjects.filter((s) => s.isClosed).length;
        const initials = group.name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() || '')
          .join('') || 'ES';

        return {
          ...group,
          initials,
          subjects: sortedSubjects,
          avg,
          approvedCount,
          riskCount,
          pendingCount,
          closedCount
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [visibleGrades]);

  const toggleStudentAccordion = (studentKey) => {
    setExpandedStudents((prev) => ({
      ...prev,
      [studentKey]: !prev[studentKey]
    }));
  };

  const allExpanded =
    groupedStudents.length > 0 &&
    groupedStudents.every((student) => Boolean(expandedStudents[student.studentKey]));

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedStudents({});
    } else {
      const next = {};
      groupedStudents.forEach((student) => {
        next[student.studentKey] = true;
      });
      setExpandedStudents(next);
    }
  };

  const hasActiveFilters =
    effectiveCareer !== 'all' ||
    effectiveSectionId !== 'all' ||
    effectiveStudentId !== 'all' ||
    statusFilter !== 'all' ||
    studentQuery.trim() !== '';

  const handleResetFilters = () => {
    setSelectedCareer('all');
    setSectionId('all');
    setSelectedStudentId('all');
    setStatusFilter('all');
    setStudentQuery('');
  };

  const updateGrade = (detailId, index, value) => {
    if (!isPeriodActive) return;
    const row = scopedGrades.find((item) => item.id === detailId);
    if (!row) return;
    const sanitized = sanitizeGradeInput(value);
    const fieldKey = ['c1', 'c2', 'c3', 'c4'][index];
    if (!fieldKey) return;
    setGradeEdits((prev) => ({
      ...prev,
      [detailId]: {
        ...(prev[detailId] || {}),
        [fieldKey]: sanitized
      }
    }));
  };

  const persistGradeRows = async (rowsToSave, successMsg) => {
    if (!isPeriodActive || rowsToSave.length === 0) return;
    await Promise.all(
      rowsToSave.map((r) => {
        const c1 = Math.max(0, Math.min(20, Number(r.c1) || 0));
        const c2 = Math.max(0, Math.min(20, Number(r.c2) || 0));
        const c3 = Math.max(0, Math.min(20, Number(r.c3) || 0));
        const c4 = Math.max(0, Math.min(20, Number(r.c4) || 0));
        const finalNote = (c1 + c2 + c3 + c4) / 4;
        const status = finalNote >= 9.5 ? 'Aprobado' : 'Reprobado';

        return api.put(`/registration-details/${r.id}`, {
          corte_1: c1,
          corte_2: c2,
          corte_3: c3,
          corte_4: c4,
          final_note: finalNote,
          subject_status: status
        });
      })
    );
    const savedIds = new Set(rowsToSave.map((r) => r.id));
    setGradeEdits((prev) => {
      const next = { ...prev };
      savedIds.forEach((id) => delete next[id]);
      return next;
    });
    const detRes = await api.get('/registration-details');
    setAllDetails(Array.isArray(detRes) ? detRes : (detRes?.data || []));
    showNotification('success', successMsg);
  };

  const runSaveWithScope = async (rowsToSave, successMsg, studentKey = null) => {
    try {
      if (studentKey) {
        setSavingStudentKey(studentKey);
      } else {
        setIsSaving(true);
      }
      await persistGradeRows(rowsToSave, successMsg);
    } catch (err) {
      console.error(err);
      showNotification(
        'error',
        err?.data?.message || err?.message || 'Error al guardar las calificaciones.'
      );
    } finally {
      if (studentKey) {
        setSavingStudentKey(null);
      } else {
        setIsSaving(false);
      }
    }
  };

  const handleSaveStudentGrades = async (studentGroup) => {
    if (!isPeriodActive) return;
    const editedRows = studentGroup.subjects.filter((r) => r.hasPendingEdit);
    if (editedRows.length === 0) {
      showNotification('warning', `No hay cambios pendientes por guardar para ${studentGroup.name}.`);
      return;
    }

    const touchesClosed = editedRows.some((r) => r.isClosed);
    const successMsg = touchesClosed
      ? `Corrección administrativa guardada para ${studentGroup.name}.`
      : `Notas de ${studentGroup.name} actualizadas correctamente.`;

    if (touchesClosed) {
      setConfirmClosedEdit({
        open: true,
        rows: editedRows,
        successMsg,
        studentKey: studentGroup.studentKey
      });
      return;
    }

    await runSaveWithScope(editedRows, successMsg, studentGroup.studentKey);
  };

  const handleSaveGrades = async () => {
    if (!isPeriodActive) return;
    if (modifiedVisibleGrades.length === 0) {
      showNotification('warning', 'No hay cambios pendientes por guardar en pantalla.');
      return;
    }

    const touchesClosed = modifiedVisibleGrades.some((r) => r.isClosed);
    const successMsg = touchesClosed
      ? 'Correcciones administrativas guardadas correctamente en la base de datos.'
      : 'Notas actualizadas correctamente en la base de datos.';

    if (touchesClosed) {
      setConfirmClosedEdit({
        open: true,
        rows: modifiedVisibleGrades,
        successMsg,
        studentKey: null
      });
      return;
    }

    await runSaveWithScope(modifiedVisibleGrades, successMsg, null);
  };

  const executeConfirmedClosedEdit = async () => {
    const { rows, successMsg, studentKey } = confirmClosedEdit;
    setConfirmClosedEdit({ open: false, rows: [], successMsg: '', studentKey: null });
    await runSaveWithScope(rows, successMsg, studentKey);
  };

  const handleCloseActa = async () => {
    if (!selectedSection) {
      showNotification('warning', 'Selecciona una sección específica para cerrar su acta.');
      return;
    }
    if (grades.length === 0) {
      showNotification('warning', 'No hay estudiantes inscritos en esta sección.');
      return;
    }
    setConfirmClose(true);
  };

  const executeCloseActa = async () => {
    setConfirmClose(false);
    if (!selectedSection) return;
    try {
      setIsSaving(true);
      await Promise.all(
        grades.map((r) =>
          api.put(`/registration-details/${r.id}`, { grade_status: 'Confirmada' })
        )
      );
      const detRes = await api.get('/registration-details');
      setAllDetails(Array.isArray(detRes) ? detRes : (detRes?.data || []));
      showNotification('success', 'Acta cerrada exitosamente.');
    } catch (err) {
      console.error(err);
      showNotification('error', err?.data?.message || err?.message || 'Error cerrando acta.');
    } finally {
      setIsSaving(false);
    }
  };

  const executeReopenActa = async () => {
    setConfirmReopen(false);
    if (!selectedSection) return;
    try {
      setIsSaving(true);
      await Promise.all(
        grades.map((r) =>
          api.put(`/registration-details/${r.id}`, { grade_status: 'Cargando' })
        )
      );
      const detRes = await api.get('/registration-details');
      setAllDetails(Array.isArray(detRes) ? detRes : (detRes?.data || []));
      showNotification('success', 'Acta reabierta exitosamente. El docente ya puede volver a cargar notas.');
    } catch (err) {
      console.error(err);
      showNotification('error', err?.data?.message || err?.message || 'Error al reabrir el acta.');
    } finally {
      setIsSaving(false);
    }
  };

  const uniqueStudentsVisible = useMemo(
    () => new Set(visibleGrades.map((g) => g.studentKey)).size,
    [visibleGrades]
  );

  const avgFinal =
    visibleGrades.length > 0
      ? (visibleGrades.reduce((acc, g) => acc + Number(g.final), 0) / visibleGrades.length).toFixed(1)
      : '0.0';

  if (loading) {
    return (
      <AdminPageShell
        eyebrow="Control de notas"
        title="Evaluaciones por sección y materia"
        subtitle="Cargando sistema..."
      >
        <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
          <span>Obteniendo actas desde la base de datos...</span>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      eyebrow="Control de notas"
      title="Evaluaciones por carrera, estudiante y sección"
      subtitle="Filtra calificaciones por período, carrera, sección o estudiante, corrige cortes parciales y cierra actas oficiales."
      metrics={[
        {
          label: selectedSection ? 'Sección seleccionada' : 'Alcance actual',
          value: selectedSection ? selectedSection.section_code : `${filteredSections.length} sec.`,
          hint: selectedSection
            ? `${selectedSection.Subject?.name_subject || ''} · ${selectedSection.Career?.name_career || ''}`
            : effectiveCareer === 'all'
              ? 'Todas las carreras del período'
              : availableCareers.find((c) => String(c.id_career) === String(effectiveCareer))?.name_career || 'Carrera seleccionada',
          icon: Award,
          tone: 'primary'
        },
        {
          label: 'Estudiantes visibles',
          value: uniqueStudentsVisible,
          hint: `${visibleGrades.length} registro${visibleGrades.length === 1 ? '' : 's'} de nota en pantalla`,
          icon: FilePenLine,
          tone: 'info'
        },
        {
          label: 'Promedio visible',
          value: avgFinal,
          hint: 'Promedio sobre los registros filtrados',
          icon: ShieldCheck,
          tone: 'success'
        }
      ]}
    >
      <SectionCard
        title="Filtros de calificaciones"
        description="Combina período académico, carrera, sección y estudiante para ubicar exactamente el registro que deseas consultar o editar."
        actions={
          hasActiveFilters ? (
            <ActionButton variant="ghost" icon={RotateCcw} onClick={handleResetFilters}>
              Limpiar filtros
            </ActionButton>
          ) : null
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '14px' }}>
            <label className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label">Período Académico</span>
              <CustomSelect
                value={selectedPeriod}
                onChange={(val) => {
                  setSelectedPeriod(String(val));
                  setSelectedCareer('all');
                  setSectionId('all');
                  setSelectedStudentId('all');
                }}
                options={periods.map((p) => ({
                  value: String(p.id_period),
                  label: `${p.name_period} • ${p.period_type || 'Semestral'} (${p.period_status})`
                }))}
              />
            </label>

            <label className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label">Carrera</span>
              <CustomSelect
                value={effectiveCareer}
                onChange={(val) => {
                  setSelectedCareer(String(val));
                  setSectionId('all');
                  setSelectedStudentId('all');
                }}
                options={[
                  { value: 'all', label: `Todas las carreras (${availableCareers.length})` },
                  ...availableCareers.map((c) => ({
                    value: String(c.id_career),
                    label: `${c.name_career} (${c.academic_regime || 'Semestral'})`
                  }))
                ]}
              />
            </label>

            <label className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label">Sección / Materia</span>
              <CustomSelect
                value={effectiveSectionId}
                onChange={(val) => {
                  setSectionId(String(val));
                  setSelectedStudentId('all');
                }}
                options={[
                  { value: 'all', label: `Todas las secciones (${filteredSections.length})` },
                  ...filteredSections.map((sec) => ({
                    value: String(sec.id_section),
                    label:
                      effectiveCareer === 'all' && sec.Career?.name_career
                        ? `${sec.section_code} - ${sec.Subject?.name_subject} (${sec.Career.name_career})`
                        : `${sec.section_code} - ${sec.Subject?.name_subject}`
                  }))
                ]}
              />
            </label>

            <label className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label">Estudiante</span>
              <CustomSelect
                value={effectiveStudentId}
                onChange={(val) => {
                  const next = String(val);
                  setSelectedStudentId(next);
                  if (next !== 'all') {
                    setExpandedStudents((prev) => ({ ...prev, [next]: true }));
                  }
                }}
                options={studentOptions}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '14px', alignItems: 'end' }}>
            <label className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label">Buscar estudiante, cédula o materia</span>
              <div style={{ position: 'relative' }}>
                <Search
                  size={16}
                  style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }}
                />
                <input
                  type="search"
                  autoComplete="off"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Ej. Diego, V-28..., Programación"
                  style={{ ...fieldStyle, minHeight: '44px', paddingLeft: '40px' }}
                />
              </div>
            </label>

            <label className="form-group" style={{ marginBottom: 0 }}>
              <span className="form-label">Estado de calificación</span>
              <CustomSelect
                value={statusFilter}
                onChange={(val) => setStatusFilter(String(val))}
                options={[
                  { value: 'all', label: 'Todos los estados' },
                  { value: 'approved', label: 'Aprobados (≥ 9.5)' },
                  { value: 'risk', label: 'En riesgo / Reprobados (< 9.5)' }
                ]}
              />
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {selectedSection ? (
              <StatusBadge tone={isSelectedSectionClosed ? (isPeriodActive ? 'warning' : 'neutral') : 'success'}>
                {isSelectedSectionClosed
                  ? (isPeriodActive
                    ? 'ACTA CERRADA · CORRECCIÓN ADMIN HABILITADA'
                    : 'ACTA CERRADA (SOLO LECTURA)')
                  : 'ACTA ABIERTA (EDICIÓN HABILITADA)'}
              </StatusBadge>
            ) : (
              <StatusBadge tone="info">
                VISTA MULTI-SECCIÓN · SELECCIONA UNA SECCIÓN PARA CERRAR O REABRIR ACTA
              </StatusBadge>
            )}
            {!isPeriodActive && selectedPeriodObj && (
              <StatusBadge tone="danger">
                {selectedPeriodObj.period_status === 'Culminado'
                  ? 'PERÍODO CULMINADO (SOLO LECTURA)'
                  : 'PERÍODO NO ACTIVO (SOLO LECTURA)'}
              </StatusBadge>
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Libro de calificaciones"
        description={
          !isPeriodActive
            ? selectedPeriodObj?.period_status === 'Culminado'
              ? 'Período culminado — solo lectura.'
              : 'Período no activo — solo lectura.'
            : `${groupedStudents.length} estudiante${groupedStudents.length === 1 ? '' : 's'} (${visibleGrades.length} materia${visibleGrades.length === 1 ? '' : 's'} en pantalla). Haz clic en un estudiante para desplegar y editar sus notas.`
        }
        actions={
          groupedStudents.length > 1 ? (
            <ActionButton variant="ghost" onClick={handleToggleExpandAll}>
              {allExpanded ? 'Contraer todos' : 'Expandir todos'}
            </ActionButton>
          ) : null
        }
      >
        {groupedStudents.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
            {grades.length === 0
              ? 'No hay alumnos inscritos para el período, carrera o sección seleccionados.'
              : 'No se encontraron calificaciones que coincidan con los filtros aplicados.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {groupedStudents.map((studentGroup) => {
              const isExpanded = Boolean(expandedStudents[studentGroup.studentKey]);
              const isSavingThisStudent = savingStudentKey === studentGroup.studentKey;
              const summaryTone =
                studentGroup.riskCount === 0
                  ? 'success'
                  : studentGroup.approvedCount === 0
                    ? 'danger'
                    : 'warning';
              const summaryLabel =
                studentGroup.riskCount === 0
                  ? 'Aprobado'
                  : studentGroup.approvedCount === 0
                    ? 'En riesgo'
                    : `${studentGroup.approvedCount} aprob. · ${studentGroup.riskCount} riesgo`;

              return (
                <article
                  key={studentGroup.studentKey}
                  style={{
                    border: isExpanded ? '1.5px solid #cbd5e1' : '1px solid #e2e8f0',
                    borderRadius: '16px',
                    background: '#ffffff',
                    overflow: 'hidden',
                    boxShadow: isExpanded ? '0 10px 24px rgba(15, 23, 42, 0.06)' : '0 2px 6px rgba(15, 23, 42, 0.03)',
                    transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleStudentAccordion(studentGroup.studentKey)}
                    style={{
                      width: '100%',
                      border: 'none',
                      background: isExpanded ? '#f8fafc' : '#ffffff',
                      padding: '16px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '14px',
                      flexWrap: 'wrap',
                      cursor: 'pointer',
                      textAlign: 'left',
                      borderBottom: isExpanded ? '1px solid #e2e8f0' : 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '12px',
                          background: 'linear-gradient(135deg, #051124 0%, #17315a 100%)',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '0.84rem',
                          flexShrink: 0
                        }}
                      >
                        {studentGroup.initials}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
                        <strong style={{ color: '#0f172a', fontSize: '0.98rem', textTransform: 'capitalize' }}>
                          {studentGroup.name}
                        </strong>
                        <span style={{ color: '#64748b', fontSize: '0.82rem' }}>
                          {studentGroup.cedula} · {studentGroup.careerName}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '999px',
                          background: '#f1f5f9',
                          color: '#334155',
                          fontSize: '0.78rem',
                          fontWeight: 700
                        }}
                      >
                        <BookOpen size={13} />
                        {studentGroup.subjects.length} {studentGroup.subjects.length === 1 ? 'materia' : 'materias'}
                      </span>
                      <span
                        style={{
                          padding: '5px 10px',
                          borderRadius: '999px',
                          background: 'rgba(5, 17, 36, 0.06)',
                          color: '#051124',
                          fontSize: '0.78rem',
                          fontWeight: 800
                        }}
                      >
                        Prom: {studentGroup.avg.toFixed(1)}
                      </span>
                      <StatusBadge tone={summaryTone}>{summaryLabel}</StatusBadge>
                      <span
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          background: '#ffffff',
                          color: '#475569',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease'
                        }}
                      >
                        <ChevronDown size={16} />
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px', background: '#ffffff' }}>
                      {studentGroup.subjects.map((subjectRow) => {
                        const rowReadOnly = !isPeriodActive;
                        return (
                          <div
                            key={subjectRow.id}
                            style={{
                              border: subjectRow.hasPendingEdit ? '1.5px solid #3b82f6' : '1px solid #e2e8f0',
                              borderRadius: '14px',
                              padding: '14px',
                              background: subjectRow.hasPendingEdit ? '#f8fbff' : '#f8fafc',
                              display: 'grid',
                              gap: '12px'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <strong style={{ color: '#0f172a', fontSize: '0.92rem' }}>{subjectRow.subjectName}</strong>
                                <span style={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 600 }}>
                                  Sección {subjectRow.sectionCode}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                {subjectRow.hasPendingEdit && (
                                  <StatusBadge tone="info">Sin guardar</StatusBadge>
                                )}
                                {subjectRow.isClosed && (
                                  <StatusBadge tone={isPeriodActive ? 'warning' : 'neutral'}>
                                    {isPeriodActive ? 'Acta cerrada · Corrección admin' : 'Acta cerrada'}
                                  </StatusBadge>
                                )}
                                <StatusBadge tone={subjectRow.final >= 9.5 ? 'success' : subjectRow.final >= 6.5 ? 'warning' : 'danger'}>
                                  {subjectRow.final >= 9.5 ? 'Aprobado' : 'En riesgo'}
                                </StatusBadge>
                              </div>
                            </div>

                            <div className="grades-input-grid">
                              <label className="form-group" style={{ marginBottom: 0 }}>
                                <span className="form-label">Corte 1 (0–20)</span>
                                <input className="form-input" inputMode="decimal" maxLength={5} disabled={rowReadOnly} value={subjectRow.c1} onChange={(e) => updateGrade(subjectRow.id, 0, e.target.value)} />
                              </label>
                              <label className="form-group" style={{ marginBottom: 0 }}>
                                <span className="form-label">Corte 2 (0–20)</span>
                                <input className="form-input" inputMode="decimal" maxLength={5} disabled={rowReadOnly} value={subjectRow.c2} onChange={(e) => updateGrade(subjectRow.id, 1, e.target.value)} />
                              </label>
                              <label className="form-group" style={{ marginBottom: 0 }}>
                                <span className="form-label">Corte 3 (0–20)</span>
                                <input className="form-input" inputMode="decimal" maxLength={5} disabled={rowReadOnly} value={subjectRow.c3} onChange={(e) => updateGrade(subjectRow.id, 2, e.target.value)} />
                              </label>
                              <label className="form-group" style={{ marginBottom: 0 }}>
                                <span className="form-label">Corte 4 (0–20)</span>
                                <input className="form-input" inputMode="decimal" maxLength={5} disabled={rowReadOnly} value={subjectRow.c4} onChange={(e) => updateGrade(subjectRow.id, 3, e.target.value)} />
                              </label>
                              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                                <span className="form-label">Final</span>
                                <div style={{ height: '46px', display: 'flex', alignItems: 'center', padding: '0 14px', borderRadius: '12px', background: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 800, color: '#051124' }}>
                                  {subjectRow.final.toFixed(1)}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '4px', flexWrap: 'wrap' }}>
                        <ActionButton
                          variant="primary"
                          loading={isSavingThisStudent}
                          disabled={!isPeriodActive || isSaving || Boolean(savingStudentKey)}
                          onClick={() => handleSaveStudentGrades(studentGroup)}
                        >
                          <Save size={15} />{' '}
                          {isSavingThisStudent
                            ? 'Guardando...'
                            : studentGroup.pendingCount > 0
                              ? `Guardar cambios (${studentGroup.pendingCount})`
                              : 'Guardar notas de este estudiante'}
                        </ActionButton>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '18px' }}>
          <ActionButton
            variant="secondary"
            onClick={handleSaveGrades}
            disabled={!isPeriodActive || isSaving || Boolean(savingStudentKey) || modifiedVisibleGrades.length === 0}
          >
            <Save size={16} />{' '}
            {isSaving
              ? 'Guardando...'
              : modifiedVisibleGrades.length > 0
                ? `Guardar todos los cambios (${modifiedVisibleGrades.length})`
                : 'Guardar todas las notas visibles'}
          </ActionButton>
          {selectedSection && isSelectedSectionClosed ? (
            <ActionButton
              variant="secondary"
              onClick={() => setConfirmReopen(true)}
              disabled={!isPeriodActive || isSaving || Boolean(savingStudentKey)}
            >
              <Unlock size={16} /> Reabrir acta para docente
            </ActionButton>
          ) : (
            <ActionButton
              variant="accent"
              onClick={handleCloseActa}
              disabled={!selectedSection || isSelectedSectionClosed || !isPeriodActive || isSaving || Boolean(savingStudentKey) || grades.length === 0}
              title={!selectedSection ? 'Selecciona una sección específica para cerrar su acta' : undefined}
            >
              Cerrar acta
            </ActionButton>
          )}
        </div>
      </SectionCard>
      <ConfirmDialog
        open={confirmClose}
        title="Cerrar acta"
        message={`Al cerrar el acta de ${selectedSection?.Subject?.name_subject || 'esta sección'} (Sec. ${selectedSection?.section_code || ''}) se bloqueará la edición para el docente. Administración conservará permisos para corregir notas o reabrir el acta en caso de error. ¿Deseas continuar?`}
        confirmText="Cerrar acta"
        variant="accent"
        onConfirm={executeCloseActa}
        onCancel={() => setConfirmClose(false)}
      />
      <ConfirmDialog
        open={confirmReopen}
        title="Reabrir acta"
        message={`Se reabrirá el acta de ${selectedSection?.Subject?.name_subject || 'esta sección'} (Sec. ${selectedSection?.section_code || ''}) para que el docente pueda modificar nuevamente las calificaciones. Esta acción quedará registrada en auditoría. ¿Deseas continuar?`}
        confirmText="Reabrir acta"
        variant="primary"
        onConfirm={executeReopenActa}
        onCancel={() => setConfirmReopen(false)}
      />
      <ConfirmDialog
        open={confirmClosedEdit.open}
        title="Corrección en acta cerrada"
        message={`Estás a punto de modificar ${confirmClosedEdit.rows.filter((r) => r.isClosed).length === 1 ? 'una calificación' : `${confirmClosedEdit.rows.filter((r) => r.isClosed).length} calificaciones`} en un acta que ya se encuentra cerrada. La corrección quedará registrada en el historial de auditoría. ¿Deseas guardar los cambios?`}
        confirmText="Guardar corrección"
        variant="accent"
        onConfirm={executeConfirmedClosedEdit}
        onCancel={() => setConfirmClosedEdit({ open: false, rows: [], successMsg: '', studentKey: null })}
      />

      <style>{`@keyframes notifPop { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }`}</style>
      {notification.show && (
        <div
          onClick={closeNotification}
          style={{
            position: 'fixed', inset: 0, zIndex: 10050,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(15, 23, 42, 0.45)',
            padding: '16px',
            animation: 'notifPop 0.22s ease'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(370px, 100%)',
              background: '#ffffff',
              borderRadius: '24px',
              padding: '38px 30px 30px',
              textAlign: 'center',
              boxShadow: '0 30px 80px rgba(15, 23, 42, 0.28)',
              position: 'relative'
            }}
          >
            <button
              type="button"
              aria-label="Cerrar"
              onClick={closeNotification}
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
              width: '70px', height: '70px', borderRadius: '50%',
              background: notification.type === 'success'
                ? 'linear-gradient(135deg, #10b981, #059669)'
                : notification.type === 'warning'
                  ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                  : 'linear-gradient(135deg, #ef4444, #dc2626)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 18px',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)'
            }}>
              {notification.type === 'success' ? (
                <CheckCircle2 size={34} color="#ffffff" strokeWidth={2.5} />
              ) : notification.type === 'warning' ? (
                <AlertTriangle size={34} color="#ffffff" strokeWidth={2.5} />
              ) : (
                <XCircle size={34} color="#ffffff" strokeWidth={2.5} />
              )}
            </div>
            <h3 style={{
              margin: '0 0 8px',
              fontSize: '1.18rem',
              fontWeight: 800,
              color: notification.type === 'success'
                ? '#065f46'
                : notification.type === 'warning'
                  ? '#92400e'
                  : '#991b1b'
            }}>
              {notification.type === 'success'
                ? 'Operación exitosa'
                : notification.type === 'warning'
                  ? 'Aviso'
                  : 'Error'}
            </h3>
            <p style={{ margin: '0 0 22px', color: '#64748b', fontSize: '0.94rem', lineHeight: 1.5 }}>
              {notification.message}
            </p>
            <ActionButton variant="accent" onClick={closeNotification}>
              Aceptar
            </ActionButton>
          </div>
        </div>
      )}
    </AdminPageShell>
  );
}
