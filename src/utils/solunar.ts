/**
 * Astronomical moon phase & solunar trout feeding window calculator.
 * Uses the synodic lunar month (29.53058867 days) from the Jan 6, 2000 new moon epoch.
 */

export interface SolunarSnapshot {
  phaseName: string;
  phaseEmoji: string;
  illuminationPct: number;
  dayInCycle: number;
  biteRating: 'Peak' | 'Strong' | 'Good' | 'Moderate';
  biteNote: string;
  bestTimes: string;
}

const SYNODIC_MONTH = 29.53058867;
const KNOWN_NEW_MOON_UTC = Date.UTC(2000, 0, 6, 18, 14, 0);

export function getSolunarSnapshot(date: Date = new Date()): SolunarSnapshot {
  const daysSince = (date.getTime() - KNOWN_NEW_MOON_UTC) / 86_400_000;
  const rawPhase = ((daysSince % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const fraction = rawPhase / SYNODIC_MONTH; // 0 = New, 0.5 = Full
  const illuminationPct = Math.round(((1 - Math.cos(fraction * 2 * Math.PI)) / 2) * 100);

  let phaseName = 'New Moon';
  let phaseEmoji = '🌑';
  if (fraction < 0.0625 || fraction >= 0.9375) {
    phaseName = 'New Moon';
    phaseEmoji = '🌑';
  } else if (fraction < 0.1875) {
    phaseName = 'Waxing Crescent';
    phaseEmoji = '🌒';
  } else if (fraction < 0.3125) {
    phaseName = 'First Quarter';
    phaseEmoji = '🌓';
  } else if (fraction < 0.4375) {
    phaseName = 'Waxing Gibbous';
    phaseEmoji = '🌔';
  } else if (fraction < 0.5625) {
    phaseName = 'Full Moon';
    phaseEmoji = '🌕';
  } else if (fraction < 0.6875) {
    phaseName = 'Waning Gibbous';
    phaseEmoji = '🌖';
  } else if (fraction < 0.8125) {
    phaseName = 'Last Quarter';
    phaseEmoji = '🌗';
  } else {
    phaseName = 'Waning Crescent';
    phaseEmoji = '🌘';
  }

  // New Moon & Full Moon produce strongest solunar pull; dark-moon nights push browns to daytime/dusk feeding.
  const distToNew = Math.min(fraction, 1 - fraction);
  const distToFull = Math.abs(fraction - 0.5);

  if (distToNew <= 0.08) {
    return {
      phaseName,
      phaseEmoji,
      illuminationPct,
      dayInCycle: Math.round(rawPhase * 10) / 10,
      biteRating: 'Peak',
      biteNote:
        'Dark-moon nights limit overnight foraging — big brown trout feed more aggressively at dawn, overcast afternoons, and dusk.',
      bestTimes: 'First light (6–9 AM) & last 90 min before dark',
    };
  }

  if (distToFull <= 0.08) {
    return {
      phaseName,
      phaseEmoji,
      illuminationPct,
      dayInCycle: Math.round(rawPhase * 10) / 10,
      biteRating: 'Strong',
      biteNote:
        'Strong solunar tide. Large browns often feed overnight under bright moonlight — focus on dusk-to-dark mousing/streamers or midday shade.',
      bestTimes: 'Dusk into early night & shaded midday undercut banks',
    };
  }

  if (Math.abs(fraction - 0.25) <= 0.08 || Math.abs(fraction - 0.75) <= 0.08) {
    return {
      phaseName,
      phaseEmoji,
      illuminationPct,
      dayInCycle: Math.round(rawPhase * 10) / 10,
      biteRating: 'Good',
      biteNote:
        'Balanced quarter-moon cycle — steady insect emergence windows through late morning and evening.',
      bestTimes: 'Mid-morning hatch (10 AM–1 PM) & evening spinner fall',
    };
  }

  return {
    phaseName,
    phaseEmoji,
    illuminationPct,
    dayInCycle: Math.round(rawPhase * 10) / 10,
    biteRating: 'Moderate',
    biteNote:
      'Normal lunar phase — prioritize water temperature (52–62°F), barometric drops, and shaded structure.',
    bestTimes: 'Dawn, pre-front cloud cover & evening rise',
  };
}
