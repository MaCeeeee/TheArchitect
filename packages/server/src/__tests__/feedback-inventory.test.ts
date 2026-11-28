import { assessReadiness, bucketLabel, CONFIDENCE_BUCKETS } from '../scripts/feedback-inventory';

describe('feedback-inventory', () => {
  describe('assessReadiness', () => {
    it('flags missing negative feedback regardless of positives', () => {
      expect(assessReadiness(5000, 0)).toBe('keine-negativen');
    });
    it('needs ~100 decisions in the smaller class', () => {
      expect(assessReadiness(500, 99)).toBe('zu-wenig');
      expect(assessReadiness(99, 500)).toBe('zu-wenig');
    });
    it('is rough below 300 total, calibratable above', () => {
      expect(assessReadiness(150, 100)).toBe('grob');
      expect(assessReadiness(200, 100)).toBe('kalibrierbar');
    });
  });

  describe('bucketLabel', () => {
    it('labels every bucket lower bound with its range', () => {
      expect(bucketLabel(0.5)).toBe('0.5–0.6');
      expect(bucketLabel(0.9)).toBe('0.9–1.0');
      expect(CONFIDENCE_BUCKETS.slice(0, -1).map(bucketLabel)).toHaveLength(7);
    });
    it('passes through the "none" marker for missing confidence', () => {
      expect(bucketLabel('none')).toBe('none');
    });
  });
});
