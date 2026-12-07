import { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, AlertCircle } from 'lucide-react';
import { AdminPageShell, SectionCard, StatusBadge, CustomSelect } from '../admin/AdminPageShell';
import TeacherAvailabilityEditor from './TeacherAvailabilityEditor';
import api from '../../../services/api';
import useAuth from '../../../hooks/useAuth';

export default function TeacherAvailability() {
  const { user } = useAuth();
  const [teacherId, setTeacherId] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [assignedSections, setAssignedSections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const [perRes, teachersRes] = await Promise.all([
          api.get('/periods'),
          api.get('/teachers')
        ]);
        if (cancelled) return;

        const rawPeriods = Array.isArray(perRes?.data) ? perRes.data : (Array.isArray(perRes) ? perRes : []);
        const rawTeachers = Array.isArray(teachersRes?.data) ? teachersRes.data : (Array.isArray(teachersRes) ? teachersRes : []);

        setPeriods(rawPeriods);
        const active = rawPeriods.find((p) => p.period_status === 'Activo') || rawPeriods[0];
        if (active) setSelectedPeriodId(String(active.id_period));

        const directTeacherId = user.id_teacher || user.Teacher?.id_teacher || user.teacher?.id_teacher;
        if (directTeacherId) {
          setTeacherId(Number(directTeacherId));
        } else {
          const matched = rawTeachers.find(
            (t) =>
              String(t.id_user) === String(user.id_user || user.id) ||
              (t.User?.email && user.email && t.User.email.toLowerCase() === user.email.toLowerCase())
          );
          if (matched) setTeacherId(Number(matched.id_teacher));
        }
      } catch (err) {
        if (!cancelled) console.error('Error initializing teacher availability page:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!teacherId || !selectedPeriodId) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const secRes = await api.get(`/sections?id_period=${selectedPeriodId}`);
        if (cancelled) return;
        const list = Array.isArray(secRes?.data) ? secRes.data : (Array.isArray(secRes) ? secRes : []);
        setAssignedSections(list.filter((s) => Number(s.id_teacher) === Number(teacherId)));
      } catch (err) {
        if (!cancelled) console.error('Error loading teacher sections:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [teacherId, selectedPeriodId]);

  const selectedPeriodObj = useMemo(
    () => periods.find((p) => String(p.id_period) === String(selectedPeriodId)) || null,
    [periods, selectedPeriodId]
  );

  const isReadOnly = selectedPeriodObj?.period_status === 'Culminado';

  if (loading) {
    return (
      <AdminPageShell
        eyebrow="Portal Docente"
        title="Mi Disponibilidad Horaria"
        subtitle="Cargando períodos académicos y horario..."
      >
        <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>
          Cargando información...
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      eyebrow="Portal Docente"
      title="Mi Disponibilidad Horaria"
      subtitle="Indica tus días y bloques disponibles por período académico para facilitar la asignación de secciones sin choques."
      metrics={[
        { label: 'Período seleccionado', value: selectedPeriodObj?.name_period || '—', hint: selectedPeriodObj?.period_type || 'Académico', icon: Calendar, tone: 'primary' },
        { label: 'Secciones asignadas', value: `${assignedSections.length}`, hint: 'En el período seleccionado', icon: Clock, tone: 'info' }
      ]}
    >
      {/* Selector de Período */}
      <div style={{ marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px 16px' }}>
        <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.88rem' }}>Período académico:</span>
        <div style={{ flex: '1 1 220px', maxWidth: '340px', minWidth: 0 }}>
          <CustomSelect
            value={selectedPeriodId}
            onChange={(val) => setSelectedPeriodId(String(val))}
            options={periods.map((p) => ({
              value: String(p.id_period),
              label: `${p.name_period} • ${p.period_type || 'Semestral'} (${p.period_status})`
            }))}
          />
        </div>
        {selectedPeriodObj && (
          <StatusBadge tone={selectedPeriodObj.period_status === 'Activo' ? 'success' : (isReadOnly ? 'danger' : 'warning')}>
            {selectedPeriodObj.period_status}
          </StatusBadge>
        )}
      </div>

      {isReadOnly && (
        <div style={{ padding: '12px 14px', marginBottom: '16px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', color: '#92400e', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>Este período ya está <strong>Culminado</strong>; tu disponibilidad se muestra en modo solo lectura.</span>
        </div>
      )}

      {!teacherId ? (
        <SectionCard title="Perfil docente no vinculado" description="Tu cuenta no tiene un registro de docente asociado en el sistema.">
          <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem' }}>
            Comunícate con el administrador del sistema para vincular tu perfil docente.
          </p>
        </SectionCard>
      ) : (
        <SectionCard
          title={`Bloques disponibles — ${selectedPeriodObj?.name_period || ''}`}
          description="Marca los bloques en verde en los que puedes dictar clases. También puedes tocar el nombre de un día para seleccionarlo completo."
        >
          <TeacherAvailabilityEditor
            teacherId={teacherId}
            periodId={selectedPeriodId}
            periodName={selectedPeriodObj?.name_period || ''}
            readOnly={isReadOnly}
            assignedSections={assignedSections}
          />
        </SectionCard>
      )}
    </AdminPageShell>
  );
}
