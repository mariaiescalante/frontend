import { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, School, BookOpenCheck, Plus, Trash2, AlertTriangle, Eye, EyeOff, CheckCircle2, ChevronDown, RotateCcw } from 'lucide-react';
import { AdminPageShell, ActionButton, Modal, SectionCard, StatusBadge, fieldStyle, ProgressBar, CustomSelect, FormAlert, Pagination } from './AdminPageShell';
import api from '../../../services/api';
import {
  LIMITS,
  sanitizeCode,
  sanitizeLettersOnly,
  validateCodeField,
  validateCareerTerms
} from '../../../utils/validation';

const mapCareer = (c) => ({
  id: c.id_career,
  code: c.code_career,
  name: c.name_career,
  semesters: Number(c.total_semesters || 0),
  regime: c.academic_regime || 'Semestral',
  status: c.is_active ? 'Activa' : 'Inactiva',
  credits: Number(c.total_credits || 0),
  subjects: Number(c.total_subjects || 0),
  studentsCount: Number(c.students_count || 0),
  pensumsCount: Number(c.pensums_count || 0),
  activePensumName: c.active_pensum_name || null,
  coveredSemesters: Number(c.covered_semesters || 0),
  pensumProgress: Number(c.pensum_progress || 0)
});

const ITEMS_PER_PAGE = 6;

export default function CareersManagement() {
  const navigate = useNavigate();
  const [careers, setCareers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [regimeFilter, setRegimeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todas');
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedCareers, setExpandedCareers] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCareer, setEditingCareer] = useState(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteModal, setDeleteModal] = useState({ open: false, career: null });
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [form, setForm] = useState({
    code_career: '',
    name_career: '',
    total_semesters: 8,
    academic_regime: 'Semestral',
    is_active: true
  });

  const loadCareers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/careers');
      const rawCareers = Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : []);
      setCareers(rawCareers.map(mapCareer));
    } catch (err) {
      console.error('Error fetching careers:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const res = await api.get('/careers');
        if (cancelled) return;
        const rawCareers = Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : []);
        setCareers(rawCareers.map(mapCareer));
      } catch (err) {
        if (!cancelled) console.error('Error fetching careers:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleCareers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return careers.filter((career) => {
      if (regimeFilter !== 'Todos' && career.regime !== regimeFilter) return false;
      if (statusFilter !== 'Todas' && career.status !== statusFilter) return false;
      if (!q) return true;
      return `${career.code} ${career.name} ${career.regime} ${career.activePensumName || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [careers, query, regimeFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(visibleCareers.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedCareers = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return visibleCareers.slice(start, start + ITEMS_PER_PAGE);
  }, [visibleCareers, safePage]);

  const pageRangeStart = visibleCareers.length === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1;
  const pageRangeEnd = Math.min(safePage * ITEMS_PER_PAGE, visibleCareers.length);

  const hasActiveFilters = query.trim() !== '' || regimeFilter !== 'Todos' || statusFilter !== 'Todas';

  const handleResetFilters = () => {
    setQuery('');
    setRegimeFilter('Todos');
    setStatusFilter('Todas');
    setCurrentPage(1);
    setExpandedCareers({});
  };

  const allPageExpanded =
    paginatedCareers.length > 0 &&
    paginatedCareers.every((c) => Boolean(expandedCareers[c.id]));

  const toggleCareerCard = (careerId) => {
    setExpandedCareers((prev) => ({
      ...prev,
      [careerId]: !prev[careerId]
    }));
  };

  const handleToggleExpandAllPage = () => {
    if (allPageExpanded) {
      setExpandedCareers({});
    } else {
      const next = {};
      paginatedCareers.forEach((c) => {
        next[c.id] = true;
      });
      setExpandedCareers(next);
    }
  };

  const handleNewCareer = () => {
    setEditingCareer(null);
    setFormError('');
    setForm({
      code_career: '',
      name_career: '',
      total_semesters: 8,
      academic_regime: 'Semestral',
      is_active: true
    });
    setModalOpen(true);
  };

  const handleEditCareer = (career) => {
    const regime = career.regime || 'Semestral';
    const defaultTerms = regime === 'Trimestral' ? 12 : ([8, 12].includes(Number(career.semesters)) ? Number(career.semesters) : 8);
    setEditingCareer(career);
    setFormError('');
    setForm({
      code_career: career.code,
      name_career: career.name,
      total_semesters: defaultTerms,
      academic_regime: regime,
      is_active: career.status === 'Activa'
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      setFormError('');
      const codeErr = validateCodeField(form.code_career, 'El código de la carrera');
      if (codeErr) {
        setFormError(codeErr);
        return;
      }

      const cleanName = form.name_career.trim();
      if (cleanName.length < LIMITS.TITLE_MIN || cleanName.length > LIMITS.CAREER_NAME_MAX) {
        setFormError(`El nombre de la carrera debe tener entre ${LIMITS.TITLE_MIN} y ${LIMITS.CAREER_NAME_MAX} letras.`);
        return;
      }

      const termsErr = validateCareerTerms(form.total_semesters, form.academic_regime || 'Semestral');
      if (termsErr) {
        setFormError(termsErr);
        return;
      }

      const cleanCode = form.code_career.trim().toUpperCase();
      const normalizeText = (text) => (text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

      const duplicateCode = careers.some(c => 
        (!editingCareer || c.id !== editingCareer.id) &&
        (c.code || '').trim().toUpperCase() === cleanCode
      );
      if (duplicateCode) {
        setFormError('Ya existe una carrera registrada con este código.');
        return;
      }

      const duplicateName = careers.some(c => 
        (!editingCareer || c.id !== editingCareer.id) &&
        normalizeText(c.name) === normalizeText(cleanName)
      );
      if (duplicateName) {
        setFormError('Ya existe una carrera registrada con este nombre.');
        return;
      }

      const payload = {
        code_career: form.code_career.trim().toUpperCase(),
        name_career: cleanName,
        total_semesters: Number(form.total_semesters),
        academic_regime: form.academic_regime || 'Semestral',
        is_active: form.is_active
      };

      setSubmitting(true);
      if (editingCareer) {
        await api.put(`/careers/${editingCareer.id}`, payload);
      } else {
        await api.post('/careers', payload);
      }

      setModalOpen(false);
      loadCareers();
    } catch (err) {
      console.error('Error saving career:', err);
      setFormError(err.parsed || err.message || 'Error al guardar la carrera');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDelete = (career) => {
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteError('');
    setDeleteModal({ open: true, career });
  };

  const handleCloseDelete = () => {
    if (deleting) return;
    setDeleteModal({ open: false, career: null });
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    const targetCareer = deleteModal.career;
    if (!targetCareer || deleting) return;

    if (!deletePassword.trim()) {
      setDeleteError('Debe ingresar su contraseña para confirmar la eliminación.');
      return;
    }

    try {
      setDeleting(true);
      setDeleteError('');
      await api.post(`/careers/${targetCareer.id}/delete`, { password: deletePassword });
      setDeleteModal({ open: false, career: null });
      setDeletePassword('');
      setShowDeletePassword(false);
      setFeedback(`Carrera "${targetCareer.name}" (${targetCareer.code}) eliminada correctamente.`);
      await loadCareers();
    } catch (err) {
      console.error('Error deleting career:', err);
      setDeleteError(err?.data?.message || err?.message || 'No se pudo eliminar la carrera.');
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = careers.filter(c => c.status === 'Activa').length;
  const totalSubjectsAll = careers.reduce((acc, c) => acc + c.subjects, 0);
  const avgCredits = careers.length > 0 
    ? Math.round(careers.reduce((acc, c) => acc + c.credits, 0) / careers.length)
    : 0;
  const updatesCount = careers.filter(c => c.status !== 'Activa').length;

  if (loading) {
    return (
      <AdminPageShell
        eyebrow="Gestión de carreras"
        title="Carreras"
        subtitle="Cargando el catálogo académico..."
        metrics={[
          { label: 'Carreras activas', value: '...', hint: 'Cargando...', icon: School, tone: 'primary' },
          { label: 'Créditos promedio', value: '...', hint: 'Cargando...', icon: BookOpenCheck, tone: 'info' },
          { label: 'Inactivas', value: '...', hint: 'Cargando...', icon: BookOpenCheck, tone: 'warning' }
        ]}
      >
        <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
          <span>Cargando carreras desde el servidor...</span>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      eyebrow="Gestión de carreras"
      title="Gestión de carreras universitarias"
      subtitle="Catálogo de carreras con indicadores y opciones para editar la oferta académica."
      actions={
        <ActionButton variant="accent" onClick={handleNewCareer}>
          <Plus size={16} /> Nueva carrera
        </ActionButton>
      }
      metrics={[
        { label: 'Carreras activas', value: activeCount.toString(), hint: `${careers.length} programas totales`, icon: School, tone: 'primary' },
        { label: 'Créditos promedio', value: avgCredits.toString(), hint: `${totalSubjectsAll} materias cargadas en pensum`, icon: BookOpenCheck, tone: 'info' },
        { label: 'Inactivas', value: updatesCount.toString(), hint: 'Programas inactivos en catálogo', icon: BookOpenCheck, tone: 'warning' }
      ]}
    >
      {feedback && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '14px 18px',
            borderRadius: '14px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#166534',
            fontSize: '0.9rem',
            fontWeight: 600
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={18} />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            style={{ background: 'none', border: 'none', color: '#166534', cursor: 'pointer', fontSize: '18px', fontWeight: 700, lineHeight: 1 }}
          >
            &times;
          </button>
        </div>
      )}

      <SectionCard
        title="Filtros de carreras"
        description="Filtra por régimen, estado o busca por código, nombre o pensum para ubicar un programa con rapidez."
        actions={
          hasActiveFilters ? (
            <ActionButton variant="ghost" icon={RotateCcw} onClick={handleResetFilters}>
              Limpiar filtros
            </ActionButton>
          ) : null
        }
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '12px' }}>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Buscar carrera</span>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '14px', top: '14px', color: '#94a3b8', pointerEvents: 'none' }} />
              <input
                type="search"
                name="career-search-query"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Código, nombre o pensum"
                style={{ ...fieldStyle, minHeight: '44px', lineHeight: 1.2, paddingLeft: '42px' }}
              />
            </div>
          </label>

          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Régimen académico</span>
            <CustomSelect
              value={regimeFilter}
              onChange={(value) => {
                setRegimeFilter(String(value));
                setCurrentPage(1);
                setExpandedCareers({});
              }}
              options={[
                { value: 'Todos', label: 'Todos los regímenes' },
                { value: 'Semestral', label: 'Semestral' },
                { value: 'Trimestral', label: 'Trimestral' }
              ]}
            />
          </label>

          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Estado</span>
            <CustomSelect
              value={statusFilter}
              onChange={(value) => {
                setStatusFilter(String(value));
                setCurrentPage(1);
                setExpandedCareers({});
              }}
              options={[
                { value: 'Todas', label: 'Todos los estados' },
                { value: 'Activa', label: 'Activas' },
                { value: 'Inactiva', label: 'Inactivas' }
              ]}
            />
          </label>
        </div>
      </SectionCard>

      <div>
        {visibleCareers.length > 0 && (
          <div className="sections-cards-toolbar">
            <span style={{ fontSize: '0.84rem', color: '#64748b', fontWeight: 600 }}>
              Mostrando <strong style={{ color: '#0f172a' }}>{pageRangeStart}–{pageRangeEnd}</strong> de{' '}
              <strong style={{ color: '#0f172a' }}>{visibleCareers.length}</strong>{' '}
              {visibleCareers.length === 1 ? 'carrera' : 'carreras'}
            </span>
            {paginatedCareers.length > 1 && (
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

        {visibleCareers.length === 0 ? (
          <div style={{ padding: '42px 20px', textAlign: 'center', color: '#64748b', background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: '16px' }}>
            No se encontraron carreras con los filtros aplicados.
          </div>
        ) : (
          <section className="sections-cards-grid">
            {paginatedCareers.map((career) => {
              const isExpanded = Boolean(expandedCareers[career.id]);
              return (
                <article
                  key={career.id || career.code}
                  className={`section-card-item${isExpanded ? ' is-expanded' : ''}`}
                >
                  <button
                    type="button"
                    className="section-card-header-btn"
                    aria-expanded={isExpanded}
                    onClick={() => toggleCareerCard(career.id)}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <StatusBadge tone={career.status === 'Activa' ? 'success' : 'warning'}>{career.status}</StatusBadge>
                        <StatusBadge tone={career.regime === 'Trimestral' ? 'accent' : 'info'}>{career.regime}</StatusBadge>
                      </div>
                      <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
                        {career.name}
                      </h3>

                      {/* Introducción compacta en móvil */}
                      <div className="section-card-mobile-preview">
                        <span style={{ color: '#051124', fontWeight: 700 }}>{career.code}</span>
                        <span>·</span>
                        <span>{career.studentsCount} est.</span>
                        <span>·</span>
                        <span>{career.subjects} materias</span>
                      </div>

                      {/* Subtítulo pensum visible en escritorio */}
                      <p className="section-card-desktop-meta" style={{ margin: 0, color: '#64748b', fontSize: '0.88rem' }}>
                        {career.activePensumName ? career.activePensumName : 'Sin pensum registrado'}
                      </p>
                    </div>

                    <div className="section-card-desktop-icon">
                      <School size={20} />
                    </div>
                    <span className="section-card-chevron" aria-hidden="true">
                      <ChevronDown size={16} />
                    </span>
                  </button>

                  <div className="section-card-details">
                    <div className="section-card-mobile-only-meta">
                      <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        Pensum: <strong style={{ color: '#0f172a' }}>{career.activePensumName ? career.activePensumName : 'Sin pensum registrado'}</strong>
                      </span>
                    </div>

                    <div className="section-card-info-grid">
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.08em' }}>Código</span>
                        <strong style={{ color: '#0f172a' }}>{career.code}</strong>
                      </div>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.08em' }}>Estudiantes</span>
                        <strong style={{ color: '#0f172a' }}>
                          {career.studentsCount} {career.studentsCount === 1 ? 'registrado' : 'registrados'}
                        </strong>
                      </div>
                    </div>

                    <div className="career-stats-grid">
                      <div>
                        <p style={{ margin: '0 0 6px', color: '#64748b', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase' }}>Créditos</p>
                        <strong>{career.credits}</strong>
                      </div>
                      <div>
                        <p style={{ margin: '0 0 6px', color: '#64748b', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase' }}>
                          {career.regime === 'Trimestral' ? 'Trimestres' : 'Semestres'}
                        </p>
                        <strong>{career.semesters}</strong>
                      </div>
                      <div>
                        <p style={{ margin: '0 0 6px', color: '#64748b', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase' }}>Materias</p>
                        <strong>{career.subjects}</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <span style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 600 }}>Cobertura del pensum</span>
                        <span style={{ color: '#475569', fontSize: '0.78rem', fontWeight: 700 }}>
                          {career.coveredSemesters}/{career.semesters} {career.regime === 'Trimestral' ? 'trimestres' : 'semestres'}
                        </span>
                      </div>
                      <ProgressBar value={career.pensumProgress} tone={career.status === 'Activa' ? 'primary' : 'warning'} />
                    </div>

                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: 'auto' }}>
                      <ActionButton variant="secondary" onClick={() => handleEditCareer(career)}>Editar</ActionButton>
                      <ActionButton variant="ghost" onClick={() => navigate(`/admin/pensum?career=${career.code}`)}>Ver pensum</ActionButton>
                      <ActionButton variant="danger" icon={Trash2} onClick={() => handleOpenDelete(career)}>Eliminar</ActionButton>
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
            setExpandedCareers({});
          }}
        />
      </div>

      <Modal
        open={modalOpen}
        title={editingCareer ? 'Editar carrera' : 'Crear carrera'}
        subtitle="Completa los campos para actualizar la oferta académica del sistema."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <ActionButton variant="ghost" onClick={() => setModalOpen(false)} disabled={submitting}>Cancelar</ActionButton>
            <ActionButton variant="accent" onClick={handleSave} loading={submitting}>
              {submitting ? 'Guardando...' : 'Guardar carrera'}
            </ActionButton>
          </>
        }
      >
        {formError && (
          <FormAlert error={formError} onDismiss={() => setFormError('')} style={{ marginBottom: '14px' }} />
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Código de la Carrera</span>
            <input
              className="form-input"
              maxLength={LIMITS.CODE_MAX}
              value={form.code_career}
              onChange={e => setForm({ ...form, code_career: sanitizeCode(e.target.value, LIMITS.CODE_MAX) })}
              placeholder="Código (ej: ING-SIS)"
              disabled={!!editingCareer}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Nombre</span>
            <input
              className="form-input"
              maxLength={LIMITS.CAREER_NAME_MAX}
              value={form.name_career}
              onChange={e => setForm({ ...form, name_career: sanitizeLettersOnly(e.target.value, LIMITS.CAREER_NAME_MAX) })}
              placeholder="Nombre (ej: Ingeniería en Sistemas)"
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Régimen Académico</span>
            <CustomSelect
              value={form.academic_regime}
              onChange={value => setForm({
                ...form,
                academic_regime: value,
                total_semesters: value === 'Trimestral' ? 12 : ([8, 12].includes(Number(form.total_semesters)) ? Number(form.total_semesters) : 8)
              })}
              options={[
                { value: 'Semestral', label: 'Semestral' },
                { value: 'Trimestral', label: 'Trimestral' }
              ]}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>
              {form.academic_regime === 'Trimestral' ? 'Cantidad de Trimestres' : 'Cantidad de Semestres'}
            </span>
            <CustomSelect
              value={String(form.total_semesters)}
              onChange={value => setForm({ ...form, total_semesters: Number(value) })}
              options={
                form.academic_regime === 'Trimestral'
                  ? [{ value: '12', label: '12 Trimestres' }]
                  : [
                      { value: '8', label: '8 Semestres' },
                      { value: '12', label: '12 Semestres' }
                    ]
              }
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: 'span 2' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>Estado</span>
            <CustomSelect
              value={form.is_active ? 'true' : 'false'}
              onChange={value => setForm({...form, is_active: value === 'true'})}
              options={[
                { value: 'true', label: 'Activa' },
                { value: 'false', label: 'Inactiva' }
              ]}
            />
          </label>
        </div>
      </Modal>

      {deleteModal.open && deleteModal.career && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 80
          }}
        >
          <div
            style={{
              width: 'min(430px, 100%)',
              background: '#ffffff',
              border: '1px solid #dbe4f0',
              borderRadius: '22px',
              boxShadow: '0 30px 80px rgba(15, 23, 42, 0.28)',
              padding: '32px',
              textAlign: 'center',
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Cerrar"
              onClick={handleCloseDelete}
              disabled={deleting}
              style={{
                position: 'absolute',
                top: '14px',
                right: '14px',
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                color: '#475569',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: deleting ? 'not-allowed' : 'pointer',
                fontSize: '18px',
                fontWeight: 700
              }}
            >
              &times;
            </button>

            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: '#fff1f2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 18px'
              }}
            >
              <AlertTriangle size={28} color="#b91c1c" />
            </div>

            <h3 style={{ margin: '0 0 10px', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
              Eliminar carrera
            </h3>
            <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: '0.92rem', lineHeight: 1.55 }}>
              ¿Seguro que deseas eliminar permanentemente la carrera{' '}
              <strong style={{ color: '#0f172a' }}>{deleteModal.career.name}</strong>{' '}
              ({deleteModal.career.code})? Ingresa tu contraseña para confirmar.
            </p>

            {deleteError && (
              <div
                style={{
                  marginBottom: '16px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  textAlign: 'left',
                  lineHeight: 1.45
                }}
              >
                {deleteError}
              </div>
            )}

            <form
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
            >
              <div style={{ position: 'relative', marginBottom: '22px' }}>
                <input
                  className="form-input"
                  type="text"
                  name="confirm-career-delete-secret"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  aria-label="Contraseña de administrador"
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    if (deleteError) setDeleteError('');
                  }}
                  placeholder="Contraseña de administrador"
                  autoFocus
                  disabled={deleting}
                  style={{
                    textAlign: 'center',
                    paddingRight: '44px',
                    width: '100%',
                    WebkitTextSecurity: showDeletePassword ? 'none' : 'disc'
                  }}
                />
                <button
                  type="button"
                  aria-label={showDeletePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowDeletePassword((prev) => !prev)}
                  disabled={deleting}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    padding: '8px',
                    display: 'flex'
                  }}
                >
                  {showDeletePassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                <ActionButton variant="ghost" onClick={handleCloseDelete} disabled={deleting}>
                  Cancelar
                </ActionButton>
                <ActionButton
                  type="submit"
                  variant="danger"
                  loading={deleting}
                  disabled={!deletePassword.trim() || deleting}
                  style={{
                    background: '#b91c1c',
                    color: '#ffffff',
                    border: '1px solid #b91c1c'
                  }}
                >
                  {deleting ? 'Eliminando...' : 'Confirmar y eliminar'}
                </ActionButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminPageShell>
  );
}
