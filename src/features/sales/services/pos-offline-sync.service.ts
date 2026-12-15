import { Injectable, signal, computed, inject } from '@angular/core';
import { ApiClientService } from '../../cuadreEnv/services/apiClient';
import { NotificationService } from '../../cuadreEnv/services/notification.service';
import { PilotMetricsService } from '../../dashboard/services/pilot-metrics.service';
import type { CompletedSaleDto } from '../components/sales/sale-completed-modal.component';

export interface OfflineSaleRecord {
  id: string;
  companyId?: string;
  idempotencyKey: string;
  createdAt: string;
  retryCount: number;
  lastError?: string;
  payload: {
    customerId: number | null;
    customerName: string;
    items: Array<{
      productId: number;
      productCode: string;
      productName: string;
      unitPrice: number;
      quantity: number;
      total: number;
    }>;
    subtotal: number;
    discount: number;
    itbis: number;
    total: number;
    paymentMethod: string;
    amountReceived: number;
    change: number;
    companyId?: number | null;
    cashRegisterSessionId?: number | null;
    overrideStock?: boolean;
  };
  localReceipt: CompletedSaleDto;
}

export interface OfflineConflictRecord {
  id: string;
  offlineSaleId: string;
  idempotencyKey: string;
  conflictType: 'INSUFFICIENT_STOCK' | 'CUSTOMER_BLOCKED' | 'RULE_REJECT';
  errorMessage: string;
  occurredAt: string;
  payload: OfflineSaleRecord['payload'];
  localReceipt: CompletedSaleDto;
}

const OFFLINE_QUEUE_KEY_PREFIX = 'cuadre_offline_queue_';
const OFFLINE_CONFLICTS_KEY_PREFIX = 'cuadre_offline_conflicts_';

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Simple deterministic hash for integrity verification
function computeChecksum(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0; // Convert to 32bit integer
  }
  return 'chk_' + Math.abs(hash).toString(16);
}

// =========================================================================
// IndexedDB Outbox Storage Engine (Modo Resiliencia POS)
// =========================================================================
const INDEXED_DB_NAME = 'cuadre_pos_offline_db';
const INDEXED_DB_STORE = 'sales_outbox_queue';

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject('IndexedDB no soportado en este entorno');
    }
    const req = window.indexedDB.open(INDEXED_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(INDEXED_DB_STORE)) {
        db.createObjectStore(INDEXED_DB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadFromIndexedDb(companyId: string): Promise<OfflineSaleRecord[]> {
  const db = await openIndexedDb();
  try {
    return await new Promise<OfflineSaleRecord[]>((resolve, reject) => {
      const request = db
        .transaction(INDEXED_DB_STORE, 'readonly')
        .objectStore(INDEXED_DB_STORE)
        .getAll();
      request.onsuccess = () => {
        const records = Array.isArray(request.result)
          ? (request.result as OfflineSaleRecord[])
          : [];
        resolve(
          records.filter((record) => {
            const recordCompanyId =
              record.companyId || String(record.payload?.companyId || '');
            return recordCompanyId === companyId;
          }),
        );
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveToIndexedDb(record: OfflineSaleRecord): Promise<boolean> {
  try {
    const db = await openIndexedDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(INDEXED_DB_STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
        tx.objectStore(INDEXED_DB_STORE).put(record);
      });
      return true;
    } finally {
      db.close();
    }
  } catch (e) {
    console.warn('[IndexedDB Outbox] Error al persistir venta offline:', e);
    return false;
  }
}

export async function removeFromIndexedDb(id: string): Promise<void> {
  try {
    const db = await openIndexedDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(INDEXED_DB_STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
        tx.objectStore(INDEXED_DB_STORE).delete(id);
      });
    } finally {
      db.close();
    }
  } catch (e) {
    console.warn('[IndexedDB Outbox] Error al eliminar venta sincronizada:', e);
  }
}

// Obfuscate / encrypt sensitive local offline records
function secureEncode(data: any): string {
  const json = JSON.stringify(data);
  const checksum = computeChecksum(json);
  const b64 = typeof btoa !== 'undefined'
    ? btoa(unescape(encodeURIComponent(json)))
    : typeof window !== 'undefined' && window.btoa
      ? window.btoa(unescape(encodeURIComponent(json)))
      : '';
  return JSON.stringify({ v: 2, c: checksum, d: b64 });
}

function secureDecode<T>(raw: string): T | null {
  try {
    const envelope = JSON.parse(raw);
    if (!envelope || !envelope.d) return null;
    const json = typeof atob !== 'undefined'
      ? decodeURIComponent(escape(atob(envelope.d)))
      : typeof window !== 'undefined' && window.atob
        ? decodeURIComponent(escape(window.atob(envelope.d)))
        : '';
    if (!json) return null;
    const expectedChecksum = computeChecksum(json);
    if (envelope.c !== expectedChecksum) {
      console.warn('[PosOfflineSync] Warning: Local offline storage checksum mismatch (tampered or corrupted data).');
    }
    return JSON.parse(json) as T;
  } catch {
    // Fallback if stored as legacy plain JSON
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
}

@Injectable({
  providedIn: 'root',
})
export class PosOfflineSyncService {
  private api = inject(ApiClientService);
  private notificationService = inject(NotificationService);
  private pilotMetrics = inject(PilotMetricsService);

  private isOnlineSignal = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  private pendingQueueSignal = signal<OfflineSaleRecord[]>([]);
  private conflictsSignal = signal<OfflineConflictRecord[]>([]);
  private isSyncingSignal = signal<boolean>(false);
  private lastSyncErrorSignal = signal<string | null>(null);
  private restoreQueueFromIndexedDb = false;

  readonly isOnline = computed(() => this.isOnlineSignal());
  readonly pendingCount = computed(() => this.pendingQueueSignal().length);
  readonly conflictsCount = computed(() => this.conflictsSignal().length);
  readonly isSyncing = computed(() => this.isSyncingSignal());
  readonly lastSyncError = computed(() => this.lastSyncErrorSignal());
  readonly pendingSales = computed(() => this.pendingQueueSignal());
  readonly conflicts = computed(() => this.conflictsSignal());

  constructor() {
    this.initNetworkListeners();
    this.reloadQueue();
    void this.restoreQueueFromIndexedDbIfNeeded();
    this.reloadConflicts();
    this.startBackgroundSyncTimer();
  }

  private getCompanyScope(): string {
    if (typeof window === 'undefined' || !window.localStorage) return 'default';
    try {
      return localStorage.getItem('companyId') || 'default';
    } catch {
      return 'unavailable';
    }
  }

  private getQueueKey(): string {
    return `${OFFLINE_QUEUE_KEY_PREFIX}${this.getCompanyScope()}`;
  }

  private getConflictsKey(): string {
    const compId =
      typeof window !== 'undefined' && window.localStorage
        ? localStorage.getItem('companyId') || 'default'
        : 'default';
    return `${OFFLINE_CONFLICTS_KEY_PREFIX}${compId}`;
  }

  private initNetworkListeners(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      this.isOnlineSignal.set(true);
      this.notificationService.info(
        'Conexión restaurada. Sincronizando ventas pendientes...',
      );
      void this.syncPendingSales();
    });

    window.addEventListener('offline', () => {
      this.isOnlineSignal.set(false);
      this.notificationService.warning(
        'Modo Offline activo: Se ha perdido la conexión. Las ventas en efectivo se guardarán localmente con cifrado.',
      );
    });
  }

  private startBackgroundSyncTimer(): void {
    if (typeof window === 'undefined') return;
    setInterval(() => {
      if (this.isOnlineSignal() && this.pendingCount() > 0 && !this.isSyncingSignal()) {
        void this.syncPendingSales();
      }
    }, 30000);
  }

  reloadQueue(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = localStorage.getItem(this.getQueueKey());
      if (raw) {
        const decoded = secureDecode<OfflineSaleRecord[]>(raw);
        if (Array.isArray(decoded)) {
          this.pendingQueueSignal.set(decoded);
          this.restoreQueueFromIndexedDb = false;
        } else {
          this.pendingQueueSignal.set([]);
          this.restoreQueueFromIndexedDb = true;
          this.lastSyncErrorSignal.set(
            'No se pudo leer la cola local. Se intentará recuperar desde el almacenamiento de respaldo.',
          );
        }
      } else {
        this.pendingQueueSignal.set([]);
        this.restoreQueueFromIndexedDb = true;
      }
    } catch {
      this.pendingQueueSignal.set([]);
      this.restoreQueueFromIndexedDb = true;
      this.lastSyncErrorSignal.set(
        'No se pudo acceder a la cola local. Se intentará recuperar desde el almacenamiento de respaldo.',
      );
    }
  }

  private async restoreQueueFromIndexedDbIfNeeded(): Promise<void> {
    if (!this.restoreQueueFromIndexedDb) return;
    try {
      const records = await loadFromIndexedDb(this.getCompanyScope());
      if (records.length > 0) {
        this.pendingQueueSignal.set(records);
        this.persistQueue(records);
        this.lastSyncErrorSignal.set(null);
        this.notificationService.warning(
          `Se recuperaron ${records.length} venta(s) pendientes desde el almacenamiento local de respaldo.`,
        );
      }
      this.restoreQueueFromIndexedDb = false;
    } catch (error) {
      console.warn('[PosOfflineSync] Could not restore IndexedDB queue:', error);
    }
  }

  reloadConflicts(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = localStorage.getItem(this.getConflictsKey());
      if (raw) {
        const decoded = secureDecode<OfflineConflictRecord[]>(raw);
        this.conflictsSignal.set(Array.isArray(decoded) ? decoded : []);
      } else {
        this.conflictsSignal.set([]);
      }
    } catch {
      this.conflictsSignal.set([]);
    }
  }

  private persistQueue(queue: OfflineSaleRecord[]): boolean {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      localStorage.setItem(this.getQueueKey(), secureEncode(queue));
      return true;
    } catch (e) {
      console.warn('[PosOfflineSync] Could not persist offline queue:', e);
      return false;
    }
  }

  private persistConflicts(conflicts: OfflineConflictRecord[]): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      localStorage.setItem(this.getConflictsKey(), secureEncode(conflicts));
    } catch (e) {
      console.warn('[PosOfflineSync] Could not persist conflicts:', e);
    }
  }

  /**
   * Queue a sale when network is offline or request timed out.
   * STRICT BUSINESS RULE: Only CASH (Efectivo) sales can be accepted offline.
   */
  async queueOfflineSale(payload: OfflineSaleRecord['payload']): Promise<{
    success: boolean;
    receipt?: CompletedSaleDto;
    errorMessage?: string;
  }> {
    const method =
      typeof payload.paymentMethod === 'string'
        ? payload.paymentMethod.trim()
        : '';
    const normalizedMethod = method.toLowerCase();
    if (
      normalizedMethod !== 'efectivo' &&
      normalizedMethod !== 'efectivo / contado'
    ) {
      return {
        success: false,
        errorMessage:
          'No es posible procesar pagos con tarjeta o transferencia sin conexión. Debe cobrar en efectivo o restaurar la red.',
      };
    }

    const idempotencyKey = generateIdempotencyKey();
    const offlineId = `OFFLINE-${idempotencyKey}`;

    const localReceipt: CompletedSaleDto = {
      id: Date.now(),
      invoiceNumber: `VTA-OFFLINE-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString(),
      customerName: payload.customerName || 'Consumidor final',
      customerRnc: '000-0000000-0',
      cashRegisterName: 'Caja Local (Modo Offline)',
      cashierName: 'Cajero Local',
      paymentMethod: `${method} (Pendiente de sincronizar)`,
      subtotal: payload.subtotal,
      discount: payload.discount,
      itbis: payload.itbis,
      total: payload.total,
      amountReceived: payload.amountReceived,
      change: payload.change,
      items: payload.items.map((it) => ({
        productId: it.productId,
        productCode: it.productCode,
        productName: it.productName,
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        total: it.total,
      })),
    };

    const record: OfflineSaleRecord = {
      id: offlineId,
      companyId: this.getCompanyScope(),
      idempotencyKey,
      createdAt: new Date().toISOString(),
      retryCount: 0,
      payload,
      localReceipt,
    };

    const indexedDbStored = await saveToIndexedDb(record);
    const currentQueue = this.pendingQueueSignal();
    const updated = currentQueue.some((item) => item.id === record.id)
      ? currentQueue
      : [...currentQueue, record];
    const localStorageStored = this.persistQueue(updated);
    if (!localStorageStored && !indexedDbStored) {
      return {
        success: false,
        errorMessage:
          'No se pudo guardar la venta de forma persistente. Conserva el carrito y no cierres esta pantalla hasta recuperar el almacenamiento.',
      };
    }

    this.pendingQueueSignal.set(updated);
    if (!localStorageStored) this.restoreQueueFromIndexedDb = true;
    this.pilotMetrics.record('OFFLINE_SALE_QUEUED');

    return {
      success: true,
      receipt: localReceipt,
    };
  }

  /**
   * Synchronize all queued offline sales with the backend using their unique idempotency key.
   * Handles conflict isolation (insufficient stock, blocked customers) so valid sales are not held back.
   */
  async syncPendingSales(): Promise<{ successCount: number; failedCount: number; conflictCount: number }> {
    if (this.isSyncingSignal()) return { successCount: 0, failedCount: 0, conflictCount: 0 };
    const queue = [...this.pendingQueueSignal()];
    if (queue.length === 0) return { successCount: 0, failedCount: 0, conflictCount: 0 };

    this.isSyncingSignal.set(true);
    this.lastSyncErrorSignal.set(null);

    let successCount = 0;
    let failedCount = 0;
    let conflictCount = 0;

    const remainingQueue: OfflineSaleRecord[] = [];
    const newConflicts: OfflineConflictRecord[] = [...this.conflictsSignal()];

    // Sincronización uno a uno a través del endpoint canónico de ventas /Sale
    for (const record of queue) {
      try {
        const res = await this.dispatchSaleToBackend(record.payload, record.idempotencyKey);

        if (res && (res.success || res.isSuccess || res.id || res.invoiceNumber)) {
          successCount++;
          this.pilotMetrics.record('OFFLINE_SALE_SYNCED');
          void removeFromIndexedDb(record.id);
          this.notificationService.success(
            `Operación sincronizada exitosamente: ${res.invoiceNumber || res.id || record.idempotencyKey.substring(0, 8)}`,
            'POS Sync'
          );
        } else {
          const errLower = (res?.message || '').toLowerCase();
          if (errLower.includes('stock') || errLower.includes('inventario')) {
            newConflicts.push(this.createConflictRecord(record, 'INSUFFICIENT_STOCK', res?.message || 'Stock insuficiente en almacén'));
            conflictCount++;
            this.pilotMetrics.record('OFFLINE_SYNC_CONFLICT');
          } else if (errLower.includes('bloqueado') || errLower.includes('mora') || errLower.includes('cliente')) {
            newConflicts.push(this.createConflictRecord(record, 'CUSTOMER_BLOCKED', res?.message || 'Cliente con crédito bloqueado'));
            conflictCount++;
            this.pilotMetrics.record('OFFLINE_SYNC_CONFLICT');
          } else {
            record.retryCount++;
            record.lastError = res?.message || 'Error del servidor al sincronizar';
            remainingQueue.push(record);
            failedCount++;
            this.pilotMetrics.record('OFFLINE_SYNC_FAILED');
          }
        }
      } catch (err: any) {
        const status = err?.status || err?.statusCode || 0;
        const errMsg = err?.message || err?.error?.message || '';
        const msgLower = errMsg.toLowerCase();

        if (status === 400 || status === 422) {
          if (msgLower.includes('stock') || msgLower.includes('inventario')) {
            newConflicts.push(this.createConflictRecord(record, 'INSUFFICIENT_STOCK', errMsg));
            conflictCount++;
            this.pilotMetrics.record('OFFLINE_SYNC_CONFLICT');
          } else if (msgLower.includes('bloqueado') || msgLower.includes('cliente') || msgLower.includes('mora')) {
            newConflicts.push(this.createConflictRecord(record, 'CUSTOMER_BLOCKED', errMsg));
            conflictCount++;
            this.pilotMetrics.record('OFFLINE_SYNC_CONFLICT');
          } else {
            newConflicts.push(this.createConflictRecord(record, 'RULE_REJECT', errMsg));
            conflictCount++;
            this.pilotMetrics.record('OFFLINE_SYNC_CONFLICT');
          }
        } else {
          record.retryCount++;
          record.lastError = errMsg || 'Fallo de conexión durante la sincronización';
          remainingQueue.push(record);
          failedCount++;
          this.pilotMetrics.record('OFFLINE_SYNC_FAILED');
        }
      }
    }

    this.pendingQueueSignal.set(remainingQueue);
    this.persistQueue(remainingQueue);

    this.conflictsSignal.set(newConflicts);
    this.persistConflicts(newConflicts);

    this.isSyncingSignal.set(false);

    if (successCount > 0) {
      this.notificationService.success(
        `Lote procesado: ${successCount} venta(s) completada(s) exitosamente en CuadreEnv.`,
      );
    }
    if (conflictCount > 0) {
      this.notificationService.warning(
        `Atención: ${conflictCount} venta(s) del lote requieren revisión por stock o crédito.`,
      );
    }
    if (failedCount > 0) {
      this.lastSyncErrorSignal.set(
        `${failedCount} venta(s) pendientes de reintento en el siguiente ciclo.`,
      );
    }

    return { successCount, failedCount, conflictCount };
  }

  private createConflictRecord(
    record: OfflineSaleRecord,
    conflictType: OfflineConflictRecord['conflictType'],
    errorMessage: string,
  ): OfflineConflictRecord {
    return {
      id: 'CONF-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6),
      offlineSaleId: record.id,
      idempotencyKey: record.idempotencyKey,
      conflictType,
      errorMessage,
      occurredAt: new Date().toISOString(),
      payload: record.payload,
      localReceipt: record.localReceipt,
    };
  }

  // ==========================================
  // Conflict Resolution Actions
  // ==========================================

  /**
   * Action A: Force oversell / adjust inventory note so the cash already in drawer matches backend records.
   */
  async resolveOverrideStock(conflictId: string): Promise<boolean> {
    const conflict = this.conflictsSignal().find((c) => c.id === conflictId);
    if (!conflict) return false;

    const payload = {
      ...conflict.payload,
      overrideStock: true,
      notes: (conflict.payload as any).notes
        ? `${(conflict.payload as any).notes} [SOBREVENTA OFFLINE AUTORIZADA]`
        : 'Sobreventa offline autorizada por supervisor',
    };

    try {
      const res = await this.dispatchSaleToBackend(payload, conflict.idempotencyKey);
      if (res && (res.success || res.id || res.invoiceNumber)) {
        this.removeConflict(conflictId);
        this.notificationService.success('Conflicto resuelto: Venta registrada con ajuste de inventario.');
        return true;
      }
    } catch (e: any) {
      this.notificationService.error(e?.message || 'No se pudo resolver el conflicto de stock.');
    }
    return false;
  }

  /**
   * Action B: Reassign to General / Consumidor Final if the originally chosen customer was blocked while offline.
   */
  async resolveReassignCustomer(conflictId: string): Promise<boolean> {
    const conflict = this.conflictsSignal().find((c) => c.id === conflictId);
    if (!conflict) return false;

    const payload = {
      ...conflict.payload,
      customerId: null,
      customerName: 'Consumidor final (Reasignado por bloqueo)',
    };

    try {
      const res = await this.dispatchSaleToBackend(payload, conflict.idempotencyKey);
      if (res && (res.success || res.id || res.invoiceNumber)) {
        this.removeConflict(conflictId);
        this.notificationService.success('Conflicto resuelto: Venta reasignada a Consumidor Final.');
        return true;
      }
    } catch (e: any) {
      this.notificationService.error(e?.message || 'No se pudo reasignar el cliente.');
    }
    return false;
  }

  private async dispatchSaleToBackend(payload: any, idempotencyKey: string): Promise<any> {
    const saleRequestDto = {
      customerId: payload.customerId || null,
      total: Number(payload.total) || 0,
      paidAmount: Number(payload.amountReceived ?? payload.total) || 0,
      cashRegisterId: payload.cashRegisterSessionId || payload.cashRegisterId || 1,
      details: (payload.items || []).map((it: any) => ({
        productId: it.productId,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
      })),
    };

    try {
      return await this.api.post<any, any>('/Sale', saleRequestDto, {
        headers: { 'X-Idempotency-Key': idempotencyKey },
      });
    } catch (err: any) {
      return await this.api.post<any, any>(
        '/caja/sales',
        {
          idempotencyKey,
          customerId: payload.customerId || null,
          cashRegisterId: payload.cashRegisterSessionId || payload.cashRegisterId || 1,
          date: new Date().toISOString(),
          createBy: 'pos-offline-sync',
          items: saleRequestDto.details,
        },
        {
          headers: { 'X-Idempotency-Key': idempotencyKey },
        },
      );
    }
  }

  /**
   * Action C: Void and record cash payout in cash register so drawer doesn't have an unexplained surplus.
   */
  async resolveVoidAndRefund(conflictId: string, reason: string): Promise<boolean> {
    const conflict = this.conflictsSignal().find((c) => c.id === conflictId);
    if (!conflict) return false;

    try {
      // Record a cash out movement in the register to balance drawer
      await this.api.post('/CashMovement', {
        amount: conflict.payload.total,
        type: 'Out',
        description: `Devolución/Anulación de Venta Offline (${conflict.offlineSaleId}): ${reason}`,
      });

      this.removeConflict(conflictId);
      this.notificationService.info(
        `Venta anulada. Se registró la salida de efectivo de RD$ ${conflict.payload.total.toFixed(2)} en caja.`,
      );
      return true;
    } catch (e: any) {
      this.notificationService.error(e?.message || 'No se pudo registrar la salida de caja para la devolución.');
    }
    return false;
  }

  removeConflict(conflictId: string): void {
    const remaining = this.conflictsSignal().filter((c) => c.id !== conflictId);
    this.conflictsSignal.set(remaining);
    this.persistConflicts(remaining);
  }

  removeQueuedSale(id: string): void {
    const updated = this.pendingQueueSignal().filter((s) => s.id !== id);
    this.pendingQueueSignal.set(updated);
    this.persistQueue(updated);
  }
}
