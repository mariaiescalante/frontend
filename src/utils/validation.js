/**
 * Utilidades centralizadas de sanitización en tiempo real y validación de campos para SGUMS.
 *
 * Reglas generales acordadas:
 * - Nombres y Apellidos: Solo letras y espacios | Mín: 2, Máx: 30 caracteres.
 * - Cédula (V/E): Solo números | Mín: 6, Máx: 10 dígitos (Pasaporte P: alfanumérico 6–15).
 * - Teléfono: Solo números | 10 a 11 dígitos.
 * - Correo electrónico: Formato válido | Máx: 100 caracteres.
 * - Códigos (Carrera, Materia, Sección, Aula): Alfanumérico + guión (A-Z, 0-9, -) en mayúsculas | Máx: 15 caracteres.
 * - Nombres descriptivos (Carreras, Materias, Aulas, Pensum): Letras, números y signos básicos | Mín: 3, Máx: 100 caracteres.
 * - Semestres / Trimestres por carrera:
 *   - Semestral: 8 o 12 semestres.
 *   - Trimestral: 12 trimestres.
 * - Unidades de crédito: Solo números enteros (1 a 10).
 * - Cupos / Capacidad de aula o sección: Solo números enteros (1 a 100).
 * - Calificaciones / Notas: Solo números de 0 a 20 (con soporte decimal).
 */

export const LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 30,
  DOC_MIN: 6,
  DOC_MAX: 10,
  PASSPORT_MAX: 15,
  PHONE_MIN: 10,
  PHONE_MAX: 11,
  EMAIL_MAX: 100,
  USERNAME_MIN: 3,
  USERNAME_MAX: 30,
  CODE_MIN: 2,
  CODE_MAX: 15,
  CAREER_NAME_MAX: 50,
  TITLE_MIN: 3,
  TITLE_MAX: 100,
  BUILDING_MAX: 60,
  PERIOD_NAME_MIN: 3,
  PERIOD_NAME_MAX: 20,
  CREDITS_MIN: 1,
  CREDITS_MAX: 10,
  CAPACITY_MIN: 1,
  CAPACITY_MAX: 100,
  GRADE_MIN: 0,
  GRADE_MAX: 20,
  ADDRESS_MIN: 5,
  ADDRESS_MAX: 160,
  RESOURCES_MAX: 200,
  NOTES_MAX: 300,
  CONTENT_MAX: 120,
  MIN_AGE: 17
};

const LETTERS_ONLY_REGEX = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s'-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_REGEX = /^[A-Z0-9-]+$/;

/**
 * Permite únicamente letras (incluyendo acentos y ñ) y espacios.
 * Limita la longitud máxima (por defecto 30).
 */
export function sanitizeLettersOnly(value = '', maxLength = LIMITS.NAME_MAX) {
  return String(value)
    .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s'-]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, maxLength);
}

/**
 * Permite únicamente dígitos numéricos (0-9).
 * Limita la longitud máxima.
 */
export function sanitizeDigitsOnly(value = '', maxLength = LIMITS.DOC_MAX) {
  return String(value)
    .replace(/\D/g, '')
    .slice(0, maxLength);
}

/**
 * Sanitiza número de documento según el tipo:
 * - V / E: Solo números (máx 10 dígitos)
 * - P (Pasaporte): Alfanumérico en mayúsculas (máx 15 caracteres)
 */
export function sanitizeDocumentNumber(value = '', docType = 'V') {
  if (String(docType).toUpperCase() === 'P') {
    return String(value)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, LIMITS.PASSPORT_MAX);
  }
  return sanitizeDigitsOnly(value, LIMITS.DOC_MAX);
}

/**
 * Sanitiza códigos institucionales (Carrera, Materia, Aula, etc.):
 * Convierte a mayúsculas y permite solo A-Z, 0-9 y guión (-), hasta 15 caracteres.
 */
export function sanitizeCode(value = '', maxLength = LIMITS.CODE_MAX) {
  return String(value)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, maxLength);
}

/**
 * Sanitiza nombres descriptivos (Carreras, Materias, Pensums, Aulas, Edificios):
 * Permite letras, números, espacios y puntuación básica (.,()-/).
 */
export function sanitizeTitleText(value = '', maxLength = LIMITS.TITLE_MAX) {
  return String(value)
    .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s.,()\-/]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, maxLength);
}

/**
 * Sanitiza el nombre de un período académico (ej: 2026-I, 2027-T1):
 * Permite letras, números, guiones y espacios hasta 20 caracteres.
 */
export function sanitizePeriodName(value = '', maxLength = LIMITS.PERIOD_NAME_MAX) {
  return String(value)
    .toUpperCase()
    .replace(/[^A-Z0-9-\s]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, maxLength);
}

/**
 * Sanitiza nombre de usuario (username):
 * Sin espacios, solo letras, números y (._-), máx 30 caracteres.
 */
export function sanitizeUsername(value = '', maxLength = LIMITS.USERNAME_MAX) {
  return String(value)
    .replace(/[^A-Za-z0-9._-]/g, '')
    .slice(0, maxLength);
}

/**
 * Sanitiza correo electrónico:
 * Elimina espacios en blanco y limita a 100 caracteres.
 */
export function sanitizeEmail(value = '', maxLength = LIMITS.EMAIL_MAX) {
  return String(value)
    .replace(/\s/g, '')
    .slice(0, maxLength);
}

/**
 * Sanitiza un número entero positivo dentro de un rango (ej: créditos 1-10, cupos 1-100).
 * Si el usuario borra el campo temporalmente mientras escribe, permite cadena vacía ''.
 */
export function sanitizeIntRange(value = '', min = 1, max = 100) {
  void min;
  const digits = String(value).replace(/\D/g, '');
  if (digits === '') return '';
  const num = parseInt(digits, 10);
  if (Number.isNaN(num)) return '';
  if (num > max) return String(max);
  return String(num);
}

/**
 * Sanitiza una calificación / nota en tiempo real (escala 0 a 20, hasta 1 o 2 decimales).
 */
export function sanitizeGradeInput(value = '') {
  if (value === '' || value === null || value === undefined) return '';
  let cleaned = String(value).replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!cleaned) return '';

  const parts = cleaned.split('.');
  if (parts.length > 2) {
    cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
  }

  const [intPart, decPart] = cleaned.split('.');
  if (decPart !== undefined) {
    cleaned = `${intPart}.${decPart.slice(0, 2)}`;
  }

  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric)) return '';
  if (numeric > LIMITS.GRADE_MAX) return String(LIMITS.GRADE_MAX);
  if (numeric < LIMITS.GRADE_MIN) return String(LIMITS.GRADE_MIN);

  return cleaned;
}

/**
 * Validaciones puntuales con mensaje de error (devuelven string vacío '' si es válido)
 */
export function validatePersonName(value = '', label = 'El nombre', required = true) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return required ? `${label} es obligatorio.` : '';
  }
  if (trimmed.length < LIMITS.NAME_MIN || trimmed.length > LIMITS.NAME_MAX) {
    return `${label} debe tener entre ${LIMITS.NAME_MIN} y ${LIMITS.NAME_MAX} letras.`;
  }
  if (!LETTERS_ONLY_REGEX.test(trimmed)) {
    return `${label} solo puede contener letras y espacios.`;
  }
  return '';
}

export function validateEmailField(value = '', required = true) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return required ? 'El correo electrónico es obligatorio.' : '';
  }
  if (trimmed.length > LIMITS.EMAIL_MAX) {
    return `El correo no puede exceder ${LIMITS.EMAIL_MAX} caracteres.`;
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'El correo electrónico no tiene un formato válido.';
  }
  return '';
}

export function validateDocumentField(value = '', docType = 'V') {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return 'El número de documento / cédula es obligatorio.';
  }
  if (String(docType).toUpperCase() === 'P') {
    if (!/^[A-Z0-9]{6,15}$/i.test(trimmed)) {
      return 'El pasaporte debe contener entre 6 y 15 caracteres alfanuméricos.';
    }
    return '';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < LIMITS.DOC_MIN || digits.length > LIMITS.DOC_MAX) {
    return `La cédula debe contener solo números y tener entre ${LIMITS.DOC_MIN} y ${LIMITS.DOC_MAX} dígitos.`;
  }
  return '';
}

export function validatePhoneField(value = '', required = true) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return required ? 'El número de teléfono es obligatorio.' : '';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < LIMITS.PHONE_MIN || digits.length > LIMITS.PHONE_MAX) {
    return `El teléfono debe contener entre ${LIMITS.PHONE_MIN} y ${LIMITS.PHONE_MAX} dígitos.`;
  }
  return '';
}

export function validateUsernameField(value = '', required = true) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return required ? 'El nombre de usuario es obligatorio.' : '';
  }
  if (trimmed.length < LIMITS.USERNAME_MIN || trimmed.length > LIMITS.USERNAME_MAX) {
    return `El nombre de usuario debe tener entre ${LIMITS.USERNAME_MIN} y ${LIMITS.USERNAME_MAX} caracteres.`;
  }
  if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    return 'El usuario solo puede contener letras, números y los signos . _ -';
  }
  return '';
}

export function validateCodeField(value = '', label = 'El código', required = true) {
  const trimmed = String(value || '').trim().toUpperCase();
  if (!trimmed) {
    return required ? `${label} es obligatorio.` : '';
  }
  if (trimmed.length < LIMITS.CODE_MIN || trimmed.length > LIMITS.CODE_MAX) {
    return `${label} debe tener entre ${LIMITS.CODE_MIN} y ${LIMITS.CODE_MAX} caracteres.`;
  }
  if (!CODE_REGEX.test(trimmed)) {
    return `${label} solo puede contener letras en mayúscula, números y guión (-).`;
  }
  return '';
}

export function validateTitleField(value = '', label = 'El nombre', minLength = LIMITS.TITLE_MIN, maxLength = LIMITS.TITLE_MAX, required = true) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return required ? `${label} es obligatorio.` : '';
  }
  if (trimmed.length < minLength || trimmed.length > maxLength) {
    return `${label} debe tener entre ${minLength} y ${maxLength} caracteres.`;
  }
  return '';
}

export function getMaxBirthDate() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - LIMITS.MIN_AGE);
  return d.toISOString().split('T')[0];
}

export function validateBirthDate(dateStr = '') {
  if (!dateStr) return 'La fecha de nacimiento es obligatoria.';
  const birth = new Date(dateStr + 'T00:00:00');
  if (isNaN(birth.getTime())) return 'La fecha de nacimiento no es válida.';
  const maxDate = new Date();
  maxDate.setFullYear(maxDate.getFullYear() - LIMITS.MIN_AGE);
  if (birth > maxDate) {
    return `Debes tener al menos ${LIMITS.MIN_AGE} años para registrarte en el sistema.`;
  }
  return '';
}

export function validateCareerTerms(totalTerms, regime = 'Semestral') {
  const num = parseInt(totalTerms, 10);
  const isTrimestral = String(regime).toLowerCase().includes('trimestr');
  if (isTrimestral) {
    if (num !== 12) {
      return 'Una carrera en régimen trimestral debe tener exactamente 12 trimestres.';
    }
  } else {
    if (num !== 8 && num !== 12) {
      return 'Una carrera en régimen semestral debe tener 8 o 12 semestres.';
    }
  }
  return '';
}

export function validateGradeField(value = '', required = true) {
  const trimmed = String(value ?? '').trim();
  if (trimmed === '') {
    return required ? 'La calificación es obligatoria.' : '';
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < LIMITS.GRADE_MIN || num > LIMITS.GRADE_MAX) {
    return `La calificación debe ser un número entre ${LIMITS.GRADE_MIN} y ${LIMITS.GRADE_MAX}.`;
  }
  return '';
}

export function validatePeriodDates(
  startDateStr = '',
  endDateStr = '',
  periodName = '',
  periodType = 'Semestral',
  periodStatus = 'Planificacion',
  isEditing = false
) {
  if (!startDateStr || !endDateStr) {
    return 'Debes ingresar tanto la fecha de inicio como la fecha de culminación.';
  }

  const start = new Date(startDateStr + 'T00:00:00');
  const end = new Date(endDateStr + 'T00:00:00');

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return 'Las fechas ingresadas no tienen un formato válido.';
  }

  if (start >= end) {
    return 'La fecha de inicio debe ser anterior a la fecha de culminación.';
  }

  const startYear = start.getFullYear();
  const endYear = end.getFullYear();
  const currentYear = new Date().getFullYear();

  if (startYear < 2000 || endYear < 2000) {
    return 'Las fechas del período deben ser posteriores al año 2000.';
  }
  if (startYear > currentYear + 3 || endYear > currentYear + 3) {
    return `Las fechas no pueden superar el año ${currentYear + 3}.`;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Validación de períodos en el pasado según estado operativo
  const isHistorical = periodStatus === 'Culminado';

  if (!isHistorical) {
    // 1. Fecha de culminación no puede estar en el pasado
    if (end < today) {
      return 'La fecha de culminación no puede estar en el pasado para un período en planificación o activo. Si es un ciclo anterior ya cerrado, márcalo como "Culminado".';
    }

    // 2. Margen de cortesía de hasta 30 días para la fecha de inicio al crear un nuevo período
    if (!isEditing) {
      const graceDays = 30;
      const earliestAllowed = new Date(today);
      earliestAllowed.setDate(earliestAllowed.getDate() - graceDays);
      if (start < earliestAllowed) {
        return `La fecha de inicio no puede ser anterior a más de ${graceDays} días en el pasado para un período operativo. Si deseas registrar un período histórico que ya finalizó, márcalo como "Culminado".`;
      }
    }
  } else {
    // Si se crea o edita como Culminado, no puede terminar en el futuro
    if (end > today) {
      return 'Un período no puede marcarse como "Culminado" si su fecha de culminación es futura.';
    }
  }

  const diffMs = end.getTime() - start.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const isTrimestral = (periodType || '').toLowerCase().includes('trimestr');
  const minDays = isTrimestral ? 60 : 90;

  if (diffDays < minDays) {
    const regimenDesc = isTrimestral ? 'trimestral (mínimo 60 días)' : 'semestral (mínimo 90 días)';
    return `La duración del período es muy corta (${diffDays} días). Para un régimen ${regimenDesc}, ingresa fechas con una duración coherente.`;
  }

  if (diffDays > 366) {
    return `La duración del período no puede exceder 1 año (366 días). Actualmente abarca ${diffDays} días.`;
  }

  if (periodName) {
    const yearMatch = periodName.match(/\b(20\d\d)\b/);
    if (yearMatch) {
      const namedYear = parseInt(yearMatch[1], 10);
      if (startYear !== namedYear && endYear !== namedYear && startYear !== namedYear - 1) {
        return `El año de las fechas (${startYear} - ${endYear}) no coincide con el año indicado en el nombre del período (${namedYear}).`;
      }
    }
  }

  return '';
}

/**
 * Normaliza nombres de días a formato canónico con tilde.
 */
export function normalizeDay(dayStr = '') {
  if (!dayStr) return '';
  const clean = String(dayStr).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (clean.startsWith('lun')) return 'Lunes';
  if (clean.startsWith('mar')) return 'Martes';
  if (clean.startsWith('mie')) return 'Miércoles';
  if (clean.startsWith('jue')) return 'Jueves';
  if (clean.startsWith('vie')) return 'Viernes';
  if (clean.startsWith('sab')) return 'Sábado';
  if (clean.startsWith('dom')) return 'Domingo';
  return String(dayStr).trim();
}

/**
 * Convierte una hora en formato string ("08:00 AM", "14:30", "08:00") a minutos desde medianoche (0 - 1440).
 */
export function timeStringToMinutes(timeStr = '') {
  if (!timeStr) return null;
  const clean = String(timeStr).trim().toLowerCase();
  const match = clean.match(/^(\d{1,2}):(\d{2})(?:\s*([ap]m))?/);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const ampm = match[3];

  if (ampm === 'pm' && hours < 12) {
    hours += 12;
  } else if (ampm === 'am' && hours === 12) {
    hours = 0;
  } else if (!ampm) {
    if (hours >= 1 && hours <= 6) {
      hours += 12;
    }
  }

  return hours * 60 + minutes;
}

/**
 * Descompone un string de horario (ej: "Lunes 08:00 AM - 10:00 AM", "Lunes/Miércoles 08:00 - 12:00")
 * en días y minutos de inicio y fin.
 */
export function parseSchedule(scheduleStr = '') {
  if (!scheduleStr || typeof scheduleStr !== 'string') return null;

  const dashIndex = scheduleStr.indexOf('-');
  if (dashIndex === -1) return null;

  const leftPart = scheduleStr.substring(0, dashIndex).trim();
  const rightPart = scheduleStr.substring(dashIndex + 1).trim();

  const timeMatch = leftPart.match(/(\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?)$/);
  if (!timeMatch) return null;

  const startTimeStr = timeMatch[1];
  const daysStr = leftPart.substring(0, leftPart.length - startTimeStr.length).trim();
  const endTimeStr = rightPart;

  const startMinutes = timeStringToMinutes(startTimeStr);
  const endMinutes = timeStringToMinutes(endTimeStr);

  if (startMinutes === null || endMinutes === null) return null;

  const days = daysStr
    .split(/[/,]/)
    .map(d => normalizeDay(d))
    .filter(Boolean);

  if (days.length === 0) return null;

  return { days, start: startMinutes, end: endMinutes };
}

/**
 * Determina si dos horarios académicos se solapan en día e intervalo horario.
 * Dos intervalos [A_start, A_end] y [B_start, B_end] chocan sii:
 * comparten al menos un día y: A_start < B_end && A_end > B_start.
 */
export function hasScheduleOverlap(scheduleA, scheduleB) {
  const pA = parseSchedule(scheduleA);
  const pB = parseSchedule(scheduleB);
  if (!pA || !pB) return false;

  const hasCommonDay = pA.days.some(day => pB.days.includes(day));
  if (!hasCommonDay) return false;

  return pA.start < pB.end && pA.end > pB.start;
}

function mergeMinuteIntervals(intervals = []) {
  if (!Array.isArray(intervals) || intervals.length === 0) return [];
  const sorted = [...intervals]
    .filter((iv) => Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end > iv.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged = [];
  sorted.forEach((iv) => {
    const last = merged[merged.length - 1];
    if (last && iv.start <= last.end) {
      last.end = Math.max(last.end, iv.end);
    } else {
      merged.push({ start: iv.start, end: iv.end });
    }
  });
  return merged;
}

/**
 * Evalúa si un horario de sección está cubierto completamente por la disponibilidad
 * registrada de un docente para el período.
 * Si el docente no tiene bloques registrados (availabilityBlocks vacío):
 * retorna { hasAvailability: false, covered: true, uncoveredDays: [] }.
 */
export function isScheduleWithinAvailability(scheduleStr, availabilityBlocks = []) {
  if (!Array.isArray(availabilityBlocks) || availabilityBlocks.length === 0) {
    return { hasAvailability: false, covered: true, uncoveredDays: [] };
  }

  const parsed = parseSchedule(scheduleStr);
  if (!parsed || parsed.end <= parsed.start) {
    return { hasAvailability: true, covered: true, uncoveredDays: [] };
  }

  const byDay = new Map();
  availabilityBlocks.forEach((blk) => {
    const day = normalizeDay(blk.day_of_week || blk.day || '');
    const start = timeStringToMinutes(blk.start_time || blk.start || '');
    const end = timeStringToMinutes(blk.end_time || blk.end || '');
    if (!day || start === null || end === null || end <= start) return;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push({ start, end });
  });

  if (byDay.size === 0) {
    return { hasAvailability: false, covered: true, uncoveredDays: [] };
  }

  const uncoveredDays = [];
  parsed.days.forEach((day) => {
    const merged = mergeMinuteIntervals(byDay.get(day) || []);
    const isCovered = merged.some((iv) => iv.start <= parsed.start && iv.end >= parsed.end);
    if (!isCovered) {
      uncoveredDays.push(day);
    }
  });

  return {
    hasAvailability: true,
    covered: uncoveredDays.length === 0,
    uncoveredDays
  };
}

/**
 * Formatea una hora "HH:MM" (24h) a formato legible corto "8a" / "08:00 AM".
 */
export function formatAvailabilityTime(timeStr = '', compact = false) {
  const mins = timeStringToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  if (compact && m === 0) return `${h12}${suffix === 'AM' ? 'a' : 'p'}`;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}
