import type { HeartSummary } from './types.js';

/** One plain sentence for the report. Never a medical reading: practice only. */
export function heartLine(h: HeartSummary): string {
  const d = h.endBpm - h.startBpm;
  const settle = d <= -6 ? `Your heart rate settled from about ${h.startBpm} to ${h.endBpm} beats a minute as you sang, which usually means the nerves eased.`
    : d >= 6 ? `Your heart rate climbed from about ${h.startBpm} to ${h.endBpm} beats a minute over the take.`
    : `Your heart rate stayed around ${h.meanBpm} beats a minute.`;
  const hard = h.ranOutBpm != null && h.otherBpm != null && h.ranOutBpm - h.otherBpm >= 5
    ? ` It ran about ${h.ranOutBpm - h.otherBpm} higher around the lines where you ran out of air.` : '';
  return settle + hard;
}
