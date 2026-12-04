import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, AlertTriangle, AlertCircle, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { parseApiError } from '../../../utils/errorParser';

const tonePalette = {
  primary: {
    background: 'rgba(5, 17, 36, 0.08)',
    text: '#051124',
    border: 'rgba(5, 17, 36, 0.15)'
  },
  success: {
    background: 'rgba(34, 197, 94, 0.12)',
    text: '#15803d',
    border: 'rgba(34, 197, 94, 0.2)'
  },
  warning: {
    background: 'rgba(255, 209, 0, 0.18)',
    text: '#7c5a00',
    border: 'rgba(255, 209, 0, 0.28)'
  },
  danger: {
    background: 'rgba(239, 68, 68, 0.12)',
    text: '#b91c1c',
    border: 'rgba(239, 68, 68, 0.2)'
  },
  info: {
    background: 'rgba(59, 130, 246, 0.12)',
    text: '#1d4ed8',
    border: 'rgba(59, 130, 246, 0.2)'
  },
  neutral: {
    background: '#f8fafc',
    text: '#475569',
    border: '#e2e8f0'
  }
};

export const fieldStyle = {
  width: '100%',
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: '12px',
  padding: '12px 14px',
  color: '#0f172a',
  fontFamily: 'var(--font-body)',
  fontSize: '0.95rem',
  outline: 'none',
  transition: 'all 0.2s ease'
};

export const sectionCardStyle = {
  background: '#ffffff',
  border: '1px solid #dbe4f0',
  borderRadius: '18px',
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
  overflow: 'visible'
};

export function StatusBadge({ children, tone = 'neutral', style }) {
  const palette = tonePalette[tone] || tonePalette.neutral;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '5px 10px',
        borderRadius: '999px',
        fontSize: '0.74rem',
        fontWeight: 700,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        background: palette.background,
        color: palette.text,
        border: `1px solid ${palette.border}`,
        whiteSpace: 'nowrap',
        ...style
      }}
    >
      {children}
    </span>
  );
}

export function ActionButton({ variant = 'primary', loading = false, disabled = false, icon: Icon, children, style, ...props }) {
  const variants = {
    primary: {
      background: 'linear-gradient(135deg, #051124 0%, #17315a 100%)',
      color: '#ffffff',
      border: '1px solid #051124'
    },
    accent: {
      background: 'linear-gradient(135deg, #ffd100 0%, #f5c400 100%)',
      color: '#051124',
      border: '1px solid #f5c400'
    },
    secondary: {
      background: '#ffffff',
      color: '#051124',
      border: '1px solid #cbd5e1'
    },
    ghost: {
      background: 'transparent',
      color: '#475569',
      border: '1px solid #e2e8f0'
    },
    danger: {
      background: '#fff1f2',
      color: '#b91c1c',
      border: '1px solid #fecdd3'
    }
  };

  const isBlocked = disabled || loading;
  const selected = variants[variant] || variants.primary;

  return (
    <button
      type="button"
      disabled={isBlocked}
      {...props}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        borderRadius: '12px',
        padding: '11px 16px',
        fontFamily: 'var(--font-heading)',
        fontSize: '0.85rem',
        fontWeight: 700,
        cursor: isBlocked ? 'not-allowed' : 'pointer',
        opacity: isBlocked ? 0.6 : 1,
        pointerEvents: isBlocked ? 'none' : 'auto',
        transition: 'all 0.2s ease',
        boxShadow: variant === 'accent' && !isBlocked ? '0 8px 20px rgba(255, 209, 0, 0.22)' : 'none',
        ...selected,
        ...style
      }}
      onMouseEnter={(event) => {
        if (!isBlocked) {
          event.currentTarget.style.transform = 'translateY(-1px)';
          if (variant === 'accent') {
            event.currentTarget.style.boxShadow = '0 12px 24px rgba(255, 209, 0, 0.3)';
          }
        }
      }}
      onMouseLeave={(event) => {
        if (!isBlocked) {
          event.currentTarget.style.transform = 'translateY(0)';
          if (variant === 'accent') {
            event.currentTarget.style.boxShadow = '0 8px 20px rgba(255, 209, 0, 0.22)';
          }
        }
      }}
    >
      {loading ? (
        <Loader2 size={16} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
      ) : Icon ? (
        <Icon size={16} />
      ) : null}
      {children}
    </button>
  );
}

export function MetricCard({ label, value, hint, icon: Icon, tone = 'primary' }) {
  const palette = tonePalette[tone] || tonePalette.primary;

  return (
    <div
      className="glass-panel"
      style={{
        padding: '20px',
        background: '#ffffff',
        border: `1px solid ${palette.border}`,
        borderTop: `4px solid ${palette.text}`,
        boxShadow: '0 8px 20px rgba(15, 23, 42, 0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        minHeight: '132px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {label}
          </span>
          <span style={{ fontSize: '1.85rem', fontFamily: 'var(--font-heading)', fontWeight: 800, color: '#0f172a', lineHeight: 1.05 }}>
            {value}
          </span>
        </div>
        {Icon ? (
          <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: palette.background, color: palette.text, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={20} />
          </div>
        ) : null}
      </div>
      {hint ? <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem', lineHeight: 1.5 }}>{hint}</p> : null}
    </div>
  );
}

export function MetricsCarousel({ metrics = [] }) {
  const containerRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 4;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(hasOverflow && el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  useEffect(() => {
    checkScroll();
    const el = containerRef.current;
    if (el) {
      el.addEventListener('scroll', checkScroll, { passive: true });
    }
    window.addEventListener('resize', checkScroll);
    return () => {
      if (el) el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [metrics, checkScroll]);

  useEffect(() => {
    const timer = setTimeout(checkScroll, 120);
    return () => clearTimeout(timer);
  }, [metrics, checkScroll]);

  const handleScroll = (direction) => {
    const el = containerRef.current;
    if (!el) return;
    const firstCard = el.firstElementChild;
    const gap = 18;
    const singleCardStep = firstCard ? firstCard.getBoundingClientRect().width + gap : 258;
    const scrollAmount = singleCardStep * 3;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  };

  if (!metrics || metrics.length === 0) return null;

  return (
    <div className="metrics-carousel-wrapper" style={{ position: 'relative', width: '100%' }}>
      {/* Botón Flecha Izquierda */}
      <button
        type="button"
        aria-label="Desplazar a la izquierda"
        onClick={() => handleScroll('left')}
        className="metrics-carousel-arrow-btn"
        style={{
          position: 'absolute',
          left: '-14px',
          top: '50%',
          transform: canScrollLeft ? 'translateY(-50%) scale(1)' : 'translateY(-50%) scale(0.8)',
          zIndex: 10,
          width: '40px',
          height: '40px',
          borderRadius: '50%',
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          boxShadow: '0 6px 20px rgba(5, 17, 36, 0.16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: canScrollLeft ? 'pointer' : 'default',
          color: '#0f172a',
          opacity: canScrollLeft ? 1 : 0,
          pointerEvents: canScrollLeft ? 'auto' : 'none',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      >
        <ChevronLeft size={22} />
      </button>

      {/* Riel Horizontal Desplazable */}
      <div
        ref={containerRef}
        className="metrics-carousel-track"
        style={{
          display: 'flex',
          gap: '18px',
          overflowX: 'auto',
          scrollBehavior: 'smooth',
          scrollSnapType: 'x mandatory',
          padding: '4px 2px 14px 2px',
          WebkitOverflowScrolling: 'touch'
        }}
      >
        {metrics.map((metric) => (
          <div
            key={metric.label}
            style={{
              flex: '0 0 calc((100% - 36px) / 3)',
              minWidth: '220px',
              scrollSnapAlign: 'start'
            }}
          >
            <MetricCard {...metric} />
          </div>
        ))}
      </div>

      {/* Botón Flecha Derecha */}
      <button
        type="button"
        aria-label="Desplazar a la derecha"
        onClick={() => handleScroll('right')}
        className="metrics-carousel-arrow-btn"
        style={{
          position: 'absolute',
          right: '-14px',
          top: '50%',
          transform: canScrollRight ? 'translateY(-50%) scale(1)' : 'translateY(-50%) scale(0.8)',
          zIndex: 10,
          width: '40px',
          height: '40px',
          borderRadius: '50%',
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          boxShadow: '0 6px 20px rgba(5, 17, 36, 0.16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: canScrollRight ? 'pointer' : 'default',
          color: '#0f172a',
          opacity: canScrollRight ? 1 : 0,
          pointerEvents: canScrollRight ? 'auto' : 'none',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      >
        <ChevronRight size={22} />
      </button>

      <style>
        {`
          .metrics-carousel-arrow-btn:hover {
            background-color: #ffd100 !important;
            border-color: #ffd100 !important;
            box-shadow: 0 8px 24px rgba(255, 209, 0, 0.45) !important;
            transform: translateY(-50%) scale(1.12) !important;
            color: #051124 !important;
          }
          .metrics-carousel-track::-webkit-scrollbar {
            height: 6px;
          }
          .metrics-carousel-track::-webkit-scrollbar-track {
            background: rgba(241, 245, 249, 0.8);
            border-radius: 999px;
          }
          .metrics-carousel-track::-webkit-scrollbar-thumb {
            background: rgba(203, 213, 225, 0.8);
            border-radius: 999px;
          }
          .metrics-carousel-track::-webkit-scrollbar-thumb:hover {
            background: rgba(148, 163, 184, 1);
          }
        `}
      </style>
    </div>
  );
}

export function AdminPageShell({
  eyebrow = 'Panel administrativo',
  title,
  subtitle,
  actions,
  headerBottom,
  metrics = [],
  children,
  carouselMetrics = false
}) {
  const isCarousel = carouselMetrics || (metrics && metrics.length > 4);

  return (
    <div className="admin-page-shell" style={{ display: 'flex', flexDirection: 'column', gap: '24px', width: '100%' }}>
      <section
        className="glass-panel admin-page-shell-hero"
        style={{
          position: 'relative',
          overflow: 'hidden',
          padding: '28px',
          borderRadius: '22px',
          background: 'linear-gradient(135deg, #051124 0%, #0d2141 50%, #17315a 100%)',
          color: '#ffffff',
          boxShadow: '0 20px 50px rgba(5, 17, 36, 0.18)'
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '-40px auto auto -20px',
            width: '160px',
            height: '160px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255, 209, 0, 0.28) 0%, rgba(255, 209, 0, 0) 70%)',
            pointerEvents: 'none'
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 'auto -30px -50px auto',
            width: '200px',
            height: '200px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(59, 130, 246, 0.28) 0%, rgba(59, 130, 246, 0) 68%)',
            pointerEvents: 'none'
          }}
        />
          <div className="admin-page-shell-hero-content" style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div className="admin-page-shell-hero-row" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '24px', flexWrap: 'wrap' }}>
              <div className="admin-page-shell-hero-copy" style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '760px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', width: 'fit-content', padding: '6px 12px', borderRadius: '999px', background: 'rgba(255, 209, 0, 0.16)', color: '#ffd100', fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                {eyebrow}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <h2 style={{ margin: 0, fontSize: 'clamp(1.5rem, 3.8vw, 2.05rem)', fontWeight: 800, lineHeight: 1.08 }}>
                  {title}
                </h2>
                {subtitle ? (
                    <p style={{ margin: 0, color: 'rgba(255, 255, 255, 0.8)', fontSize: '0.98rem', lineHeight: 1.65, maxWidth: '66ch' }}>
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>
              {actions ? <div className="admin-page-shell-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'flex-end', flexShrink: 0 }}>{actions}</div> : null}
            </div>
            {headerBottom ? (
              <div className="admin-page-shell-hero-bottom" style={{ width: '100%', minWidth: 0 }}>
                {headerBottom}
              </div>
            ) : null}
          </div>
      </section>

      {metrics.length ? (
        isCarousel ? (
          <MetricsCarousel metrics={metrics} />
        ) : (
          <section className="admin-page-shell-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '18px' }}>
            {metrics.map((metric) => (
              <MetricCard key={metric.label} {...metric} />
            ))}
          </section>
        )
      ) : null}

      {children}
    </div>
  );
}

export function SectionCard({ title, description, actions, children, style, className = '' }) {
  return (
    <section className={`glass-panel admin-section-card ${className}`.trim()} style={{ ...sectionCardStyle, padding: '0', ...style }}>
      {(title || description || actions) ? (
        <header className="admin-section-card-header" style={{ padding: '22px 24px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {title ? <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800, color: '#0f172a' }}>{title}</h3> : null}
            {description ? <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem', lineHeight: 1.55 }}>{description}</p> : null}
          </div>
          {actions ? <div className="admin-section-card-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>{actions}</div> : null}
        </header>
      ) : null}
      <div className="admin-section-card-body" style={{ padding: '24px' }}>{children}</div>
    </section>
  );
}

export function DataTable({ columns, children }) {
  return (
    <div className="custom-table-container" style={{ borderRadius: '14px' }}>
      <table className="custom-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Modal({ open, title, subtitle, onClose, children, footer }) {
  if (!open) return null;

  return (
    <div
      translate="no"
      className="sgums-modal-overlay notranslate"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '16px',
        paddingTop: 'max(16px, env(safe-area-inset-top, 16px))',
        zIndex: 10000,
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      <div
        className="glass-panel custom-modal-scrollbar sgums-modal-card"
        style={{
          width: 'min(920px, 100%)',
          maxHeight: 'none',
          background: '#ffffff',
          border: '1px solid #dbe4f0',
          borderRadius: '22px',
          boxShadow: '0 30px 80px rgba(15, 23, 42, 0.28)',
          marginBottom: '16px',
          flexShrink: 0,
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sgums-modal-header" style={{ padding: '22px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '20px', wordBreak: 'break-word' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#0f172a' }}>{title}</h3>
            {subtitle ? <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem', lineHeight: 1.55 }}>{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            style={{
              flexShrink: 0,
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              color: '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </header>
        <div className="sgums-modal-body" style={{ padding: '24px' }}>{children}</div>
        {footer ? (
          <footer className="sgums-modal-footer" style={{ padding: '18px 24px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
}

export function ProgressBar({ value, tone = 'primary' }) {
  const palette = tonePalette[tone] || tonePalette.primary;

  return (
    <div style={{ width: '100%', height: '10px', borderRadius: '999px', background: '#e2e8f0', overflow: 'hidden' }}>
      <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', borderRadius: '999px', background: palette.text, boxShadow: `0 0 0 1px ${palette.border} inset` }} />
    </div>
  );
}

export function CustomSelect({ value, onChange, options = [], placeholder = 'Seleccionar...', style }) {
  const [isOpen, setIsOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selectedIndex = safeOptions.findIndex(opt => opt.value === value || String(opt.value) === String(value));
  const selectedOption = selectedIndex >= 0 ? safeOptions[selectedIndex] : null;

  const wrapperRef = useRef(null);
  const listRef = useRef(null);
  const triggerRef = useRef(null);

  // Sincronizar índice resaltado al abrir el menú
  useEffect(() => {
    if (isOpen) {
      const idx = selectedIndex >= 0 ? selectedIndex : 0;
      setHighlightedIndex(idx);
    }
  }, [isOpen]);

  // Asegurar que la opción resaltada siempre sea visible dentro del scroll
  useEffect(() => {
    if (isOpen && listRef.current && highlightedIndex >= 0) {
      const itemEl = listRef.current.children[highlightedIndex];
      if (itemEl && typeof itemEl.scrollIntoView === 'function') {
        itemEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    
    // Check space below for dropup
    if (wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      // If less than 250px below and more space above, drop up
      if (spaceBelow < 250 && rect.top > 250) {
        setDropUp(true);
      } else {
        setDropUp(false);
      }
    }

    const handleClose = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClose);
    return () => document.removeEventListener('mousedown', handleClose);
  }, [isOpen]);

  const handleKeyDown = (e) => {
    if (safeOptions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        const nextIdx = selectedIndex >= 0 ? Math.min(selectedIndex + 1, safeOptions.length - 1) : 0;
        setHighlightedIndex(nextIdx);
      } else {
        setHighlightedIndex(prev => Math.min(prev + 1, safeOptions.length - 1));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        const prevIdx = selectedIndex >= 0 ? Math.max(selectedIndex - 1, 0) : 0;
        setHighlightedIndex(prevIdx);
      } else {
        setHighlightedIndex(prev => Math.max(prev - 1, 0));
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else if (highlightedIndex >= 0 && highlightedIndex < safeOptions.length) {
        const chosen = safeOptions[highlightedIndex];
        onChange(chosen.value);
        setIsOpen(false);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    } else if (e.key === 'Tab') {
      if (isOpen) {
        setIsOpen(false);
      }
    } else if (e.key === 'Home') {
      if (isOpen) {
        e.preventDefault();
        setHighlightedIndex(0);
      }
    } else if (e.key === 'End') {
      if (isOpen) {
        e.preventDefault();
        setHighlightedIndex(safeOptions.length - 1);
      }
    } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      // Búsqueda rápida por primera letra
      const char = e.key.toLowerCase();
      const matchIdx = safeOptions.findIndex(opt => (opt.label || '').toLowerCase().startsWith(char));
      if (matchIdx >= 0) {
        if (!isOpen) setIsOpen(true);
        setHighlightedIndex(matchIdx);
      }
    }
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%', ...style }}>
      <div
        ref={triggerRef}
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        tabIndex={0}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={{
          width: '100%',
          minHeight: '42px',
          padding: '10px 14px',
          background: '#ffffff',
          border: isFocused ? '1px solid #ffd100' : '1px solid #cbd5e1',
          boxShadow: isFocused ? '0 0 0 3px rgba(255, 209, 0, 0.25)' : 'none',
          borderRadius: '12px',
          textAlign: 'left',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          cursor: 'pointer',
          color: '#0f172a',
          fontFamily: 'var(--font-body)',
          fontSize: '0.95rem',
          userSelect: 'none',
          boxSizing: 'border-box',
          outline: 'none',
          transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
        }}
      >
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: '8px' }}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span
          style={{
            fontSize: '0.75rem',
            color: isFocused ? '#b45309' : '#64748b',
            flexShrink: 0,
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease'
          }}
        >
          ▼
        </span>
      </div>

      {isOpen && (
        <ul
          ref={listRef}
          role="listbox"
          className="custom-select-list"
          style={{
            position: 'absolute',
            bottom: dropUp ? '100%' : 'auto',
            top: dropUp ? 'auto' : '100%',
            marginTop: dropUp ? 0 : '4px',
            marginBottom: dropUp ? '4px' : 0,
            marginLeft: 0,
            marginRight: 0,
            left: 0,
            right: 0,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '12px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
            maxHeight: '220px',
            overflowY: 'auto',
            zIndex: 100,
            listStyle: 'none',
            padding: '6px 0'
          }}
        >
          {safeOptions.map((opt, idx) => {
            const isSelected = opt.value === value || String(opt.value) === String(value);
            const isHighlighted = idx === highlightedIndex;

            let itemBackground = 'transparent';
            let itemColor = '#0f172a';
            let itemFontWeight = 'normal';

            if (isSelected) {
              itemBackground = '#ffd100';
              itemFontWeight = '700';
              itemColor = '#051124';
            } else if (isHighlighted) {
              itemBackground = '#f1f5f9';
              itemFontWeight = '600';
            }

            return (
              <li
                key={`${opt.value ?? idx}-${idx}`}
                role="option"
                aria-selected={isSelected}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsOpen(false);
                  onChange(opt.value);
                  triggerRef.current?.focus();
                }}
                onMouseEnter={() => setHighlightedIndex(idx)}
                style={{
                  padding: '10px 14px',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  color: itemColor,
                  background: itemBackground,
                  fontWeight: itemFontWeight,
                  transition: 'background 0.12s ease',
                  wordBreak: 'break-word',
                  lineHeight: '1.4',
                  borderLeft: isHighlighted && !isSelected ? '3px solid #cbd5e1' : '3px solid transparent'
                }}
              >
                {opt.label}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Pagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '12px', marginTop: '24px', padding: '16px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '16px', boxShadow: '0 4px 14px rgba(15, 23, 42, 0.03)' }}>
      <ActionButton
        variant="ghost"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage <= 1}
        style={{ padding: '8px 14px', opacity: currentPage <= 1 ? 0.5 : 1, pointerEvents: currentPage <= 1 ? 'none' : 'auto' }}
      >
        Anterior
      </ActionButton>
      
      <div style={{ display: 'flex', gap: '6px' }}>
        <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Página {currentPage}</span>
        <span style={{ fontSize: '0.9rem', color: '#64748b' }}>de {totalPages}</span>
      </div>

      <ActionButton
        variant="ghost"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= totalPages}
        style={{ padding: '8px 14px', opacity: currentPage >= totalPages ? 0.5 : 1, pointerEvents: currentPage >= totalPages ? 'none' : 'auto' }}
      >
        Siguiente
      </ActionButton>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmText = 'Confirmar', cancelText = 'Cancelar', variant = 'danger', onConfirm, onCancel, hideCancel }) {
  if (!open) return null;

  const confirmVariant = variant === 'danger'
    ? { background: '#b91c1c', color: '#ffffff', border: '1px solid #b91c1c' }
    : variant === 'accent'
      ? { background: 'linear-gradient(135deg, #ffd100 0%, #f5c400 100%)', color: '#051124', border: '1px solid #f5c400' }
      : { background: '#051124', color: '#ffffff', border: '1px solid #051124' };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        zIndex: 10050,
      }}
    >
      <div
        style={{
          width: 'min(440px, 100%)',
          background: '#ffffff',
          border: '1px solid #dbe4f0',
          borderRadius: '22px',
          boxShadow: '0 30px 80px rgba(15, 23, 42, 0.28)',
          padding: '32px',
          textAlign: 'center',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel || onConfirm}
          aria-label="Cerrar ventana"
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
            cursor: 'pointer',
          }}
        >
          <X size={16} />
        </button>
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          background: variant === 'danger' ? '#fff1f2' : '#fefce8',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px',
        }}>
          <AlertTriangle size={28} color={variant === 'danger' ? '#b91c1c' : '#7c5a00'} />
        </div>
        <h3 style={{ margin: '0 0 12px', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>{title}</h3>
        <p style={{ margin: '0 0 28px', color: '#64748b', fontSize: '0.95rem', lineHeight: 1.6 }}>{message}</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
          {!hideCancel && <ActionButton variant="ghost" onClick={onCancel}>{cancelText}</ActionButton>}
          <button
            type="button"
            onClick={onConfirm}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              borderRadius: '12px',
              padding: '11px 20px',
              fontFamily: 'var(--font-heading)',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              ...confirmVariant,
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FormAlert({ error, onDismiss, style }) {
  if (!error) return null;

  const parsed = parseApiError(error);
  if (!parsed) return null;

  const messageText = parsed.message || (typeof error === 'string' ? error : 'Ocurrió un error al procesar la solicitud.');
  const details = Array.isArray(parsed.details) ? parsed.details.filter(Boolean) : [];

  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        alignItems: details.length > 0 ? 'flex-start' : 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '11px 14px',
        borderRadius: '10px',
        background: '#fff1f2',
        border: '1px solid #fecdd3',
        color: '#b91c1c',
        fontSize: '0.88rem',
        lineHeight: 1.45,
        marginBottom: '14px',
        boxShadow: '0 2px 6px rgba(185, 28, 28, 0.05)',
        ...style
      }}
    >
      <div style={{ display: 'flex', alignItems: details.length > 0 ? 'flex-start' : 'center', gap: '8px', flex: 1, minWidth: 0 }}>
        <AlertCircle size={16} style={{ flexShrink: 0, marginTop: details.length > 0 ? '2px' : 0, color: '#dc2626' }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{messageText}</div>
          {details.length > 0 && (
            <ul style={{ margin: '4px 0 0', paddingLeft: '18px', fontSize: '0.84rem', color: '#991b1b' }}>
              {details.map((item, idx) => (
                <li key={idx} style={{ marginTop: '2px' }}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar alerta"
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            color: '#b91c1c',
            opacity: 0.7,
            padding: '2px',
            display: 'flex',
            alignItems: 'center',
            borderRadius: '4px',
            flexShrink: 0,
            transition: 'opacity 0.15s ease'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.7'; }}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

