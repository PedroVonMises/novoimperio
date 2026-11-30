import { X } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { useTheme } from '../../hooks/useThemeMode';
import type { EditorialHighlight } from '../../data/news';

interface NewsReaderDrawerProps {
  article: EditorialHighlight | null;
  onClose: () => void;
  onTriggerAction: (action: EditorialHighlight['ctaAction']) => void;
}

export function NewsReaderDrawer({
  article,
  onClose,
  onTriggerAction,
}: NewsReaderDrawerProps) {
  const { theme } = useTheme();
  const dialogRef = useDialogFocusTrap(Boolean(article), onClose);

  if (!article) return null;

  return (
    <div
      className="ni-backdrop"
      data-polarity={theme}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="news-reader-title"
        className="ni-modal ni-modal--dark"
        style={{ maxWidth: '660px' }}
        tabIndex={-1}
      >
        <div className="ni-modal__head">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span className="editorial-badge" style={{ alignSelf: 'flex-start' }}>
              {article.badge}
            </span>
            <h2 id="news-reader-title" className="t-h3">
              {article.title}
            </h2>
            <p className="t-eyebrow muted">{article.dateLabel}</p>
          </div>

          <ActionButton
            intent="cancel"
            size="sm"
            aria-label="Fechar leitura da matéria"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </ActionButton>
        </div>

        <div className="ni-modal__body">
          <div className="media-frame" style={{ aspectRatio: '16 / 10' }}>
            <img
              src={article.image}
              alt={article.title}
              style={{ objectPosition: article.objectPosition }}
            />
          </div>

          <p className="t-lead">{article.summary}</p>

          {article.body.map((paragraph, index) => (
            <p key={index} className="muted" style={{ fontSize: '0.96875rem', lineHeight: 1.7 }}>
              {paragraph}
            </p>
          ))}
        </div>

        <div className="ni-modal__foot">
          <ActionButton
            intent={article.ctaAction === 'register-ala' ? 'purchase' : 'confirm'}
            onClick={() => {
              if (article.pressUrl) {
                window.open(article.pressUrl, '_blank', 'noopener,noreferrer');
                return;
              }
              const action = article.ctaAction;
              onClose();
              onTriggerAction(action);
            }}
          >
            {article.ctaLabel}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
