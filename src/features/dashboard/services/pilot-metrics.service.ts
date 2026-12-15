import { Injectable, computed, signal } from '@angular/core';

export type PilotMetricEventName =
  | 'PRODUCT_CREATED'
  | 'SALE_RECORDED'
  | 'CASH_REGISTER_CLOSED'
  | 'OFFLINE_SALE_QUEUED'
  | 'OFFLINE_SALE_SYNCED'
  | 'OFFLINE_SYNC_FAILED'
  | 'OFFLINE_SYNC_CONFLICT'
  | 'SUPPORT_REQUEST_LOGGED'
  | 'PRICE_INTENT_YES'
  | 'PRICE_INTENT_NO';

export interface PilotMetricEvent {
  event: PilotMetricEventName;
  occurredAt: string;
}

const EVENT_LIMIT = 2000;

@Injectable({ providedIn: 'root' })
export class PilotMetricsService {
  private readonly enabledState = signal(false);
  private readonly eventsState = signal<PilotMetricEvent[]>([]);
  private readonly milestonesState = signal<Record<string, string>>({});
  private readonly storageErrorState = signal<string | null>(null);
  private activeScope = '';

  readonly enabled = computed(() => this.enabledState());
  readonly events = computed(() => this.eventsState());
  readonly milestones = computed(() => this.milestonesState());
  readonly storageError = computed(() => this.storageErrorState());

  constructor() {
    this.refreshScope();
  }

  refreshScope(): void {
    const scope = this.getScope();
    if (scope === this.activeScope) return;
    this.activeScope = scope;

    try {
      this.storageErrorState.set(null);
      this.enabledState.set(
        localStorage.getItem(this.key('enabled')) === 'true',
      );
      this.eventsState.set(
        this.readJson<PilotMetricEvent[]>(this.key('events'), []),
      );
      this.milestonesState.set(
        this.readJson<Record<string, string>>(this.key('milestones'), {}),
      );
    } catch {
      this.enabledState.set(false);
      this.eventsState.set([]);
      this.milestonesState.set({});
      this.storageErrorState.set(
        'No se pudo acceder al almacenamiento local de métricas.',
      );
    }
  }

  setEnabled(enabled: boolean): boolean {
    this.refreshScope();
    try {
      localStorage.setItem(this.key('enabled'), String(enabled));
      this.enabledState.set(enabled);
      this.storageErrorState.set(null);
      return true;
    } catch {
      this.storageErrorState.set(
        'No se pudo guardar la preferencia de medición en este dispositivo.',
      );
      return false;
    }
  }

  record(event: PilotMetricEventName): void {
    this.refreshScope();
    if (event === 'PRODUCT_CREATED') this.markMilestone('first_product');
    if (event === 'SALE_RECORDED') this.markMilestone('first_sale');
    if (event === 'CASH_REGISTER_CLOSED') {
      this.markMilestone('first_cash_register_close');
    }
    if (!this.enabledState()) return;

    const events = [
      ...this.eventsState(),
      { event, occurredAt: new Date().toISOString() },
    ].slice(-EVENT_LIMIT);
    try {
      localStorage.setItem(this.key('events'), JSON.stringify(events));
      this.eventsState.set(events);
      this.storageErrorState.set(null);
    } catch {
      this.storageErrorState.set(
        'No se pudo guardar un evento de piloto; libera espacio o exporta el reporte.',
      );
    }
  }

  markMilestone(name: string): void {
    this.refreshScope();
    const milestones = {
      ...this.milestonesState(),
      [name]: new Date().toISOString(),
    };
    try {
      localStorage.setItem(this.key('milestones'), JSON.stringify(milestones));
      this.milestonesState.set(milestones);
      this.storageErrorState.set(null);
    } catch {
      this.storageErrorState.set(
        'No se pudo actualizar la lista de inicio en este dispositivo.',
      );
    }
  }

  hasMilestone(name: string): boolean {
    this.refreshScope();
    return Boolean(this.milestonesState()[name]);
  }

  count(event: PilotMetricEventName): number {
    return this.eventsState().filter((entry) => entry.event === event).length;
  }

  pricingIntent(): 'yes' | 'no' | null {
    const response = [...this.eventsState()]
      .reverse()
      .find(
        (entry) =>
          entry.event === 'PRICE_INTENT_YES' ||
          entry.event === 'PRICE_INTENT_NO',
      );
    if (!response) return null;
    return response.event === 'PRICE_INTENT_YES' ? 'yes' : 'no';
  }

  setPricingIntent(intent: 'yes' | 'no'): boolean {
    this.refreshScope();
    if (!this.enabledState()) return false;
    const event: PilotMetricEvent = {
      event: intent === 'yes' ? 'PRICE_INTENT_YES' : 'PRICE_INTENT_NO',
      occurredAt: new Date().toISOString(),
    };
    const events = [
      ...this.eventsState().filter(
        (entry) =>
          entry.event !== 'PRICE_INTENT_YES' &&
          entry.event !== 'PRICE_INTENT_NO',
      ),
      event,
    ].slice(-EVENT_LIMIT);
    try {
      localStorage.setItem(this.key('events'), JSON.stringify(events));
      this.eventsState.set(events);
      this.storageErrorState.set(null);
      return true;
    } catch {
      this.storageErrorState.set(
        'No se pudo guardar la respuesta de precio en este dispositivo.',
      );
      return false;
    }
  }

  downloadCsv(): boolean {
    this.refreshScope();
    const events = this.eventsState();
    if (events.length === 0 || typeof window === 'undefined') return false;

    const rows = [
      'fecha_hora,event',
      ...events.map((entry) => `${entry.occurredAt},${entry.event}`),
    ];
    const blob = new Blob(['\uFEFF', rows.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cuadreenv-piloto-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    return true;
  }

  private getScope(): string {
    if (typeof localStorage === 'undefined') return 'server';
    try {
      return localStorage.getItem('companyId') || 'default';
    } catch {
      return 'unavailable';
    }
  }

  private key(kind: string): string {
    return `cuadre_pilot_${this.activeScope}_${kind}`;
  }

  private readJson<T>(key: string, fallback: T): T {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.storageErrorState.set(
        'Los datos locales de métricas están dañados y no se pudieron leer.',
      );
      return fallback;
    }
  }
}
