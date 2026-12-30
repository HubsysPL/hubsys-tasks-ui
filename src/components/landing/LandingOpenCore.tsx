import { DOCS_BASE, GITHUB_REPO, LandingCopy } from './landingContent';

interface Props {
  copy: LandingCopy['pricing'];
  onCloudLogin: () => void;
}

export function LandingOpenCore({ copy, onCloudLogin }: Props) {
  return (
    <section id="pricing" className="py-20 bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-block text-[11px] font-black uppercase tracking-widest text-hubsys-action mb-2">
            {copy.eyebrow}
          </span>
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
            {copy.title}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600">
            {copy.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Self-Hosted (MIT) */}
          <div className="card p-7 sm:p-8 flex flex-col justify-between bg-white border-2 border-slate-200">
            <div>
              <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                {copy.selfHosted.badge}
              </span>
              <h3 className="mt-4 text-2xl font-black text-slate-900">{copy.selfHosted.title}</h3>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-4xl font-black tracking-tight text-slate-900">{copy.selfHosted.price}</span>
                <span className="text-xs font-semibold text-slate-500">{copy.selfHosted.priceNote}</span>
              </div>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                {copy.selfHosted.description}
              </p>

              <ul className="mt-6 space-y-3 text-sm text-slate-700">
                {copy.selfHosted.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black text-xs flex items-center justify-center shrink-0">
                      ✓
                    </span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap gap-3">
              <a
                href={`${DOCS_BASE}/quickstart-selfhosted`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost flex-1 !py-3 border border-slate-200 text-center"
              >
                {copy.selfHosted.cta}
              </a>
              <a
                href={GITHUB_REPO}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost !py-3 border border-slate-200"
              >
                {copy.selfHosted.secondaryCta}
              </a>
            </div>
          </div>

          {/* Hubsys Tasks Cloud — Early Access */}
          <div className="rounded-2xl p-7 sm:p-8 flex flex-col justify-between bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white border-2 border-hubsys-gold/60 shadow-2xl relative overflow-hidden">
            <div className="relative z-10">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-hubsys-gold/20 text-hubsys-gold border border-hubsys-gold/40">
                ★ {copy.cloud.badge}
              </span>
              <h3 className="mt-4 text-2xl font-black text-white">{copy.cloud.title}</h3>
              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="text-4xl font-black tracking-tight text-hubsys-gold">{copy.cloud.price}</span>
                <span className="text-xs font-semibold text-blue-200">{copy.cloud.priceNote}</span>
              </div>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                {copy.cloud.description}
              </p>

              <ul className="mt-6 space-y-3 text-sm text-slate-100">
                {copy.cloud.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-hubsys-gold/20 text-hubsys-gold font-black text-xs flex items-center justify-center shrink-0">
                      ✓
                    </span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative z-10 mt-8 pt-6 border-t border-white/10 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onCloudLogin}
                className="btn-gold flex-1 !py-3 shadow-lg cursor-pointer"
              >
                𝕳 {copy.cloud.cta}
              </button>
              <a
                href={`${DOCS_BASE}/introduction`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn bg-white/10 hover:bg-white/20 text-white !py-3 border border-white/15"
              >
                {copy.cloud.secondaryCta}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
