import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useTheme } from '../../hooks/useThemeMode';
import '../../styles/back-to-top.css';

interface BackToTopFloatProps {
  suppressed?: boolean;
}

export function BackToTopFloat({ suppressed = false }: BackToTopFloatProps) {
  const [visible, setVisible] = useState(false);
  const [tagVisible, setTagVisible] = useState(false);
  const touchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const { theme } = useTheme();

  useEffect(() => {
    const sync = () => setVisible(window.scrollY > 280);
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => window.removeEventListener('scroll', sync);
  }, []);

  useEffect(() => {
    return () => {
      if (touchTimerRef.current !== null) clearTimeout(touchTimerRef.current);
    };
  }, []);

  if (suppressed) return null;

  const showTag = () => {
    if (touchTimerRef.current !== null) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    setTagVisible(true);
  };

  const hideTag = () => {
    if (touchTimerRef.current !== null) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    setTagVisible(false);
  };

  const scheduleTouchHide = () => {
    if (touchTimerRef.current !== null) clearTimeout(touchTimerRef.current);
    touchTimerRef.current = setTimeout(() => {
      touchTimerRef.current = null;
      setTagVisible(false);
    }, 1400);
  };

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: shouldReduceMotion ? 'auto' : 'smooth' });
  };

  return (
    <div
      className={`back-to-top-float ${visible ? 'back-to-top-float--visible' : ''} ${tagVisible ? 'back-to-top-float--tag-visible' : ''}`.trim()}
      data-polarity={theme}
    >
      <span className="back-to-top-float__tag" aria-hidden="true">
        Voltar ao topo
      </span>
      <button
        type="button"
        className="back-to-top-float__btn"
        aria-label="Voltar ao topo"
        tabIndex={visible ? 0 : -1}
        onClick={handleScrollTop}
        onMouseEnter={showTag}
        onMouseLeave={hideTag}
        onFocus={showTag}
        onBlur={hideTag}
        onTouchStart={showTag}
        onTouchEnd={scheduleTouchHide}
        onTouchCancel={scheduleTouchHide}
      >
        <ArrowUp
          size={20}
          strokeWidth={2}
          className="back-to-top-float__icon"
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
