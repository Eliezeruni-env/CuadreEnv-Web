import { Injectable, inject } from '@angular/core';
import {
  ApiClientService,
  extractArray,
  getCompanyId,
} from '../../cuadreEnv/services/apiClient';
import {
  CashRegisterDto,
  CashMovementDto,
  ApiResponse,
  SaleOriginChannel,
} from '../../cuadreEnv/types/api';
import { logger } from '../../cuadreEnv/services/logger.service';
import { RealtimeAlertService } from '../../cuadreEnv/services/realtime-alert.service';
import {
  formatDateTimeInRD,
  formatTimeInRD,
} from '../../cuadreEnv/utils/rd-date.util';
import { StockService } from '../../inventory/services/stock.service';
import { ProductService } from '../../products/services/product.service';
import { KardexService } from '../../inventory/services/kardex.service';

export interface CashRegisterSessionDto {
  id: number;
  cashRegisterId?: number;
  sessionId?: number;
  name: string;
  cashierName: string;
  cashierId?: number | null;
  openedAt: string;
  initialAmount: number;
  currentBalance: number;
  totalIn: number;
  totalOut: number;
  isOpen: boolean;
  status: 'OPEN' | 'PAUSED' | 'CLOSED';
  pauseReason?: string | null;
  pauseNotes?: string | null;
  pausedAt?: string | null;
  closedAt?: string | null;
  closingAmount?: number | null;
  expectedAmount?: number | null;
  difference?: number | null;
  closingNotes?: string | null;
}

export interface CashRegisterMovementItem {
  id: number;
  date: string;
  rawDate: string;
  type: 'Saldo inicial' | 'Entrada' | 'Salida';
  category:
    | 'Apertura'
    | 'Ventas'
    | 'Cobros'
    | 'Ingresos'
    | 'Compras'
    | 'Gastos'
    | 'Retiro'
    | 'Ajuste';
  description: string;
  inAmount: number | null;
  outAmount: number | null;
  balance: number;
  paymentMethod?: string;
  reference?: string | null;
  saleId?: number | null;
}

const ACTIVE_SESSION_STORAGE_KEY = 'app_active_cash_register_session';
const CLOSED_REGISTERS_STORAGE_KEY = 'cuadreenv_closed_cash_registers';

function getActiveSessionKey(): string {
  const compId = getCompanyId() || 'default';
  return `app_active_cash_register_session_${compId}`;
}

function getClosedRegistersKey(): string {
  const compId = getCompanyId() || 'default';
  return `cuadreenv_closed_cash_registers_${compId}`;
}

function getClosedRegisterIds(): number[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const key = getClosedRegistersKey();
    const raw =
      window.localStorage.getItem(key) ||
      window.localStorage.getItem(CLOSED_REGISTERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function markRegisterAsClosed(id: number) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const closed = getClosedRegisterIds();
    if (!closed.includes(id)) {
      closed.push(id);
      window.localStorage.setItem(
        getClosedRegistersKey(),
        JSON.stringify(closed),
      );
      window.localStorage.setItem(
        CLOSED_REGISTERS_STORAGE_KEY,
        JSON.stringify(closed),
      );
    }
  } catch {
    // ignore
  }
}

function unmarkRegisterAsClosed(id: number) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const closed = getClosedRegisterIds().filter((cId) => cId !== id);
    window.localStorage.setItem(
      getClosedRegistersKey(),
      JSON.stringify(closed),
    );
    window.localStorage.setItem(
      CLOSED_REGISTERS_STORAGE_KEY,
      JSON.stringify(closed),
    );
  } catch {
    // ignore
  }
}

function getLocalMovementsKey(sessionId: number): string {
  const compId = getCompanyId() || 'default';
  return `cuadreenv_local_movements_${compId}_${sessionId}`;
}

function getLocalMovements(sessionId: number): CashRegisterMovementItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(getLocalMovementsKey(sessionId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalMovement(
  sessionId: number,
  movement: CashRegisterMovementItem,
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const list = getLocalMovements(sessionId);
    list.push(movement);
    window.localStorage.setItem(
      getLocalMovementsKey(sessionId),
      JSON.stringify(list),
    );
  } catch {}
}

@Injectable({
  providedIn: 'root',
})
export class CashRegisterService {
  private api: ApiClientService;
  private realtimeAlertService?: RealtimeAlertService;
  private stockService?: StockService;
  private productService?: ProductService;
  private kardexService?: KardexService;

  constructor(
    api?: ApiClientService,
    realtimeAlertService?: RealtimeAlertService,
  ) {
    if (api) {
      this.api = api;
    } else {
      try {
        this.api = inject(ApiClientService);
      } catch {
        this.api = null as any;
      }
    }

    if (realtimeAlertService !== undefined) {
      this.realtimeAlertService = realtimeAlertService;
    } else {
      try {
        this.realtimeAlertService =
          inject(RealtimeAlertService, { optional: true }) ?? undefined;
      } catch {
        this.realtimeAlertService = undefined;
      }
    }

    try {
      this.stockService = inject(StockService, { optional: true }) ?? undefined;
    } catch {}
    try {
      this.productService = inject(ProductService, { optional: true }) ?? undefined;
    } catch {}
    try {
      this.kardexService = inject(KardexService, { optional: true }) ?? undefined;
    } catch {}
  }

  // Helper to read stored session
  private getStoredSession(): CashRegisterSessionDto | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const tenantKey = getActiveSessionKey();
        const raw =
          window.localStorage.getItem(tenantKey) ||
          window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) ||
          window.localStorage.getItem(
            'cuadreenv_active_cash_register_session',
          ) ||
          window.localStorage.getItem('cuadre_active_cash_register_session');
        if (raw) return JSON.parse(raw);
      } catch {
        // ignore JSON parse error
      }
    }
    return null;
  }

  private storeSessionLocally(session: CashRegisterSessionDto): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const tenantKey = getActiveSessionKey();
        window.localStorage.setItem(tenantKey, JSON.stringify(session));
        window.localStorage.setItem(
          ACTIVE_SESSION_STORAGE_KEY,
          JSON.stringify(session),
        );
      } catch {}
    }
  }

  private removeStoredSessionLocally(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const tenantKey = getActiveSessionKey();
        window.localStorage.removeItem(tenantKey);
        this.removeStoredSessionLocally();
        window.localStorage.removeItem(
          'cuadreenv_active_cash_register_session',
        );
        window.localStorage.removeItem('cuadre_active_cash_register_session');
      } catch {}
    }
  }

  // Active Session & Lifecycle directly against DB
  async getActiveSession(): Promise<
    ApiResponse<CashRegisterSessionDto | null>
  > {
    const stored = this.getStoredSession();
    const closedIds = getClosedRegisterIds();

    // 1. Probar ruta canónica GET /v1/cash-sessions/active-session
    try {
      const canonicalRes = await this.api.get<any, any>(
        '/cash-sessions/active-session',
      );
      // Si la API responde con éxito y data es null, significa explícitamente que NO hay sesión activa de caja
      if (
        canonicalRes &&
        canonicalRes.success &&
        (canonicalRes.data === null || canonicalRes.data === undefined)
      ) {
        this.removeStoredSessionLocally();
        return { success: true, data: null };
      }

      const data = canonicalRes?.data;
      if (data && (data.id || data.cashRegisterId)) {
        const isExplicitlyClosed =
          data.isClosed === true ||
          data.status === 'Closed' ||
          data.status === 'CLOSED' ||
          data.status === 2 ||
          (data.closedAt && !data.isOpen);

        const isOpen =
          !isExplicitlyClosed &&
          (data.isOpen === true ||
            data.status === 1 ||
            data.status === 'Open' ||
            data.status === 'OPEN' ||
            data.status === 'Active' ||
            data.status === 'ACTIVE');

        if (isOpen) {
          const regId = Number(data.cashRegisterId || data.id || 1);
          const sessId = Number(data.sessionId || data.id || regId);
          unmarkRegisterAsClosed(regId);
          const session: CashRegisterSessionDto = {
            id: regId,
            cashRegisterId: regId,
            sessionId: sessId,
            name: data.name || stored?.name || 'Caja Principal',
            cashierName: data.cashierName || stored?.cashierName || 'Cajero',
            cashierId:
              data.cashierUserId || data.cashierId || stored?.cashierId || null,
            openedAt:
              data.openedAt ||
              data.creationDate ||
              stored?.openedAt ||
              formatDateTimeInRD(),
            initialAmount: Number(
              data.openingAmount ??
                data.OpeningAmount ??
                data.initialAmount ??
                data.InitialAmount ??
                data.balance ??
                data.Balance ??
                stored?.initialAmount ??
                0,
            ),
            currentBalance: Number(
              data.currentBalance ??
                data.CurrentBalance ??
                data.declaredCash ??
                data.DeclaredCash ??
                data.openingAmount ??
                data.OpeningAmount ??
                data.initialAmount ??
                stored?.currentBalance ??
                0,
            ),
            totalIn: Number(data.totalIn) || 0,
            totalOut: Number(data.totalOut) || 0,
            isOpen: true,
            status: 'OPEN',
            pauseReason: data.pauseReason || null,
            pauseNotes: data.pauseNotes || null,
            pausedAt: data.pausedAt || null,
          };

          if (typeof window !== 'undefined' && window.localStorage) {
            this.storeSessionLocally(session);
          }

          return { success: true, data: session };
        } else {
          this.removeStoredSessionLocally();
          return { success: true, data: null };
        }
      }
    } catch {
      // Continuar con fallback /CashRegister solo si /cash-sessions falló o no existe
    }

    // 2. Consulta GET /CashRegister para detectar caja abierta en base de datos
    try {
      const regRes = await this.api.get<any, any>('/CashRegister');
      const list = extractArray<any>(regRes);
      const openReg = list.find(
        (r) =>
          r.isOpen === true &&
          r.openedByUserId != null &&
          (r.status === 0 || r.status === 'OPEN' || r.status === 'Open') &&
          r.status !== 2 &&
          r.status !== 'CLOSED' &&
          r.status !== 'Closed' &&
          !r.closedAt &&
          r.isClosed !== true &&
          r.closingAmount == null,
      );

      if (openReg && openReg.id) {
        unmarkRegisterAsClosed(openReg.id);
        const regId = Number(openReg.id);
        const sessId = Number(
          openReg.activeSessionId || openReg.sessionId || openReg.id,
        );

        let calculatedBalance = Number(
          openReg.openingAmount ??
            openReg.initialAmount ??
            stored?.initialAmount ??
            openReg.balance ??
            0,
        );
        let totalIn = 0;
        let totalOut = 0;
        try {
          const movRes = await this.api.get<any, any>('/CashMovement', {
            params: { cashRegisterId: regId },
            headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
          });
          const mList = extractArray<any>(movRes);
          for (const m of mList) {
            const amt = Number(m.amount) || 0;
            const typeUpper = (
              m.type != null ? String(m.type) : ''
            ).toUpperCase();
            const isIn =
              typeUpper === 'IN' ||
              typeUpper === 'ENTRADA' ||
              typeUpper === 'CASHIN' ||
              typeUpper === 'SALE' ||
              typeUpper === 'RECEIVABLEPAYMENT' ||
              typeUpper === '1' ||
              typeUpper === '3' ||
              typeUpper === '4';
            if (isIn) {
              totalIn += amt;
            } else {
              totalOut += amt;
            }
          }
          calculatedBalance = Math.max(
            0,
            calculatedBalance + totalIn - totalOut,
          );
        } catch {}

        const session: CashRegisterSessionDto = {
          id: regId,
          cashRegisterId: regId,
          sessionId: sessId,
          name: openReg.name || stored?.name || `Caja #${openReg.id}`,
          cashierName: openReg.cashierName || stored?.cashierName || 'Cajero',
          cashierId:
            openReg.cashierUserId ||
            openReg.cashierId ||
            stored?.cashierId ||
            null,
          openedAt:
            openReg.openedAt ||
            openReg.createdDate ||
            stored?.openedAt ||
            formatDateTimeInRD(),
          initialAmount:
            openReg.openingAmount ??
            openReg.initialAmount ??
            stored?.initialAmount ??
            openReg.balance ??
            0,
          currentBalance: calculatedBalance,
          totalIn,
          totalOut,
          isOpen: true,
          status: 'OPEN',
        };

        if (typeof window !== 'undefined' && window.localStorage) {
          this.storeSessionLocally(session);
        }

        return { success: true, data: session };
      } else {
        // La consulta al servidor fue exitosa y no hay cajas abiertas en base de datos.
        // La base de datos es la fuente de verdad (ej. si fue cerrada desde otro dispositivo/móvil/PC)
        this.removeStoredSessionLocally();
        return { success: true, data: null };
      }
    } catch {
      // ignore
    }

    // Si falló la conexión con el servidor (offline), revisar si hay una sesión guardada localmente
    if (stored && stored.isOpen && !closedIds.includes(stored.id)) {
      return { success: true, data: stored };
    }

    this.removeStoredSessionLocally();
    return { success: true, data: null };
  }

  async openSession(params: {
    name?: string;
    initialAmount: number;
    cashierName?: string;
    cashierId?: number | null;
    notes?: string;
    cashRegisterId?: number;
  }): Promise<ApiResponse<CashRegisterSessionDto>> {
    const regName = params.name?.trim() || 'Caja Principal';
    const initialAmt = Number(params.initialAmount) || 0;

    let backendId = 1;
    // Resolve valid user ID
    let currentUserId = params.cashierId ?? null;
    if (!currentUserId && typeof window !== 'undefined') {
      try {
        const u = JSON.parse(
          localStorage.getItem('currentUser') ||
            sessionStorage.getItem('currentUser') ||
            '{}',
        );
        if (u?.id) currentUserId = Number(u.id);
      } catch {}
    }
    const resolvedUserId =
      currentUserId && currentUserId > 0 ? currentUserId : 1;
    const activeCompanyId = Number(getCompanyId()) || 0;

    try {
      const res = await this.api.post<any, any>(
        '/CashRegister/open',
        {
          name: regName,
          balance: initialAmt,
          openingAmount: initialAmt,
          initialAmount: initialAmt,
          cashierId: resolvedUserId,
          openedByUserId: resolvedUserId,
          cashierUserId: resolvedUserId,
          isOpen: true,
          status: 'OPEN',
          notes: params.notes || '',
          ...(activeCompanyId > 0 ? { companyId: activeCompanyId } : {}),
        },
        { headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' } },
      );
      backendId = res?.id || res?.data?.id || 1;
    } catch (err: any) {
      const errMsg = String(
        err?.message || err?.error || err?.response?.data?.message || err || '',
      );

      const isAlreadyOpen =
        errMsg.toLowerCase().includes('already has an open') ||
        errMsg.toLowerCase().includes('sesion abierta') ||
        errMsg.toLowerCase().includes('sesión abierta') ||
        errMsg.toLowerCase().includes('already open') ||
        errMsg.toLowerCase().includes('caja abierta') ||
        errMsg.toLowerCase().includes('ya existe');

      // Si el backend avisa que el cajero o empresa ya tiene una caja abierta (ej. abierta desde PC o móvil):
      // recuperar la sesión real activa directamente de la base de datos
      if (isAlreadyOpen) {
        unmarkRegisterAsClosed(1);
        const existingActive = await this.getActiveSession();
        if (existingActive.success && existingActive.data) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('cuadre_cash_register_changed', {
                detail: { action: 'OPEN', id: existingActive.data.id },
              }),
            );
          }
          return { success: true, data: existingActive.data };
        }

        // Construir sesión abierta recuperada
        const recoveredSession: CashRegisterSessionDto = {
          id: 1,
          name: regName,
          cashierName: params.cashierName || 'Cajero',
          cashierId: resolvedUserId,
          openedAt: formatDateTimeInRD(),
          initialAmount: initialAmt,
          currentBalance: initialAmt,
          totalIn: 0,
          totalOut: 0,
          isOpen: true,
          status: 'OPEN',
        };
        if (typeof window !== 'undefined' && window.localStorage) {
          this.storeSessionLocally(recoveredSession);
          window.dispatchEvent(
            new CustomEvent('cuadre_cash_register_changed', {
              detail: { action: 'OPEN', id: 1 },
            }),
          );
        }
        return { success: true, data: recoveredSession };
      }

      // Fallback secundario a /cash-sessions/open si existiera
      try {
        const canonicalOpen = await this.api.post<any, any>(
          '/cash-sessions/open',
          {
            cashierUserId: resolvedUserId,
            openingAmount: initialAmt,
            initialAmount: initialAmt,
            balance: initialAmt,
            name: regName,
            openingDenominations: null,
            cashRegisterId: params.cashRegisterId || 10,
            ...(activeCompanyId > 0 ? { companyId: activeCompanyId } : {}),
          },
          { headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' } },
        );
        backendId = canonicalOpen?.data?.id || canonicalOpen?.id || 1;
      } catch (secondErr: any) {
        try {
          const existingActive = await this.getActiveSession();
          if (
            existingActive?.data?.id &&
            Number(existingActive.data.id) <= 2147483647
          ) {
            backendId = Number(existingActive.data.id);
          } else {
            backendId = 1;
          }
        } catch {
          backendId = 1;
        }
      }
    }

    unmarkRegisterAsClosed(backendId);
    const now = new Date();
    const formattedDate = now.toLocaleString('es-DO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const session: CashRegisterSessionDto = {
      id: backendId,
      name: regName,
      cashierName: params.cashierName || 'Cajero',
      cashierId: params.cashierId || null,
      openedAt: formattedDate,
      initialAmount: initialAmt,
      currentBalance: initialAmt,
      totalIn: 0,
      totalOut: 0,
      isOpen: true,
      status: 'OPEN',
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      this.storeSessionLocally(session);
      window.dispatchEvent(
        new CustomEvent('cuadre_cash_register_changed', {
          detail: { action: 'OPEN', id: backendId },
        }),
      );
    }

    logger.info(
      `Caja "${regName}" aperturada por ${params.cashierName || 'Cajero'}. Fondo Inicial: RD$ ${initialAmt}`,
      'Caja Registradora',
      { cashierId: params.cashierId },
    );

    return { success: true, data: session };
  }

  async pauseSession(
    reason: string,
    notes?: string,
  ): Promise<ApiResponse<CashRegisterSessionDto>> {
    const sessionRes = await this.getActiveSession();
    const session = sessionRes?.data;
    if (!session) {
      return {
        success: false,
        message: 'No hay una sesión de caja activa para pausar.',
      };
    }

    const now = formatTimeInRD();
    const updatedSession: CashRegisterSessionDto = {
      ...session,
      status: 'PAUSED',
      pauseReason: reason,
      pauseNotes: notes || null,
      pausedAt: now,
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      this.storeSessionLocally(updatedSession);
    }

    logger.info(
      `Caja "${session.name}" pausada. Motivo: ${reason}`,
      'Caja Registradora',
      { notes },
    );

    return { success: true, data: updatedSession };
  }

  async resumeSession(): Promise<ApiResponse<CashRegisterSessionDto>> {
    const sessionRes = await this.getActiveSession();
    const session = sessionRes?.data;
    if (!session) {
      return {
        success: false,
        message: 'No hay una sesión de caja para reanudar.',
      };
    }

    const updatedSession: CashRegisterSessionDto = {
      ...session,
      status: 'OPEN',
      pauseReason: null,
      pauseNotes: null,
      pausedAt: null,
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      this.storeSessionLocally(updatedSession);
    }

    logger.info(
      `Caja "${session.name}" reanudada tras pausa.`,
      'Caja Registradora',
    );

    return { success: true, data: updatedSession };
  }

  async closeSession(params: {
    closingAmount: number;
    declaredCards?: number;
    cardBatchNumber?: string;
    declaredTransfers?: number;
    transferVoucherCount?: number;
    retainedFloat?: number;
    cashToDeposit?: number;
    depositDestination?: string;
    notes?: string;
    denominations?: any;
    supervisorUserId?: number;
    supervisorPin?: string;
    cashRegisterId?: number;
    sessionId?: number;
    session?: CashRegisterSessionDto;
    force?: boolean;
    forceCancelPendingSales?: boolean;
    timeoutMs?: number;
  }): Promise<
    ApiResponse<{
      expected: number;
      actual: number;
      diff: number;
      status: 'EXACT' | 'SHORTAGE' | 'SURPLUS';
      isBalanced?: boolean;
      isOutOfTolerance?: boolean;
      requiresSupervisorAuth?: boolean;
    }>
  > {
    const actual = Number(params.closingAmount) || 0;

    // Si se solicita forzar cierre de emergencia inmediato sin esperar red
    if (params.force) {
      const regId = params.cashRegisterId || params.session?.id || 1;
      this.forceCloseSessionLocal(regId);
      return {
        success: true,
        message: 'Cierre de emergencia completado localmente.',
        data: {
          expected: actual,
          actual,
          diff: 0,
          status: 'EXACT',
          isBalanced: true,
        },
      };
    }

    // 1. Obtener la sesión activa: usar params si ya viene en memoria para evitar latencia
    let session = params.session;
    if (!session) {
      session = this.getStoredSession() || undefined;
    }
    if (!session) {
      try {
        const sessionPromise = this.getActiveSession();
        const timeoutPromise = new Promise<any>((_, reject) =>
          setTimeout(() => reject(new Error('TIMEOUT')), 3500),
        );
        const sessionRes = await Promise.race([sessionPromise, timeoutPromise]);
        session = sessionRes?.data || undefined;
      } catch {
        session = this.getStoredSession() || undefined;
      }
    }

    // Si aún no hay sesión pero tenemos cashRegisterId explícito, sintetizamos el contexto mínimo
    if (!session && (params.cashRegisterId || params.sessionId)) {
      const fallbackId = Number(params.cashRegisterId || params.sessionId);
      session = {
        id: fallbackId,
        cashRegisterId: fallbackId,
        sessionId: fallbackId,
        name: 'Caja Principal',
        cashierName: 'Cajero',
        currentBalance: actual,
        initialAmount: 0,
        isOpen: true,
        status: 'OPEN',
        openedAt: formatDateTimeInRD(),
        totalIn: 0,
        totalOut: 0,
      };
    }

    if (!session) {
      return {
        success: false,
        message: 'No hay una sesión de caja abierta actualmente.',
      };
    }

    const rawRegisterId =
      params.cashRegisterId || session.cashRegisterId || session.id;
    const isLocalTimestampId =
      typeof rawRegisterId === 'number' &&
      (rawRegisterId > 2147483647 || rawRegisterId > 1000000000);

    let targetRegisterId: number | null = rawRegisterId;

    if (isLocalTimestampId) {
      // Si el ID es un timestamp generado localmente (ej: Date.now()), no debemos enviarlo directamente
      // al backend ya que ASP.NET Core rechaza IDs > Int32.MaxValue con 400 Bad Request ("The value '...' is not valid").
      // Intentamos resolver si en el servidor existe una caja abierta con un ID canónico válido (<= 2,147,483,647).
      targetRegisterId = null;
      try {
        const canonical = await this.api.get<any, any>(
          '/cash-sessions/active-session',
          {
            headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
          },
        );
        const cData = canonical?.data || canonical;
        const cid = Number(cData?.cashRegisterId || cData?.id || 0);
        if (cid > 0 && cid <= 2147483647 && (cData.isOpen || !cData.isClosed)) {
          targetRegisterId = cid;
        }
      } catch {}

      if (!targetRegisterId) {
        try {
          const regRes = await this.api.get<any, any>('/CashRegister', {
            headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
          });
          const list = extractArray<any>(regRes);
          const openReg = list.find(
            (r) =>
              r.isOpen === true &&
              (r.status === 0 || r.status === 'OPEN' || r.status === 'Open') &&
              r.status !== 2 &&
              r.status !== 'CLOSED' &&
              r.status !== 'Closed' &&
              !r.closedAt &&
              r.isClosed !== true &&
              Number(r.id) > 0 &&
              Number(r.id) <= 2147483647,
          );
          if (openReg?.id) {
            targetRegisterId = Number(openReg.id);
          }
        } catch {}
      }
    }

    const breakdownStr = params.denominations
      ? typeof params.denominations === 'string'
        ? params.denominations
        : JSON.stringify(params.denominations)
      : null;

    // Calcular distribución de efectivo coherente con `actual` para evitar 400 INVALID_CASH_DESTINATION
    const rawRetained = Math.max(0, Number(params.retainedFloat) || 0);
    const rawDeposit = Math.max(0, Number(params.cashToDeposit) || 0);
    const hasExplicitCashSplit = rawRetained > 0 || rawDeposit > 0;
    const safeRetained = hasExplicitCashSplit
      ? Math.min(actual, Math.round(rawRetained * 100) / 100)
      : undefined;
    const safeDeposit = hasExplicitCashSplit
      ? Math.max(0, Math.round((actual - (safeRetained || 0)) * 100) / 100)
      : undefined;

    // Payload esperado por el backend .NET CashRegisterController: CloseCashRegisterRequest
    const backendClosePayload: Record<string, any> = {
      actualAmount: actual,
      closingAmount: actual,
      breakdownJson: breakdownStr,
      notes: params.notes || '',
      closingComment: params.notes || '',
      declaredCards: params.declaredCards || 0,
      cardBatchNumber: params.cardBatchNumber || '',
      declaredTransfers: params.declaredTransfers || 0,
      transferVoucherCount: params.transferVoucherCount || 0,
      depositDestination: params.depositDestination || '',
      supervisorPin: params.supervisorPin,
      forceCancelPendingSales: Boolean(params.forceCancelPendingSales),
    };
    if (hasExplicitCashSplit) {
      backendClosePayload['retainedFloat'] = safeRetained;
      backendClosePayload['cashToDeposit'] = safeDeposit;
    }

    let apiRes: any = null;
    const timeoutMs = params.timeoutMs || 8000;

    if (!targetRegisterId) {
      // Sesión abierta en modo local resiliente sin registro remoto pendiente.
      // Sincronizar cierre localmente sin enviar ID de timestamp inválido al backend.
      logger.info(
        `Caja "${session.name}" (sesión local resiliente, ID: ${rawRegisterId}) cerrada exitosamente a nivel local.`,
        'Caja Registradora',
      );
      this.forceCloseSessionLocal(rawRegisterId);
      if (session.id && session.id !== rawRegisterId) {
        this.forceCloseSessionLocal(session.id);
      }
    } else {
      // Solicitud POST /v1/CashRegister/{cashRegisterId}/close?closingAmount=...
      // Protegida con Promise.race para evitar que la interfaz se quede frisada ante cuelgues del backend
      try {
        const endpoint = `/CashRegister/${targetRegisterId}/close?closingAmount=${actual}`;
        const postPromise = this.api.post<any, any>(
          endpoint,
          backendClosePayload,
        );
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('TIMEOUT_EXCEEDED')), timeoutMs),
        );
        apiRes = await Promise.race([postPromise, timeoutPromise]);
      } catch (err: any) {
        if (err?.message === 'TIMEOUT_EXCEEDED') {
          logger.warn(
            `El servidor tardó más de ${timeoutMs}ms en responder al cierre. Sincronizando estado local a cerrado para evitar bloqueo.`,
            'Caja Registradora',
          );
          this.forceCloseSessionLocal(rawRegisterId);
          if (targetRegisterId !== rawRegisterId) {
            this.forceCloseSessionLocal(targetRegisterId);
          }
          return {
            success: true,
            message:
              'Cierre registrado localmente (el servidor demoró en responder).',
            data: {
              expected: session.currentBalance ?? actual,
              actual,
              diff: 0,
              status: 'EXACT',
              isBalanced: true,
            },
          };
        }

        const statusCode = Number(
          err?.status || err?.response?.status || err?.statusCode || 0,
        );
        const payload = err?.error || err?.response?.data || {};
        const errorCode = String(
          payload?.errorCode || payload?.code || err?.errorCode || '',
        )
          .trim()
          .toUpperCase();
        const rawMsg = String(
          payload?.message || payload?.error || err?.message || '',
        );

        const isPendingOperations =
          errorCode === 'OPEN_CASH_OPERATIONS' ||
          rawMsg.includes('OPEN_CASH_OPERATIONS') ||
          (rawMsg.toLowerCase().includes('venta') &&
            (rawMsg.toLowerCase().includes('espera') ||
              rawMsg.toLowerCase().includes('pendiente')));

        if (statusCode === 400 && isPendingOperations) {
          const userMsg =
            rawMsg ||
            'Existen ventas pendientes o en espera en el POS que deben completarse o anularse antes de realizar el cierre de caja.';
          return {
            success: false,
            code: 'OPEN_CASH_OPERATIONS',
            message: userMsg,
          } as any;
        }

        const isAlreadyClosed =
          errorCode === 'ALREADY_CLOSED' ||
          errorCode === 'CASH_REGISTER_ALREADY_CLOSED' ||
          rawMsg.toLowerCase().includes('already closed') ||
          rawMsg.toLowerCase().includes('ya se encuentra cerrada') ||
          rawMsg.toLowerCase().includes('ya está cerrada');

        const isNotFoundOrInvalidId =
          statusCode === 404 ||
          (statusCode === 400 &&
            (rawMsg.toLowerCase().includes('not found') ||
              rawMsg.toLowerCase().includes('no encontrada') ||
              rawMsg.toLowerCase().includes('no existe') ||
              rawMsg.toLowerCase().includes('not valid') ||
              rawMsg.toLowerCase().includes('is not valid') ||
              rawMsg.toLowerCase().includes('sequence contains no elements') ||
              rawMsg.toLowerCase().includes('bad request')));

        if (isAlreadyClosed || isNotFoundOrInvalidId || isLocalTimestampId) {
          this.forceCloseSessionLocal(rawRegisterId);
          if (targetRegisterId && targetRegisterId !== rawRegisterId) {
            this.forceCloseSessionLocal(targetRegisterId);
          }
          if (session.id && session.id !== rawRegisterId) {
            this.forceCloseSessionLocal(session.id);
          }
          logger.info(
            `Caja "${session.name}" sincronizada a cerrada localmente (${isAlreadyClosed ? 'ya cerrada en servidor' : 'no encontrada en servidor o ID local'}).`,
            'Caja Registradora',
          );
        } else {
          const errMsg =
            rawMsg ||
            err?.mappedError?.message ||
            'Error al procesar el cierre de caja en el servidor.';
          logger.error(`Error al cerrar caja: ${errMsg}`, 'Caja Registradora', {
            error: err,
          });
          return {
            success: false,
            code: errorCode || 'CLOSE_ERROR',
            message: errMsg,
          } as any;
        }
      }
    }

    const data = apiRes?.data || apiRes || {};
    const expected =
      data.expectedAmount ?? data.expected ?? session.currentBalance;
    const diff =
      data.difference ??
      data.diff ??
      Math.round((actual - expected) * 100) / 100;
    const isBalanced = Math.abs(diff) < 0.01;
    const isOutOfTolerance = Math.abs(diff) > 50; // Umbral de tolerancia de caja RD$ 50

    let status: 'EXACT' | 'SHORTAGE' | 'SURPLUS' = data.status || 'EXACT';
    if (!data.status) {
      if (diff < -0.01) status = 'SHORTAGE';
      else if (diff > 0.01) status = 'SURPLUS';
      else status = 'EXACT';
    }

    markRegisterAsClosed(rawRegisterId);
    if (targetRegisterId && targetRegisterId !== rawRegisterId) {
      markRegisterAsClosed(targetRegisterId);
    }
    if (session.id && session.id !== rawRegisterId) {
      markRegisterAsClosed(session.id);
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      this.removeStoredSessionLocally();
      window.localStorage.removeItem('cuadreenv_active_cash_register_session');
      window.localStorage.removeItem('cuadre_active_cash_register_session');

      try {
        const closedEntry = {
          id: rawRegisterId,
          name: session.name,
          cashierName: session.cashierName || 'Cajero',
          openedAt: session.openedAt,
          closedAt: formatDateTimeInRD(),
          initialAmount: session.initialAmount,
          expectedAmount: expected,
          closingAmount: actual,
          difference: diff,
          status,
          notes: params.notes,
          totalIn: session.totalIn || 0,
          totalOut: session.totalOut || 0,
        };
        const raw = window.localStorage.getItem(
          'cuadreenv_closed_sessions_cache',
        );
        const list = raw ? JSON.parse(raw) : [];
        const updated = [
          closedEntry,
          ...list.filter(
            (x: any) => x.id !== session.id && x.id !== rawRegisterId,
          ),
        ].slice(0, 50);
        window.localStorage.setItem(
          'cuadreenv_closed_sessions_cache',
          JSON.stringify(updated),
        );
      } catch (cacheErr) {
        console.warn('Could not cache closed session:', cacheErr);
      }
      window.dispatchEvent(
        new CustomEvent('cuadre_cash_register_changed', {
          detail: { action: 'CLOSE' },
        }),
      );
    }

    logger.info(
      `Caja "${session.name}" cerrada exitosamente. Esperado: RD$ ${expected}, Físico: RD$ ${actual}, Diferencia: RD$ ${diff}`,
      'Caja Registradora',
      { notes: params.notes },
    );

    return {
      success: true,
      data: {
        expected,
        actual,
        diff,
        status,
        isBalanced,
        isOutOfTolerance,
        requiresSupervisorAuth: data.requiresSupervisorAuth || false,
      },
      message: 'Arqueo de caja procesado y sesión cerrada exitosamente.',
    };
  }

  /**
   * Cierra forzosamente la sesión a nivel local y limpia todas las llaves de almacenamiento.
   * Evita que la interfaz de usuario se quede congelada o bloqueada por sesiones corruptas o caídas de red.
   */
  forceCloseSessionLocal(registerId?: number): void {
    const id = registerId || 1;
    markRegisterAsClosed(id);
    if (typeof window !== 'undefined' && window.localStorage) {
      this.removeStoredSessionLocally();
      window.localStorage.removeItem('cuadreenv_active_cash_register_session');
      window.localStorage.removeItem('cuadre_active_cash_register_session');
      window.dispatchEvent(
        new CustomEvent('cuadre_cash_register_changed', {
          detail: { action: 'CLOSE', id },
        }),
      );
    }
  }

  async getMovements(): Promise<ApiResponse<CashRegisterMovementItem[]>> {
    const sessionRes = await this.getActiveSession();
    const session = sessionRes?.data;
    if (!session) {
      return { success: true, data: [] };
    }

    try {
      const isLocalTimestampId =
        typeof session.id === 'number' && session.id > 10000000000;
      let list: any[] = [];

      if (!isLocalTimestampId) {
        try {
          const queryParams: Record<string, any> = {
            cashRegisterId: session.cashRegisterId || session.id,
          };
          if (session.sessionId && session.sessionId > 0) {
            queryParams['cashSessionId'] = session.sessionId;
          }
          const res = await this.api.get<any, any>('/CashMovement', {
            params: queryParams,
            headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
          });
          list = extractArray<any>(res);
        } catch {
          list = [];
        }
      }

      // Combinar con movimientos guardados localmente para respuesta instantánea y offline
      const localMovs = getLocalMovements(session.id);
      for (const lm of localMovs) {
        const exists = list.some(
          (apiM) =>
            (apiM.id && apiM.id === lm.id) ||
            (apiM.saleId && lm.saleId && apiM.saleId === lm.saleId) ||
            (Number(apiM.amount) === (lm.inAmount || lm.outAmount) &&
              (apiM.description === lm.description ||
                (apiM.saleId && apiM.saleId === lm.saleId))),
        );
        if (!exists) {
          list.push({
            id: lm.id,
            saleId: lm.saleId,
            amount: lm.inAmount || lm.outAmount,
            type: lm.type,
            category: lm.category,
            description: lm.description,
            createdDate: lm.rawDate,
            paymentMethod: lm.paymentMethod,
            reference: lm.reference,
          });
        }
      }

      // Ordenar movimientos cronológicamente ASCENDENTE antes de acumular runningBalance
      // (el backend retorna /CashMovement ordenado descendente, lo que invertía el saldo acumulado)
      list.sort((a: any, b: any) => {
        const tA = new Date(a.recordedAt || a.createdDate || a.creationDate || 0).getTime();
        const tB = new Date(b.recordedAt || b.createdDate || b.creationDate || 0).getTime();
        if (tA !== tB) return tA - tB;
        return (Number(a.id) || 0) - (Number(b.id) || 0);
      });

      const initAmt = Math.round((Number(session.initialAmount) || 0) * 100) / 100;
      let runningBalance = initAmt;
      const items: CashRegisterMovementItem[] = [];

      // Initial opening movement
      items.push({
        id: 0,
        date: session.openedAt,
        rawDate: new Date().toISOString(),
        type: 'Saldo inicial',
        category: 'Apertura',
        description: 'Apertura de caja - Fondo Inicial',
        inAmount: initAmt,
        outAmount: null,
        balance: initAmt,
        paymentMethod: 'Efectivo',
      });

      for (const m of list) {
        const amt = Number(m.amount) || 0;
        const typeUpper = (m.type != null ? String(m.type) : '').toUpperCase();
        const desc = m.description || m.reason || m.concept || '';

        // Prevenir duplicación del fondo inicial si la API retorna el movimiento de apertura
        const isOpeningMov =
          desc.toLowerCase().includes('apertura') ||
          desc.toLowerCase().includes('fondo inicial') ||
          typeUpper === 'OPENING' ||
          (m.category && String(m.category).toLowerCase().includes('apertura'));

        if (isOpeningMov) {
          items[0].id = m.id || items[0].id;
          if (m.createdDate) {
            items[0].date = formatDateTimeInRD(m.createdDate);
            items[0].rawDate = m.createdDate;
          }
          continue; // Jamás duplicar fila ni sumar doble al balance
        }

        const isIn =
          typeUpper === 'IN' ||
          typeUpper === 'ENTRADA' ||
          typeUpper === 'CASHIN' ||
          typeUpper === 'SALE' ||
          typeUpper === 'RECEIVABLEPAYMENT' ||
          typeUpper === '1' ||
          typeUpper === '3' ||
          typeUpper === '4';

        let category: CashRegisterMovementItem['category'] = 'Ingresos';
        if (
          typeUpper === 'SALE' ||
          typeUpper === '3' ||
          desc.toLowerCase().includes('venta')
        )
          category = 'Ventas';
        else if (
          typeUpper === 'RECEIVABLEPAYMENT' ||
          typeUpper === '4' ||
          desc.toLowerCase().includes('cobro')
        )
          category = 'Cobros';
        else if (desc.toLowerCase().includes('compra')) category = 'Compras';
        else if (desc.toLowerCase().includes('gasto')) category = 'Gastos';
        else if (
          desc.toLowerCase().includes('retiro') ||
          typeUpper === 'CASHOUT' ||
          typeUpper === '2' ||
          typeUpper === 'SALIDA'
        )
          category = 'Retiro';
        else if (desc.toLowerCase().includes('ajuste')) category = 'Ajuste';
        else if (!isIn) category = 'Retiro';

        const paymentMethod = m.paymentMethod || 'Efectivo';
        const isCash =
          !paymentMethod ||
          paymentMethod.toLowerCase().includes('efectivo') ||
          paymentMethod.toLowerCase().includes('cash');

        if (isCash) {
          if (isIn) {
            runningBalance = Math.round((runningBalance + amt) * 100) / 100;
          } else {
            runningBalance = Math.round((runningBalance - amt) * 100) / 100;
          }
        }

        const rawDateStr = m.recordedAt || m.createdDate || m.creationDate;
        const dateStr = rawDateStr
          ? formatDateTimeInRD(rawDateStr)
          : formatDateTimeInRD();

        items.push({
          id: m.id || Date.now(),
          date: dateStr,
          rawDate: rawDateStr || new Date().toISOString(),
          type: isIn ? 'Entrada' : 'Salida',
          category,
          description:
            desc ||
            (isIn ? 'Entrada manual de efectivo' : 'Salida manual de efectivo'),
          inAmount: isIn ? amt : null,
          outAmount: isIn ? null : amt,
          balance: Math.max(0, runningBalance),
          paymentMethod,
          reference: m.reference || null,
          saleId: m.saleId || null,
        });
      }

      const finalBalance = Math.max(0, Math.round(runningBalance * 100) / 100);
      // Si el balance calculado actual difiere del balance de sesión, actualizar sesión local
      if (Math.abs((session.currentBalance || 0) - finalBalance) > 0.01) {
        session.currentBalance = finalBalance;
        this.storeSessionLocally(session);
      }

      return { success: true, data: items };
    } catch {
      return { success: true, data: [] };
    }
  }

  async addMovement(item: {
    type: 'Entrada' | 'Salida';
    category:
      | 'Ventas'
      | 'Cobros'
      | 'Ingresos'
      | 'Compras'
      | 'Gastos'
      | 'Retiro'
      | 'Ajuste';
    description: string;
    amount: number;
    paymentMethod?: string;
    reference?: string | null;
  }): Promise<ApiResponse<CashRegisterMovementItem>> {
    const sessionRes = await this.getActiveSession();
    const session = sessionRes?.data;
    if (!session) {
      return {
        success: false,
        message: 'No hay una caja abierta para registrar movimientos.',
      };
    }

    const amt = Number(item.amount);
    if (amt <= 0) {
      return { success: false, message: 'El monto debe ser mayor a cero.' };
    }

    const typeStr = item.type === 'Entrada' ? 'In' : 'Out';
    const movTypeEnum = item.type === 'Entrada' ? 1 : 2;
    let res: any = null;
    const isLocalTimestampId =
      typeof session.id === 'number' && session.id > 10000000000;
    try {
      res = await this.api.post<any, any>(
        '/CashMovement',
        {
          cashRegisterId:
            session.cashRegisterId || (isLocalTimestampId ? 1 : session.id),
          cashSessionId:
            session.sessionId || (isLocalTimestampId ? 1 : session.id),
          sessionId: session.sessionId || (isLocalTimestampId ? 1 : session.id),
          amount: amt,
          type: typeStr,
          movementType: movTypeEnum,
          typeId: movTypeEnum,
          concept: item.description || item.category,
          reason: item.description || item.category,
          description: `${item.category}: ${item.description}`,
          category: item.category,
        },
        { headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' } },
      );
    } catch (postErr) {
      console.warn(
        '[Caja] No se pudo persistir movimiento en backend remoto, operando localmente:',
        postErr,
      );
    }

    // Actualizar balance de la sesión de caja localmente de inmediato
    if (item.type === 'Entrada') {
      session.currentBalance = (session.currentBalance || 0) + amt;
      session.totalIn = (session.totalIn || 0) + amt;
    } else {
      session.currentBalance = Math.max(0, (session.currentBalance || 0) - amt);
      session.totalOut = (session.totalOut || 0) + amt;
    }
    this.storeSessionLocally(session);

    // Guardar movimiento local para que nunca se pierda
    const localMov: CashRegisterMovementItem = {
      id: res?.id || res?.data?.id || Date.now(),
      date: formatDateTimeInRD(),
      rawDate: new Date().toISOString(),
      type: item.type,
      category: item.category,
      description: item.description,
      inAmount: item.type === 'Entrada' ? amt : null,
      outAmount: item.type === 'Salida' ? amt : null,
      balance: session.currentBalance,
      paymentMethod: item.paymentMethod || 'Efectivo',
      reference: item.reference || null,
    };
    saveLocalMovement(session.id, localMov);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('cuadre_cash_register_changed', {
          detail: { action: 'MOVEMENT', session },
        }),
      );
    }

    // Auditoría de Seguridad en Tiempo Real (SignalR / BroadcastHub)
    if (item.type === 'Salida' && amt >= 5000) {
      this.realtimeAlertService?.triggerHighCashDrop(
        amt,
        session.name,
        item.description,
      );
    } else if (
      (item.category as string) === 'Apertura' ||
      (item.description || '').toLowerCase().includes('sin venta') ||
      (item.description || '').toLowerCase().includes('gaveta')
    ) {
      this.realtimeAlertService?.triggerDrawerOpenedNoSale(
        session.name,
        session.cashierName,
      );
    }

    return {
      success: true,
      data: localMov,
    };
  }

  async registerQuickSale(saleData: {
    customerId?: number | null;
    customerName?: string;
    warehouseId?: number;
    items: {
      productId: number;
      productName: string;
      unitPrice: number;
      quantity: number;
      total: number;
      warehouseId?: number;
      costPrice?: number;
      productCode?: string;
      deductionQuantity?: number;
      isService?: boolean;
    }[];
    subtotal: number;
    discount: number;
    itbis: number;
    total: number;
    paymentMethod: string;
    paymentReference?: string;
    amountReceived: number;
    change: number;
    idempotencyKey?: string;
    originChannel?: SaleOriginChannel;
    notes?: string;
  }): Promise<ApiResponse<any>> {
    const sessionRes = await this.getActiveSession();
    const session = sessionRes?.data;
    if (!session) {
      return {
        success: false,
        message: 'Debes tener una caja abierta para registrar ventas.',
      };
    }

    const idempotencyKey =
      saleData.idempotencyKey ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          }));

    const resolvedWarehouseId = saleData.warehouseId || 1;
    const pmUpper = (saleData.paymentMethod || 'CASH').toUpperCase();
    const isCashPayment =
      pmUpper === 'CASH' ||
      pmUpper === 'EFECTIVO' ||
      (!pmUpper.includes('TRANSFER') &&
        !pmUpper.includes('TARJ') &&
        !pmUpper.includes('CARD'));
    const safeAmountReceived = isCashPayment
      ? saleData.amountReceived && Number(saleData.amountReceived) >= saleData.total
        ? Number(saleData.amountReceived)
        : Number(saleData.total)
      : Number(saleData.total);
    const safeChange = isCashPayment
      ? Math.max(0, Math.round((safeAmountReceived - Number(saleData.total)) * 100) / 100)
      : 0;
    const resolvedCashRegisterId = session.cashRegisterId || session.id;
    const resolvedCashSessionId =
      session.sessionId && session.sessionId > 0 ? session.sessionId : undefined;
    const normalizedOriginChannel =
      saleData.originChannel === 'MOBILE' || saleData.originChannel === 'MOBILE_POS'
        ? 'POS_PRESENCIAL'
        : saleData.originChannel || 'POS_PRESENCIAL';

    const extractErrMsg = (err: any): string =>
      String(
        err?.error?.message ||
          err?.error?.error ||
          err?.mappedError?.message ||
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          '',
      ).trim();

    const extractErrCode = (err: any): string =>
      String(
        err?.error?.errorCode ||
          err?.error?.code ||
          err?.mappedError?.code ||
          err?.response?.data?.errorCode ||
          err?.response?.data?.code ||
          '',
      )
        .trim()
        .toUpperCase();

    let saleRes: any = null;
    try {
      // 1. Prioritize /caja/sales idempotent endpoint with X-Idempotency-Key header
      saleRes = await this.api.post<any, any>(
        '/caja/sales',
        {
          idempotencyKey,
          customerId: saleData.customerId || null,
          cashRegisterId: resolvedCashRegisterId,
          ...(resolvedCashSessionId ? { cashSessionId: resolvedCashSessionId } : {}),
          warehouseId: resolvedWarehouseId,
          date: new Date().toISOString(),
          notes:
            saleData.notes || `Venta rápida POS - ${saleData.paymentMethod}`,
          originChannel: normalizedOriginChannel,
          paymentMethod: saleData.paymentMethod || 'CASH',
          paymentReference: saleData.paymentReference || saleData.paymentMethod || 'CASH',
          amountReceived: safeAmountReceived,
          changeAmount: safeChange,
          createBy: 'system',
          items: saleData.items.map((it) => ({
            productId: it.productId,
            quantity: it.deductionQuantity !== undefined ? it.deductionQuantity : it.quantity,
            unitPrice: it.unitPrice,
            warehouseId: it.warehouseId || resolvedWarehouseId,
          })),
        },
        {
          headers: { 'X-Idempotency-Key': idempotencyKey },
        },
      );
    } catch (cajaErr: any) {
      const cajaStatus = Number(
        cajaErr?.status || cajaErr?.response?.status || cajaErr?.statusCode || 0,
      );
      const cajaCode = extractErrCode(cajaErr);
      const cajaMsg = extractErrMsg(cajaErr);
      const isBusinessValidationError =
        (cajaStatus === 400 || cajaStatus === 409 || cajaStatus === 422) &&
        Boolean(cajaCode || cajaMsg);

      // Si /caja/sales devolvió un error de negocio definitivo (ej. stock insuficiente, servicio en POS, caja cerrada),
      // no duplicar petición a /Sale ni ocultar el error en modo contingencia.
      if (isBusinessValidationError) {
        if (
          cajaCode === 'CASH_REGISTER_NOT_OPEN' ||
          cajaCode === 'CASH_SESSION_REQUIRED' ||
          cajaMsg.toLowerCase().includes('must be open') ||
          cajaMsg.toLowerCase().includes('caja cerrada')
        ) {
          markRegisterAsClosed(resolvedCashRegisterId);
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
            window.localStorage.removeItem(
              'cuadreenv_active_cash_register_session',
            );
          }
        }
        logger.error(
          `Error de validación al registrar venta en /caja/sales: ${cajaMsg || cajaCode}`,
          'Venta POS',
          { cajaErr },
        );
        return {
          success: false,
          message: cajaMsg || 'No se pudo procesar la venta. Verifique los datos e intente nuevamente.',
        };
      }

      try {
        // 2. Fallback to /Sale solo ante 404/405/500/error de red
        const methodEnum = pmUpper.includes('TRANSFER')
          ? 1
          : pmUpper.includes('TARJ') || pmUpper.includes('CARD')
            ? 2
            : 0;

        saleRes = await this.api.post<any, any>(
          '/Sale',
          {
            customerId: saleData.customerId || null,
            total: saleData.total,
            paidAmount: saleData.total,
            warehouseId: resolvedWarehouseId,
            cashRegisterId: resolvedCashRegisterId,
            ...(resolvedCashSessionId ? { cashSessionId: resolvedCashSessionId } : {}),
            originChannel: normalizedOriginChannel,
            notes:
              saleData.notes || `Venta rápida POS - ${saleData.paymentMethod}`,
            payment: {
              method: methodEnum,
              amountReceived: safeAmountReceived,
              changeAmount: safeChange,
              reference: saleData.paymentReference || saleData.paymentMethod || 'CASH',
            },
            details: saleData.items.map((it) => ({
              productId: it.productId,
              quantity: it.deductionQuantity !== undefined ? it.deductionQuantity : it.quantity,
              unitPrice: it.unitPrice,
              warehouseId: it.warehouseId || resolvedWarehouseId,
            })),
          },
          {
            headers: { 'X-Idempotency-Key': idempotencyKey },
          },
        );
      } catch (saleErr: any) {
        const errorMsg =
          extractErrMsg(saleErr) ||
          cajaMsg ||
          'Error del servidor al registrar la venta.';
        const saleCode = extractErrCode(saleErr);
        if (
          saleCode === 'CASH_REGISTER_NOT_OPEN' ||
          saleCode === 'CASH_SESSION_REQUIRED' ||
          errorMsg.toLowerCase().includes('must be open') ||
          errorMsg.toLowerCase().includes('caja cerrada') ||
          errorMsg.toLowerCase().includes('cash_register_not_open')
        ) {
          markRegisterAsClosed(resolvedCashRegisterId);
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
            window.localStorage.removeItem(
              'cuadreenv_active_cash_register_session',
            );
          }
          logger.error(
            `Fallo al registrar venta en el backend: ${errorMsg}`,
            'Venta POS',
            { saleErr, cajaErr },
          );
          return {
            success: false,
            message: errorMsg,
          };
        }

        const statusCode = Number(
          saleErr?.status ||
            saleErr?.response?.status ||
            saleErr?.statusCode ||
            cajaStatus ||
            0,
        );
        // Solo activar modo contingencia local ante fallo real de red (status 0) o error 5xx del servidor.
        // NUNCA ocultar errores de validación 4xx (400/409/422).
        const isServerOutage = statusCode >= 500 || statusCode === 0;

        if (isServerOutage) {
          logger.warn(
            `Servidor no disponible o averiado (status ${statusCode}). Procesando venta en modo contingencia local...`,
            'Venta POS',
          );
          const offId = Date.now();
          saleRes = {
            id: offId,
            invoiceNumber: `VTA-LOCAL-${offId.toString().slice(-6)}`,
            isOffline: true,
          };
        } else {
          logger.error(
            `Fallo al registrar venta en el backend: ${errorMsg}`,
            'Venta POS',
            { saleErr, cajaErr },
          );
          return {
            success: false,
            message: errorMsg,
          };
        }
      }
    }

    // Note: The backend SaleService automatically creates the CashMovement record
    // transactionally when processing /Sale or /caja/sales. No secondary client-side call needed.

    const assignedId = saleRes?.id || saleRes?.data?.id || 0;

    // Save to local sales cache so SalesComponent (PC) also sees it immediately
    try {
      const localSale: any = {
        id: assignedId,
        customerId: saleData.customerId || null,
        total: saleData.total,
        paidAmount: saleData.amountReceived || saleData.total,
        cashRegisterId: session.id,
        originChannel: saleData.originChannel || 'POS_PRESENCIAL',
        isCancelled: false,
        creationDate: new Date().toISOString(),
        customerName:
          saleData.customerName ||
          (saleData.customerId ? 'Cliente Registrado' : 'Consumidor Final'),
        paymentMethod: saleData.paymentMethod || 'Efectivo',
        details: saleData.items.map((it: any) => ({
          productId: it.productId,
          productName:
            it.productName || it.description || `Producto #${it.productId}`,
          productCode: it.productCode || it.barcode || `PROD-${it.productId}`,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          total: it.total || it.quantity * it.unitPrice,
        })),
      };
      const compId = getCompanyId() || 'default';
      const keysToSave = [
        'cuadreenv_local_sales_cache',
        `cuadreenv_local_sales_cache_${compId}`,
        'cuadreenv_local_sales',
      ];
      for (const k of keysToSave) {
        try {
          const raw = localStorage.getItem(k);
          const list = raw ? JSON.parse(raw) : [];
          if (
            !list.some(
              (s: any) =>
                s.id === localSale.id ||
                (localSale.invoiceNumber &&
                  s.invoiceNumber === localSale.invoiceNumber),
            )
          ) {
            list.unshift(localSale);
            localStorage.setItem(k, JSON.stringify(list));
          }
        } catch {}
      }

      // Synchronize stock deduction in StockService & Kardex
      try {
        const whId = resolvedWarehouseId || 1;
        for (const it of saleData.items) {
          if (it.isService) continue;
          const pId = Number(it.productId);
          const qty = Number(it.deductionQuantity !== undefined ? it.deductionQuantity : it.quantity);
          if (pId > 0 && qty > 0) {
            if (this.stockService) {
              // syncBackend = false porque el backend ya descontó el stock atómicamente en SaleService
              void this.stockService.updateStock(
                whId,
                pId,
                -qty,
                it.productName,
                it.productCode,
                false,
              );
            }
            if (this.kardexService) {
              this.kardexService.recordMovement({
                productId: pId,
                productName: it.productName || `Producto #${pId}`,
                warehouseId: whId,
                movementType: 'VENTA',
                documentReference: localSale.invoiceNumber || `VTA-${localSale.id}`,
                quantityIn: 0,
                quantityOut: qty,
                stockBalance: 0,
                unitCost: Number(it.costPrice || 0),
                previousAverageCost: Number(it.costPrice || 0),
                newAverageCost: Number(it.costPrice || 0),
                sellingPrice: Number(it.unitPrice || 0),
                notes: `Venta rápida POS #${localSale.invoiceNumber || localSale.id}`,
              });
            }
          }
        }
        if (this.productService) {
          this.productService.invalidateCache();
        }
      } catch (stkErr) {
        console.warn('[CashRegisterService] Error synchronizing stock deduction:', stkErr);
      }
      // Update session current balance in cache if cash sale
      if (
        saleData.paymentMethod.toUpperCase() === 'EFECTIVO' ||
        saleData.paymentMethod.toUpperCase() === 'CASH'
      ) {
        const storedSess = this.getStoredSession()
          ? JSON.stringify(this.getStoredSession())
          : null;
        let newBalance =
          (session.currentBalance || session.initialAmount || 0) +
          saleData.total;
        if (storedSess) {
          const sessObj = JSON.parse(storedSess);
          sessObj.currentBalance =
            (sessObj.currentBalance || sessObj.initialAmount || 0) +
            saleData.total;
          sessObj.totalIn = (sessObj.totalIn || 0) + saleData.total;
          newBalance = sessObj.currentBalance;
          this.storeSessionLocally(sessObj);
        }

        const cashMovementItem: CashRegisterMovementItem = {
          id: assignedId || Date.now(),
          date: formatDateTimeInRD(),
          rawDate: new Date().toISOString(),
          type: 'Entrada',
          category: 'Ventas',
          description: `Venta POS #${assignedId || ''} - ${saleData.customerName || 'Consumidor Final'}`,
          inAmount: saleData.total,
          outAmount: null,
          balance: newBalance,
          paymentMethod: 'Efectivo',
          saleId: assignedId || null,
        };
        saveLocalMovement(session.id, cashMovementItem);

        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('cuadre_cash_register_changed', {
              detail: { action: 'SALE', session, amount: saleData.total },
            }),
          );
        }
      }
      // Si la venta se procesó en modo offline/contingencia, encolar en la cola de sincronización offline
      if (
        (saleRes as any)?.isOffline &&
        typeof window !== 'undefined' &&
        window.localStorage
      ) {
        try {
          const offlineQueueRaw = localStorage.getItem(
            'cuadreenv_offline_sales_queue',
          );
          const queue = offlineQueueRaw ? JSON.parse(offlineQueueRaw) : [];
          queue.push({
            id: 'OFFLINE-' + assignedId,
            idempotencyKey,
            createdAt: new Date().toISOString(),
            retryCount: 0,
            payload: {
              cashRegisterId: session.id,
              customerId: saleData.customerId || null,
              customerName: saleData.customerName || 'Consumidor final',
              paymentMethod: saleData.paymentMethod || 'Efectivo',
              subtotal: saleData.total,
              total: saleData.total,
              amountReceived: saleData.amountReceived || saleData.total,
              change: Math.max(
                0,
                (saleData.amountReceived || saleData.total) - saleData.total,
              ),
              items: saleData.items,
            },
            localReceipt: localSale,
          });
          localStorage.setItem(
            'cuadreenv_offline_sales_queue',
            JSON.stringify(queue),
          );
        } catch {}
      }
    } catch (_) {}

    return {
      success: true,
      message: (saleRes as any)?.isOffline
        ? 'Venta registrada localmente (modo contingencia offline por avería de servidor).'
        : 'Venta registrada exitosamente',
      data: {
        id: assignedId,
        invoiceNumber:
          (saleRes as any)?.invoiceNumber ||
          `VTA-${String(assignedId).padStart(6, '0')}`,
        sale: saleRes,
        isOffline: Boolean((saleRes as any)?.isOffline),
      },
    };
  }

  async getSessionHistory(): Promise<ApiResponse<CashRegisterSessionDto[]>> {
    try {
      const res = await this.api.get<any, any>('/CashRegister');
      const list = extractArray<any>(res);
      const closedList = list.filter((r) => !r.isOpen && r.status !== 'OPEN');

      // Also read local cached closed sessions
      let localClosed: any[] = [];
      try {
        const stored = localStorage.getItem('cuadreenv_closed_sessions_cache');
        if (stored) localClosed = JSON.parse(stored);
      } catch {}

      const history: CashRegisterSessionDto[] = closedList.map((r: any) => {
        const localMatch = localClosed.find((lc) => lc.id === r.id);
        const opened =
          r.openedAt || r.creationDate || r.createdDate || localMatch?.openedAt;
        const closed =
          r.closedAt ||
          r.modificationDate ||
          r.updatedDate ||
          localMatch?.closedAt;
        const initial = Number(
          r.initialAmount ?? r.openingAmount ?? localMatch?.initialAmount ?? 0,
        );
        const closing = Number(
          r.closingAmount ??
            r.physicalCountAmount ??
            localMatch?.closingAmount ??
            0,
        );
        const expected = Number(
          r.expectedAmount ?? localMatch?.expectedAmount ?? initial,
        );
        const diff = Number(
          r.differenceAmount ?? localMatch?.difference ?? closing - expected,
        );

        return {
          id: r.id || 0,
          name: r.name || `Caja #${r.id || 0}`,
          cashierName:
            r.cashierName || localMatch?.cashierName || 'Administrador',
          cashierId: r.openedByUserId || null,
          openedAt: opened
            ? formatDateTimeInRD(opened)
            : localMatch?.openedAt || 'N/A',
          closedAt: closed
            ? formatDateTimeInRD(closed)
            : localMatch?.closedAt || '-',
          initialAmount: initial,
          currentBalance: closing,
          closingAmount: closing,
          expectedAmount: expected,
          difference: diff,
          totalIn: localMatch?.totalIn || 0,
          totalOut: localMatch?.totalOut || 0,
          isOpen: false,
          status: 'CLOSED',
          closingNotes: r.pauseReason || localMatch?.notes,
        };
      });

      // Sort descending by id so newest closed turnos appear first
      history.sort((a, b) => b.id - a.id);

      return { success: true, data: history };
    } catch {
      return { success: true, data: [] };
    }
  }

  async getSessionDetail(
    sessionId: number,
    basicSession?: CashRegisterSessionDto,
  ): Promise<any> {
    // 1. Fetch movements for this register & combine with local
    let movements: any[] = [];
    const isLocalTimestampId =
      typeof sessionId === 'number' && sessionId > 10000000000;
    if (!isLocalTimestampId) {
      try {
        const movRes = await this.api.get<any, any>('/CashMovement', {
          params: { cashRegisterId: sessionId, cashSessionId: sessionId },
          headers: { 'X-Silent-Error': 'true', 'X-Silent-500': 'true' },
        });
        movements = extractArray<any>(movRes);
      } catch (e) {
        console.warn('Error fetching movements for session:', e);
      }
    }

    const localMovs = getLocalMovements(sessionId);
    for (const lm of localMovs) {
      const exists = movements.some(
        (m) =>
          m.id === lm.id ||
          (Number(m.amount) === (lm.inAmount || lm.outAmount) &&
            m.description === lm.description),
      );
      if (!exists) {
        movements.push({
          id: lm.id,
          amount: lm.inAmount || lm.outAmount,
          type: lm.type === 'Entrada' ? 'In' : 'Out',
          category: lm.category,
          description: lm.description,
          creationDate: lm.rawDate,
          paymentMethod: lm.paymentMethod,
        });
      }
    }

    // 2. Fetch sales for this register
    let sales: any[] = [];
    try {
      const saleRes = await this.api.get<any, any>('/Sale');
      const allSales = extractArray<any>(saleRes);
      sales = allSales.filter(
        (s: any) =>
          s.cashRegisterId === sessionId || s.cashSessionId === sessionId,
      );
    } catch (e) {
      console.warn('Error fetching sales for session:', e);
    }

    // Fallback & local integration: scan all local sales storage keys
    try {
      const localSalesKeys = [
        'cuadreenv_local_sales',
        'cuadreenv_local_sales_cache',
      ];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          k.startsWith('cuadreenv_local_sales_cache_') &&
          !localSalesKeys.includes(k)
        ) {
          localSalesKeys.push(k);
        }
      }

      const allLocalList: any[] = [];
      for (const k of localSalesKeys) {
        const raw = localStorage.getItem(k);
        if (raw) {
          try {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) {
              allLocalList.push(...arr);
            }
          } catch {}
        }
      }

      const sessionOpenedTime = basicSession?.openedAt
        ? new Date(basicSession.openedAt).getTime()
        : 0;
      const sessionClosedTime = basicSession?.closedAt
        ? new Date(basicSession.closedAt).getTime()
        : Date.now();

      const matchedLocal = allLocalList.filter((s: any) => {
        if (!s) return false;
        if (s.cashRegisterId === sessionId || s.cashSessionId === sessionId)
          return true;
        if (sessionOpenedTime > 0) {
          const sTime = s.creationDate
            ? new Date(s.creationDate).getTime()
            : s.date
              ? new Date(s.date).getTime()
              : 0;
          if (
            sTime >= sessionOpenedTime - 120000 &&
            sTime <= sessionClosedTime + 120000
          ) {
            return true;
          }
        }
        return false;
      });

      for (const mls of matchedLocal) {
        const exists = sales.some(
          (s) =>
            s.id === mls.id ||
            (s.invoiceNumber && s.invoiceNumber === mls.invoiceNumber),
        );
        if (!exists) {
          sales.push(mls);
        }
      }
    } catch {}

    // Calculate totals
    let cashSales = 0;
    let cardSales = 0;
    let transferSales = 0;
    let totalSales = 0;

    sales.forEach((s) => {
      const amt = Number(s.total || s.paidAmount || 0);
      totalSales += amt;
      const pm = (s.paymentMethod || s.method || '').toUpperCase();
      if (
        pm.includes('TARJ') ||
        pm.includes('CARD') ||
        pm.includes('VISA') ||
        pm.includes('MASTER')
      ) {
        cardSales += amt;
      } else if (
        pm.includes('TRANSF') ||
        pm.includes('WIRE') ||
        pm.includes('BANCO')
      ) {
        transferSales += amt;
      } else {
        cashSales += amt;
      }
    });

    let cashIn = 0;
    let cashOut = 0;
    movements.forEach((m) => {
      const amt = Math.abs(Number(m.amount || 0));
      const typeUpper = String(m.type ?? '').toUpperCase();
      const isEntry =
        m.type === 1 ||
        m.type === 4 ||
        typeUpper === 'IN' ||
        typeUpper === 'CASHIN' ||
        typeUpper === 'ENTRADA' ||
        typeUpper === 'ENTRY' ||
        typeUpper === 'INGRESO' ||
        typeUpper === 'SALE';
      const isExit =
        m.type === 2 ||
        typeUpper === 'OUT' ||
        typeUpper === 'CASHOUT' ||
        typeUpper === 'SALIDA' ||
        typeUpper === 'WITHDRAWAL' ||
        typeUpper === 'GASTO' ||
        typeUpper === 'RETIRO';

      if (isEntry) cashIn += amt;
      else if (isExit) cashOut += amt;
    });

    // Product breakdown
    const prodMap = new Map<
      string,
      { name: string; code: string; quantity: number; total: number }
    >();
    sales.forEach((s) => {
      const details = s.details || s.items || [];
      details.forEach((d: any) => {
        const name =
          d.productName || d.product?.name || `Producto #${d.productId}`;
        const code = d.productCode || d.product?.code || `#${d.productId}`;
        const qty = Number(d.quantity || 1);
        const tot = Number(d.total || d.unitPrice * qty || 0);

        if (prodMap.has(name)) {
          const cur = prodMap.get(name)!;
          cur.quantity += qty;
          cur.total += tot;
        } else {
          prodMap.set(name, { name, code, quantity: qty, total: tot });
        }
      });
    });

    const productSummary = Array.from(prodMap.values()).sort(
      (a, b) => b.total - a.total,
    );

    return {
      session: basicSession || {
        id: sessionId,
        name: `Caja #${sessionId}`,
        cashierName: 'Administrador',
        openedAt: 'N/A',
        closedAt: '-',
        initialAmount: 0,
        closingAmount: 0,
        difference: 0,
      },
      sales,
      movements,
      productSummary,
      totals: {
        cashSales,
        cardSales,
        transferSales,
        totalSales,
        cashIn,
        cashOut,
      },
    };
  }

  async getCashRegisters(params?: {
    pageNumber?: number;
    pageSize?: number;
  }): Promise<ApiResponse<CashRegisterDto[]>> {
    const validParams = {
      ...params,
      pageSize: params?.pageSize
        ? Math.min(100, Math.max(1, params.pageSize))
        : 100,
    };
    try {
      const res = await this.api.get<any, any>('/CashRegister', {
        params: validParams,
      });
      const list = extractArray<CashRegisterDto>(res);
      return { success: true, data: list };
    } catch {
      try {
        const res2 = await this.api.get<any, any>('/cash-register', {
          params: validParams,
        });
        return { success: true, data: extractArray<CashRegisterDto>(res2) };
      } catch {
        return { success: true, data: [] };
      }
    }
  }

  async getCashRegister(id: number): Promise<ApiResponse<CashRegisterDto>> {
    const res = await this.api.get<any, any>(`/CashRegister/${id}`);
    return { success: true, data: res as CashRegisterDto };
  }

  async openCashRegister(name: string): Promise<ApiResponse<CashRegisterDto>> {
    const res = await this.api.post<any, any>('/CashRegister/open', { name });
    return { success: true, data: res as CashRegisterDto };
  }

  async closeCashRegister(
    id: number,
    closingAmount: number,
    notes?: string,
  ): Promise<void> {
    await this.closeSession({ closingAmount, notes });
  }

  async getCashMovements(params?: {
    pageNumber?: number;
    pageSize?: number;
  }): Promise<ApiResponse<CashMovementDto[]>> {
    const res = await this.api.get<any, any>('/CashMovement', { params });
    return { success: true, data: extractArray<CashMovementDto>(res) };
  }

  async createCashMovement(movement: CashMovementDto): Promise<void> {
    await this.api.post('/CashMovement', movement);
  }
}
