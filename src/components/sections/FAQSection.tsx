import { useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { FAQ_ITEMS, type FaqItem } from '../../data/faq';

export function FAQSection() {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <SectionShell id="faq" ariaLabelledBy="faq-heading">
      <ScrollReveal>
        <div className="section-head">
          <div className="section-head__copy">
            <h2 id="faq-heading" className="t-h2">
              Perguntas Frequentes
            </h2>
            <p className="t-lead muted">
              Tire suas dúvidas sobre o site, a compra das fantasias, a entrega e muito mais.
            </p>
          </div>
        </div>
      </ScrollReveal>

      <div className="faq-list">
        {FAQ_ITEMS.map((item: FaqItem, idx: number) => {
          const isOpen = openId === item.id;
          const accent = idx % 2 === 0 ? 'faq-accent--rose' : 'faq-accent--blue';
          return (
            <ScrollReveal key={item.id}>
              <div className={`faq-item ${isOpen ? 'faq-item--open' : ''} ${accent}`}>
                <button
                  type="button"
                  className="faq-question"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                >
                  <span>{item.question}</span>
                  <ChevronDown size={18} aria-hidden="true" className="faq-chevron" />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <m.div
                      key="content"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      style={{ overflow: 'hidden' }}
                    >
                      <p className="faq-answer">
                        {item.answer.split('contato@novoimperio.org').map((part, i, arr) =>
                          i < arr.length - 1 ? (
                            <>
                              {part}
                              <a href="mailto:contato@novoimperio.org">contato@novoimperio.org</a>
                            </>
                          ) : (
                            part
                          ),
                        )}
                      </p>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            </ScrollReveal>
          );
        })}
      </div>
    </SectionShell>
  );
}