import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookMarked, Layers3, PlusCircle, Trash2, CheckCircle2, AlertTriangle, XCircle, Eye, EyeOff } from 'lucide-react';
import { AdminPageShell, ActionButton, Modal, SectionCard, StatusBadge, fieldStyle, CustomSelect, FormAlert } from './AdminPageShell';
import api from '../../../services/api';
import {
  LIMITS,
  sanitizeCode,
  sanitizeTitleText,
  sanitizeIntRange,
  validateCodeField
} from '../../../utils/validation';

export default function PensumManagement() {
  const [searchParams] = useSearchParams();
  const [careers, setCareers] = useState([]);
  const [pensums, setPensums] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [globalSubjects, setGlobalSubjects] = useState([]);
  const [selectedGlobalSubjectId, setSelectedGlobalSubjectId] = useState('');
  const [isCreatingNewSubject, setIsCreatingNewSubject] = useState(false);
  const [loading, setLoading] = useState(true);
  const [careerCode, setCareerCode] = useState(searchParams.get('career') || '');
  const [semesterFilter, setSemesterFilter] = useState('Todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [pensumModalOpen, setPensumModalOpen] = useState(false);
  const [pensumModalError, setPensumModalError] = useState('');
  const [subjectModalError, setSubjectModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState({ open: false, id: null, name: '', code: '' });
  const [passwordDialog, setPasswordDialog] = useState({ open: false, id: null });
  const [deletePassword, setDeletePassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notification, setNotification] = useState({ show: false, type: '', message: '' });
  const pendingDeleteIdRef = useRef(null);
  const submittingRef = useRef(false);

  const showNotification = (type, message) => {
    setNotification({ show: true, type, message });
    setTimeout(() => setNotification({ show: false, type: '', message: '' }), 4000);
  };

  // Subject Form state with up to 3 optional prerequisites
  const [form, setForm] = useState({
    code_subject: '',
    name_subject: '',
    credit_units: 3,
    id_pensum: '',
    id_semester: '',
    id_prerequisite_1: '',
    id_prerequisite_2: '',
    id_prerequisite_3: '',
  });

  // Pensum Form state
  const [pensumForm, setPensumForm] = useState({
    id_career: '',
    name_pensum: '',
    resolution_date: '',
    is_active: true,
  });

  async function loadData() {
    setLoading(true);

    const [careersRes, pensumsRes, semestersRes, subjectsRes] = await Promise.allSettled([
      api.get('/careers'),
      api.get('/pensums'),
      api.get('/semesters'),
      api.get('/subjects'),
    ]);

    if (careersRes.status === 'fulfilled') {
      const data = careersRes.value;
      const raw = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
      setCareers(raw);
      if (raw.length > 0 && !careerCode) {
        setCareerCode(raw[0].code_career);
      }
    }

    if (pensumsRes.status === 'fulfilled') {
      const data = pensumsRes.value;
      const raw = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
      setPensums(raw);
    }

    if (semestersRes.status === 'fulfilled') {
      const data = semestersRes.value;
      const raw = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
      setSemesters(raw);
    }

    if (subjectsRes.status === 'fulfilled') {
      const data = subjectsRes.value;
      const raw = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
      setGlobalSubjects(raw);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  const selectedCareer = useMemo(() => {
    return careers.find((c) => c.code_career === careerCode);
  }, [careers, careerCode]);

  const currentPensum = useMemo(() => {
    if (!selectedCareer) return null;
    return (
      pensums.find((p) => p.id_career === selectedCareer.id_career && p.is_active) ||
      pensums.find((p) => p.id_career === selectedCareer.id_career)
    );
  }, [pensums, selectedCareer]);

  const isTrimestral = selectedCareer?.academic_regime === 'Trimestral';
  const targetType = isTrimestral ? 'Trimestre' : 'Semestre';

  const activeSemesters = useMemo(() => {
    if (!selectedCareer) return [];
    const limit = selectedCareer.total_semesters || (isTrimestral ? 12 : 8);
    return semesters
      .filter((s) => (s.type_term ? s.type_term === targetType : (isTrimestral ? s.name_semester.includes('Trimestre') : !s.name_semester.includes('Trimestre'))) && s.number_semester <= limit)
      .sort((a, b) => a.number_semester - b.number_semester);
  }, [selectedCareer, semesters, isTrimestral, targetType]);

  const semestersWithSubjects = useMemo(() => {
    if (!selectedCareer || !currentPensum) return [];

    return activeSemesters.map((sem) => {
      const psList = currentPensum.PensumSubjects || [];
      const subjectsInSemester = psList
        .filter((ps) => ps.id_semester === sem.id_semester)
        .map((ps) => {
          // Map prerequisites (support array format of multiple prerequisites)
          const prereqCodes = Array.isArray(ps.Prerequisites)
            ? ps.Prerequisites.map((pr) => {
                const sub = pr.RequiredPensumSubject?.Subject;
                return sub?.code_subject || sub?.code || pr.RequiredPensumSubject?.code_subject;
              }).filter(Boolean)
            : [];
          const prereqText = prereqCodes.length > 0 ? prereqCodes.join(', ') : 'Ninguno';

          return {
            id_pensum_subject: ps.id_pensum_subject,
            code: ps.code_subject,
            baseCode: ps.Subject?.code_subject || '',
            name: ps.Subject?.name_subject || 'Sin nombre',
            credits: ps.Subject?.credit_units || 0,
            mandatory: true,
            prereq: prereqText,
          };
        });

      return {
        id_semester: sem.id_semester,
        term: sem.name_semester,
        subjects: subjectsInSemester,
      };
    });
  }, [currentPensum, selectedCareer, activeSemesters]);

  const filteredSemesters = useMemo(() => {
    return semesterFilter === 'Todos'
      ? semestersWithSubjects
      : semestersWithSubjects.filter((s) => s.term === semesterFilter);
  }, [semesterFilter, semestersWithSubjects]);

  const handleOpenPensumModal = () => {
    setPensumModalError('');
    setPensumForm({
      id_career: selectedCareer?.id_career || '',
      name_pensum: '',
      resolution_date: new Date().toISOString().split('T')[0],
      is_active: true,
    });
    setPensumModalOpen(true);
  };

  const handleSavePensum = async () => {
    if (submittingRef.current) return;
    try {
      setPensumModalError('');
      const { id_career, name_pensum, resolution_date, is_active } = pensumForm;
      const cleanName = (name_pensum || '').trim();
      if (!id_career || !cleanName) {
        setPensumModalError('Por favor complete todos los campos requeridos.');
        return;
      }
      if (cleanName.length < LIMITS.TITLE_MIN || cleanName.length > LIMITS.TITLE_MAX) {
        setPensumModalError(`El nombre del pensum debe tener entre ${LIMITS.TITLE_MIN} y ${LIMITS.TITLE_MAX} caracteres.`);
        return;
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const currentYear = new Date().getFullYear();

      if (resolution_date && typeof resolution_date === 'string' && resolution_date.trim()) {
        const trimmedDate = resolution_date.trim();
        if (trimmedDate > todayStr) {
          setPensumModalError('La fecha de resolución no puede ser una fecha futura.');
          return;
        }
        if (trimmedDate < '1970-01-01') {
          setPensumModalError('La fecha de resolución debe ser posterior al año 1970.');
          return;
        }
      }

      const yearMatches = cleanName.match(/\b(19\d\d|20\d\d)\b/g);
      if (yearMatches) {
        for (const yr of yearMatches) {
          if (parseInt(yr, 10) > currentYear) {
            setPensumModalError(`El año indicado en el nombre (${yr}) no puede ser un año futuro.`);
            return;
          }
        }
      }

      submittingRef.current = true;
      setSubmitting(true);
      const payload = {
        id_career: Number(id_career),
        name_pensum: cleanName,
        is_active: Boolean(is_active),
      };
      if (resolution_date && typeof resolution_date === 'string' && resolution_date.trim()) {
        payload.resolution_date = resolution_date.trim();
      }
      await api.post('/pensums', payload);
      setPensumModalOpen(false);
      await loadData();
      showNotification('success', 'Plan de estudios (Pensum) creado exitosamente.');
    } catch (err) {
      console.error('Error saving pensum:', err);
      setPensumModalError(err.parsed || err.message || 'Error al guardar el pensum');
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  const handleOpenAddModal = () => {
    setSubjectModalError('');
    setForm({
      code_subject: '',
      name_subject: '',
      credit_units: 3,
      id_pensum: currentPensum?.id_pensum || '',
      id_semester: activeSemesters[0]?.id_semester || '',
      id_prerequisite_1: '',
      id_prerequisite_2: '',
      id_prerequisite_3: '',
    });
    setSelectedGlobalSubjectId('');
    setIsCreatingNewSubject(false);
    setModalOpen(true);
  };

  const handleSaveSubject = async () => {
    if (submittingRef.current) return;
    try {
      setSubjectModalError('');
      const { code_subject, name_subject, credit_units, id_pensum, id_semester, id_prerequisite_1, id_prerequisite_2, id_prerequisite_3 } = form;

      if (!code_subject || !name_subject || !credit_units || !id_pensum || !id_semester) {
        setSubjectModalError('Por favor complete todos los campos requeridos.');
        return;
      }

      const codeErr = validateCodeField(code_subject, 'El código de la materia');
      if (codeErr) {
        setSubjectModalError(codeErr);
        return;
      }

      const cleanName = name_subject.trim();
      if (cleanName.length < LIMITS.TITLE_MIN || cleanName.length > LIMITS.TITLE_MAX) {
        setSubjectModalError(`El nombre de la materia debe tener entre ${LIMITS.TITLE_MIN} y ${LIMITS.TITLE_MAX} caracteres.`);
        return;
      }

      const creditsNum = Number(credit_units);
      if (!Number.isInteger(creditsNum) || creditsNum < LIMITS.CREDITS_MIN || creditsNum > LIMITS.CREDITS_MAX) {
        setSubjectModalError(`Las unidades de crédito deben ser un número entero entre ${LIMITS.CREDITS_MIN} y ${LIMITS.CREDITS_MAX}.`);
        return;
      }

      const rawPrereqs = [id_prerequisite_1, id_prerequisite_2, id_prerequisite_3]
        .map(Number)
        .filter((val) => !isNaN(val) && val > 0);
      const uniquePrereqs = [...new Set(rawPrereqs)];

      if (rawPrereqs.length !== uniquePrereqs.length) {
        setSubjectModalError('No puedes seleccionar la misma materia como prelación más de una vez.');
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);

      const payload = {
        code_subject: code_subject.trim().toUpperCase(),
        name_subject: cleanName,
        credit_units: creditsNum,
        id_pensum: Number(id_pensum),
        id_semester: Number(id_semester),
        id_prerequisites: uniquePrereqs
      };

      await api.post('/subjects', payload);

      setModalOpen(false);
      await loadData();
    } catch (err) {
      console.error('Error saving subject:', err);
      setSubjectModalError(err.parsed || err.message || 'Error al guardar la materia');
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  const handleDeleteSubject = (id_pensum_subject, name, code) => {
    setDeleteDialog({ open: true, id: id_pensum_subject, name, code });
  };

  const executeRemoveFromPensum = async () => {
    const { id, name } = deleteDialog;
    if (!id) return;
    setDeleteDialog({ open: false, id: null, name: '', code: '' });

    try {
      await api.delete(`/pensum-subjects/${id}`);
      await loadData();
    } catch (err) {
      console.error('Error removing subject from pensum:', err);
      if (name) showNotification('error', `Error al remover la materia "${name}" del pensum`);
    }
  };

  const executeDeleteCompletely = () => {
    const { id } = deleteDialog;
    if (!id) return;
    pendingDeleteIdRef.current = id;
    setDeleteDialog({ open: false, id: null, name: '', code: '' });
    setDeletePassword('');
    setPasswordDialog({ open: true, id });
  };

  const executeFullDeleteWithPassword = async () => {
    const id = pendingDeleteIdRef.current || passwordDialog.id;
    if (!id || !deletePassword) return;

    try {
      await api.post(`/pensum-subjects/${id}/full-delete`, { password: deletePassword });
      setPasswordDialog({ open: false, id: null });
      pendingDeleteIdRef.current = null;
      setDeletePassword('');
      await loadData();
      showNotification('success', 'Materia eliminada exitosamente');
    } catch (err) {
      console.error('Error deleting subject completely:', err);
      const msg = err.data?.message || err.message || 'Error al eliminar la materia';
      showNotification('error', msg);
    }
  };

  // Filtrar prerrequisitos elegibles para evitar que la materia se prele a sí misma
  const basePrerequisites = useMemo(() => {
    if (!currentPensum?.PensumSubjects) return [];
    return currentPensum.PensumSubjects.filter((ps) => {
      const codeUpper = (form.code_subject || '').trim().toUpperCase();
      if (codeUpper && (ps.code_subject || '').trim().toUpperCase() === codeUpper) {
        return false;
      }
      if (selectedGlobalSubjectId && Number(ps.id_subject) === Number(selectedGlobalSubjectId)) {
        return false;
      }
      return true;
    });
  }, [currentPensum, form.code_subject, selectedGlobalSubjectId]);

  // Prerrequisito 1: excluye lo seleccionado en 2 y 3
  const optionsPrereq1 = useMemo(() => {
    const excludedIds = [String(form.id_prerequisite_2), String(form.id_prerequisite_3)].filter(Boolean);
    const filtered = basePrerequisites.filter(ps => !excludedIds.includes(String(ps.id_pensum_subject)));
    return [
      { value: '', label: 'Ninguno' },
      ...filtered.map(ps => ({
        value: ps.id_pensum_subject,
        label: `${ps.Subject?.name_subject || ps.Subject?.name} (${ps.code_subject})`
      }))
    ];
  }, [basePrerequisites, form.id_prerequisite_2, form.id_prerequisite_3]);

  // Prerrequisito 2: excluye lo seleccionado en 1 y 3
  const optionsPrereq2 = useMemo(() => {
    const excludedIds = [String(form.id_prerequisite_1), String(form.id_prerequisite_3)].filter(Boolean);
    const filtered = basePrerequisites.filter(ps => !excludedIds.includes(String(ps.id_pensum_subject)));
    return [
      { value: '', label: 'Ninguno' },
      ...filtered.map(ps => ({
        value: ps.id_pensum_subject,
        label: `${ps.Subject?.name_subject || ps.Subject?.name} (${ps.code_subject})`
      }))
    ];
  }, [basePrerequisites, form.id_prerequisite_1, form.id_prerequisite_3]);

  // Prerrequisito 3: excluye lo seleccionado en 1 y 2
  const optionsPrereq3 = useMemo(() => {
    const excludedIds = [String(form.id_prerequisite_1), String(form.id_prerequisite_2)].filter(Boolean);
    const filtered = basePrerequisites.filter(ps => !excludedIds.includes(String(ps.id_pensum_subject)));
    return [
      { value: '', label: 'Ninguno' },
      ...filtered.map(ps => ({
        value: ps.id_pensum_subject,
        label: `${ps.Subject?.name_subject || ps.Subject?.name} (${ps.code_subject})`
      }))
    ];
  }, [basePrerequisites, form.id_prerequisite_1, form.id_prerequisite_2]);

  const totalSubjectsCount = semestersWithSubjects.reduce((acc, sem) => acc + sem.subjects.length, 0);

  if (loading) {
    return (
      <AdminPageShell
        eyebrow="Gestión de pensum"
        title="Plan de estudios por carrera"
        subtitle="Cargando información del pensum..."
        metrics={[
          { label: 'Ciclos visibles', value: '...', hint: 'Cargando...', icon: Layers3, tone: 'primary' },
          { label: 'Materias totales', value: '...', hint: 'Cargando...', icon: BookMarked, tone: 'info' },
          { label: 'Obligatorias', value: '...', hint: 'Cargando...', icon: BookMarked, tone: 'success' },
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
      eyebrow="Gestión de pensum"
      title="Plan de estudios por carrera"
      subtitle="Plan de estudios por carrera con asignaturas, créditos y prelaciones entre materias."
      actions={
        <div style={{ display: 'flex', gap: '10px' }}>
          <ActionButton variant="secondary" onClick={handleOpenPensumModal}>
            <PlusCircle size={16} /> Nuevo Pensum
          </ActionButton>
          {currentPensum && (
            <ActionButton variant="accent" onClick={handleOpenAddModal}>
              <PlusCircle size={16} /> Agregar materia
            </ActionButton>
          )}
        </div>
      }
      metrics={[
        {
          label: 'Ciclos visibles',
          value: `${semestersWithSubjects.length}`,
          hint: isTrimestral ? 'Trimestres cargados para la carrera activa' : 'Semestres cargados para la carrera activa',
          icon: Layers3,
          tone: 'primary',
        },
        {
          label: 'Materias totales',
          value: `${totalSubjectsCount}`,
          hint: 'Asignaturas por ciclo y nivel',
          icon: BookMarked,
          tone: 'info',
        },
        {
          label: 'Obligatorias',
          value: `${totalSubjectsCount}`,
          hint: 'Núcleo académico del programa',
          icon: BookMarked,
          tone: 'success',
        },
      ]}
    >
      <SectionCard title="Filtros del pensum" description="Elige la carrera y el ciclo que deseas inspeccionar o editar.">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', maxWidth: '760px' }}>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Carrera</span>
            <CustomSelect
              value={careerCode}
              onChange={(value) => {
                setCareerCode(value);
                setSemesterFilter('Todos');
              }}
              options={careers.map((career) => ({ value: career.code_career, label: `${career.name_career} (${career.academic_regime || 'Semestral'})` }))}
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">{isTrimestral ? 'Trimestre' : 'Semestre'}</span>
            <CustomSelect
              value={semesterFilter}
              onChange={(value) => setSemesterFilter(value)}
              style={semestersWithSubjects.length === 0 ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
              options={[
                { value: 'Todos', label: isTrimestral ? 'Todos los trimestres' : 'Todos los semestres' },
                ...semestersWithSubjects.map((semester) => ({ value: semester.term, label: semester.term }))
              ]}
            />
          </label>
        </div>
      </SectionCard>

      {selectedCareer && !currentPensum && (
        <SectionCard
          title={`Pensum de ${selectedCareer.name_career}`}
          description="Aún no se ha inicializado el plan de estudios para esta carrera."
        >
          <div style={{ padding: '30px 20px', textAlign: 'center' }}>
            <p style={{ color: '#64748b', marginBottom: '20px' }}>
              Para poder agregar materias a esta carrera, es necesario crear y activar un plan de estudios (Pensum).
            </p>
            <ActionButton variant="accent" onClick={handleOpenPensumModal}>
              Crear Plan de Estudios
            </ActionButton>
          </div>
        </SectionCard>
      )}

      {currentPensum && (
        <SectionCard
          title={`Pensum de ${selectedCareer?.name_career}`}
          description={`Agrupación por ciclo con prelaciones e identificadores combinados (${currentPensum.name_pensum}).`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {filteredSemesters.map((semester) => (
              <article key={semester.term} style={{ border: '1px solid #e2e8f0', borderRadius: '18px', overflow: 'hidden' }}>
                <header
                  style={{
                    padding: '18px 20px',
                    background: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>{semester.term}</h4>
                    <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                      {semester.subjects.length} asignaturas registradas
                    </p>
                  </div>
                  <StatusBadge tone="info">Ciclo activo</StatusBadge>
                </header>
                <div style={{ padding: '20px' }}>
                  {semester.subjects.length === 0 ? (
                    <p style={{ color: '#94a3b8', fontSize: '0.9rem', margin: 0, textAlign: 'center', padding: '10px' }}>
                      No hay materias asignadas a este {isTrimestral ? 'trimestre' : 'semestre'}.
                    </p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                      {semester.subjects.map((subject) => (
                        <div
                          key={subject.code}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #dbe4f0',
                            borderRadius: '16px',
                            padding: '16px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                            position: 'relative',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'flex-start' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingRight: '24px' }}>
                              <strong style={{ color: '#0f172a', fontSize: '0.95rem' }}>{subject.name}</strong>
                              <span style={{ color: '#64748b', fontSize: '0.8rem', fontFamily: 'monospace' }}>
                                Código: {subject.code}
                              </span>
                              <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>
                                Base: {subject.baseCode}
                              </span>
                            </div>
                            <button
                              onClick={() => handleDeleteSubject(subject.id_pensum_subject, subject.name, subject.code)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#ef4444',
                                cursor: 'pointer',
                                padding: '4px',
                                borderRadius: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                position: 'absolute',
                                right: '12px',
                                top: '12px',
                              }}
                              title="Remover del pensum"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', fontSize: '0.82rem', borderTop: '1px solid #f1f5f9', paddingTop: '8px' }}>
                            <div>
                              <span style={{ color: '#64748b', display: 'block' }}>Créditos</span>
                              <strong>{subject.credits} UC</strong>
                            </div>
                            <div style={{ gridColumn: 'span 2' }}>
                              <span style={{ color: '#64748b', display: 'block' }}>Prerreq.</span>
                              <strong style={{ color: subject.prereq !== 'Ninguno' ? '#3b82f6' : '#0f172a' }}>{subject.prereq}</strong>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </SectionCard>
      )}

      {/* MODAL AGREGAR MATERIA */}
      <Modal
        open={modalOpen}
        title="Agregar materia al pensum"
        subtitle="Materia compartida o nueva que se asocia al pensum activo de la carrera."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <ActionButton variant="ghost" onClick={() => setModalOpen(false)} disabled={submitting}>
              Cancelar
            </ActionButton>
            <ActionButton variant="accent" onClick={handleSaveSubject} disabled={submitting}>
              {submitting ? 'Guardando...' : 'Guardar materia'}
            </ActionButton>
          </>
        }
      >
        <FormAlert error={subjectModalError} onDismiss={() => setSubjectModalError('')} style={{ marginBottom: '14px' }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Pensum / Carrera</span>
            <CustomSelect
              value={form.id_pensum}
              onChange={(value) => setForm({ ...form, id_pensum: value })}
              options={[
                { value: '', label: 'Seleccione un pensum' },
                ...pensums.map((p) => ({ value: p.id_pensum, label: `${p.Career?.name_career} (${p.name_pensum})` }))
              ]}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>
              {isTrimestral ? 'Trimestre' : 'Semestre'}
            </span>
            <CustomSelect
              value={form.id_semester}
              onChange={(value) => setForm({ ...form, id_semester: value })}
              options={[
                { value: '', label: isTrimestral ? 'Seleccione un trimestre' : 'Seleccione un semestre' },
                ...(activeSemesters.length > 0 ? activeSemesters : semesters).map((s) => ({ value: s.id_semester, label: s.name_semester }))
              ]}
            />
          </label>

          {/* Segmented control to choose between selecting an existing subject or creating a new one */}
          <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={() => {
                setIsCreatingNewSubject(false);
                setSelectedGlobalSubjectId('');
                setForm(prev => ({
                  ...prev,
                  code_subject: '',
                  name_subject: '',
                  credit_units: 3
                }));
              }}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: '700',
                border: '1px solid',
                borderColor: !isCreatingNewSubject ? '#3b82f6' : '#e2e8f0',
                background: !isCreatingNewSubject ? '#eff6ff' : 'transparent',
                color: !isCreatingNewSubject ? '#1d4ed8' : '#64748b',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              Materia Existente
            </button>
            <button
              type="button"
              onClick={() => {
                setIsCreatingNewSubject(true);
                setSelectedGlobalSubjectId('');
                setForm(prev => ({
                  ...prev,
                  code_subject: '',
                  name_subject: '',
                  credit_units: 3
                }));
              }}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: '700',
                border: '1px solid',
                borderColor: isCreatingNewSubject ? '#3b82f6' : '#e2e8f0',
                background: isCreatingNewSubject ? '#eff6ff' : 'transparent',
                color: isCreatingNewSubject ? '#1d4ed8' : '#64748b',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              + Crear Nueva Materia
            </button>
          </div>

          {!isCreatingNewSubject ? (
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Buscar Materia Registrada</span>
              <CustomSelect
                value={selectedGlobalSubjectId}
                onChange={(value) => {
                  const id = value;
                  setSelectedGlobalSubjectId(id);
                  if (id) {
                    const sub = globalSubjects.find(s => String(s.id_subject) === String(id));
                    if (sub) {
                      setForm(prev => ({
                        ...prev,
                        code_subject: sub.code_subject || '',
                        name_subject: sub.name_subject || '',
                        credit_units: sub.credit_units || 3
                      }));
                    }
                  } else {
                    setForm(prev => ({
                      ...prev,
                      code_subject: '',
                      name_subject: '',
                      credit_units: 3
                    }));
                  }
                }}
                options={[
                  { value: '', label: 'Seleccione una materia registrada...' },
                  ...globalSubjects.map((sub) => ({ value: sub.id_subject, label: `${sub.name_subject} (${sub.code_subject})` }))
                ]}
              />
            </label>
          ) : (
            <div style={{ padding: '8px 12px', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #e2e8f0', fontSize: '0.78rem', color: '#475569' }}>
              ℹ️ Estás creando una materia nueva a nivel global. Al guardarla, se agregará a la base de datos y se asociará a este pensum.
            </div>
          )}

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>
              Código Base {!isCreatingNewSubject && '(Bloqueado)'}
            </span>
            <input
              className="form-input"
              maxLength={LIMITS.CODE_MAX}
              value={form.code_subject}
              onChange={(e) => setForm({ ...form, code_subject: sanitizeCode(e.target.value, LIMITS.CODE_MAX) })}
              placeholder={!isCreatingNewSubject && !selectedGlobalSubjectId ? "Seleccione una materia arriba..." : "Código único de la materia"}
              disabled={!isCreatingNewSubject}
              style={{ background: !isCreatingNewSubject ? '#f1f5f9' : '#ffffff', cursor: !isCreatingNewSubject ? 'not-allowed' : 'text' }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>
              Nombre {!isCreatingNewSubject && '(Bloqueado)'}
            </span>
            <input
              className="form-input"
              maxLength={LIMITS.TITLE_MAX}
              value={form.name_subject}
              onChange={(e) => setForm({ ...form, name_subject: sanitizeTitleText(e.target.value, LIMITS.TITLE_MAX) })}
              placeholder={!isCreatingNewSubject && !selectedGlobalSubjectId ? "Seleccione una materia arriba..." : "Nombre de la materia"}
              disabled={!isCreatingNewSubject}
              style={{ background: !isCreatingNewSubject ? '#f1f5f9' : '#ffffff', cursor: !isCreatingNewSubject ? 'not-allowed' : 'text' }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>
              Unidades de Crédito {!isCreatingNewSubject && '(Bloqueado)'}
            </span>
            <input
              className="form-input"
              inputMode="numeric"
              maxLength={2}
              value={form.credit_units}
              onChange={(e) => setForm({ ...form, credit_units: sanitizeIntRange(e.target.value, LIMITS.CREDITS_MIN, LIMITS.CREDITS_MAX) })}
              placeholder="1 a 10 créditos"
              disabled={!isCreatingNewSubject}
              style={{ background: !isCreatingNewSubject ? '#f1f5f9' : '#ffffff', cursor: !isCreatingNewSubject ? 'not-allowed' : 'text' }}
            />
          </label>

          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#475569', display: 'block', marginBottom: '8px' }}>
              Prelaciones / Prerrequisitos (Opcionales, máximo 3)
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Prerrequisito 1</span>
                <CustomSelect
                  value={form.id_prerequisite_1}
                  onChange={(value) => setForm({ ...form, id_prerequisite_1: value })}
                  options={optionsPrereq1}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Prerrequisito 2</span>
                <CustomSelect
                  value={form.id_prerequisite_2}
                  onChange={(value) => setForm({ ...form, id_prerequisite_2: value })}
                  options={optionsPrereq2}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>Prerrequisito 3</span>
                <CustomSelect
                  value={form.id_prerequisite_3}
                  onChange={(value) => setForm({ ...form, id_prerequisite_3: value })}
                  options={optionsPrereq3}
                />
              </label>
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL CREAR PENSUM */}
      <Modal
        open={pensumModalOpen}
        title="Crear nuevo Pensum"
        subtitle="Crea un plan de estudios para una carrera académica específica."
        onClose={() => setPensumModalOpen(false)}
        footer={
          <>
            <ActionButton variant="ghost" onClick={() => setPensumModalOpen(false)} disabled={submitting}>
              Cancelar
            </ActionButton>
            <ActionButton variant="accent" onClick={handleSavePensum} disabled={submitting}>
              {submitting ? 'Guardando...' : 'Guardar Pensum'}
            </ActionButton>
          </>
        }
      >
        <FormAlert error={pensumModalError} onDismiss={() => setPensumModalError('')} style={{ marginBottom: '14px' }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Carrera Asociada</span>
            <CustomSelect
              value={pensumForm.id_career}
              onChange={(value) => setPensumForm({ ...pensumForm, id_career: value })}
              options={[
                { value: '', label: 'Seleccione una carrera' },
                ...careers.map((c) => ({ value: c.id_career, label: `${c.name_career} (${c.code_career})` }))
              ]}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Nombre del Pensum</span>
            <input
              className="form-input"
              maxLength={LIMITS.TITLE_MAX}
              value={pensumForm.name_pensum}
              onChange={(e) => setPensumForm({ ...pensumForm, name_pensum: sanitizeTitleText(e.target.value, LIMITS.TITLE_MAX) })}
              placeholder="Ej: Pensum 2026"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Fecha de Resolución</span>
            <input
              className="form-input"
              type="date"
              max={new Date().toISOString().split('T')[0]}
              min="1970-01-01"
              value={pensumForm.resolution_date}
              onChange={(e) => setPensumForm({ ...pensumForm, resolution_date: e.target.value })}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Estado</span>
            <CustomSelect
              value={pensumForm.is_active ? 'true' : 'false'}
              onChange={(value) => setPensumForm({ ...pensumForm, is_active: value === 'true' })}
              options={[
                { value: 'true', label: 'Activo' },
                { value: 'false', label: 'Inactivo' }
              ]}
            />
          </label>
        </div>
      </Modal>
      {/* DIÁLOGO CONTRASEÑA */}
      {passwordDialog.open && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '16px', zIndex: 80,
          }}
        >
          <div
            style={{
              width: 'min(400px, 100%)', background: '#ffffff', border: '1px solid #dbe4f0',
              borderRadius: '22px', boxShadow: '0 30px 80px rgba(15, 23, 42, 0.28)',
              padding: '32px', textAlign: 'center', position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => { setPasswordDialog({ open: false, id: null }); setDeletePassword(''); }}
              style={{
                position: 'absolute', top: '14px', right: '14px', width: '36px', height: '36px',
                borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc',
                color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: '18px', fontWeight: 700
              }}
            >
              &times;
            </button>
            <div style={{
              width: '64px', height: '64px', borderRadius: '50%',
              background: '#fff1f2', display: 'flex', alignItems: 'center',
              justifyContent: 'center', margin: '0 auto 20px',
            }}>
              <AlertTriangle size={28} color="#b91c1c" />
            </div>
            <h3 style={{ margin: '0 0 12px', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
              Eliminar completamente
            </h3>
            <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: '0.95rem', lineHeight: 1.6 }}>
              Ingrese su contraseña de administrador para confirmar la eliminación definitiva de la materia.
            </p>
            <div style={{ position: 'relative', marginBottom: '20px' }}>
              <input
                className="form-input"
                type={showPassword ? 'text' : 'password'}
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Contraseña de administrador"
                autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter') executeFullDeleteWithPassword(); }}
                style={{ textAlign: 'center', paddingRight: '44px', width: '100%' }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: '#64748b', padding: '8px', display: 'flex',
                }}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <ActionButton variant="ghost" onClick={() => { setPasswordDialog({ open: false, id: null }); setDeletePassword(''); }}>
                Cancelar
              </ActionButton>
              <button
                type="button"
                onClick={executeFullDeleteWithPassword}
                disabled={!deletePassword}
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  borderRadius: '12px', padding: '11px 20px', fontFamily: 'var(--font-heading)',
                  fontSize: '0.85rem', fontWeight: 700, cursor: deletePassword ? 'pointer' : 'not-allowed',
                  transition: 'all 0.2s ease', opacity: deletePassword ? 1 : 0.5,
                  background: '#b91c1c', color: '#ffffff', border: '1px solid #b91c1c',
                }}
              >
                Confirmar y eliminar
              </button>
            </div>
          </div>
        </div>
      )}
      {deleteDialog.open && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '16px', zIndex: 70,
          }}
        >
          <div
            style={{
              width: 'min(440px, 100%)', background: '#ffffff', border: '1px solid #dbe4f0',
              borderRadius: '22px', boxShadow: '0 30px 80px rgba(15, 23, 42, 0.28)',
              padding: '32px', textAlign: 'center', position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => setDeleteDialog({ open: false, id: null, name: '', code: '' })}
              style={{
                position: 'absolute', top: '14px', right: '14px', width: '36px', height: '36px',
                borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc',
                color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: '18px', fontWeight: 700
              }}
            >
              &times;
            </button>
            <div style={{
              width: '64px', height: '64px', borderRadius: '50%',
              background: '#fff1f2', display: 'flex', alignItems: 'center',
              justifyContent: 'center', margin: '0 auto 20px',
            }}>
              <AlertTriangle size={28} color="#b91c1c" />
            </div>
            <h3 style={{ margin: '0 0 12px', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
              Eliminar materia
            </h3>
            <p style={{ margin: '0 0 8px', color: '#64748b', fontSize: '0.95rem', lineHeight: 1.6 }}>
              ¿Qué desea hacer con <strong>{deleteDialog.name}</strong> ({deleteDialog.code})?
            </p>
            <p style={{ margin: '0 0 28px', color: '#94a3b8', fontSize: '0.82rem' }}>
              Si solo la remueve del pensum, podrá volver a agregarla después.
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <ActionButton variant="ghost" onClick={() => setDeleteDialog({ open: false, id: null, name: '', code: '' })}>
                Cancelar
              </ActionButton>
              <ActionButton variant="accent" onClick={executeRemoveFromPensum}>
                Solo remover del pensum
              </ActionButton>
              <button
                type="button"
                onClick={executeDeleteCompletely}
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  borderRadius: '12px', padding: '11px 20px', fontFamily: 'var(--font-heading)',
                  fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s ease',
                  background: '#b91c1c', color: '#ffffff', border: '1px solid #b91c1c',
                }}
              >
                Eliminar completamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICACIÓN CENTRAL */}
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
              {notification.type === 'success' ? 'Eliminado' : 'Error'}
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
