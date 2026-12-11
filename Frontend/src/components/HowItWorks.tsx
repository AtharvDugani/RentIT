import { RENTAL_STEPS } from '../data/homepageData';

export function HowItWorks() {
  return (
    <section className="how-section" id="how-it-works">
      <div className="how-section__inner">
        <div className="how-card">
          <p className="eyebrow eyebrow--compact">HOW IT WORKS</p>

          <div className="how-steps">
            {RENTAL_STEPS.map((step) => (
              <div key={step.number} className="how-step">
                <span className="how-step__num">{step.number}</span>
                <span className="how-step__title">{step.title}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
