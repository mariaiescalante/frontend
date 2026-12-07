/**
 * Parser y formateador centralizado de errores para SGUMS.
 * Convierte errores de red, base de datos, Zod y códigos técnicos en
 * mensajes claros, comprensibles y categorizados en español para el usuario.
 */

export const FIELD_LABELS = {
  // Carreras
  code_career: 'Código de la carrera',
  name_career: 'Nombre de la carrera',
  total_semesters: 'Cantidad de períodos',
  academic_regime: 'Régimen académico',

  // Materias
  code_subject: 'Código de la materia',
  name_subject: 'Nombre de la materia',
  credit_units: 'Unidades de crédito',
  id_pensum: 'Plan de estudios (Pensum)',
  id_semester: 'Semestre / Trimestre',

  // Aulas y Espacios
  code_classroom: 'Código del aula',
  name_classroom: 'Nombre del aula',
  building: 'Edificio / Módulo',
  floor: 'Piso',
  capacity: 'Capacidad de estudiantes',
  classroom_type: 'Tipo de espacio',

  // Pensum
  name_pensum: 'Nombre del pensum',
  resolution_date: 'Fecha de resolución',
  id_career: 'Carrera asociada',

  // Usuarios y personas
  document_id: 'Cédula / Documento de identidad',
  doc_type: 'Tipo de documento',
  first_name: 'Primer nombre',
  second_name: 'Segundo nombre',
  first_lastname: 'Primer apellido',
  second_lastname: 'Segundo apellido',
  email: 'Correo electrónico',
  institutional_email: 'Correo institucional',
  phone: 'Teléfono de contacto',
  password: 'Contraseña',
  birth_date: 'Fecha de nacimiento',
  gender: 'Género',
  address: 'Dirección residencial',
  role: 'Rol de usuario',
  id_role: 'Rol asignado',

  // Secciones e inscripciones
  section_code: 'Código de sección',
  id_period: 'Período académico',
  id_teacher: 'Docente asignado',
  id_section: 'Sección',
  id_student: 'Estudiante',
  quota: 'Cupos disponibles'
};

/**
 * Traduce mensajes técnicos de Zod o del backend a explicaciones claras en español.
 */
export function humanizeValidationMessage(rawMessage) {
  if (!rawMessage) return 'Dato no válido';
  const msg = String(rawMessage).trim();

  // Reglas de longitud de texto
  if (/String must contain at least (\d+) character/i.test(msg)) {
    const min = msg.match(/\d+/)[0];
    return `Debe tener al menos ${min} caracteres`;
  }
  if (/String must contain at most (\d+) character/i.test(msg)) {
    const max = msg.match(/\d+/)[0];
    return `No puede superar los ${max} caracteres`;
  }
  if (/Number must be greater than or equal to (\d+)/i.test(msg)) {
    const min = msg.match(/\d+/)[0];
    return `El valor mínimo permitido es ${min}`;
  }
  if (/Number must be less than or equal to (\d+)/i.test(msg)) {
    const max = msg.match(/\d+/)[0];
    return `El valor máximo permitido es ${max}`;
  }
  if (/Required|Expected string, received null|received undefined/i.test(msg)) {
    return 'Este campo es obligatorio';
  }
  if (/Expected number, received nan/i.test(msg)) {
    return 'Debe ingresar un número válido';
  }
  if (/Invalid email/i.test(msg)) {
    return 'El correo electrónico no tiene un formato válido';
  }
  if (/invalid_enum_value/i.test(msg)) {
    return 'La opción seleccionada no es válida';
  }

  // Restricciones de base de datos
  if (/unique constraint|llave duplicada|duplicat/i.test(msg)) {
    return 'Ya existe un registro con este dato en el sistema';
  }

  return msg;
}

/**
 * Analiza cualquier error (AxiosError, Error nativo, String o respuesta API)
 * y devuelve un objeto descriptivo con categoría, título y mensaje entendible.
 */
export function parseApiError(error) {
  if (!error) return null;

  if (error.__isParsedError) return error;

  // Si el error es un string directo
  if (typeof error === 'string') {
    const lower = error.toLowerCase();
    if (lower.includes('conexión') || lower.includes('red') || lower.includes('network') || lower.includes('failed to fetch')) {
      return {
        type: 'network',
        title: 'Fallo de Conexión',
        message: 'No se pudo conectar con el servidor. Verifica tu conexión a internet o intenta nuevamente.',
        advice: 'Comprueba que tu red esté activa e intenta recargar.',
        __isParsedError: true
      };
    }
    if (lower.includes('duplicad') || lower.includes('ya existe') || lower.includes('registrada') || lower.includes('conflicto')) {
      return {
        type: 'conflict',
        title: 'Registro Ya Existente',
        message: error,
        advice: 'Modifica el valor para evitar duplicar registros en el sistema.',
        __isParsedError: true
      };
    }
    return {
      type: 'validation',
      title: 'Validación de Datos',
      message: error,
      advice: 'Revisa los datos ingresados en el formulario.',
      __isParsedError: true
    };
  }

  const status = error.status || error.response?.status;
  const data = error.data || error.response?.data;
  const rawMsg = error.message || '';
  const errorCode = error.code || '';

  // 1. Error de Conexión o Red (Sin respuesta HTTP)
  const isNetwork = !error.response && (
    errorCode === 'ERR_NETWORK' ||
    errorCode === 'ECONNABORTED' ||
    errorCode === 'ECONNREFUSED' ||
    rawMsg.toLowerCase().includes('network') ||
    rawMsg.toLowerCase().includes('timeout') ||
    rawMsg.toLowerCase().includes('failed to fetch') ||
    rawMsg.toLowerCase().includes('error de red') ||
    !status
  );

  if (isNetwork) {
    const isTimeout = errorCode === 'ECONNABORTED' || rawMsg.toLowerCase().includes('timeout');
    return {
      type: 'network',
      title: isTimeout ? 'Tiempo de Espera Agotado' : 'Fallo de Conexión con el Servidor',
      message: isTimeout
        ? 'El servidor tardó demasiado tiempo en responder a la solicitud.'
        : 'No se pudo establecer comunicación con el servidor del sistema universitario SGUMS.',
      advice: 'Comprueba tu conexión a internet o verifica si el servicio se encuentra activo, e inténtalo nuevamente.',
      __isParsedError: true
    };
  }

  // 2. Conflicto / Registro Duplicado (HTTP 409 o texto de unicidad)
  const isConflict = status === 409 || (
    typeof data?.message === 'string' &&
    (data.message.toLowerCase().includes('ya existe') || data.message.toLowerCase().includes('duplicad'))
  ) || (
    typeof rawMsg === 'string' &&
    (rawMsg.toLowerCase().includes('ya existe') || rawMsg.toLowerCase().includes('duplicad'))
  );

  if (isConflict) {
    let msg = data?.message || rawMsg || 'Ya existe un registro con estos datos en el sistema.';
    if (msg.includes('código') || msg.includes('code_career')) {
      msg = 'Ya existe una carrera con ese código institucional. Por favor utiliza un código diferente.';
    } else if (msg.includes('nombre') || msg.includes('name_career')) {
      msg = 'Ya existe una carrera registrada con ese nombre. Por favor escribe un nombre diferente.';
    }

    return {
      type: 'conflict',
      title: 'Registro Ya Existente',
      message: msg,
      advice: 'Ingresa un código o nombre distinto para evitar duplicados en el catálogo.',
      __isParsedError: true
    };
  }

  // 3. Error de Validación de Datos (HTTP 400)
  if (status === 400 || data?.errors) {
    const validationItems = [];

    if (Array.isArray(data?.errors)) {
      data.errors.forEach((errItem) => {
        if (typeof errItem === 'object') {
          const fieldKey = errItem.campo || errItem.field || errItem.path || '';
          const friendlyField = FIELD_LABELS[fieldKey] || fieldKey;
          const friendlyMessage = humanizeValidationMessage(errItem.mensaje || errItem.message);
          validationItems.push(friendlyField ? `${friendlyField}: ${friendlyMessage}` : friendlyMessage);
        } else if (typeof errItem === 'string') {
          validationItems.push(humanizeValidationMessage(errItem));
        }
      });
    }

    const mainMessage = data?.message && data.message !== 'Error de validación'
      ? data.message
      : (validationItems.length > 0 ? 'Por favor corrige los siguientes datos del formulario:' : rawMsg || 'Revisa los datos ingresados en el formulario.');

    return {
      type: 'validation',
      title: 'Revisa los Datos del Formulario',
      message: mainMessage,
      details: validationItems,
      advice: 'Asegúrate de que los campos obligatorios cumplan con el formato requerido.',
      __isParsedError: true
    };
  }

  // 4. Sesión / Permisos (HTTP 401 / 403)
  if (status === 401 || status === 403) {
    const specificMessage = typeof data?.message === 'string' && data.message.trim()
      ? data.message.trim()
      : null;
    return {
      type: 'auth',
      title: status === 401 ? 'Sesión no Autorizada' : 'Acceso Restringido',
      message: specificMessage || (status === 401
        ? 'Tu sesión ha expirado o las credenciales no son válidas.'
        : 'No cuentas con los permisos administrativos necesarios para realizar esta acción.'),
      advice: 'Verifica tus credenciales o inicia sesión nuevamente para continuar.',
      __isParsedError: true
    };
  }

  // 5. Error Interno del Servidor (HTTP 500+)
  if (status >= 500) {
    return {
      type: 'server',
      title: 'Error Interno del Sistema',
      message: 'El servidor encontró un error inesperado al procesar la solicitud.',
      advice: 'Por favor, intenta nuevamente en unos instantes. Si el problema persiste, contacta al soporte técnico.',
      __isParsedError: true
    };
  }

  // Fallback
  return {
    type: 'general',
    title: 'Aviso del Sistema',
    message: data?.message || rawMsg || 'Ocurrió un error inesperado al procesar la operación.',
    advice: 'Verifica los datos e inténtalo nuevamente.',
    __isParsedError: true
  };
}
