import type { Grade } from '../domain/verdict';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapa texto que vai para innerHTML. */
export function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

const GRADE_VAR: Record<Grade, string> = {
  ok: '--ok',
  borderline: '--borderline',
  bad: '--bad',
  unknown: '--unknown',
};

/** style inline que pinta o cartão/bloco com a cor do veredito */
export function gradeStyle(grade: Grade): string {
  return `--grade-color: var(${GRADE_VAR[grade]})`;
}

export function chipStyle(grade: Grade): string {
  return `--chip-bg: var(${GRADE_VAR[grade]}-soft); --chip-fg: var(${GRADE_VAR[grade]})`;
}
