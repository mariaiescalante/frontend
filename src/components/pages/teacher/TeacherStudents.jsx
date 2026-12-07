import { useMemo, useState, useEffect } from 'react';
import {
  Search,
  Users,
  Save,
  FileSpreadsheet,
  Printer,
  CheckCircle2,
  XCircle,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Eye
} from 'lucide-react';
import {
  ActionButton,
  AdminPageShell,
  SectionCard,
  StatusBadge,
  CustomSelect,
  Modal
} from '../admin/AdminPageShell';
import api from '../../../services/api';
import useAuth from '../../../hooks/useAuth';
import { logoBase64 } from '../../../assets/logoConstant';
import { LIMITS, sanitizeGradeInput, sanitizeTitleText } from '../../../utils/validation';

const CUTS = ['c1', 'c2', 'c3', 'c4'];

function formatStoredGrade(val) {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  if (!Number.isFinite(num) || num === 0) return '';
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

function computeAverage(grades) {
  const values = CUTS
    .map((cut) => grades[cut])
    .filter((raw) => raw !== '' && raw !== null && raw !== undefined)
    .map((raw) => Number(raw))
    .filter((value) => Number.isFinite(value) && value >= 0);

  if (!values.length) return '--';
  const total = values.reduce((sum, value) => sum + value, 0);
  return (total / values.length).toFixed(2);
}

function computeStatusFromGrades(grades) {
  const filled = CUTS.filter((cut) => grades[cut] !== '' && grades[cut] !== null && grades[cut] !== undefined);
  if (filled.length === 0) return { label: 'Sin notas', tone: 'neutral', dbStatus: 'Cursando', numericAvg: 0 };
  const sum = filled.reduce((acc, cut) => acc + (Number(grades[cut]) || 0), 0);
  const avg = sum / filled.length;

  if (filled.length === 4) {
    if (avg >= 9.5) return { label: 'Aprobado', tone: 'success', dbStatus: 'Aprobado', numericAvg: avg };
    return { label: 'Reprobado', tone: 'danger', dbStatus: 'Reprobado', numericAvg: avg };
  }
  return {
    label: `${filled.length}/4 cortes`,
    tone: avg >= 9.5 ? 'info' : 'warning',
    dbStatus: 'Cursando',
    numericAvg: avg
  };
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ES';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function TeacherStudents() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [notification, setNotification] = useState({ show: false, type: '', message: '' });

  const showNotification = (type, message) => {
    setNotification({ show: true, type, message });
    setTimeout(() => setNotification({ show: false, type: '', message: '' }), 3500);
  };

  const [assignments, setAssignments] = useState([]);
  const [allDetails, setAllDetails] = useState([]);
  const [allRegistrations, setAllRegistrations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState('');

  // Cascading selections (derived cleanly to avoid cascading useEffect setState)
  const [careerChoice, setCareerChoice] = useState('');
  const [subjectChoice, setSubjectChoice] = useState('');
  const [sectionIdChoice, setSectionIdChoice] = useState('');

  // Modal state for grading one student at a time
  const [activeStudentId, setActiveStudentId] = useState(null);
  const [modalDraft, setModalDraft] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const perRes = await api.get('/periods');
        if (cancelled) return;
        const perList = Array.isArray(perRes.data) ? perRes.data : (Array.isArray(perRes) ? perRes : []);
        setPeriods(perList);
        const active = perList.find((p) => p.period_status === 'Activo') || perList[0];
        if (active) {
          setSelectedPeriod(String(active.id_period));
        } else {
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user?.id_teacher || !selectedPeriod) return undefined;
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const [secRes, detRes, regRes, userRes] = await Promise.all([
          api.get(`/sections?id_period=${selectedPeriod}`),
          api.get('/registration-details'),
          api.get('/registrations?limit=200'),
          api.get('/users?limit=200')
        ]);
        if (cancelled) return;

        const rawSec = Array.isArray(secRes) ? secRes : (secRes?.data || []);
        const teacherSections = rawSec.filter((s) => Number(s.id_teacher) === Number(user.id_teacher));
        setAssignments(teacherSections);
        setAllDetails(Array.isArray(detRes) ? detRes : (detRes?.data || []));
        setAllRegistrations(Array.isArray(regRes) ? regRes : (regRes?.data || []));
        setAllUsers(Array.isArray(userRes) ? userRes : (userRes?.data || []));
      } catch (err) {
        if (!cancelled) console.error(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, selectedPeriod]);

  const careerOptions = useMemo(() => {
    return [...new Set(assignments.map((a) => a.Career?.name_career || 'N/A'))];
  }, [assignments]);

  const career = careerOptions.includes(careerChoice) ? careerChoice : (careerOptions[0] || '');

  const subjectOptions = useMemo(() => {
    return [
      ...new Set(
        assignments
          .filter((a) => (a.Career?.name_career || 'N/A') === career)
          .map((a) => a.Subject?.name_subject || 'N/A')
      )
    ];
  }, [career, assignments]);

  const subject = subjectOptions.includes(subjectChoice) ? subjectChoice : (subjectOptions[0] || '');

  const sectionOptions = useMemo(() => {
    return assignments.filter(
      (a) =>
        (a.Career?.name_career || 'N/A') === career &&
        (a.Subject?.name_subject || 'N/A') === subject
    );
  }, [career, subject, assignments]);

  const sectionObj = useMemo(() => {
    if (sectionOptions.length === 0) return null;
    const found = sectionOptions.find((s) => String(s.id_section) === String(sectionIdChoice));
    return found || sectionOptions[0];
  }, [sectionOptions, sectionIdChoice]);

  const selectedSectionId = sectionObj ? String(sectionObj.id_section) : '';

  // Derived student records with grades + persisted contenido_1..4
  const records = useMemo(() => {
    if (!sectionObj) return [];
    const details = allDetails.filter(
      (d) => Number(d.id_section) === Number(sectionObj.id_section) && d.subject_status !== 'Retirado'
    );

    return details
      .map((d) => {
        const reg = allRegistrations.find((r) => r.id_registration === d.id_registration);
        const studentUser =
          d.Registration?.Student?.User ||
          reg?.Student?.User ||
          allUsers.find(
            (u) =>
              u.Student?.id_student === reg?.id_student ||
              u.id_student === reg?.id_student ||
              u.id_user === reg?.Student?.id_user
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
        const fullName = `${firstName} ${lastName}`.trim();

        return {
          id_detail: d.id_detail,
          cedula,
          name: fullName || 'Estudiante Desconocido',
          grades: {
            c1: formatStoredGrade(d.corte_1),
            c2: formatStoredGrade(d.corte_2),
            c3: formatStoredGrade(d.corte_3),
            c4: formatStoredGrade(d.corte_4)
          },
          contents: {
            c1: d.contenido_1 || '',
            c2: d.contenido_2 || '',
            c3: d.contenido_3 || '',
            c4: d.contenido_4 || ''
          },
          grade_status: d.grade_status
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sectionObj, allDetails, allRegistrations, allUsers]);

  const isEditWindowOpen = useMemo(() => {
    if (!sectionObj) return false;
    if (sectionObj.AcademicPeriod?.period_status !== 'Activo') return false;
    if (records.length > 0 && records.every((r) => r.grade_status === 'Confirmada')) return false;
    return true;
  }, [sectionObj, records]);

  const filteredRecords = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return records;

    return records.filter(
      (student) =>
        student.cedula.toLowerCase().includes(term) ||
        student.name.toLowerCase().includes(term)
    );
  }, [records, search]);

  const activeIndex = useMemo(() => {
    if (!activeStudentId) return -1;
    return filteredRecords.findIndex((r) => r.id_detail === activeStudentId);
  }, [filteredRecords, activeStudentId]);

  const activeStudent = activeIndex >= 0 ? filteredRecords[activeIndex] : null;
  const isActiveStudentLocked = !isEditWindowOpen || activeStudent?.grade_status === 'Confirmada';

  const openStudentModal = (student) => {
    setActiveStudentId(student.id_detail);
    setModalDraft({
      grades: { ...student.grades },
      contents: { ...student.contents }
    });
  };

  const closeStudentModal = () => {
    if (isSaving) return;
    setActiveStudentId(null);
    setModalDraft(null);
  };

  const handleModalGradeChange = (cut, rawValue) => {
    if (isActiveStudentLocked) return;
    const normalized = sanitizeGradeInput(rawValue);
    setModalDraft((prev) => (prev ? { ...prev, grades: { ...prev.grades, [cut]: normalized } } : prev));
  };

  const handleModalContentChange = (cut, rawValue) => {
    if (isActiveStudentLocked) return;
    const sanitized = sanitizeTitleText(rawValue, LIMITS.CONTENT_MAX);
    setModalDraft((prev) => (prev ? { ...prev, contents: { ...prev.contents, [cut]: sanitized } } : prev));
  };

  const saveStudentDraft = async ({ moveNext = false } = {}) => {
    if (!activeStudent || !modalDraft || isActiveStudentLocked) return;

    try {
      setIsSaving(true);
      const { grades, contents } = modalDraft;
      const statusInfo = computeStatusFromGrades(grades);

      const payload = {
        corte_1: grades.c1 === '' ? 0 : Number(grades.c1),
        corte_2: grades.c2 === '' ? 0 : Number(grades.c2),
        corte_3: grades.c3 === '' ? 0 : Number(grades.c3),
        corte_4: grades.c4 === '' ? 0 : Number(grades.c4),
        contenido_1: contents.c1 || '',
        contenido_2: contents.c2 || '',
        contenido_3: contents.c3 || '',
        contenido_4: contents.c4 || '',
        final_note: Number(statusInfo.numericAvg.toFixed(2)),
        subject_status: statusInfo.dbStatus
      };

      await api.put(`/registration-details/${activeStudent.id_detail}`, payload);

      // Update local state immediately so the list reflects changes right away
      setAllDetails((prev) =>
        prev.map((d) =>
          d.id_detail === activeStudent.id_detail
            ? { ...d, ...payload }
            : d
        )
      );

      if (moveNext && activeIndex >= 0 && activeIndex + 1 < filteredRecords.length) {
        const nextStudent = filteredRecords[activeIndex + 1];
        openStudentModal(nextStudent);
      } else {
        setActiveStudentId(null);
        setModalDraft(null);
        showNotification('success', `Notas y contenidos de ${activeStudent.name} guardados correctamente.`);
      }
    } catch (err) {
      console.error('Error saving student grades:', err);
      showNotification('error', err.response?.data?.message || err.message || 'Error guardando notas.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleNavigateModal = (delta) => {
    if (isSaving || activeIndex < 0) return;
    const nextIdx = activeIndex + delta;
    if (nextIdx >= 0 && nextIdx < filteredRecords.length) {
      openStudentModal(filteredRecords[nextIdx]);
    }
  };

  const handleDownloadRecord = () => {
    if (!sectionObj) return;

    const reportRows = records
      .map((student) => {
        const row = CUTS
          .map((cut, index) => {
            const grade = student.grades[cut] || '--';
            const content = student.contents[cut] || 'Sin contenido';
            return `<li><strong>Corte ${index + 1}:</strong> ${grade} / <em>${content}</em></li>`;
          })
          .join('');

        return `
          <tr>
            <td style="border: 1px solid #cbd5e1; padding: 8px;"><strong>${student.cedula}</strong></td>
            <td style="border: 1px solid #cbd5e1; padding: 8px;">${student.name}</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px; text-align: center; font-weight: 700;">${computeAverage(student.grades)}</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px;"><ul>${row}</ul></td>
          </tr>
        `;
      })
      .join('');

    const printable = `
      <html>
        <head>
          <title>Acta de Notas - ${sectionObj.Subject?.name_subject}</title>
          <script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"></script>
          <style>
            body {
              font-family: 'Inter', Arial, sans-serif;
              margin: 20px;
              color: #0f172a;
              background-color: #ffffff;
            }
            #element-to-print {
              width: 720px;
              padding-right: 25px;
              box-sizing: border-box;
            }
            .header-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 25px;
            }
            .header-logo-cell {
              width: 80px;
              vertical-align: middle;
            }
            .header-text-cell {
              text-align: left;
              vertical-align: middle;
              padding-left: 15px;
            }
            .header-text-cell h2 {
              margin: 0;
              font-size: 1.15rem;
              color: #051124;
              font-weight: 800;
              letter-spacing: 0.02em;
            }
            .header-text-cell p {
              margin: 4px 0 0 0;
              font-size: 0.75rem;
              color: #475569;
              text-transform: uppercase;
              font-weight: 600;
            }
            .doc-title {
              text-align: center;
              font-size: 1.35rem;
              font-weight: 800;
              color: #051124;
              margin: 15px 0 25px 0;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              border-bottom: 2px solid #051124;
              padding-bottom: 8px;
            }
            .meta-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 12px;
              margin-bottom: 25px;
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 12px;
              padding: 18px;
            }
            .meta-item {
              font-size: 0.88rem;
              line-height: 1.5;
            }
            .meta-item strong {
              color: #475569;
              font-size: 0.78rem;
              text-transform: uppercase;
              display: block;
              margin-bottom: 2px;
            }
            .meta-item span {
              color: #0f172a;
              font-weight: 700;
            }
            table.data-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 15px;
            }
            table.data-table th {
              border: 1px solid #cbd5e1;
              padding: 10px 12px;
              font-size: 0.75rem;
              text-align: left;
              background-color: #f1f5f9;
              color: #051124;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.04em;
            }
            ul { margin: 0; padding-left: 16px; font-size: 0.78rem; }
            li { margin-bottom: 2px; }
            .signatures-container {
              margin-top: 50px;
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 100px;
              text-align: center;
            }
            .signature-box {
              border-top: 1px solid #64748b;
              padding-top: 8px;
              font-size: 0.8rem;
              color: #475569;
            }
            .footer {
              margin-top: 50px;
              text-align: center;
              font-size: 0.72rem;
              color: #94a3b8;
              border-top: 1px solid #e2e8f0;
              padding-top: 10px;
            }
          </style>
        </head>
        <body>
          <div id="element-to-print">
            <table class="header-table">
              <tr>
                <td class="header-logo-cell">
                  <img src="${logoBase64}" alt="Logo UPTNT" style="width: 70px; height: auto; display: block;" />
                </td>
                <td class="header-text-cell">
                  <h2>Universidad Politécnica Territorial del Norte del Táchira</h2>
                  <p>Dirección de Control de Estudios · Registro de Calificaciones</p>
                </td>
              </tr>
            </table>

            <div class="doc-title">Constancia de Carga de Notas y Listado de Estudiantes</div>

            <div class="meta-grid">
              <div class="meta-item">
                <strong>Asignatura / Sección</strong>
                <span>${sectionObj.Subject?.name_subject || 'Desconocido'} - Sección ${sectionObj.section_code || ''}</span>
              </div>
              <div class="meta-item">
                <strong>Carrera</strong>
                <span>${sectionObj.Career?.name_career || 'N/A'}</span>
              </div>
              <div class="meta-item">
                <strong>Período Académico</strong>
                <span>${sectionObj.AcademicPeriod?.name_period || 'N/A'}</span>
              </div>
              <div class="meta-item">
                <strong>Fecha de Emisión</strong>
                <span>${new Date().toLocaleString()}</span>
              </div>
            </div>

            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 15%;">Cédula</th>
                  <th style="width: 35%;">Estudiante</th>
                  <th style="width: 10%; text-align: center;">Promedio</th>
                  <th style="width: 40%;">Detalle de Cortes y Contenido</th>
                </tr>
              </thead>
              <tbody>
                ${reportRows}
              </tbody>
            </table>

            <div class="signatures-container">
              <div class="signature-box">
                <strong>Firma del Docente</strong><br>
                ${user?.first_name || ''} ${user?.first_lastname || ''}
              </div>
              <div class="signature-box">
                <strong>Coordinación Académica</strong><br>
                UPTNT Manuela Sáenz
              </div>
            </div>

            <div class="footer">
              Este documento representa el listado oficial de carga de notas emitido por el docente.<br>
              Sistema de Gestión Universitaria (SGUMS)
            </div>
          </div>

          <script>
            window.onload = function() {
              const element = document.getElementById('element-to-print');
              const opt = {
                margin:       15,
                filename:     'Listado_${(sectionObj.Subject?.name_subject || 'Estudiantes').replace(/[^a-zA-Z0-9]/g, '_')}_Seccion_${sectionObj.section_code || ''}.pdf',
                image:        { type: 'jpeg', quality: 0.98 },
                html2canvas:  { scale: 2, useCORS: true },
                jsPDF:        { unit: 'mm', format: 'letter', orientation: 'portrait' }
              };
              html2pdf().from(element).set(opt).save().then(() => {
                setTimeout(() => window.close(), 800);
              }).catch(err => {
                console.error('Error generating PDF with html2pdf, falling back to window.print', err);
                window.print();
              });
            };
          </script>
        </body>
      </html>
    `;

    const popup = window.open('', '_blank', 'width=980,height=720');
    if (!popup) return;
    popup.document.open();
    popup.document.write(printable);
    popup.document.close();
  };

  const handleDownloadExcel = () => {
    if (!sectionObj || !filteredRecords.length) return;

    const headers = [
      'Cédula',
      'Estudiante',
      'Corte 1',
      'Contenido 1',
      'Corte 2',
      'Contenido 2',
      'Corte 3',
      'Contenido 3',
      'Corte 4',
      'Contenido 4',
      'Promedio'
    ];

    const rows = filteredRecords.map((student) => [
      student.cedula,
      student.name,
      student.grades.c1 || '',
      student.contents.c1 || '',
      student.grades.c2 || '',
      student.contents.c2 || '',
      student.grades.c3 || '',
      student.contents.c3 || '',
      student.grades.c4 || '',
      student.contents.c4 || '',
      computeAverage(student.grades)
    ]);

    const csvContent = '\uFEFF' + [headers, ...rows]
      .map((e) => e.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(';'))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    const filename = `Listado_${sectionObj.Subject?.name_subject || 'Estudiantes'}_${sectionObj.section_code || ''}`
      .replace(/[^a-zA-Z0-9_]/g, '_');

    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const gradedCount = useMemo(
    () => records.filter((r) => CUTS.some((c) => r.grades[c] !== '')).length,
    [records]
  );

  const metrics = [
    {
      label: 'Estudiantes inscritos',
      value: records.length,
      hint: sectionObj ? `${sectionObj.Subject?.name_subject} - Sec. ${sectionObj.section_code}` : 'Selecciona una asignatura',
      icon: Users,
      tone: 'primary'
    },
    {
      label: 'Con notas registradas',
      value: `${gradedCount} / ${records.length}`,
      hint: 'Estudiantes con al menos 1 corte cargado',
      icon: CheckCircle2,
      tone: gradedCount === records.length && records.length > 0 ? 'success' : 'info'
    }
  ];

  const modalStatusInfo = modalDraft ? computeStatusFromGrades(modalDraft.grades) : null;
  const modalAvg = modalDraft ? computeAverage(modalDraft.grades) : '--';

  if (loading) {
    return (
      <AdminPageShell
        eyebrow="Módulo Docente"
        title="Estudiantes Inscritos y Evaluaciones"
        subtitle="Cargando secciones y estudiantes..."
      >
        <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
          <span>Obteniendo datos desde el sistema...</span>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      eyebrow="Módulo Docente"
      title="Estudiantes Inscritos y Evaluaciones"
      subtitle="Selecciona un estudiante de la lista para registrar sus cortes y contenidos cómodamente."
      metrics={metrics}
      actions={(
        <>
          <ActionButton variant="accent" onClick={handleDownloadRecord} disabled={!sectionObj || !records.length} style={{ flexGrow: 1 }}>
            <Printer size={16} /> Descargar PDF / Imprimir
          </ActionButton>
          <ActionButton variant="secondary" onClick={handleDownloadExcel} disabled={!sectionObj || !records.length} style={{ flexGrow: 1 }}>
            <FileSpreadsheet size={16} /> Descargar Excel
          </ActionButton>
        </>
      )}
    >
      <SectionCard
        title="Selección académica"
        description="El listado de estudiantes aparece según período, carrera, asignatura y sección."
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '12px' }}>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Período Académico</span>
            <CustomSelect
              value={selectedPeriod}
              onChange={(val) => {
                setSelectedPeriod(String(val));
                setCareerChoice('');
                setSubjectChoice('');
                setSectionIdChoice('');
              }}
              options={periods.map((p) => ({ value: String(p.id_period), label: p.name_period }))}
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Carrera</span>
            <CustomSelect
              value={career}
              onChange={(val) => {
                setCareerChoice(String(val));
                setSubjectChoice('');
                setSectionIdChoice('');
              }}
              options={careerOptions.map((option) => ({ value: option, label: option }))}
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Asignatura</span>
            <CustomSelect
              value={subject}
              onChange={(val) => {
                setSubjectChoice(String(val));
                setSectionIdChoice('');
              }}
              options={subjectOptions.map((option) => ({ value: option, label: option }))}
            />
          </label>
          <label className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">Sección</span>
            <CustomSelect
              value={selectedSectionId}
              onChange={(val) => setSectionIdChoice(String(val))}
              options={sectionOptions.map((option) => ({
                value: String(option.id_section),
                label: `Sección ${option.section_code}`
              }))}
            />
          </label>
        </div>

        <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          {sectionObj?.AcademicPeriod?.period_status !== 'Activo' ? (
            <StatusBadge tone="danger">
              {sectionObj?.AcademicPeriod?.period_status === 'Culminado'
                ? 'PERÍODO CULMINADO (SOLO LECTURA)'
                : 'PERÍODO NO ACTIVO (SOLO LECTURA)'}
            </StatusBadge>
          ) : (
            <StatusBadge tone={isEditWindowOpen ? 'success' : 'warning'}>
              {isEditWindowOpen ? 'Edición habilitada' : 'Acta cerrada / Solo lectura'}
            </StatusBadge>
          )}
          {sectionObj && isEditWindowOpen && (
            <span style={{ fontSize: '0.84rem', color: '#64748b' }}>
              Usa el botón <strong>Cargar notas</strong> de cada estudiante para registrar sus cortes y contenidos.
            </span>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title={`Listado de estudiantes (${filteredRecords.length})`}
        description="Presiona el botón Cargar notas en el estudiante correspondiente para registrar o consultar sus 4 cortes."
      >
        <div style={{ position: 'relative', marginBottom: '14px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
          <input
            className="form-input"
            placeholder="Buscar por cédula o nombre del estudiante..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            style={{ paddingLeft: '38px', minHeight: '44px' }}
          />
        </div>

        {filteredRecords.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
            {records.length === 0
              ? 'No hay estudiantes inscritos en esta sección.'
              : 'No se encontraron estudiantes con ese criterio de búsqueda.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {filteredRecords.map((student) => {
              const avg = computeAverage(student.grades);
              const statusInfo = computeStatusFromGrades(student.grades);
              const isLockedRow = !isEditWindowOpen || student.grade_status === 'Confirmada';

              return (
                <div
                  key={student.id_detail}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  {/* Estudiante: Avatar + Nombre + Cédula */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0, flex: '1 1 210px' }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        background: '#051124',
                        color: '#ffd100',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        flexShrink: 0
                      }}
                    >
                      {getInitials(student.name)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: '0.94rem', color: '#0f172a', wordBreak: 'break-word' }}>
                        {student.name}
                      </strong>
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        CI: <strong>{student.cedula}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Mini resumen de los 4 cortes */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {CUTS.map((cut, idx) => {
                      const val = student.grades[cut];
                      const hasContent = Boolean(student.contents[cut]?.trim());
                      return (
                        <span
                          key={cut}
                          title={hasContent ? `Corte ${idx + 1}: ${val || '—'} · ${student.contents[cut]}` : `Corte ${idx + 1}: ${val || 'Sin nota'}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            background: val !== '' ? '#f1f5f9' : '#f8fafc',
                            color: val !== '' ? '#0f172a' : '#94a3b8',
                            border: '1px solid #e2e8f0'
                          }}
                        >
                          <span style={{ fontWeight: 600, color: '#64748b' }}>C{idx + 1}:</span>
                          <span>{val !== '' ? val : '—'}</span>
                        </span>
                      );
                    })}
                  </div>

                  {/* Promedio + Estado + Botón */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginLeft: 'auto' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                        Promedio
                      </span>
                      <strong
                        style={{
                          fontSize: '0.98rem',
                          color: avg === '--' ? '#94a3b8' : (Number(avg) >= 9.5 ? '#15803d' : '#dc2626')
                        }}
                      >
                        {avg}
                      </strong>
                    </div>

                    <StatusBadge tone={statusInfo.tone} style={{ fontSize: '0.7rem' }}>
                      {statusInfo.label}
                    </StatusBadge>

                    <ActionButton
                      variant={isLockedRow ? 'secondary' : 'accent'}
                      onClick={() => openStudentModal(student)}
                      style={{ padding: '7px 12px', fontSize: '0.78rem', borderRadius: '10px' }}
                    >
                      {isLockedRow ? (
                        <>
                          <Eye size={14} /> Ver notas
                        </>
                      ) : (
                        <>
                          <Edit3 size={14} /> Cargar notas
                        </>
                      )}
                    </ActionButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* MODAL DE CALIFICACIÓN POR ESTUDIANTE */}
      <Modal
        open={Boolean(activeStudent && modalDraft)}
        title={activeStudent ? activeStudent.name : 'Calificaciones'}
        subtitle={
          activeStudent
            ? `CI: ${activeStudent.cedula} · ${sectionObj?.Subject?.name_subject || ''} (Sec. ${sectionObj?.section_code || ''}) · Estudiante ${activeIndex + 1} de ${filteredRecords.length}`
            : ''
        }
        onClose={closeStudentModal}
        footer={
          <div className="teacher-grade-modal-footer">
            <div className="teacher-grade-modal-nav">
              <ActionButton
                variant="ghost"
                disabled={isSaving || activeIndex <= 0}
                onClick={() => handleNavigateModal(-1)}
                style={{ padding: '9px 12px' }}
              >
                <ChevronLeft size={15} /> Anterior
              </ActionButton>
              {isActiveStudentLocked && (
                <ActionButton
                  variant="secondary"
                  disabled={isSaving || activeIndex < 0 || activeIndex >= filteredRecords.length - 1}
                  onClick={() => handleNavigateModal(1)}
                  style={{ padding: '9px 12px' }}
                >
                  Siguiente <ChevronRight size={15} />
                </ActionButton>
              )}
            </div>

            <div className="teacher-grade-modal-actions">
              <ActionButton variant="ghost" onClick={closeStudentModal} disabled={isSaving}>
                {isActiveStudentLocked ? 'Cerrar' : 'Cancelar'}
              </ActionButton>
              {!isActiveStudentLocked && (
                <>
                  <ActionButton
                    variant="secondary"
                    loading={isSaving}
                    onClick={() => saveStudentDraft({ moveNext: false })}
                  >
                    <Save size={15} /> Guardar
                  </ActionButton>
                  {activeIndex < filteredRecords.length - 1 && (
                    <ActionButton
                      variant="accent"
                      loading={isSaving}
                      onClick={() => saveStudentDraft({ moveNext: true })}
                    >
                      Guardar y siguiente <ChevronRight size={15} />
                    </ActionButton>
                  )}
                </>
              )}
            </div>
          </div>
        }
      >
        {activeStudent && modalDraft && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Barra superior de promedio en vivo */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
                padding: '12px 16px',
                borderRadius: '12px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0'
              }}
            >
              <div>
                <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Promedio actual
                </span>
                <strong
                  style={{
                    fontSize: '1.35rem',
                    color: modalAvg === '--' ? '#64748b' : (Number(modalAvg) >= 9.5 ? '#15803d' : '#dc2626')
                  }}
                >
                  {modalAvg} <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b' }}>/ 20 pts</span>
                </strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {modalStatusInfo && (
                  <StatusBadge tone={modalStatusInfo.tone}>
                    {modalStatusInfo.label}
                  </StatusBadge>
                )}
                {isActiveStudentLocked && (
                  <StatusBadge tone="warning">Solo lectura</StatusBadge>
                )}
              </div>
            </div>

            {/* Lista lineal limpia de los 4 cortes (1 fila por corte: Corte | Nota | Contenido) */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '14px', overflow: 'hidden', background: '#ffffff' }}>
              <div className="teacher-grade-linear-header">
                <span>Corte</span>
                <span>Nota (0–20)</span>
                <span>Contenido evaluado</span>
              </div>

              {CUTS.map((cut, idx) => (
                <div
                  key={cut}
                  className="teacher-grade-linear-row"
                  style={{
                    borderTop: idx > 0 ? '1px solid #f1f5f9' : 'none'
                  }}
                >
                  <div className="teacher-grade-linear-label">
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '24px',
                        height: '24px',
                        borderRadius: '7px',
                        background: '#051124',
                        color: '#ffd100',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        flexShrink: 0
                      }}
                    >
                      {idx + 1}
                    </span>
                    <strong style={{ fontSize: '0.86rem', color: '#0f172a', whiteSpace: 'nowrap' }}>
                      Corte {idx + 1}
                    </strong>
                  </div>

                  <input
                    className="form-input teacher-grade-linear-score"
                    inputMode="decimal"
                    maxLength={5}
                    aria-label={`Nota Corte ${idx + 1}`}
                    value={modalDraft.grades[cut]}
                    disabled={isActiveStudentLocked}
                    onChange={(e) => handleModalGradeChange(cut, e.target.value)}
                    placeholder="0 – 20"
                    style={{ minHeight: '40px', fontSize: '0.92rem', fontWeight: 700, textAlign: 'center' }}
                  />

                  <input
                    className="form-input teacher-grade-linear-content"
                    maxLength={LIMITS.CONTENT_MAX}
                    aria-label={`Contenido Corte ${idx + 1}`}
                    value={modalDraft.contents[cut]}
                    disabled={isActiveStudentLocked}
                    onChange={(e) => handleModalContentChange(cut, e.target.value)}
                    placeholder={`Tema o evaluación del corte ${idx + 1} (máx. ${LIMITS.CONTENT_MAX})`}
                    style={{ minHeight: '40px', fontSize: '0.86rem' }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* NOTIFICACIÓN CENTRAL */}
      <style>{`@keyframes notifPop { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }`}</style>
      {notification.show && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 10010,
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
              {notification.type === 'success' ? 'Guardado' : 'Error'}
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
