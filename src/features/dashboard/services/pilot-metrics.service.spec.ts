import { PilotMetricsService } from './pilot-metrics.service';

describe('PilotMetricsService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('records only after pilot measurement is explicitly enabled', () => {
    const service = new PilotMetricsService();

    service.record('SALE_RECORDED');
    expect(service.events()).toHaveLength(0);

    expect(service.setEnabled(true)).toBe(true);
    service.record('SALE_RECORDED');

    expect(service.count('SALE_RECORDED')).toBe(1);
    expect(service.events()[0]).toEqual({
      event: 'SALE_RECORDED',
      occurredAt: expect.any(String),
    });
  });

  it('stores onboarding milestones locally even when event measurement is off', () => {
    const service = new PilotMetricsService();

    service.record('CASH_REGISTER_CLOSED');

    expect(service.enabled()).toBe(false);
    expect(service.events()).toHaveLength(0);
    expect(service.hasMilestone('first_cash_register_close')).toBe(true);
  });

  it('keeps only the latest anonymous willingness-to-pay response', () => {
    const service = new PilotMetricsService();
    service.setEnabled(true);

    expect(service.setPricingIntent('yes')).toBe(true);
    service.record('SUPPORT_REQUEST_LOGGED');
    expect(service.setPricingIntent('no')).toBe(true);

    expect(service.pricingIntent()).toBe('no');
    expect(service.count('PRICE_INTENT_YES')).toBe(0);
    expect(service.count('PRICE_INTENT_NO')).toBe(1);
    expect(service.count('SUPPORT_REQUEST_LOGGED')).toBe(1);
  });
});
