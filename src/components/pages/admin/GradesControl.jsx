import React, { useMemo, useState, useEffect } from 'react';
import { Award, FilePenLine, ShieldCheck, Save } from 'lucide-react';
import { AdminPageShell, ActionButton, SectionCard, StatusBadge, CustomSelect, ConfirmDialog } from './AdminPageShell';
import api from '../../../services/api';
import { sanitizeGradeInput } from '../../../utils/validation';

export default function GradesControl() {
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [periods, setPeriods] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [allSections, setAllSections] = useState([]);
  const [allDetails, setAllDetails] = useState([]);
  const [allRegistrations, setAllRegistrations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [confirmClose, setConfirmClose] = useState(false);

  // Cargar períodos al montar y elegir el activo
  useEffect(() => {
    async function init() {
      try {
        const [perRes, detRes, regRes, userRes] = await Promise.all([
          api.get('/periods'),
          api.get('/registration-details'),
          api.get('/registrations?limit=200'),
          api.get('/users?limit=200')
        ]);
        const perList = Array.isArray(perRes.data) ? perRes.data : perRes;
        setPeriods(perList);
        setAllDetails((Array.isArray(detRes) ? detRes : (detRes?.data || [])));
        setAllRegistrations((Array.isArray(regRes) ? regRes : (regRes?.data || [])));
        setAllUsers((Array.isArray(userRes) ? userRes : (userRes?.data || [])));
        const active = perList.find(p => p.period_status === 'Activo') || perList[0];
        setSelectedPeriod(String(active?.id_period || ''));
      } catch (err) {
        console.error(err);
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
        setAllSections((Array.isArray(secRes) ? secRes : (secRes?.data || [])));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadSections();
  }, [selectedPeriod]);

  const [sectionId, setSectionId] = useState('');
  
  useEffect(() => {
    if (allSections.length > 0) {
      const currentStillValid = allSections.some(s => s.id_section === Number(sectionId));
      if (!currentStillValid) {
        setSectionId(String(allSections[0].id_section));
      }
    } else {
      setSectionId('');
    }
  }, [allSections, sectionId]);

  const selectedSection = useMemo(() => {
    return allSections.find(s => s.id_section === Number(sectionId)) || null;
  }, [allSections, sectionId]);

  const rawGrades = useMemo(() => {
    if (!selectedSection) return [];
    const details = allDetails.filter(d => d.id_section === selectedSection.id_section);
    return details.map(d => {
      const reg = allRegistrations.find(r => r.id_registration === d.id_registration);
      const studentUser = d.Registration?.Student?.User || reg?.Student?.User || allUsers.find(u => (u.Student?.id_student === reg?.id_student || u.id_student === reg?.id_student || u.id_user === reg?.Student?.id_user));
      
      const cedula = studentUser?.document_id || d.Registration?.Student?.User?.document_id || reg?.Student?.User?.document_id || 'Sin CI';
      const firstName = studentUser?.first_name || d.Registration?.Student?.User?.first_name || reg?.Student?.User?.first_name || '';
      const lastName = studentUser?.first_lastname || d.Registration?.Student?.User?.first_lastname || reg?.Student?.User?.first_lastname || '';
      const fullName = `${firstName} ${lastName}`.trim();
      
      return {
        id: d.id_detail,
        cedula: cedula,
        name: fullName || 'Desconocido',
        c1: Number(d.corte_1) || 0,
        c2: Number(d.corte_2) || 0,
        c3: Number(d.corte_3) || 0,
        c4: Number(d.corte_4) || 0,
        final: Number(d.final_note) || 0,
        status: d.subject_status,
        grade_status: d.grade_status
      };
    });
  }, [selectedSection, allDetails, allRegistrations, allUsers]);

  const [grades, setGrades] = useState([]);

  useEffect(() => {
    setGrades(rawGrades);
  }, [rawGrades]);

  const isClosed = grades.length > 0 && grades[0].grade_status === 'Confirmada';
  const isPeriodActive = selectedSection?.AcademicPeriod?.period_status === 'Activo';

  const updateGrade = (detailId, index, value) => {
    if (isClosed || !isPeriodActive) return;
    const sanitized = sanitizeGradeInput(value);
    setGrades((currentGrades) => currentGrades.map((student) => {
      if (student.id !== detailId) return student;
      const mapped = { ...student };
      if (index === 0) mapped.c1 = sanitized;
      if (index === 1) mapped.c2 = sanitized;
      if (index === 2) mapped.c3 = sanitized;
      if (index === 3) mapped.c4 = sanitized;
      
      const n1 = Number(mapped.c1) || 0;
      const n2 = Number(mapped.c2) || 0;
      const n3 = Number(mapped.c3) || 0;
      const n4 = Number(mapped.c4) || 0;
      mapped.final = (n1 + n2 + n3 + n4) / 4;
      return mapped;
    }));
  };

  const handleSaveGrades = async () => {
    if (!selectedSection) return;
    try {
      setIsSaving(true);
      await Promise.all(grades.map(r => {
        const c1 = Math.max(0, Math.min(20, Number(r.c1) || 0));
        const c2 = Math.max(0, Math.min(20, Number(r.c2) || 0));
        const c3 = Math.max(0, Math.min(20, Number(r.c3) || 0));
        const c4 = Math.max(0, Math.min(20, Number(r.c4) || 0));
        const finalNote = (c1 + c2 + c3 + c4) / 4;

        let status = 'Cursando';
        if (finalNote >= 9.5) status = 'Aprobado'; // Simplified criteria
        else status = 'Reprobado';

        return api.put(`/registration-details/${r.id}`, {
          corte_1: c1,
          corte_2: c2,
          corte_3: c3,
          corte_4: c4,
          final_note: finalNote,
          subject_status: status
        });
      }));
      alert('Notas actualizadas correctamente en la base de datos.');
      const detRes = await api.get('/registration-details');
      setAllDetails((Array.isArray(detRes) ? detRes : detRes?.data));
    } catch(err) {
      console.error(err);
      alert('Error al guardar notas.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCloseActa = async () => {
    if (!selectedSection) return;
    if (grades.length === 0) {
      alert('No hay estudiantes inscritos en esta sección.');
      return;
    }
    setConfirmClose(true);
  };

  const executeCloseActa = async () => {
    setConfirmClose(false);
    try {
      setIsSaving(true);
      await Promise.all(grades.map(r => 
        api.put(`/registration-details/${r.id}`, { grade_status: 'Confirmada' })
      ));
      alert('Acta cerrada exitosamente.');
      const detRes = await api.get('/registration-details');
      setAllDetails((Array.isArray(detRes) ? detRes : detRes?.data));
    } catch(err) {
      console.error(err);
      alert('Error cerrando acta.');
    } finally {
      setIsSaving(false);
    }
  };

  const avgFinal = grades.length > 0 ? (grades.reduce((acc, g) => acc + Number(g.final), 0) / grades.length).toFixed(1) : 0;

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
      title="Evaluaciones por sección y materia"
      subtitle="Corrige notas de manera administrativa, revisa promedios y cierra actas de forma definitiva en el sistema."
      metrics={[
        { label: 'Sección seleccionada', value: selectedSection?.section_code || '--', hint: selectedSection?.Subject?.name_subject || 'Ninguna', icon: Award, tone: 'primary' },
        { label: 'Estudiantes', value: grades.length, hint: 'Matrícula actual registrada', icon: FilePenLine, tone: 'info' },
        { label: 'Promedio del grupo', value: avgFinal, hint: 'Resultado general de la sección', icon: ShieldCheck, tone: 'success' }
      ]}
    >
      <SectionCard title="Seleccionar sección y materia" description="El control combina datos de curso con una vista compacta del acta conectada a la base de datos real.">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '14px', maxWidth: '900px' }}>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Período Académico</span>
            <CustomSelect
              value={selectedPeriod}
              onChange={(val) => { setSelectedPeriod(String(val)); setSectionId(''); }}
              options={periods.map(p => ({ value: String(p.id_period), label: p.name_period }))}
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Sección</span>
            <CustomSelect
              value={sectionId}
              onChange={(val) => setSectionId(String(val))}
              options={allSections.map((sec) => ({
                value: String(sec.id_section),
                label: `${sec.section_code} - ${sec.Subject?.name_subject}`
              }))}
            />
          </label>
           <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '24px', flexWrap: 'wrap' }}>
             <StatusBadge tone={isClosed ? 'neutral' : 'success'}>
                {isClosed ? 'ACTA CERRADA (SOLO LECTURA)' : 'ACTA ABIERTA (EDICIÓN HABILITADA)'}
             </StatusBadge>
             {!isPeriodActive && (
               <StatusBadge tone="danger">
                 {selectedSection?.AcademicPeriod?.period_status === 'Culminado'
                   ? 'PERÍODO CULMINADO (SOLO LECTURA)'
                   : 'PERÍODO NO ACTIVO (SOLO LECTURA)'}
               </StatusBadge>
             )}
           </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Libro de calificaciones"
        description={!isPeriodActive ? (selectedSection?.AcademicPeriod?.period_status === 'Culminado' ? 'Período culminado — solo lectura.' : 'Período no activo — solo lectura.') : 'Edición en línea de cortes parciales y nota final.'}
      >
        {grades.length === 0 ? (
           <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>No hay alumnos inscritos en esta sección.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {grades.map((student) => (
              <article key={student.id} style={{ border: '1px solid #e2e8f0', borderRadius: '16px', padding: '16px', display: 'grid', gap: '14px', background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <strong style={{ color: '#0f172a' }}>{student.name}</strong>
                    <span style={{ color: '#64748b', fontSize: '0.84rem' }}>{student.cedula}</span>
                  </div>
                  <StatusBadge tone={student.final >= 9.5 ? 'success' : student.final >= 6.5 ? 'warning' : 'danger'}>{student.final >= 9.5 ? 'Aprobado' : 'En riesgo'}</StatusBadge>
                </div>
                <div className="grades-input-grid">
                  <label className="form-group" style={{ marginBottom: 0 }}>
                    <span className="form-label">Corte 1 (0–20)</span>
                    <input className="form-input" inputMode="decimal" maxLength={5} disabled={isClosed || !isPeriodActive} value={student.c1} onChange={(e) => updateGrade(student.id, 0, e.target.value)} />
                  </label>
                  <label className="form-group" style={{ marginBottom: 0 }}>
                    <span className="form-label">Corte 2 (0–20)</span>
                    <input className="form-input" inputMode="decimal" maxLength={5} disabled={isClosed || !isPeriodActive} value={student.c2} onChange={(e) => updateGrade(student.id, 1, e.target.value)} />
                  </label>
                  <label className="form-group" style={{ marginBottom: 0 }}>
                    <span className="form-label">Corte 3 (0–20)</span>
                    <input className="form-input" inputMode="decimal" maxLength={5} disabled={isClosed || !isPeriodActive} value={student.c3} onChange={(e) => updateGrade(student.id, 2, e.target.value)} />
                  </label>
                  <label className="form-group" style={{ marginBottom: 0 }}>
                    <span className="form-label">Corte 4 (0–20)</span>
                    <input className="form-input" inputMode="decimal" maxLength={5} disabled={isClosed || !isPeriodActive} value={student.c4} onChange={(e) => updateGrade(student.id, 3, e.target.value)} />
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                    <span className="form-label">Final</span>
                    <div style={{ height: '46px', display: 'flex', alignItems: 'center', padding: '0 14px', borderRadius: '12px', background: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 800, color: '#051124' }}>{student.final.toFixed(1)}</div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '18px' }}>
          <ActionButton variant="primary" onClick={handleSaveGrades} disabled={isClosed || !isPeriodActive || isSaving || grades.length === 0}>
            <Save size={16} /> {isSaving ? 'Guardando...' : 'Guardar Notas'}
          </ActionButton>
          <ActionButton variant="accent" onClick={handleCloseActa} disabled={isClosed || !isPeriodActive || isSaving || grades.length === 0}>Cerrar acta</ActionButton>
        </div>
      </SectionCard>
      <ConfirmDialog
        open={confirmClose}
        title="Cerrar acta"
        message="Al cerrar el acta se bloqueará la edición para docentes y administradores. ¿Deseas continuar?"
        confirmText="Cerrar acta"
        variant="accent"
        onConfirm={executeCloseActa}
        onCancel={() => setConfirmClose(false)}
      />
    </AdminPageShell>
  );
}
