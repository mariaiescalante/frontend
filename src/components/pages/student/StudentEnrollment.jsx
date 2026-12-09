import { useState, useMemo, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle,
  AlertTriangle,
  Clock,
  Info,
  X,
  CheckSquare,
  Square
} from 'lucide-react';
import { AdminPageShell, SectionCard, ActionButton, StatusBadge, CustomSelect, ConfirmDialog } from '../admin/AdminPageShell';
import api from '../../../services/api';
import useAuth from '../../../hooks/useAuth';

// Schedule parsing helper to detect collisions
function normalizeDay(dayStr) {
  if (!dayStr) return '';
  const clean = dayStr.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (clean.startsWith('lun')) return 'Lunes';
  if (clean.startsWith('mar')) return 'Martes';
  if (clean.startsWith('mie')) return 'Miércoles';
  if (clean.startsWith('jue')) return 'Jueves';
  if (clean.startsWith('vie')) return 'Viernes';
  if (clean.startsWith('sab')) return 'Sábado';
  if (clean.startsWith('dom')) return 'Domingo';
  return dayStr;
}

function parseSchedule(scheduleStr) {
  try {
    const parts = scheduleStr.split(' ');
    if (parts.length < 2) return null;
    const daysPart = parts[0]; 
    const hoursPart = parts.slice(1).join(''); 
    
    const days = daysPart.split('/').map(normalizeDay);
    const [startStr, endStr] = hoursPart.split('-');
    
    const parseTime = (tStr) => {
      const clean = tStr.trim().toLowerCase();
      const match = clean.match(/^(\d{1,2}):(\d{2})/);
      if (!match) return 0;
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      
      const isPM = /pm/i.test(clean);
      const isAM = /am/i.test(clean);
      
      if (isPM && h < 12) {
        h += 12;
      } else if (isAM && h === 12) {
        h = 0;
      } else if (!isPM && !isAM) {
        if (h >= 1 && h < 8) {
          h += 12;
        }
      }
      return h + m / 60;
    };
    
    return {
      days,
      start: parseTime(startStr),
      end: parseTime(endStr)
    };
  } catch {
    return null;
  }
}

function hasOverlap(sch1, sch2) {
  const p1 = parseSchedule(sch1);
  const p2 = parseSchedule(sch2);
  if (!p1 || !p2) return false;
  
  const commonDays = p1.days.filter(d => p2.days.includes(d));
  if (commonDays.length === 0) return false;
  
  return (p1.start < p2.end && p1.end > p2.start);
}

export default function StudentEnrollment() {
  const { user } = useAuth();
  const [record, setRecord] = useState([]);
  const [enrolled, setEnrolled] = useState([]);
  const [selectedSubjects, setSelectedSubjects] = useState({});
  const [activeSemester, setActiveSemester] = useState(1);
  const [selectionNotice, setSelectionNotice] = useState(null);
  
  const [pensumSystems, setPensumSystems] = useState([]);
  const [availableSections, setAvailableSections] = useState({});

  // Enrollment process states from API
  const [loadingEnrollment, setLoadingEnrollment] = useState(true);
  const [hasActivePeriod, setHasActivePeriod] = useState(false);
  const [isEnrollmentOpen, setIsEnrollmentOpen] = useState(false);
  const [activePeriodName, setActivePeriodName] = useState('');
  const [activePeriodId, setActivePeriodId] = useState(null);
  const [showWithdrawInfo, setShowWithdrawInfo] = useState(false);

  useEffect(() => {
    async function checkEnrollment() {
      if (!user) return;
      try {
        setLoadingEnrollment(true);
        const resPeriods = await api.get('/periods');
        const periodsList = Array.isArray(resPeriods) ? resPeriods : (resPeriods?.data || []);
        const studentRegime =
          user?.academic_regime ||
          user?.Student?.Career?.academic_regime ||
          user?.student?.Career?.academic_regime ||
          'Semestral';
        const activePeriod = periodsList.find(
          (p) =>
            p.period_status === 'Activo' &&
            String(p.period_type || 'Semestral').trim().toLowerCase() === String(studentRegime).trim().toLowerCase()
        );
        
        if (activePeriod) {
          setHasActivePeriod(true);
          setActivePeriodName(`${activePeriod.name_period} (${activePeriod.period_type || 'Semestral'})`);
          setActivePeriodId(activePeriod.id_period);
          const enrollmentOpen = activePeriod.enrollment_status === 'Abierta';
          setIsEnrollmentOpen(enrollmentOpen);
          
          // Fetch data
          const [pensumsRes, semestersRes, sectionsRes, regRes, regDetRes] = await Promise.all([
            api.get('/pensums'),
            api.get('/semesters'),
            api.get(`/sections`),
            api.get('/registrations'),
            api.get('/registration-details')
          ]);

          const rawPensums = Array.isArray(pensumsRes) ? pensumsRes : (pensumsRes?.data || []);
          const rawSemesters = Array.isArray(semestersRes) ? semestersRes : (semestersRes?.data || []);
          const rawSections = Array.isArray(sectionsRes) ? sectionsRes : (sectionsRes?.data || []);
          const rawRegistrations = Array.isArray(regRes) ? regRes : (regRes?.data || []);
          const rawRegDetails = Array.isArray(regDetRes) ? regDetRes : (regDetRes?.data || []);

          // 1. Build record
          const studentId = user?.id_student || user?.Student?.id_student || user?.student?.id_student;
          const studentRegistrations = rawRegistrations.filter(r => String(r.id_student) === String(studentId));
          const studentRegIds = new Set(studentRegistrations.map(r => String(r.id_registration)));
          
          const studentDetails = rawRegDetails.filter(d => 
            studentRegIds.has(String(d.id_registration)) && d.subject_status !== 'Retirado'
          );

          const fetchedRecord = studentDetails.map(d => {
            const sec = d.Section || rawSections.find(s => String(s.id_section) === String(d.id_section));
            const subj = sec?.Subject;
            const finalNote = parseFloat(d.final_note ?? 0);
            const rawStatus = (d.subject_status || '').trim();

            const isApproved = (
              rawStatus.toLowerCase().startsWith('aprob') ||
              (!isNaN(finalNote) && finalNote >= 9.5 && rawStatus !== 'Retirado')
            );

            const isFailed = (
              rawStatus.toLowerCase().startsWith('reprob') ||
              (!isApproved && !isNaN(finalNote) && finalNote > 0 && finalNote < 9.5)
            );

            return {
              id_detail: d.id_detail,
              id_section: d.id_section,
              id_subject: subj?.id_subject,
              code: (subj?.code_subject || '').trim(),
              name: subj?.name_subject || 'Desconocido',
              credits: subj?.credit_units || 0,
              grade: d.final_note,
              status: isApproved ? 'Aprobada' : (isFailed ? 'Reprobada' : 'Pendiente')
            };
          });
          setRecord(fetchedRecord);

          // Check if already enrolled in this period
          const currentPeriodReg = studentRegistrations.find(r => String(r.id_period) === String(activePeriod.id_period));
          if (currentPeriodReg) {
            const currentDetails = rawRegDetails.filter(d => String(d.id_registration) === String(currentPeriodReg.id_registration) && d.subject_status !== 'Retirado');
            const currentEnrolled = currentDetails.map(d => {
              const sec = d.Section || rawSections.find(s => String(s.id_section) === String(d.id_section));
              return {
                code: sec?.Subject?.code_subject || '',
                name: sec?.Subject?.name_subject || '',
                credits: sec?.Subject?.credit_units || 0,
                sectionCode: sec?.section_code || '',
                schedule: sec?.schedule_info || '',
                classroom: sec?.classroom || '',
                id_section: sec?.id_section
              };
            });
            setEnrolled(currentEnrolled);
          } else {
            setEnrolled([]);
          }

          // 2. Build pensumSystems (like StudentPensum.jsx)
          const currentPensum = (rawPensums.find((p) => p.Career?.name_career?.toLowerCase() === user.career?.toLowerCase() && p.is_active) ||
                                rawPensums.find((p) => p.Career?.name_career?.toLowerCase() === user.career?.toLowerCase()));
          
          if (currentPensum) {
            const isTrimestral = currentPensum.Career?.academic_regime === 'Trimestral';
            const targetType = isTrimestral ? 'Trimestre' : 'Semestre';
            const limit = currentPensum.Career?.total_semesters || (isTrimestral ? 12 : 8);
            const activeSemesters = rawSemesters
              .filter((s) => (s.type_term ? s.type_term === targetType : (isTrimestral ? s.name_semester.includes('Trimestre') : !s.name_semester.includes('Trimestre'))) && s.number_semester <= limit)
              .sort((a, b) => a.number_semester - b.number_semester);

            const mappedPensum = activeSemesters.map((sem) => {
              const psList = currentPensum.PensumSubjects || [];
              const subjectsInSemester = psList
                .filter((ps) => ps.id_semester === sem.id_semester)
                .map((ps) => {
                  const prereqCodes = [];
                  const prereqSubjectIds = [];

                  if (Array.isArray(ps.Prerequisites)) {
                    ps.Prerequisites.forEach((pr) => {
                      const sub = pr.RequiredPensumSubject?.Subject;
                      const code = sub?.code_subject || sub?.code || pr.RequiredPensumSubject?.code_subject;
                      if (code) prereqCodes.push(code.trim());

                      const idSub = sub?.id_subject || pr.RequiredPensumSubject?.id_subject;
                      if (idSub) prereqSubjectIds.push(Number(idSub));
                    });
                  }

                  const prereqText = prereqCodes.length > 0 ? prereqCodes.join(', ') : 'Ninguno';

                  return {
                    id_pensum_subject: ps.id_pensum_subject,
                    id_subject: ps.id_subject || ps.Subject?.id_subject,
                    code: ps.Subject?.code_subject || ps.code_subject || '',
                    name: ps.Subject?.name_subject || 'Sin nombre',
                    credits: ps.Subject?.credit_units || 0,
                    mandatory: true,
                    prereq: prereqText,
                    prereqCodes: prereqCodes,
                    prereqSubjectIds: prereqSubjectIds
                  };
                });

              return {
                semester: sem.number_semester,
                termName: sem.name_semester,
                isTrimestral,
                subjects: subjectsInSemester,
              };
            });
            setPensumSystems(mappedPensum);
          }

          // 3. Build availableSections map
          const sectionsMap = {};
          rawSections.filter(s => String(s.id_period) === String(activePeriod.id_period)).forEach(sec => {
             const code = sec.Subject?.code_subject || '';
             const idSubj = sec.id_subject || sec.Subject?.id_subject;

             const enrolledCount = rawRegDetails.filter(d => String(d.id_section) === String(sec.id_section) && d.subject_status !== 'Retirado').length;

             const hasTeacher = Boolean(sec.id_teacher || sec.Teacher?.id_teacher || sec.Teacher?.User);

             const secObj = {
                id_section: sec.id_section,
                id_subject: idSubj,
                code: sec.section_code,
                schedule: sec.schedule_info || 'Por asignar',
                classroom: sec.classroom || 'Por asignar',
                hasTeacher,
                teacher: sec.Teacher?.User ? `${sec.Teacher.User.first_name} ${sec.Teacher.User.first_lastname}` : 'Sin docente asignado',
                capacity: sec.quota_max || 30,
                enrolled: enrolledCount
             };

             if (code) {
               if (!sectionsMap[code]) sectionsMap[code] = [];
               sectionsMap[code].push(secObj);
             }
             if (idSubj) {
               const idKey = `id_${idSubj}`;
               if (!sectionsMap[idKey]) sectionsMap[idKey] = [];
               sectionsMap[idKey].push(secObj);
             }
          });
          setAvailableSections(sectionsMap);

        } else {
          setHasActivePeriod(false);
          setIsEnrollmentOpen(false);
          setActivePeriodName('');
        }
      } catch (err) {
        console.error('Error fetching enrollment process status:', err);
        setHasActivePeriod(false);
        setIsEnrollmentOpen(false);
      } finally {
        setLoadingEnrollment(false);
      }
    }
    checkEnrollment();
  }, [user]);

  const approvedList = useMemo(() => {
    return record.filter((item) => item.status === 'Aprobada');
  }, [record]);

  const approvedCodes = useMemo(() => {
    const set = new Set();
    approvedList.forEach((item) => {
      if (item.code) {
        const clean = item.code.trim();
        set.add(clean);
        set.add(clean.toUpperCase());
        set.add(clean.toLowerCase());
        set.add(clean.replace(/[-\s]/g, '').toUpperCase());
      }
    });
    return set;
  }, [approvedList]);

  const approvedSubjectIds = useMemo(() => {
    const set = new Set();
    approvedList.forEach((item) => {
      if (item.id_subject) {
        set.add(Number(item.id_subject));
      }
    });
    return set;
  }, [approvedList]);

  const subjectByCode = useMemo(() => {
    const map = {};
    pensumSystems.forEach((group) => {
      group.subjects.forEach((subj) => {
        if (subj.code) map[subj.code] = subj;
      });
    });
    return map;
  }, [pensumSystems]);

  const getSectionsForSubject = useCallback((subjectOrCode) => {
    if (!subjectOrCode) return [];
    if (typeof subjectOrCode === 'string') {
      const subj = subjectByCode[subjectOrCode];
      return availableSections[subjectOrCode] || (subj?.id_subject ? availableSections[`id_${subj.id_subject}`] : null) || [];
    }
    return availableSections[subjectOrCode.code] || (subjectOrCode.id_subject ? availableSections[`id_${subjectOrCode.id_subject}`] : null) || [];
  }, [availableSections, subjectByCode]);

  const isSubjectPassed = useCallback((subject) => (
    approvedCodes.has(subject.code) ||
    approvedCodes.has(subject.code.replace(/[-\s]/g, '').toUpperCase()) ||
    (subject.id_subject && approvedSubjectIds.has(Number(subject.id_subject)))
  ), [approvedCodes, approvedSubjectIds]);

  const isSubjectPrereqMet = useCallback((subject) => {
    if (!subject.prereq || subject.prereq === 'Ninguno' || (subject.prereqCodes && subject.prereqCodes.length === 0)) {
      return true;
    }

    if (subject.prereqSubjectIds && subject.prereqSubjectIds.length > 0) {
      if (subject.prereqSubjectIds.every((id) => approvedSubjectIds.has(id))) {
        return true;
      }
    }

    const reqCodes = subject.prereqCodes && subject.prereqCodes.length > 0
      ? subject.prereqCodes
      : subject.prereq.split(',').map((s) => s.trim()).filter(Boolean);

    return reqCodes.every((pr) => {
      const clean = pr.trim();
      if (clean === 'Ninguno') return true;
      return (
        approvedCodes.has(clean) ||
        approvedCodes.has(clean.toUpperCase()) ||
        approvedCodes.has(clean.toLowerCase()) ||
        approvedCodes.has(clean.replace(/[-\s]/g, '').toUpperCase())
      );
    });
  }, [approvedCodes, approvedSubjectIds]);

  // List of selected subject info objects
  const selectedList = useMemo(() => {
    return Object.keys(selectedSubjects).map((code) => {
      const subjectObj = subjectByCode[code] || null;
      const sections = getSectionsForSubject(subjectObj || code);
      const sectionIdx = selectedSubjects[code];
      const sectionObj = sections[sectionIdx] || null;

      return {
        code,
        name: subjectObj ? subjectObj.name : 'Asignatura',
        credits: subjectObj ? subjectObj.credits : 0,
        sectionCode: sectionObj ? sectionObj.code : '',
        schedule: sectionObj ? sectionObj.schedule : '',
        classroom: sectionObj ? sectionObj.classroom : '',
        teacher: sectionObj ? sectionObj.teacher : '',
        id_section: sectionObj ? sectionObj.id_section : null
      };
    });
  }, [selectedSubjects, subjectByCode, getSectionsForSubject]);

  // Calculate total credits selected
  const totalCredits = useMemo(() => {
    return selectedList.reduce((sum, item) => sum + item.credits, 0);
  }, [selectedList]);

  // Check for conflicts
  const scheduleConflicts = useMemo(() => {
    const conflicts = [];
    for (let i = 0; i < selectedList.length; i++) {
      for (let j = i + 1; j < selectedList.length; j++) {
        const s1 = selectedList[i];
        const s2 = selectedList[j];
        if (hasOverlap(s1.schedule, s2.schedule)) {
          conflicts.push(`Choque entre ${s1.name} y ${s2.name} (${s1.schedule})`);
        }
      }
    }
    return conflicts;
  }, [selectedList]);

  // Handle subject toggle (auto-picks first non-conflicting section with assigned teacher and available seats)
  const handleToggleSubject = (subjectCode) => {
    setSelectionNotice(null);

    if (selectedSubjects[subjectCode] !== undefined) {
      setSelectedSubjects((prev) => {
        const next = { ...prev };
        delete next[subjectCode];
        return next;
      });
      return;
    }

    const subj = subjectByCode[subjectCode];
    const sections = getSectionsForSubject(subj || subjectCode);
    if (sections.length === 0) return;

    const sectionsWithTeacher = sections.filter((sec) => sec.hasTeacher);
    if (sectionsWithTeacher.length === 0) {
      setSelectionNotice({
        tone: 'warning',
        text: `No puedes inscribir "${subj?.name || subjectCode}" porque ninguna sección tiene un docente asignado todavía.`
      });
      return;
    }

    const findBestSectionIndex = () => {
      // First pass: section with teacher, open seats, and no schedule conflict
      const openCleanIdx = sections.findIndex((sec) => {
        if (!sec.hasTeacher) return false;
        const hasSeats = (sec.capacity - sec.enrolled) > 0;
        const clash = selectedList.some((item) => item.code !== subjectCode && hasOverlap(item.schedule, sec.schedule));
        return hasSeats && !clash;
      });
      if (openCleanIdx !== -1) return { idx: openCleanIdx, conflict: null, noSeats: false };

      // Check if any section with teacher even has seats
      const anyTeacherWithSeats = sections.some((sec) => sec.hasTeacher && (sec.capacity - sec.enrolled) > 0);
      if (!anyTeacherWithSeats) return { idx: -1, conflict: null, noSeats: true };

      // Otherwise all enrollable sections conflict with an existing selection
      const firstEnrollable = sections.find((sec) => sec.hasTeacher && (sec.capacity - sec.enrolled) > 0) || sectionsWithTeacher[0];
      const firstConflict = selectedList.find(
        (item) => item.code !== subjectCode && hasOverlap(item.schedule, firstEnrollable.schedule)
      );
      return { idx: -1, conflict: firstConflict, noSeats: false };
    };

    const { idx, conflict, noSeats } = findBestSectionIndex();
    if (idx === -1) {
      setSelectionNotice({
        tone: 'danger',
        text: noSeats
          ? `No hay cupos disponibles en las secciones con docente de "${subj?.name || subjectCode}".`
          : `Conflicto de horario: "${subj?.name || subjectCode}" choca con "${conflict?.name || 'otra asignatura'}" (${conflict?.schedule || ''}).`
      });
      return;
    }

    setSelectedSubjects((prev) => ({
      ...prev,
      [subjectCode]: idx
    }));
  };

  // Handle section change
  const handleSectionChange = (subjectCode, sectionIndex) => {
    setSelectionNotice(null);
    const subj = subjectByCode[subjectCode];
    const sections = getSectionsForSubject(subj || subjectCode);
    const sectionObj = sections[Number(sectionIndex)] || null;
    if (sectionObj) {
      if (!sectionObj.hasTeacher) {
        setSelectionNotice({
          tone: 'warning',
          text: `La sección ${sectionObj.code} de "${subj?.name || subjectCode}" no tiene docente asignado y no puede inscribirse.`
        });
        return;
      }
      if ((sectionObj.capacity - sectionObj.enrolled) <= 0) {
        setSelectionNotice({
          tone: 'danger',
          text: `La sección ${sectionObj.code} de "${subj?.name || subjectCode}" no tiene cupos disponibles.`
        });
        return;
      }
      const conflict = selectedList.find(
        (item) => item.code !== subjectCode && hasOverlap(item.schedule, sectionObj.schedule)
      );
      if (conflict) {
        setSelectionNotice({
          tone: 'danger',
          text: `La sección ${sectionObj.code} (${sectionObj.schedule}) choca con "${conflict.name}" (${conflict.schedule}).`
        });
        return;
      }
    }

    setSelectedSubjects((prev) => ({
      ...prev,
      [subjectCode]: Number(sectionIndex)
    }));
  };

  const handleRemoveSubject = (subjectCode) => {
    setSelectionNotice(null);
    setSelectedSubjects((prev) => {
      const next = { ...prev };
      delete next[subjectCode];
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectionNotice(null);
    setSelectedSubjects({});
  };

  const handleEnrollSubmit = async () => {
    if (totalCredits === 0 || totalCredits > 24 || scheduleConflicts.length > 0) return;
    
    try {
      setLoadingEnrollment(true);
      const res = await api.post('/registrations', {
        id_student: user.id_student,
        id_period: activePeriodId,
        status: 'Inscrito'
      });
      const id_registration = res?.id_registration || res?.data?.id_registration;

      await Promise.all(selectedList.map(async (item) => {
        return api.post('/registration-details', {
          id_registration,
          id_section: item.id_section,
          corte_1: 0, corte_2: 0, corte_3: 0, corte_4: 0, recuperatorio: 0,
          final_note: 0, attendance_percentage: 0, subject_status: 'Cursando'
        });
      }));

      setEnrolled(selectedList);
      setSelectedSubjects({});
    } catch (err) {
      console.error('Error in handleEnrollSubmit:', err);
      if (err.data && err.data.errors) {
        const errorDetails = err.data.errors.map(e => `${e.campo || e.path || 'Error'}: ${e.mensaje || e.message || ''}`).join('\n');
        alert(`Error de validación:\n${errorDetails}`);
      } else {
        alert(err.message || 'Error al procesar inscripción');
      }
    } finally {
      setLoadingEnrollment(false);
    }
  };

  const handleReset = async () => {
    setShowWithdrawInfo(true);
  };

  const activeGroup = useMemo(() => {
    return pensumSystems.find((group) => group.semester === activeSemester);
  }, [activeSemester, pensumSystems]);

  const eligibleInActiveGroup = useMemo(() => {
    if (!activeGroup) return [];
    return activeGroup.subjects.filter((subject) => {
      if (isSubjectPassed(subject)) return false;
      if (!isSubjectPrereqMet(subject)) return false;
      const sections = getSectionsForSubject(subject);
      return sections.some((sec) => sec.hasTeacher && (sec.capacity - sec.enrolled) > 0);
    });
  }, [activeGroup, isSubjectPassed, isSubjectPrereqMet, getSectionsForSubject]);

  const allEligibleSelectedInActiveGroup = useMemo(() => {
    if (eligibleInActiveGroup.length === 0) return false;
    return eligibleInActiveGroup.every((subj) => selectedSubjects[subj.code] !== undefined);
  }, [eligibleInActiveGroup, selectedSubjects]);

  const handleToggleAllEligibleInGroup = () => {
    if (!activeGroup || eligibleInActiveGroup.length === 0) return;
    setSelectionNotice(null);

    if (allEligibleSelectedInActiveGroup) {
      setSelectedSubjects((prev) => {
        const next = { ...prev };
        eligibleInActiveGroup.forEach((subj) => {
          delete next[subj.code];
        });
        return next;
      });
      return;
    }

    const nextSelected = { ...selectedSubjects };
    const workingSchedules = selectedList.map((item) => ({
      code: item.code,
      schedule: item.schedule
    }));
    let runningCredits = totalCredits;
    let addedCount = 0;
    let skippedByCredits = 0;
    let skippedByConflict = 0;

    eligibleInActiveGroup.forEach((subject) => {
      if (nextSelected[subject.code] !== undefined) return;

      if (runningCredits + subject.credits > 24) {
        skippedByCredits += 1;
        return;
      }

      const sections = getSectionsForSubject(subject);
      const validIdx = sections.findIndex((sec) => {
        if (!sec.hasTeacher) return false;
        const hasSeats = (sec.capacity - sec.enrolled) > 0;
        if (!hasSeats) return false;
        return !workingSchedules.some((w) => hasOverlap(w.schedule, sec.schedule));
      });

      if (validIdx === -1) {
        skippedByConflict += 1;
        return;
      }

      nextSelected[subject.code] = validIdx;
      workingSchedules.push({ code: subject.code, schedule: sections[validIdx].schedule });
      runningCredits += subject.credits;
      addedCount += 1;
    });

    setSelectedSubjects(nextSelected);

    if (skippedByCredits > 0 || skippedByConflict > 0) {
      const reasons = [];
      if (skippedByCredits > 0) reasons.push(`${skippedByCredits} por límite de 24 UC`);
      if (skippedByConflict > 0) reasons.push(`${skippedByConflict} por choque de horario`);
      setSelectionNotice({
        tone: 'warning',
        text: `Se seleccionaron ${addedCount} asignatura${addedCount === 1 ? '' : 's'}. Se omitieron ${reasons.join(' y ')}.`
      });
    }
  };

  if (loadingEnrollment) {
    return (
      <AdminPageShell
        eyebrow="Inscripción de Materias"
        title="Proceso de Inscripción de Unidades Curriculares"
        subtitle="Verificando estado del período..."
      >
        <div style={{ padding: '60px', textAlign: 'center', color: '#64748b' }}>
          <span>Consultando datos en el sistema...</span>
        </div>
      </AdminPageShell>
    );
  }

  if (!hasActivePeriod) {
    return (
      <AdminPageShell
        eyebrow="Inscripción de Materias"
        title="Proceso de Inscripción Cerrado"
        subtitle="No hay un período académico activo en este momento."
      >
        <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', background: '#ffffff', borderRadius: '18px' }}>
          <AlertTriangle size={64} style={{ color: '#eab308', margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
            Inscripción Fuera de Período
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.95rem', maxWidth: '600px', margin: '0 auto 24px', lineHeight: 1.6 }}>
            No hay un período académico activo en este momento. Por favor, mantente atento a los canales informativos institucionales para conocer las fechas de apertura del próximo ciclo académico, o ponte en contacto con el departamento de Control de Estudios.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <Link to="/student/dashboard" style={{ textDecoration: 'none' }}>
              <ActionButton variant="primary">Volver al Panel Principal</ActionButton>
            </Link>
          </div>
        </div>
      </AdminPageShell>
    );
  }

  if (hasActivePeriod && !isEnrollmentOpen && enrolled.length === 0) {
    return (
      <AdminPageShell
        eyebrow="Inscripción de Materias"
        title="Inscripción Cerrada"
        subtitle={`El período ${activePeriodName} está activo pero las inscripciones no están abiertas.`}
      >
        <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', background: '#ffffff', borderRadius: '18px' }}>
          <AlertTriangle size={64} style={{ color: '#eab308', margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
            Inscripciones no disponibles
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.95rem', maxWidth: '600px', margin: '0 auto 24px', lineHeight: 1.6 }}>
            El período <strong>{activePeriodName}</strong> se encuentra activo, pero las inscripciones aún no han sido habilitadas. Consulta con el departamento de Control de Estudios para más información.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <Link to="/student/dashboard" style={{ textDecoration: 'none' }}>
              <ActionButton variant="primary">Volver al Panel Principal</ActionButton>
            </Link>
          </div>
        </div>
      </AdminPageShell>
    );
  }

  if (enrolled.length > 0) {
    return (
      <AdminPageShell
        eyebrow="Inscripción de Materias"
        title="Proceso de Inscripción de Unidades Curriculares"
        subtitle="Tu inscripción para el periodo académico actual ha sido formalizada."
      >
        <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', background: '#ffffff', borderRadius: '18px' }}>
          <CheckCircle size={64} style={{ color: '#16a34a', margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
            Inscripción Confirmada Exitosamente
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.95rem', maxWidth: '600px', margin: '0 auto 24px', lineHeight: 1.6 }}>
            Has completado el proceso de matriculación para el periodo <strong>{activePeriodName}</strong>. Puedes consultar tu horario de clases o generar tu comprobante de inscripción oficial.
          </p>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '24px' }}>
            <Link to="/student/schedule" style={{ textDecoration: 'none' }}>
              <ActionButton variant="primary">Ver Mi Horario</ActionButton>
            </Link>
            <Link to="/student/documents" style={{ textDecoration: 'none' }}>
              <ActionButton variant="accent">Comprobante de Inscripción</ActionButton>
            </Link>
          </div>

          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '24px', maxWidth: '300px', margin: '0 auto' }}>
            <ActionButton variant="danger" onClick={handleReset} style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
              <Info size={12} /> Solicitar retiro de asignaturas
            </ActionButton>
          </div>
        </div>

        <ConfirmDialog
          open={showWithdrawInfo}
          title="Solicitar retiro de asignaturas"
          message="Para retirar una o más asignaturas, debe comunicarse con el departamento de Control de Estudios. Un administrador procesará su solicitud y los cambios se verán reflejados en su horario y récord académico."
          confirmText="Entendido"
          variant="accent"
          hideCancel
          onConfirm={() => setShowWithdrawInfo(false)}
          onCancel={() => setShowWithdrawInfo(false)}
        />
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      eyebrow="Inscripción de Materias"
      title="Selección de Unidades Curriculares"
      subtitle={`Período: ${activePeriodName}. Selecciona asignaturas según tu límite de créditos y prelaciones.`}
    >
      <div className="enrollment-grid">
        {/* Available Subjects column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0, width: '100%' }}>
          
          {/* Semester / Trimester selection dropdown */}
          <div style={{ display: 'block', width: '100%' }}>
            <span style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
              {activeGroup?.isTrimestral ? 'Seleccionar Trimestre' : 'Seleccionar Semestre'}
            </span>
            <CustomSelect
              value={activeSemester}
              onChange={(val) => setActiveSemester(Number(val))}
              options={pensumSystems.map((group) => {
                const selectedInGroup = group.subjects.filter((s) => selectedSubjects[s.code] !== undefined).length;
                const baseLabel = group.termName || `${group.isTrimestral ? 'Trimestre' : 'Semestre'} ${group.semester}`;
                return {
                  value: group.semester,
                  label: selectedInGroup > 0 ? `${baseLabel} (${selectedInGroup} selec.)` : baseLabel
                };
              })}
            />
          </div>

          {selectionNotice && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: selectionNotice.tone === 'danger' ? '#fff1f2' : '#fffbeb',
                color: selectionNotice.tone === 'danger' ? '#b91c1c' : '#92400e',
                border: selectionNotice.tone === 'danger' ? '1px solid #fecdd3' : '1px solid #fde68a',
                fontSize: '0.84rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                <span>{selectionNotice.text}</span>
              </div>
              <button
                type="button"
                aria-label="Cerrar aviso"
                onClick={() => setSelectionNotice(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                  flexShrink: 0
                }}
              >
                <X size={15} />
              </button>
            </div>
          )}

          {activeGroup && (
            <SectionCard
              title={`Asignaturas - ${activeGroup.termName || `${activeGroup.isTrimestral ? 'Trimestre' : 'Semestre'} ${activeGroup.semester}`}`}
              description={`Unidades curriculares ofertadas correspondientes al ${activeGroup.isTrimestral ? 'trimestre' : 'semestre'} ${activeGroup.semester}.`}
              actions={
                eligibleInActiveGroup.length > 0 ? (
                  <ActionButton
                    className="enrollment-bulk-btn"
                    variant={allEligibleSelectedInActiveGroup ? 'ghost' : 'secondary'}
                    onClick={handleToggleAllEligibleInGroup}
                    style={{ padding: '7px 12px', fontSize: '0.78rem', borderRadius: '10px' }}
                  >
                    {allEligibleSelectedInActiveGroup ? (
                      <>
                        <Square size={14} /> Quitar del {activeGroup.isTrimestral ? 'trimestre' : 'semestre'}
                      </>
                    ) : (
                      <>
                        <CheckSquare size={14} /> Seleccionar habilitadas ({eligibleInActiveGroup.length})
                      </>
                    )}
                  </ActionButton>
                ) : null
              }
              style={{ overflow: 'visible' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0, width: '100%' }}>
                {activeGroup.subjects.map((subject) => {
                  const isPassed = isSubjectPassed(subject);
                  const isPrereqMet = isSubjectPrereqMet(subject);
                  const isBlocked = !isPassed && !isPrereqMet;
                  const sections = getSectionsForSubject(subject);
                  const hasAssignedTeacher = sections.some((sec) => sec.hasTeacher);
                  const hasEnrollableSection = sections.some((sec) => sec.hasTeacher && (sec.capacity - sec.enrolled) > 0);
                  const isSelected = selectedSubjects[subject.code] !== undefined;
                  const isDisabled = isPassed || isBlocked || sections.length === 0 || (!isSelected && !hasEnrollableSection);
                  const chosenSection = isSelected ? (sections[selectedSubjects[subject.code]] || sections[0]) : null;
                  const singleSection = sections.length === 1 ? sections[0] : null;

                  return (
                    <div
                      key={subject.code}
                      style={{
                        padding: '11px 14px',
                        border: isSelected ? '1px solid #f5c400' : '1px solid #e2e8f0',
                        borderRadius: '12px',
                        background: isSelected ? 'rgba(255, 209, 0, 0.06)' : '#ffffff',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        opacity: isBlocked ? 0.6 : 1,
                        transition: 'border-color 0.15s ease, background-color 0.15s ease',
                        minWidth: 0,
                        width: '100%'
                      }}
                    >
                      <div
                        onClick={() => {
                          if (!isDisabled) handleToggleSubject(subject.code);
                        }}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '12px',
                          flexWrap: 'wrap',
                          minWidth: 0,
                          width: '100%',
                          cursor: isDisabled ? 'default' : 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', minWidth: 0, flex: '1 1 220px' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={isDisabled}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => handleToggleSubject(subject.code)}
                            style={{
                              cursor: isDisabled ? 'not-allowed' : 'pointer',
                              width: '17px',
                              height: '17px',
                              accentColor: '#051124',
                              marginTop: '3px',
                              flexShrink: 0
                            }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <strong style={{ display: 'block', fontSize: '0.94rem', color: '#0f172a', lineHeight: 1.3, wordBreak: 'break-word' }}>
                              {subject.name}
                            </strong>
                            <span style={{ fontSize: '0.76rem', color: '#64748b', display: 'block', marginTop: '2px', wordBreak: 'break-word' }}>
                              Cód: <strong>{subject.code}</strong> · <strong>{subject.credits} UC</strong>
                              {subject.prereq && subject.prereq !== 'Ninguno' && (
                                <> · Prelación: <em>{subject.prereq}</em></>
                              )}
                            </span>

                            {/* Single section info inline: never expands the card vertically */}
                            {!isPassed && !isBlocked && singleSection && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                  gap: '6px',
                                  marginTop: '4px',
                                  fontSize: '0.74rem',
                                  color: isSelected ? '#0f172a' : '#475569'
                                }}
                              >
                                <Clock size={12} style={{ color: '#64748b', flexShrink: 0 }} />
                                <span>
                                  <strong>Sec. {singleSection.code}</strong> · {singleSection.schedule}
                                  {singleSection.classroom ? ` (${singleSection.classroom})` : ''} · {singleSection.teacher} ·{' '}
                                  <strong style={{ color: (singleSection.capacity - singleSection.enrolled) > 0 ? '#15803d' : '#dc2626' }}>
                                    {Math.max(0, singleSection.capacity - singleSection.enrolled)} cupos
                                  </strong>
                                </span>
                              </span>
                            )}

                            {/* Multiple sections hint when not yet selected */}
                            {!isPassed && !isBlocked && !isSelected && sections.length > 1 && (
                              <span style={{ display: 'block', marginTop: '3px', fontSize: '0.74rem', color: '#475569' }}>
                                {sections.length} secciones disponibles — marca para elegir horario
                              </span>
                            )}
                          </div>
                        </div>

                        <div style={{ flexShrink: 0 }}>
                          {isPassed && (
                            <StatusBadge tone="success" style={{ fontSize: '0.7rem' }}>
                              Aprobada
                            </StatusBadge>
                          )}
                          {isBlocked && (
                            <StatusBadge tone="danger" style={{ fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <AlertTriangle size={10} /> Prelada ({subject.prereq})
                            </StatusBadge>
                          )}
                          {!isPassed && !isBlocked && !isSelected && sections.length > 0 && hasEnrollableSection && (
                            <StatusBadge tone="info" style={{ fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {subject.prereq !== 'Ninguno' && <CheckCircle size={10} />}
                              Habilitada
                            </StatusBadge>
                          )}
                          {!isPassed && !isBlocked && !isSelected && sections.length > 0 && !hasAssignedTeacher && (
                            <StatusBadge tone="neutral" style={{ fontSize: '0.7rem' }}>
                              Sin docente
                            </StatusBadge>
                          )}
                          {!isPassed && !isBlocked && !isSelected && sections.length > 0 && hasAssignedTeacher && !hasEnrollableSection && (
                            <StatusBadge tone="danger" style={{ fontSize: '0.7rem' }}>
                              Sin cupos
                            </StatusBadge>
                          )}
                          {!isPassed && !isBlocked && !isSelected && sections.length === 0 && (
                            <StatusBadge tone="neutral" style={{ fontSize: '0.7rem' }}>
                              Sin secciones
                            </StatusBadge>
                          )}
                          {isSelected && (
                            <StatusBadge tone="warning" style={{ fontSize: '0.7rem' }}>
                              Seleccionada
                            </StatusBadge>
                          )}
                        </div>
                      </div>

                      {/* Compact inline section picker ONLY when subject has 2+ sections */}
                      {isSelected && sections.length > 1 && (
                        <div className="enrollment-section-picker" style={{ paddingLeft: '27px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {sections.length <= 4 ? (
                            <>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {sections.map((sec, idx) => {
                                  const active = selectedSubjects[subject.code] === idx;
                                  const spotsLeft = Math.max(0, sec.capacity - sec.enrolled);
                                  const isFull = spotsLeft === 0;
                                  const missingTeacher = !sec.hasTeacher;
                                  const chipDisabled = (isFull || missingTeacher) && !active;
                                  return (
                                    <button
                                      key={sec.id_section || `${sec.code}-${idx}`}
                                      type="button"
                                      className="enrollment-section-chip"
                                      disabled={chipDisabled}
                                      title={
                                        missingTeacher
                                          ? `${sec.code} · No disponible: sin docente asignado`
                                          : `${sec.code} · ${sec.schedule} · Aula: ${sec.classroom} · Prof: ${sec.teacher} · Cupos: ${spotsLeft}`
                                      }
                                      onClick={() => handleSectionChange(subject.code, idx)}
                                      style={{
                                        padding: '5px 10px',
                                        borderRadius: '8px',
                                        border: active ? '1px solid #051124' : '1px solid #cbd5e1',
                                        background: active ? '#051124' : (missingTeacher ? '#f8fafc' : '#ffffff'),
                                        color: active ? '#ffffff' : (chipDisabled ? '#94a3b8' : '#0f172a'),
                                        fontSize: '0.75rem',
                                        fontWeight: active ? 700 : 500,
                                        cursor: chipDisabled ? 'not-allowed' : 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        transition: 'all 0.15s ease'
                                      }}
                                    >
                                      <span>{sec.code}</span>
                                      <span style={{ opacity: active ? 0.85 : 0.75 }}>· {sec.schedule}</span>
                                      <span
                                        style={{
                                          fontSize: '0.68rem',
                                          padding: '1px 5px',
                                          borderRadius: '99px',
                                          background: active ? 'rgba(255,209,0,0.2)' : '#f1f5f9',
                                          color: active ? '#ffd100' : (missingTeacher || isFull ? '#dc2626' : '#475569')
                                        }}
                                      >
                                        {missingTeacher ? 'Sin docente' : (isFull ? 'Llena' : `${spotsLeft}`)}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                              {chosenSection && (
                                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                  Aula: <strong>{chosenSection.classroom}</strong> · Prof: {chosenSection.teacher}
                                </span>
                              )}
                            </>
                          ) : (
                            <CustomSelect
                              value={selectedSubjects[subject.code]}
                              onChange={(val) => handleSectionChange(subject.code, val)}
                              options={sections
                                .map((sec, idx) => ({ sec, idx }))
                                .filter(({ sec }) => sec.hasTeacher)
                                .map(({ sec, idx }) => ({
                                  value: idx,
                                  label: `${sec.code} · ${sec.schedule} (${sec.classroom}) · ${sec.teacher} [${Math.max(0, sec.capacity - sec.enrolled)} cupos]`
                                }))}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          )}
        </div>

        {/* Enrollment summary column (always sticky with internal scroll list) */}
        <div className="enrollment-grid-summary" style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'sticky', top: '20px', minWidth: 0, width: '100%' }}>
          <SectionCard
            title="Resumen de Matrícula"
            description="Tus unidades curriculares seleccionadas."
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Credits progress & count */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' }}>
                    Carga Académica
                  </span>
                  <strong style={{ color: totalCredits > 24 ? '#dc2626' : '#0f172a', fontSize: '1.05rem' }}>
                    {totalCredits} <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>/ 24 UC</span>
                  </strong>
                </div>
                <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, (totalCredits / 24) * 100)}%`,
                      height: '100%',
                      background: totalCredits > 24 ? '#dc2626' : (totalCredits > 0 ? '#051124' : 'transparent'),
                      borderRadius: '99px',
                      transition: 'width 0.2s ease'
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '0.74rem', color: '#64748b' }}>
                  <span>{selectedList.length} {selectedList.length === 1 ? 'asignatura' : 'asignaturas'}</span>
                  <span>{Math.max(0, 24 - totalCredits)} UC disponibles</span>
                </div>
              </div>

              {/* Warnings/Alerts */}
              {totalCredits > 24 && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#fff1f2', color: '#b91c1c', border: '1px solid #fecdd3', fontSize: '0.82rem', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                  <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>Has excedido el límite de 24 créditos permitidos.</span>
                </div>
              )}

              {scheduleConflicts.length > 0 && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#fff1f2', color: '#b91c1c', border: '1px solid #fecdd3', fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                    <span style={{ fontWeight: 700 }}>Conflicto de Horarios:</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.78rem' }}>
                    {scheduleConflicts.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              )}

              {/* Selected List with internal scroll */}
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.06em' }}>
                    Detalle Selección ({selectedList.length})
                  </span>
                  {selectedList.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        color: '#64748b',
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      Limpiar todo
                    </button>
                  )}
                </div>

                {selectedList.length === 0 ? (
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem', fontStyle: 'italic', textAlign: 'center', padding: '14px 0' }}>
                    Marca las asignaturas en la lista para armar tu matrícula.
                  </p>
                ) : (
                  <div
                    className="enrollment-summary-list custom-select-list"
                    style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
                  >
                    {selectedList.map((item) => (
                      <div
                        key={item.code}
                        style={{
                          background: '#f8fafc',
                          padding: '8px 10px',
                          border: '1px solid #e2e8f0',
                          borderRadius: '10px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px'
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <strong
                            style={{
                              display: 'block',
                              fontSize: '0.84rem',
                              color: '#0f172a',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                            title={item.name}
                          >
                            {item.name}
                          </strong>
                          <span style={{ fontSize: '0.71rem', color: '#64748b', display: 'block' }}>
                            Sec. <strong>{item.sectionCode}</strong> · {item.schedule}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <StatusBadge tone="info" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                            {item.credits} UC
                          </StatusBadge>
                          <button
                            type="button"
                            className="enrollment-remove-btn"
                            aria-label={`Quitar ${item.name}`}
                            title={`Quitar ${item.name}`}
                            onClick={() => handleRemoveSubject(item.code)}
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              border: '1px solid #e2e8f0',
                              background: '#ffffff',
                              color: '#64748b',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              padding: 0
                            }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Submit */}
              <ActionButton
                variant="accent"
                disabled={totalCredits === 0 || totalCredits > 24 || scheduleConflicts.length > 0}
                onClick={handleEnrollSubmit}
                style={{ width: '100%', minHeight: '44px' }}
              >
                Confirmar Inscripción
              </ActionButton>
            </div>
          </SectionCard>
        </div>
      </div>
      </AdminPageShell>
    );
  }
