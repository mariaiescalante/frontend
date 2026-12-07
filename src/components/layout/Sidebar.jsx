import { useEffect, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import api from '../../services/api';
import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  KeyRound,
  LogOut,
  ChevronLeft,
  ChevronRight,
  UserCog,
  Award,
  Calendar,
  ClipboardCheck,
  Layers,
  UserCheck,
  History,
  FileLock2,
  Users,
  DoorOpen,
  Clock
} from 'lucide-react';
import { hasModulePermission } from '../../constants/permissions';
import universityLogo from '../../assets/logo-uptnt.png';

export default function Sidebar({ mobileOpen = false, onMobileClose }) {
  const { user, logout, isAdmin, isStudent, isTeacher, isControlEstudios, isGestionAcademica } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 900px)').matches
      : false
  );
  const [isEnrollmentOpen, setIsEnrollmentOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    async function checkEnrollment() {
      try {
        const res = await api.get('/periods');
        const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        const studentRegime = String(
          user?.academic_regime ||
          user?.Student?.Career?.academic_regime ||
          user?.student?.Career?.academic_regime ||
          'Semestral'
        ).trim().toLowerCase();

        const matchingActive = list.find(
          (p) =>
            p.period_status === 'Activo' &&
            String(p.period_type || 'Semestral').trim().toLowerCase() === studentRegime
        );

        setIsEnrollmentOpen(matchingActive?.enrollment_status === 'Abierta');
      } catch {
        setIsEnrollmentOpen(false);
      }
    }
    checkEnrollment();

    window.addEventListener('academic-period-updated', checkEnrollment);
    return () => {
      window.removeEventListener('academic-period-updated', checkEnrollment);
    };
  }, [user]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 900px)');

    const updateIsMobile = (event) => {
      setIsMobile(event.matches);
    };

    mediaQuery.addEventListener('change', updateIsMobile);

    return () => mediaQuery.removeEventListener('change', updateIsMobile);
  }, []);

  const isCompact = !isMobile && collapsed;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const getPortalName = () => {
    if (isAdmin) return 'ADMIN PORTAL';
    if (isTeacher) return 'DOCENTE PORTAL';
    if (isStudent) return 'PORTAL ESTUDIANTE';
    if (isControlEstudios) return 'CONTROL DE ESTUDIOS';
    if (isGestionAcademica) return 'GESTIÓN ACADÉMICA';
    return 'PORTAL ACADÉMICO';
  };

  // Determinar la ruta de Dashboard correspondiente según el rol principal del usuario
  const userDashboardItem = {
    id: isAdmin
      ? 'admin:dashboard'
      : isTeacher
        ? 'teacher:dashboard'
        : 'student:dashboard',
    path: isAdmin
      ? '/admin/dashboard'
      : isTeacher
        ? '/teacher/dashboard'
        : '/student/dashboard',
    name: 'Dashboard',
    icon: LayoutDashboard,
    visible: hasModulePermission(
      user,
      isAdmin ? 'admin:dashboard' : isTeacher ? 'teacher:dashboard' : 'student:dashboard'
    )
  };

  // Sidebar navigation sections grouped functionally
  const menuSections = [
    {
      id: 'general',
      title: null,
      items: [userDashboardItem]
    },
    // Admin Sections
    {
      id: 'academic-structure',
      title: 'Estructura Académica',
      items: [
        {
          id: 'admin:careers',
          path: '/admin/careers',
          name: 'Carreras',
          icon: Award,
          visible: hasModulePermission(user, 'admin:careers')
        },
        {
          id: 'admin:pensum',
          path: '/admin/pensum',
          name: 'Pensum',
          icon: BookOpen,
          visible: hasModulePermission(user, 'admin:pensum')
        },
        {
          id: 'admin:classrooms',
          path: '/admin/classrooms',
          name: 'Aulas y Espacios',
          icon: DoorOpen,
          visible: hasModulePermission(user, 'admin:classrooms')
        }
      ]
    },
    {
      id: 'planning',
      title: 'Planificación',
      items: [
        {
          id: 'admin:periods',
          path: '/admin/periods',
          name: 'Períodos',
          icon: Calendar,
          visible: hasModulePermission(user, 'admin:periods')
        },
        {
          id: 'admin:sections',
          path: '/admin/sections',
          name: 'Secciones',
          icon: Layers,
          visible: hasModulePermission(user, 'admin:sections')
        },
        {
          id: 'admin:teacher-assignment',
          path: '/admin/teacher-assignment',
          name: 'Asignación Docente',
          icon: UserCheck,
          visible: hasModulePermission(user, 'admin:teacher-assignment')
        }
      ]
    },
    {
      id: 'study-control',
      title: 'Control de Estudios',
      items: [
        {
          id: 'admin:pre-registrations',
          path: '/admin/pre-registrations',
          name: 'Aspirantes',
          icon: Users,
          visible: hasModulePermission(user, 'admin:pre-registrations')
        },
        {
          id: 'admin:enrollments',
          path: '/admin/enrollments',
          name: 'Inscripciones',
          icon: ClipboardCheck,
          visible: hasModulePermission(user, 'admin:enrollments')
        },
        {
          id: 'admin:grades',
          path: '/admin/grades',
          name: 'Notas',
          icon: ClipboardList,
          visible: hasModulePermission(user, 'admin:grades')
        }
      ]
    },
    {
      id: 'system',
      title: 'Sistema y Seguridad',
      items: [
        {
          id: 'admin:users',
          path: '/admin/users',
          name: 'Usuarios',
          icon: UserCog,
          visible: hasModulePermission(user, 'admin:users')
        },
        {
          id: 'admin:history',
          path: '/admin/history',
          name: 'Historial',
          icon: History,
          visible: hasModulePermission(user, 'admin:history')
        }
      ]
    },
    // Student Sections
    {
      id: 'student-academic',
      title: 'Académico',
      items: [
        {
          id: 'student:pensum',
          path: '/student/pensum',
          name: 'Pensum de Estudios',
          icon: BookOpen,
          visible: hasModulePermission(user, 'student:pensum')
        },
        {
          id: 'student:enrollment',
          path: '/student/enrollment',
          name: 'Inscripción de Materias',
          icon: ClipboardCheck,
          visible: hasModulePermission(user, 'student:enrollment') && isEnrollmentOpen
        },
        {
          id: 'student:schedule',
          path: '/student/schedule',
          name: 'Mi Horario',
          icon: Calendar,
          visible: hasModulePermission(user, 'student:schedule')
        }
      ]
    },
    {
      id: 'student-records',
      title: 'Expediente',
      items: [
        {
          id: 'student:record',
          path: '/student/record',
          name: 'Récord Académico',
          icon: History,
          visible: hasModulePermission(user, 'student:record')
        },
        {
          id: 'student:documents',
          path: '/student/documents',
          name: 'Constancias y Reportes',
          icon: FileLock2,
          visible: hasModulePermission(user, 'student:documents')
        },
        {
          id: 'student:profile',
          path: '/student/profile',
          name: 'Datos Personales',
          icon: UserCog,
          visible: hasModulePermission(user, 'student:profile')
        }
      ]
    },
    // Teacher Sections
    {
      id: 'teacher-academic',
      title: 'Docencia',
      items: [
        {
          id: 'teacher:subjects',
          path: '/teacher/subjects',
          name: 'Asignaturas Impartidas',
          icon: BookOpen,
          visible: hasModulePermission(user, 'teacher:subjects')
        },
        {
          id: 'teacher:availability',
          path: '/teacher/availability',
          name: 'Mi Disponibilidad',
          icon: Clock,
          visible: hasModulePermission(user, 'teacher:availability') || hasModulePermission(user, 'teacher:subjects')
        },
        {
          id: 'teacher:students',
          path: '/teacher/students',
          name: 'Estudiantes Inscritos',
          icon: Users,
          visible: hasModulePermission(user, 'teacher:students')
        }
      ]
    },
    {
      id: 'teacher-evaluation',
      title: 'Evaluación',
      items: [
        {
          id: 'teacher:records',
          path: '/teacher/records',
          name: 'Cerrar Actas',
          icon: ClipboardCheck,
          visible: hasModulePermission(user, 'teacher:records')
        },
        {
          id: 'teacher:history',
          path: '/teacher/history',
          name: 'Historial Impartido',
          icon: History,
          visible: hasModulePermission(user, 'teacher:history')
        }
      ]
    }
  ];

  return (
    <aside
      className={`sgums-sidebar${mobileOpen ? ' mobile-open' : ''}`}
      style={{
        width: isCompact ? '80px' : '280px',
        minWidth: isCompact ? '80px' : '280px'
      }}
    >
      {/* Collapse Button */}
      {!isMobile ? (
        <button
          onClick={() => setCollapsed(!collapsed)}
          style={{
            position: 'absolute',
            right: '-14px',
            top: '32px',
            background: '#ffd100',
            border: 'none',
            borderRadius: '50%',
            width: '28px',
            height: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 10px rgba(0, 0, 0, 0.2)',
            color: '#051124',
            zIndex: 50,
            transition: 'all 0.2s ease'
          }}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      ) : null}

      {/* Brand logo container */}
      <div className="sgums-sidebar-logo-container" style={{ justifyContent: isCompact ? 'center' : 'flex-start' }}>
        <div className="sgums-sidebar-logo-icon">
          <img src={universityLogo} alt="Logo UPTNT" className="sgums-sidebar-logo-image" />
        </div>
        {!isCompact && (
          <div className="sgums-sidebar-logo-text">
            <span className="sgums-sidebar-title">SGUMS</span>
            <span className="sgums-sidebar-subtitle">{getPortalName()}</span>
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="sgums-sidebar-nav">
        {menuSections.map((section, sIndex) => {
          const visibleItems = section.items.filter((item) => item.visible);
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.id || sIndex} className="sgums-sidebar-group">
              {section.title && !isCompact && (
                <div className="sgums-sidebar-group-header">
                  {section.title}
                </div>
              )}
              {section.title && isCompact && sIndex > 0 && (
                <div className="sgums-sidebar-divider" />
              )}
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={({ isActive }) => {
                      const nestedActive = location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
                      return (isActive || nestedActive) ? 'sgums-sidebar-link active' : 'sgums-sidebar-link';
                    }}
                    style={{
                      justifyContent: isCompact ? 'center' : 'flex-start',
                      padding: isCompact ? '10px 12px' : '9px 14px'
                    }}
                    title={isCompact ? item.name : undefined}
                    onClick={() => {
                      if (onMobileClose) onMobileClose();
                    }}
                  >
                    <div className="sgums-sidebar-link-icon">
                      <Icon size={19} />
                    </div>
                    {!isCompact && <span className="sgums-sidebar-link-text">{item.name}</span>}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Sidebar Footer actions */}
      <div className="sgums-sidebar-footer" style={{ alignItems: isCompact ? 'center' : 'stretch' }}>
        <div className="sgums-sidebar-footer-actions" style={{ alignItems: isCompact ? 'center' : 'stretch' }}>
          <NavLink
            to="/change-password"
            className={({ isActive }) => 
              `sgums-sidebar-footer-btn${isActive ? ' active' : ''}`
            }
            style={({ isActive }) => ({
              justifyContent: isCompact ? 'center' : 'flex-start',
              color: isActive ? '#ffd100' : undefined,
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            })}
            onClick={() => {
              if (onMobileClose) onMobileClose();
            }}
          >
            <KeyRound size={16} />
            {!isCompact && <span>Cambiar Contraseña</span>}
          </NavLink>

          <button
            onClick={handleLogout}
            className="sgums-sidebar-footer-btn logout-btn"
            style={{ justifyContent: isCompact ? 'center' : 'flex-start' }}
          >
            <LogOut size={16} />
            {!isCompact && <span>Cerrar Sesión</span>}
          </button>

          <div className="sgums-api-status" style={{ justifyContent: isCompact ? 'center' : 'flex-start', paddingLeft: isCompact ? '0' : '4px' }}>
            <span className="sgums-api-status-dot"></span>
            {!isCompact && <span>ONLINE</span>}
          </div>
        </div>
      </div>
    </aside>
  );
}
