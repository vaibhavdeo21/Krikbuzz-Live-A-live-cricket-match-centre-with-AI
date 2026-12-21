import type { ExtraType, WicketType } from '@krikbuzz/shared';

export interface DeliveryOutcomeInput {
  batRuns: number;
  extraRuns?: number;
  extraType: ExtraType;
  wicketType?: WicketType;
  dismissedRole?: 'striker' | 'non_striker';
}

export interface DeliveryTotals {
  runsScored: number;
  extras: number;
  extraType: ExtraType;
  totalRuns: number;
  isLegalDelivery: boolean;
  isWicket: boolean;
  wicketType: WicketType;
}

export function isLegalExtra(extraType: ExtraType): boolean {
  return extraType !== 'wide' && extraType !== 'no_ball';
}

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((totalRuns * 6) / legalBalls).toFixed(2));
}

export function calculateRequiredRunRate(
  target: number | null | undefined,
  totalRuns: number,
  legalBalls: number,
  oversLimit: number
): number | null {
  if (target == null) return null;
  const remainingRuns = Math.max(0, target - totalRuns);
  if (remainingRuns === 0) return 0;
  const remainingBalls = Math.max(0, oversLimit * 6 - legalBalls);
  if (remainingBalls === 0) return null;
  return Number(((remainingRuns * 6) / remainingBalls).toFixed(2));
}

export function computeDeliveryPosition(
  priorLegalBalls: number,
  extraType: ExtraType
): { overNumber: number; ballNumber: number; isLegalDelivery: boolean } {
  const isLegal = isLegalExtra(extraType);
  const overNumber = Math.floor(priorLegalBalls / 6);
  const ballNumber = (priorLegalBalls % 6) + 1;
  return { overNumber, ballNumber, isLegalDelivery: isLegal };
}

export function calculateDeliveryTotals(input: DeliveryOutcomeInput): DeliveryTotals {
  const extraRuns = input.extraRuns ?? 0;
  const wicketType = input.wicketType ?? 'none';
  const isWicket = wicketType !== 'none';
  const isLegalDelivery = isLegalExtra(input.extraType);

  switch (input.extraType) {
    case 'wide': {
      const extras = 1 + extraRuns;
      return {
        runsScored: 0,
        extras,
        extraType: 'wide',
        totalRuns: extras,
        isLegalDelivery: false,
        isWicket,
        wicketType,
      };
    }
    case 'no_ball': {
      const extras = 1;
      return {
        runsScored: input.batRuns,
        extras,
        extraType: 'no_ball',
        totalRuns: input.batRuns + extras,
        isLegalDelivery: false,
        isWicket,
        wicketType,
      };
    }
    case 'bye':
    case 'leg_bye': {
      return {
        runsScored: 0,
        extras: extraRuns,
        extraType: input.extraType,
        totalRuns: extraRuns,
        isLegalDelivery: true,
        isWicket,
        wicketType,
      };
    }
    case 'none':
    default: {
      return {
        runsScored: input.batRuns,
        extras: 0,
        extraType: 'none',
        totalRuns: input.batRuns,
        isLegalDelivery: true,
        isWicket,
        wicketType,
      };
    }
  }
}

export function shouldRotateStrike(
  extraType: ExtraType,
  runsScored: number,
  extras: number,
  isEndOfOver: boolean
): boolean {
  let physicalRuns = 0;
  if (extraType === 'wide') {
    physicalRuns = Math.max(0, extras - 1);
  } else if (extraType === 'bye' || extraType === 'leg_bye') {
    physicalRuns = extras;
  } else {
    physicalRuns = runsScored;
  }

  const oddRuns = physicalRuns % 2 === 1;
  return oddRuns !== isEndOfOver;
}

export function isInningsComplete(params: {
  wickets: number;
  legalBalls: number;
  oversLimit: number;
  totalRuns: number;
  target?: number | null;
}): boolean {
  if (params.wickets >= 10) return true;
  if (params.legalBalls >= params.oversLimit * 6) return true;
  if (params.target != null && params.totalRuns >= params.target) return true;
  return false;
}
