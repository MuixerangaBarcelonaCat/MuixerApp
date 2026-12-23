import { ChronologyMark, PersonEventOutcome } from '@muixer/shared';

/** What happened to the person at an event, as written by the chart and by the selected event. */
export const OUTCOME_TEXT: Record<ChronologyMark, string> = {
  FIGURES: 'ha vingut',
  NO_PLACE: 'ha vingut, sense lloc a tronc ni pinya',
  NO_ANSWER: 'no ha vingut ni ha respost',
  NOT_SHOWN: 'va dir «Vaig» i no va vindre',
  DECLINED: 'va avisar que no venia',
};

/** The outcome as a sentence of its own. Having held no place is written apart. */
export function outcomeSentence(outcome: PersonEventOutcome): string {
  const text = OUTCOME_TEXT[outcome === 'ATTENDED' ? 'FIGURES' : outcome];
  return text.charAt(0).toUpperCase() + text.slice(1);
}
