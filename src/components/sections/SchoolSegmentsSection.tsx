import { SectionShell } from '../ui/SectionShell';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { SegmentSelector } from '../ui/SegmentSelector';

export function SchoolSegmentsSection() {
  return (
    <SectionShell id="segmentos" polarity="light" ariaLabelledBy="segmentos-heading">
      <ScrollReveal className="segmentos-wrap">
        <div className="segmentos-header">
          <h2 id="segmentos-heading" className="t-h2">
            Os segmentos da Família Imperiana
          </h2>
          <p className="t-lead muted">
            Quem leva o pavilhão da Novo Império à avenida: as alas e
            segmentos que guardam a memória de Caratoíra e transformam o
            enredo em desfile.
          </p>
        </div>

        <SegmentSelector initialId="baianas" />
      </ScrollReveal>
    </SectionShell>
  );
}
