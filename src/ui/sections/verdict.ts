import { rideRangeLabel } from '../../domain/rides';
import type { CheckId, RideVerdict } from '../../domain/verdict';
import { gradeIcon } from '../icons';
import { chipStyle, esc, gradeStyle } from '../html';

const CHECK_LABEL: Record<CheckId, string> = {
  rain: 'Chuva',
  gust: 'Vento',
  feels: 'Sensação',
  daylight: 'Luz',
  wet: 'Pista',
};

function hero(rv: RideVerdict, utcOffsetSeconds: number): string {
  const { ride, verdict } = rv;
  const chips = verdict.checks
    .filter((c) => c.grade !== 'ok' && c.reason)
    .map(
      (c) =>
        `<li class="chip" style="${chipStyle(c.grade)}" title="${esc(c.reason)}">${esc(
          CHECK_LABEL[c.id],
        )}</li>`,
    )
    .join('');

  return `<article class="card hero" style="${gradeStyle(verdict.grade)}">
    <p class="hero-when">
      <strong>${esc(ride.label)}</strong>
      <span class="dot">·</span><span>${esc(ride.scheduleLabel)}</span>
      <span class="dot">·</span><span>${esc(rideRangeLabel(ride, utcOffsetSeconds))}</span>
    </p>
    <div class="hero-verdict">
      <span class="grade-icon">${gradeIcon(verdict.grade)}</span>
      <h1 class="hero-label">${esc(verdict.label)}</h1>
    </div>
    <p class="hero-reason">${esc(verdict.reason)}</p>
    ${chips ? `<ul class="hero-checks">${chips}</ul>` : ''}
  </article>`;
}

function compact(rv: RideVerdict): string {
  const { ride, verdict } = rv;
  return `<article class="card ride" style="${gradeStyle(verdict.grade)}">
    <p class="ride-when">${esc(ride.label)}</p>
    <p class="ride-short"><span class="grade-icon">${gradeIcon(verdict.grade)}</span>${esc(
      verdict.short,
    )}</p>
    <p class="ride-reason">${esc(verdict.reason)}</p>
  </article>`;
}

export function renderVerdictSection(
  verdicts: RideVerdict[],
  utcOffsetSeconds: number,
): string {
  if (verdicts.length === 0) {
    return `<section aria-labelledby="h-bike">
      <div class="section-head"><h2 id="h-bike">Bike ou Buteco?</h2></div>
      <article class="card hero" style="${gradeStyle('unknown')}">
        <div class="hero-verdict"><h1 class="hero-label">Sem saídas</h1></div>
        <p class="hero-reason">Nenhuma saída programada. Ajuste os dias e horários nas configurações.</p>
      </article>
    </section>`;
  }

  const [first, ...rest] = verdicts;
  return `<section aria-labelledby="h-bike">
    <div class="section-head">
      <h2 id="h-bike">Bike ou Buteco?</h2>
      <span class="section-note">próxima saída</span>
    </div>
    ${hero(first!, utcOffsetSeconds)}
    ${rest.length ? `<div class="rides">${rest.map(compact).join('')}</div>` : ''}
  </section>`;
}
