#!/usr/bin/env python3
"""
Generador editorial del PDF:
  CuadreEnv_Frontend_Guia_Entrevista_Tecnica.pdf

Lee directamente los archivos reales del repositorio Angular (CuadreEnv-web),
aplica resaltado de sintaxis exacto estilo Visual Studio Code (Dark+) con Pygments
y renderiza el documento PDF con WeasyPrint.
"""

from __future__ import annotations

import html
import json
import os
import re
import sys
from pathlib import Path

# En Windows, asegurar que WeasyPrint encuentre GTK3 / Pango Runtime si está instalado
if sys.platform == "win32":
    local_app_data = os.environ.get("LOCALAPPDATA", "")
    candidate_gtk_dirs = [
        str(Path(local_app_data) / "weasyprint-runtime" / "onedir" / "weasyprint" / "_internal")
        if local_app_data
        else "",
        r"C:\Program Files\GTK3-Runtime Win64\bin",
        r"C:\GTK3-Runtime Win64\bin",
        r"C:\msys64\mingw64\bin",
        r"C:\msys64\ucrt64\bin",
    ]
    existing_dirs = [d for d in candidate_gtk_dirs if d and os.path.isdir(d)]
    if existing_dirs:
        os.environ["WEASYPRINT_DLL_DIRECTORIES"] = os.pathsep.join(
            [os.environ.get("WEASYPRINT_DLL_DIRECTORIES", ""), *existing_dirs]
        ).strip(os.pathsep)
        os.environ["PATH"] = os.pathsep.join([*existing_dirs, os.environ.get("PATH", "")])
        for d in existing_dirs:
            try:
                os.add_dll_directory(d)
            except OSError:
                pass

from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import TypeScriptLexer
from pygments.style import Style
from pygments.token import Comment, Keyword, Name, Number, Operator, Punctuation, String, Text
import weasyprint


REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_PDF = REPO_ROOT / "CuadreEnv_Frontend_Guia_Entrevista_Tecnica.pdf"


# =============================================================================
# 1. Estilo Visual Studio Code Dark+ exacto para Pygments
# =============================================================================
class VSCodeDarkPlusStyle(Style):
    background_color = "#1E1E1E"
    default_style = "#D4D4D4"

    styles = {
        Text: "#D4D4D4",
        Comment: "#6A9955",
        Comment.Single: "#6A9955",
        Comment.Multiline: "#6A9955",
        Keyword: "#569CD6",
        Keyword.Constant: "#569CD6",
        Keyword.Declaration: "#569CD6",
        Keyword.Namespace: "#C586C0",
        Keyword.Pseudo: "#569CD6",
        Keyword.Reserved: "#569CD6",
        Keyword.Type: "#4EC9B0",
        Operator: "#D4D4D4",
        Operator.Word: "#569CD6",
        Punctuation: "#D4D4D4",
        Name: "#9CDCFE",
        Name.Attribute: "#9CDCFE",
        Name.Builtin: "#4EC9B0",
        Name.Class: "#4EC9B0",
        Name.Constant: "#4FC1FF",
        Name.Decorator: "#DCDCAA",
        Name.Function: "#DCDCAA",
        Name.Other: "#9CDCFE",
        Name.Property: "#9CDCFE",
        Name.Variable: "#9CDCFE",
        String: "#CE9178",
        String.Backtick: "#CE9178",
        String.Double: "#CE9178",
        String.Single: "#CE9178",
        String.Escape: "#D7BA7D",
        String.Interpol: "#569CD6",
        Number: "#B5CEA8",
        Number.Float: "#B5CEA8",
        Number.Integer: "#B5CEA8",
        Number.Hex: "#B5CEA8",
    }


CONTROL_FLOW_KEYWORDS = {
    "if",
    "else",
    "return",
    "try",
    "catch",
    "finally",
    "throw",
    "await",
    "async",
    "import",
    "export",
    "from",
    "for",
    "while",
    "do",
    "switch",
    "case",
    "default",
    "break",
    "continue",
    "yield",
    "as",
}

KNOWN_TS_TYPES = {
    "Observable",
    "Promise",
    "HttpRequest",
    "HttpHandler",
    "HttpEvent",
    "HttpInterceptor",
    "HttpInterceptorFn",
    "HttpErrorResponse",
    "HttpClient",
    "HttpBackend",
    "HttpHeaders",
    "HttpParams",
    "FormGroup",
    "FormBuilder",
    "AbstractControl",
    "ValidationErrors",
    "ValidatorFn",
    "CanActivateFn",
    "CanActivateChildFn",
    "ApplicationConfig",
    "ErrorHandler",
    "Router",
    "Record",
    "Map",
    "Set",
    "Date",
    "File",
    "Blob",
    "FormData",
    "IDBDatabase",
    "ApiResponse",
    "PagedResult",
    "PagedProductsResponse",
    "ProductDto",
    "ProductFilters",
    "MappedApiError",
    "CashRegisterSessionDto",
    "CloseAuditResult",
    "OfflineSaleRecord",
    "OfflineConflictRecord",
    "UniversalProductMetadata",
    "LoginRequestDto",
    "RegisterRequestDto",
    "TokenResponseDto",
    "UserResponseDto",
    "CompletedSaleDto",
    "CacheEntry",
    "RefreshResponse",
    "BrowserMultiFormatReader",
    "BarcodeFormat",
    "DecodeHintType",
    "NotificationService",
    "SessionInvalidationService",
    "TokenRefreshService",
    "AuthService",
    "ModuleAccessService",
    "PermissionService",
    "CashierStateService",
}


def read_real_snippet(rel_path: str, start_line: int, end_line: int) -> tuple[str, int, int]:
    """Lee líneas reales (1-indexadas, inclusivas) de un archivo del repositorio."""
    full_path = REPO_ROOT / rel_path
    if not full_path.exists():
        raise FileNotFoundError(f"Archivo real no encontrado: {full_path}")
    lines = full_path.read_text(encoding="utf-8").splitlines()
    start_idx = max(0, start_line - 1)
    end_idx = min(len(lines), end_line)
    selected = lines[start_idx:end_idx]
    return "\n".join(selected), start_idx + 1, end_idx


def _recolor_vscode_spans(highlighted_line: str) -> str:
    """Ajusta tokens específicos de TypeScript para empatar exactamente con VS Code Dark+."""

    # 1) Control flow keywords en #C586C0
    def replace_kw(match: re.Match[str]) -> str:
        word = match.group(2)
        if word in CONTROL_FLOW_KEYWORDS:
            return f'<span class="vsc-ctrl">{word}</span>'
        return match.group(0)

    line = re.sub(
        r'<span class="(k|kd|kr|kn)">([a-zA-Z_$][a-zA-Z0-9_$]*)</span>',
        replace_kw,
        highlighted_line,
    )

    # 2) Tipos conocidos y PascalCase en #4EC9B0
    def replace_type(match: re.Match[str]) -> str:
        word = match.group(2)
        if word in KNOWN_TS_TYPES or (len(word) > 1 and word[0].isupper() and any(c.islower() for c in word)):
            return f'<span class="vsc-type">{word}</span>'
        return match.group(0)

    line = re.sub(
        r'<span class="(nx|nb|nc)">([A-Za-z_$][A-Za-z0-9_$]*)</span>',
        replace_type,
        line,
    )

    # 3) Llamadas a función/método (identificador seguido de '(') en #DCDCAA
    line = re.sub(
        r'<span class="(nx|na)">([a-z_$][A-Za-z0-9_$]*)</span>(\s*<span class="p">\(</span>)',
        r'<span class="vsc-fn">\2</span>\3',
        line,
    )
    return line


def render_code_block(
    rel_path: str,
    start_line: int,
    end_line: int,
    caption: str | None = None,
) -> str:
    """Renderiza un bloque de código estilo ventana VS Code Dark+ con números de línea."""
    code, actual_start, actual_end = read_real_snippet(rel_path, start_line, end_line)
    lexer = TypeScriptLexer()
    formatter = HtmlFormatter(nowrap=True, style=VSCodeDarkPlusStyle)

    highlighted = highlight(code, lexer, formatter)
    raw_lines = highlighted.splitlines()
    if not raw_lines:
        raw_lines = [""]

    rows_html: list[str] = []
    for offset, raw_line in enumerate(raw_lines):
        line_no = actual_start + offset
        styled_line = _recolor_vscode_spans(raw_line) if raw_line.strip() else "&nbsp;"
        rows_html.append(
            f'<div class="code-line">'
            f'<span class="line-no">{line_no}</span>'
            f'<span class="line-code">{styled_line}</span>'
            f"</div>"
        )

    rel_display = rel_path.replace("\\", "/")
    title_text = f"{rel_display}  ·  L{actual_start}–L{actual_end}"
    caption_html = (
        f'<div class="code-caption">{html.escape(caption)}</div>' if caption else ""
    )

    return f"""
    <div class="vscode-window">
      <div class="vscode-titlebar">
        <span class="dots">
          <span class="dot dot-red"></span>
          <span class="dot dot-yellow"></span>
          <span class="dot dot-green"></span>
        </span>
        <span class="vscode-filename">{html.escape(title_text)}</span>
        <span class="vscode-lang">TypeScript</span>
      </div>
      {caption_html}
      <div class="vscode-body">
        {"".join(rows_html)}
      </div>
    </div>
    """


def render_callout(kind: str, title: str, body_html: str) -> str:
    cls = "callout-interview" if kind == "interview" else "callout-limit"
    badge = "RESPUESTA DE ENTREVISTA" if kind == "interview" else "OBSERVACIÓN / LÍMITE REAL"
    return f"""
    <div class="callout {cls}">
      <div class="callout-header">
        <span class="callout-badge">{badge}</span>
        <span class="callout-title">{html.escape(title)}</span>
      </div>
      <div class="callout-body">{body_html}</div>
    </div>
    """


def render_flow_diagram(steps: list[tuple[str, str]]) -> str:
    nodes = []
    for idx, (label, sub) in enumerate(steps):
        nodes.append(
            f'<div class="flow-node">'
            f'<div class="flow-label">{html.escape(label)}</div>'
            f'<div class="flow-sub">{html.escape(sub)}</div>'
            f"</div>"
        )
        if idx < len(steps) - 1:
            nodes.append('<div class="flow-arrow">→</div>')
    return f'<div class="flow-diagram">{"".join(nodes)}</div>'


def read_stack_badges() -> list[str]:
    pkg = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))
    deps = pkg.get("dependencies", {})
    dev_deps = pkg.get("devDependencies", {})

    def clean(v: str) -> str:
        return v.lstrip("^~")

    return [
        f"Angular {clean(deps.get('@angular/core', '21'))}",
        f"TypeScript {clean(dev_deps.get('typescript', '5.9'))}",
        f"CoreUI {clean(deps.get('@coreui/angular', '5.6'))}",
        f"RxJS {clean(deps.get('rxjs', '7.8'))}",
        f"SignalR {clean(deps.get('@microsoft/signalr', '10'))}",
        f"ZXing {clean(deps.get('@zxing/browser', '0.2'))}",
        f"Vitest {clean(dev_deps.get('vitest', '4.1'))} + Playwright",
        "PWA · IndexedDB",
    ]


# =============================================================================
# 2. Construcción de Secciones del Documento
# =============================================================================
def build_html() -> str:
    pygments_css = HtmlFormatter(style=VSCodeDarkPlusStyle).get_style_defs(".vscode-body")
    badges = read_stack_badges()
    badges_html = "".join(f'<span class="stack-badge">{html.escape(b)}</span>' for b in badges)

    # --- Snippets reales extraídos directamente del repositorio ---
    snip_app_config = render_code_block(
        "src/app/app.config.ts",
        51,
        77,
        "Registro global de Router (hash + blocking), interceptores funcionales y GlobalErrorHandler.",
    )
    snip_auth_guard = render_code_block(
        "src/app/guards/auth.guard.ts",
        35,
        74,
        "authGuard: espera hidratación reactiva (isInitializing) y valida aislamiento de tenant (companyId).",
    )
    snip_cash_guard = render_code_block(
        "src/app/guards/cash-session.guard.ts",
        1,
        18,
        "cashSessionGuard: bloquea rutas POS sin sesión de caja abierta y conserva returnUrl.",
    )
    snip_auth_interceptor = render_code_block(
        "src/app/interceptor/authInterceptor.ts",
        56,
        109,
        "authInterceptorFn: inyección segura de Bearer JWT, X-Company-Id sin fallbacks y alineación del body.",
    )
    snip_switch_company = render_code_block(
        "src/features/cuadreEnv/services/auth.service.ts",
        1606,
        1665,
        "AuthService.switchCompany: valida en backend antes de mutar estado, purga almacenamiento y recarga SPA.",
    )
    snip_tenant_cache = render_code_block(
        "src/features/cuadreEnv/services/tenant-cache.service.ts",
        10,
        78,
        "TenantCacheService: clave canónica estricta por empresa e invalidación exhaustiva en memoria y localStorage.",
    )
    snip_session_epoch = render_code_block(
        "src/features/cuadreEnv/services/apiClient.ts",
        100,
        149,
        "currentSessionEpoch y purgeTenantStorage: descarta respuestas in-flight obsoletas sin borrar colas offline.",
    )
    snip_http_401 = render_code_block(
        "src/app/interceptor/AppHttpInterceptor.ts",
        42,
        85,
        "appHttpInterceptorFn: captura 401, evita bucles con X-Retry-After-Refresh y delega en TokenRefreshService.",
    )
    snip_token_refresh = render_code_block(
        "src/features/cuadreEnv/services/token-refresh.service.ts",
        46,
        118,
        "TokenRefreshService: mutex reactivo (refreshInFlight$ + shareReplay(1)) usando HttpBackend sin interceptores.",
    )
    snip_verify_claim = render_code_block(
        "src/features/cuadreEnv/services/token-refresh.service.ts",
        120,
        161,
        "Verificación del claim companyId tras el refresh y limpieza determinista ante fallo/revocación.",
    )
    snip_error_409_500 = render_code_block(
        "src/app/interceptor/AppHttpInterceptor.ts",
        401,
        494,
        "Manejo global de 409 (conflicto), 422 (validación), 429 (rate-limit) y 500+ con throttling y X-Correlation-ID.",
    )
    snip_error_mapper = render_code_block(
        "src/features/cuadreEnv/utils/api-error-mapper.ts",
        17,
        40,
        "Normalización de payload de error estándar (statusCode, errorCode, requestId, fieldErrors).",
    )
    snip_error_mapper_fields = render_code_block(
        "src/features/cuadreEnv/utils/api-error-mapper.ts",
        343,
        362,
        "applyFieldErrorsToForm: inyecta errores de validación del backend directamente sobre controles Reactive Forms.",
    )
    snip_idempotency_apiclient = render_code_block(
        "src/features/cuadreEnv/services/apiClient.ts",
        563,
        583,
        "Red de seguridad en ApiClientService: todo POST /sale garantiza un UUID v4 en X-Idempotency-Key.",
    )
    snip_pos_offline_sync = render_code_block(
        "src/features/sales/services/pos-offline-sync.service.ts",
        452,
        527,
        "PosOfflineSyncService: reintento idempotente desde IndexedDB aislando conflictos de stock o crédito.",
    )
    snip_custom_validators = render_code_block(
        "src/app/helpers/validation/custom-validators.helper.ts",
        1,
        27,
        "CustomValidationHelper: validadores reutilizables para textos no vacíos, números positivos y RNC/Cédula RD.",
    )
    snip_pos_computed = render_code_block(
        "src/features/sales/components/quick-sale-page/quick-sale-page.component.ts",
        757,
        851,
        "Estado reactivo con Angular Signals (computed): subtotal, descuento, ITBIS, alerta bajo costo y neto a pagar.",
    )

    # Vertical Slice 1: Login, Registro y Switch Company
    snip_vs1_login = render_code_block(
        "src/features/pages/components/pages/login/login.component.ts",
        108,
        176,
        "LoginComponent.onSubmit: bloqueo de doble envío, deviceId estable, persistencia rememberMe y redirección PWA/Desktop.",
    )
    snip_vs1_register = render_code_block(
        "src/features/pages/components/pages/register/register.component.ts",
        81,
        120,
        "RegisterComponent: registro multi-paso con validador passwordMatch y auto-login inmediato con el tenant creado.",
    )
    snip_vs1_header = render_code_block(
        "src/layout/default-layout/default-header/default-header.component.ts",
        127,
        174,
        "DefaultHeaderComponent: selector de empresa reactivo conectado a AuthService.switchCompany().",
    )

    # Vertical Slice 2: Catálogo y Búsqueda por Código de Barras
    snip_vs2_paged = render_code_block(
        "src/features/products/services/product.service.ts",
        174,
        220,
        "ProductService.getPagedProducts$: acota pageSize <= 100, adjunta companyId y filtra por descripción o barcode.",
    )
    snip_vs2_barcode_decode = render_code_block(
        "src/features/products/services/barcode-lookup.service.ts",
        49,
        92,
        "BarcodeLookupService: pipeline en 3 niveles (BarcodeDetector nativo → ZXing ObjectURL → Canvas escalado).",
    )
    snip_vs2_barcode_lookup = render_code_block(
        "src/features/products/services/barcode-lookup.service.ts",
        145,
        197,
        "Lookup universal: consulta primero /product/lookup/{code} (local + backend) y cae a OpenFoodFacts sin CORS.",
    )

    # Vertical Slice 3: POS / Registro de Venta
    snip_vs3_process_sale = render_code_block(
        "src/features/sales/components/quick-sale-page/quick-sale-page.component.ts",
        4143,
        4240,
        "QuickSalePageComponent.processQuickSale: guard síncrono anti-doble-clic, validaciones por método y UUID idempotente.",
    )
    snip_vs3_register_sale = render_code_block(
        "src/features/cash-register/services/cash-register.service.ts",
        1526,
        1598,
        "CashRegisterService.registerQuickSale: POST /caja/sales con X-Idempotency-Key y no-fallback ante 400/409/422.",
    )

    # Vertical Slice 4: Apertura, Pausa y Cierre de Caja (Cuadre)
    snip_vs4_open_pause = render_code_block(
        "src/features/cash-register/services/cash-register.service.ts",
        495,
        543,
        "openSession: apertura en /CashRegister/open con recuperación automática si ya existe sesión abierta en otro dispositivo.",
    )
    snip_vs4_pause_resume = render_code_block(
        "src/features/cash-register/services/cash-register.service.ts",
        644,
        678,
        "pauseSession: transición de estado OPEN → PAUSED con motivo y timestamp en zona horaria RD.",
    )
    snip_vs4_close_modal = render_code_block(
        "src/features/cash-register/components/cash-register/close-register-modal.component.ts",
        175,
        207,
        "CloseRegisterModalComponent: conteo ciego multi-moneda (DOP + USD), detección de descuadre abrupto y cálculo de diferencia.",
    )
    snip_vs4_close_submit = render_code_block(
        "src/features/cash-register/components/cash-register/close-register-modal.component.ts",
        476,
        567,
        "Validación de justificación obligatoria (>= 10 caracteres), envío a closeSession y clasificación EXACT/SHORTAGE/SURPLUS.",
    )
    snip_vs4_close_service = render_code_block(
        "src/features/cash-register/services/cash-register.service.ts",
        905,
        969,
        "CashRegisterService.closeSession: POST /CashRegister/{id}/close protegido con Promise.race(timeout) y manejo de OPEN_CASH_OPERATIONS.",
    )

    # 15 Preguntas Trampa
    qa_items = [
        (
            "1. ¿Qué pasa si 5 peticiones HTTP fallan con 401 al mismo tiempo con Rotating Refresh Tokens?",
            "Si cada petición dispara su propio <code>POST /auth/refresh</code>, el segundo request reutiliza un refresh token ya rotado y dispara <code>TOKEN_REUSE</code> revocando toda la sesión. En CuadreEnv, <code>TokenRefreshService</code> guarda un único Observable en <code>refreshInFlight$</code> con <code>shareReplay(1)</code> y <code>finalize()</code>: las 5 peticiones comparten un solo refresh y luego reintentan con el nuevo JWT.",
        ),
        (
            "2. ¿Por qué <code>TokenRefreshService</code> crea un <code>HttpClient</code> con <code>HttpBackend</code> en lugar de inyectar <code>HttpClient</code> normal?",
            "Porque <code>HttpClient</code> normal pasa por toda la cadena de interceptores (<code>authInterceptor</code> y <code>appHttpInterceptor</code>). Si <code>/auth/refresh</code> devolviera <code>401</code>, entraría en un bucle infinito de reintentos. <code>new HttpClient(this.httpBackend)</code> salta todos los interceptores por diseño.",
        ),
        (
            "3. ¿Cómo evitas un bucle infinito si la petición reintentada tras el refresh vuelve a devolver 401?",
            "Al clonar el request reintentado en <code>appHttpInterceptorFn</code> se agrega el header bandera <code>X-Retry-After-Refresh: true</code>. El interceptor solo intenta refrescar si <code>!req.headers.has('X-Retry-After-Refresh')</code>; si falla una segunda vez, limpia la sesión y redirige a <code>/login</code>.",
        ),
        (
            "4. ¿Cómo evitas que una respuesta lenta de la Empresa A contamine la pantalla después de cambiar a la Empresa B?",
            "Dos barreras: (1) <code>currentSessionEpoch</code> en <code>apiClient.ts</code> captura el epoch antes del request y descarta la respuesta si <code>requestEpoch !== currentSessionEpoch</code>; (2) <code>AuthService.switchCompany()</code> solo muta estado tras confirmación del servidor, purga cachés con <code>purgeTenantStorage()</code> y ejecuta <code>window.location.reload()</code>.",
        ),
        (
            "5. ¿Por qué <code>authInterceptorFn</code> NO envía <code>X-Company-Id</code> en <code>/auth/switch-company</code> ni en <code>/auth/login</code>?",
            "Porque en esos endpoints el tenant aún no existe o está en transición. Enviar el <code>X-Company-Id</code> anterior podría provocar un rechazo <code>403</code> por discrepancia con el destino o contaminar la auditoría. Además, nunca se usan fallbacks peligrosos como <code>1</code> o <code>'default'</code>.",
        ),
        (
            "6. Si el usuario hace doble clic rápido en 'Cobrar' o la red corta justo antes de recibir el 200 OK, ¿cómo evitas doble cobro?",
            "Defensa en dos capas: en UI, <code>processQuickSale()</code> bloquea sincrónicamente con el signal <code>isSubmitting()</code>; en red/backend, genera un UUID v4 con <code>generateIdempotencyKey()</code> y lo envía en el header <code>X-Idempotency-Key</code> y en el body. El mismo UUID se conserva en reintentos offline desde IndexedDB.",
        ),
        (
            "7. ¿Por qué NO debes generar un nuevo <code>Idempotency-Key</code> dentro de un reintento automático?",
            "Porque destruiría la idempotencia: el servidor vería una clave nueva y procesaría una segunda venta idéntica. La clave debe nacer una sola vez por intención de cobro del cajero (en el clic o al encolar la venta offline) y reutilizarse intacta en cada reintento.",
        ),
        (
            "8. En <code>registerQuickSale</code>, ¿por qué NO se ejecuta el fallback a <code>/Sale</code> cuando <code>/caja/sales</code> responde 400, 409 o 422?",
            "Porque <code>400/409/422</code> son rechazos definitivos de reglas de negocio (stock insuficiente, caja cerrada, conflicto de datos). Reintentar en otro endpoint duplicaría trabajo o enmascararía el error real; el fallback solo aplica a fallas de infraestructura o ruta (<code>404/405/500/red</code>).",
        ),
        (
            "9. ¿Cuál es la diferencia entre concurrencia optimista (<code>ETag</code>/<code>If-Match</code>/<code>xmin</code>) y un simple bloqueo en UI?",
            "Un bloqueo en UI solo protege contra doble clic del mismo usuario en la misma pestaña. <code>ETag</code> + <code>If-Match</code> protege contra modificaciones concurrentes desde otro dispositivo o supervisor: si el recurso cambió en PostgreSQL (<code>xmin</code> distinto), el backend responde <code>409 CONCURRENCY_CONFLICT</code> y la UI debe recargar el estado fresco antes de reintentar.",
        ),
        (
            "10. Si hoy el frontend de CuadreEnv aún no envía <code>If-Match</code> en el cierre de caja, ¿cómo lo implementarías sin romper retrocompatibilidad?",
            "Exponiendo <code>etag</code>/<code>rowVersion</code> en <code>GET /CashRegister/active</code> (header <code>ETag</code> o campo DTO), guardándolo en <code>CashRegisterSessionDto</code>, adjuntando <code>If-Match: &quot;...&quot;</code> en <code>POST /CashRegister/{id}/close</code> y manejando <code>409 CONCURRENCY_CONFLICT</code> / <code>CASH_REGISTER_CHANGED</code> en <code>CloseRegisterModalComponent</code> con un modal que recarga el saldo teórico actualizado.",
        ),
        (
            "11. ¿Qué riesgo de seguridad implica guardar JWT y Refresh Token en <code>localStorage</code>/<code>sessionStorage</code>?",
            "Cualquier vulnerabilidad XSS permite leer ambos tokens desde JavaScript. La mitigación ideal en producción es mover el Refresh Token a una cookie <code>HttpOnly; Secure; SameSite=Strict</code> y mantener el Access Token únicamente en memoria (RAM), complementado con CSP estricta.",
        ),
        (
            "12. ¿Por qué CuadreEnv usa Angular Signals (<code>signal</code>/<code>computed</code>) para el carrito POS en lugar de getters o solo RxJS?",
            "Los <code>computed()</code> son perezosos, memoizados y síncronos: <code>subtotal</code>, <code>discountAmount</code>, <code>itbis</code>, <code>isSaleBelowCost</code> y <code>netPayable</code> solo se recalculan cuando cambia un signal dependiente, eliminando recálculos en cada ciclo de Zone.js y evitando inconsistencias de suscripciones RxJS.",
        ),
        (
            "13. ¿Cómo se protege la cola de ventas offline al cambiar de empresa o cerrar sesión?",
            "Cada empresa tiene su propia clave particionada (<code>cuadre_offline_queue_{companyId}</code>) y su propia base IndexedDB (<code>cuadre_pos_offline_db_{companyId}</code>). <code>purgeTenantStorage()</code> excluye explícitamente estas claves protegidas y <code>logout()</code> advierte con confirmación si hay ventas pendientes sin sincronizar.",
        ),
        (
            "14. ¿Cómo se logra búsqueda instantánea de productos en POS con catálogos grandes y escáner de cámara?",
            "<code>PosCatalogCacheService</code> mantiene el catálogo en IndexedDB particionado por empresa e indexado en RAM con <code>Map&lt;string, ProductDto&gt;</code> por código de barras (búsqueda <code>O(1)</code>), mientras <code>ProductService</code> acota paginación server-side a <code>pageSize &lt;= 100</code> con deduplicación en vuelo (<code>inFlightPagedMap</code>).",
        ),
        (
            "15. ¿Por qué es peligroso mostrar un toast por cada error 500 o 403 en un dashboard con múltiples widgets?",
            "Genera tormentas de notificaciones y puede congelar el navegador. <code>AppHttpInterceptor</code> aplica throttling de 6 s para logs <code>500+</code>, solo muestra toast en mutaciones (nunca en <code>GET</code> de fondo), adjunta <code>X-Correlation-ID</code>/<code>requestId</code> para trazabilidad con el backend y deduplica <code>403</code> en una ventana de 1.5 s.",
        ),
    ]

    qa_html = "".join(
        f"""
        <div class="qa-card">
          <div class="qa-q">{q}</div>
          <div class="qa-a">{a}</div>
        </div>
        """
        for q, a in qa_items
    )

    return f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>CuadreEnv Frontend — Guía Técnica de Arquitectura y Entrevista</title>
  <style>
    /* =====================================================================
       Paginación Editorial (@page)
       ===================================================================== */
    @page {{
      size: A4;
      margin: 20mm 16mm 20mm 16mm;
      @top-left {{
        content: "CUADREENV FRONTEND · GUÍA TÉCNICA DE ENTREVISTA";
        font-family: "Segoe UI", "Inter", Arial, sans-serif;
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 0.6px;
        color: #64748B;
      }}
      @top-right {{
        content: "Angular 21 · TypeScript 5.9 · Multi-Tenant POS";
        font-family: "Segoe UI", "Inter", Arial, sans-serif;
        font-size: 7.5pt;
        color: #94A3B8;
      }}
      @bottom-left {{
        content: "Análisis basado en código real de CuadreEnv-web";
        font-family: "Segoe UI", "Inter", Arial, sans-serif;
        font-size: 7.5pt;
        color: #94A3B8;
      }}
      @bottom-right {{
        content: "Página " counter(page) " de " counter(pages);
        font-family: "Segoe UI", "Inter", Arial, sans-serif;
        font-size: 8pt;
        font-weight: 600;
        color: #475569;
      }}
    }}

    @page :first {{
      margin: 0;
      @top-left {{ content: none; }}
      @top-right {{ content: none; }}
      @bottom-left {{ content: none; }}
      @bottom-right {{ content: none; }}
    }}

    * {{
      box-sizing: border-box;
    }}

    body {{
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #1E293B;
      font-family: "Segoe UI", "Inter", -apple-system, BlinkMacSystemFont, Arial, sans-serif;
      font-size: 9.6pt;
      line-height: 1.52;
    }}

    /* =====================================================================
       Portada Editorial Oscura (#0F172A + #10B981 / #0EA5E9)
       ===================================================================== */
    .cover {{
      width: 210mm;
      height: 297mm;
      background: linear-gradient(155deg, #0F172A 0%, #111827 55%, #0B253A 100%);
      color: #F8FAFC;
      padding: 24mm 20mm 20mm 20mm;
      position: relative;
      page-break-after: always;
      overflow: hidden;
    }}

    .cover-accent-bar {{
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 6px;
      background: linear-gradient(90deg, #10B981 0%, #0EA5E9 100%);
    }}

    .cover-kicker {{
      display: inline-block;
      font-size: 8.5pt;
      font-weight: 700;
      letter-spacing: 1.8px;
      text-transform: uppercase;
      color: #10B981;
      border: 1px solid rgba(16, 185, 129, 0.45);
      background: rgba(16, 185, 129, 0.12);
      padding: 4px 11px;
      border-radius: 999px;
      margin-bottom: 14mm;
    }}

    .cover h1 {{
      font-size: 27pt;
      line-height: 1.15;
      font-weight: 800;
      margin: 0 0 6mm 0;
      color: #FFFFFF;
      letter-spacing: -0.4px;
    }}

    .cover h1 span {{
      color: #38BDF8;
    }}

    .cover-subtitle {{
      font-size: 11.5pt;
      line-height: 1.55;
      color: #CBD5E1;
      max-width: 162mm;
      margin: 0 0 10mm 0;
    }}

    .stack-badges {{
      margin: 0 0 12mm 0;
    }}

    .stack-badge {{
      display: inline-block;
      font-size: 8.2pt;
      font-weight: 600;
      color: #E2E8F0;
      background: rgba(14, 165, 233, 0.14);
      border: 1px solid rgba(56, 189, 248, 0.35);
      padding: 4px 9px;
      border-radius: 6px;
      margin: 0 5px 6px 0;
    }}

    .cover-grid {{
      display: table;
      width: 100%;
      border-spacing: 8px;
      margin: 6mm -8px 10mm -8px;
    }}

    .cover-grid-row {{
      display: table-row;
    }}

    .cover-card {{
      display: table-cell;
      width: 50%;
      background: rgba(30, 41, 59, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-top: 3px solid #10B981;
      border-radius: 8px;
      padding: 10px 12px;
      vertical-align: top;
    }}

    .cover-card.blue {{
      border-top-color: #0EA5E9;
    }}

    .cover-card h3 {{
      margin: 0 0 4px 0;
      font-size: 9.8pt;
      color: #F8FAFC;
    }}

    .cover-card p {{
      margin: 0;
      font-size: 8.4pt;
      line-height: 1.45;
      color: #94A3B8;
    }}

    .cover code {{
      background: rgba(14, 165, 233, 0.18);
      color: #7DD3FC;
      border: 1px solid rgba(56, 189, 248, 0.35);
      padding: 0.5px 4px;
      font-size: 7.8pt;
    }}

    .cover-footer {{
      position: absolute;
      bottom: 16mm;
      left: 20mm;
      right: 20mm;
      border-top: 1px solid rgba(148, 163, 184, 0.22);
      padding-top: 8px;
      font-size: 8.2pt;
      color: #94A3B8;
      display: flex;
      justify-content: space-between;
    }}

    /* =====================================================================
       Tabla de Contenido con target-counter
       ===================================================================== */
    .toc-page {{
      page-break-after: always;
    }}

    .toc-title {{
      font-size: 18pt;
      font-weight: 800;
      color: #0F172A;
      border-bottom: 3px solid #10B981;
      padding-bottom: 6px;
      margin: 0 0 14px 0;
    }}

    .toc-group {{
      font-size: 8.5pt;
      font-weight: 700;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: #0284C7;
      margin: 14px 0 6px 0;
    }}

    .toc-list {{
      list-style: none;
      margin: 0;
      padding: 0;
    }}

    .toc-list li {{
      margin: 4px 0;
      border-bottom: 1px dotted #CBD5E1;
      padding-bottom: 3px;
    }}

    .toc-list a {{
      text-decoration: none;
      color: #1E293B;
      font-size: 9.5pt;
      font-weight: 500;
      display: block;
    }}

    .toc-list a::after {{
      content: target-counter(attr(href), page);
      float: right;
      font-weight: 700;
      color: #0F172A;
      padding-left: 8px;
    }}

    /* =====================================================================
       Tipografía del Cuerpo
       ===================================================================== */
    .part-banner {{
      background: #F1F5F9;
      border-left: 4px solid #0EA5E9;
      padding: 8px 12px;
      margin: 0 0 12px 0;
      border-radius: 0 6px 6px 0;
    }}

    .part-banner .part-label {{
      font-size: 7.8pt;
      font-weight: 800;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      color: #0284C7;
    }}

    .part-banner .part-name {{
      font-size: 14pt;
      font-weight: 800;
      color: #0F172A;
      margin-top: 2px;
    }}

    h2 {{
      font-size: 13.5pt;
      font-weight: 800;
      color: #0F172A;
      margin: 18px 0 8px 0;
      padding-bottom: 4px;
      border-bottom: 2px solid #E2E8F0;
      page-break-after: avoid;
    }}

    h2 .sec-num {{
      color: #10B981;
      margin-right: 4px;
    }}

    h3 {{
      font-size: 10.6pt;
      font-weight: 700;
      color: #0F172A;
      margin: 12px 0 5px 0;
      page-break-after: avoid;
    }}

    p {{
      margin: 0 0 8px 0;
      text-align: left;
    }}

    ul, ol {{
      margin: 4px 0 9px 0;
      padding-left: 18px;
    }}

    li {{
      margin-bottom: 4px;
    }}

    code {{
      font-family: "Cascadia Code", "Consolas", "Courier New", monospace;
      font-variant-ligatures: none;
      font-size: 8.4pt;
      background: #F1F5F9;
      color: #0F172A;
      padding: 1px 4px;
      border-radius: 3px;
      border: 1px solid #E2E8F0;
    }}

    .page-break {{
      page-break-before: always;
    }}

    /* =====================================================================
       Tablas limpias
       ===================================================================== */
    table.info-table {{
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px 0;
      font-size: 8.6pt;
    }}

    table.info-table th {{
      background: #0F172A;
      color: #F8FAFC;
      text-align: left;
      padding: 6px 8px;
      font-weight: 700;
    }}

    table.info-table td {{
      padding: 6px 8px;
      border-bottom: 1px solid #E2E8F0;
      vertical-align: top;
    }}

    table.info-table tr:nth-child(even) td {{
      background: #F8FAFC;
    }}

    /* =====================================================================
       Diagrama de Flujo de Vertical Slices
       ===================================================================== */
    .flow-diagram {{
      display: flex;
      flex-wrap: nowrap;
      align-items: stretch;
      justify-content: space-between;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 8px 6px;
      margin: 8px 0 12px 0;
      page-break-inside: avoid;
    }}

    .flow-node {{
      flex: 1;
      background: #FFFFFF;
      border: 1px solid #94A3B8;
      border-top: 3px solid #0EA5E9;
      border-radius: 5px;
      padding: 5px 5px;
      text-align: center;
    }}

    .flow-label {{
      font-size: 7.6pt;
      font-weight: 800;
      color: #0F172A;
    }}

    .flow-sub {{
      font-size: 6.8pt;
      color: #475569;
      margin-top: 2px;
      line-height: 1.25;
    }}

    .flow-arrow {{
      display: flex;
      align-items: center;
      padding: 0 3px;
      font-weight: 800;
      color: #10B981;
      font-size: 10pt;
    }}

    /* =====================================================================
       Callouts: Respuesta de entrevista (azul) y Observación / Límite real (ámbar)
       ===================================================================== */
    .callout {{
      border-radius: 6px;
      padding: 9px 11px;
      margin: 10px 0 12px 0;
      page-break-inside: avoid;
    }}

    .callout-interview {{
      background: #EFF6FF;
      border: 1px solid #BFDBFE;
      border-left: 4px solid #0EA5E9;
    }}

    .callout-limit {{
      background: #FFFBEB;
      border: 1px solid #FDE68A;
      border-left: 4px solid #F59E0B;
    }}

    .callout-header {{
      margin-bottom: 4px;
    }}

    .callout-badge {{
      display: inline-block;
      font-size: 7.2pt;
      font-weight: 800;
      letter-spacing: 0.7px;
      padding: 2px 6px;
      border-radius: 4px;
      margin-right: 6px;
      vertical-align: middle;
    }}

    .callout-interview .callout-badge {{
      background: #0284C7;
      color: #FFFFFF;
    }}

    .callout-limit .callout-badge {{
      background: #D97706;
      color: #FFFFFF;
    }}

    .callout-title {{
      font-size: 9.2pt;
      font-weight: 700;
      color: #0F172A;
      vertical-align: middle;
    }}

    .callout-body {{
      font-size: 8.9pt;
      color: #334155;
      line-height: 1.48;
    }}

    /* =====================================================================
       Bloques de Código Estilo VS Code Dark+
       ===================================================================== */
    .vscode-window {{
      background: #1E1E1E;
      border: 1px solid #333333;
      border-radius: 7px;
      margin: 9px 0 13px 0;
      overflow: hidden;
      page-break-inside: auto;
    }}

    .vscode-titlebar {{
      background: #252526;
      border-bottom: 1px solid #333333;
      padding: 5px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      page-break-after: avoid;
    }}

    .dots {{
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }}

    .dot {{
      display: inline-block;
      width: 9px;
      height: 9px;
      border-radius: 50%;
    }}

    .dot-red {{ background: #FF5F56; }}
    .dot-yellow {{ background: #FFBD2E; }}
    .dot-green {{ background: #27C93F; }}

    .vscode-filename {{
      font-family: "Cascadia Code", "Consolas", monospace;
      font-size: 7.6pt;
      color: #CCCCCC;
      font-weight: 600;
      margin-left: 8px;
      flex: 1;
    }}

    .vscode-lang {{
      font-family: "Segoe UI", Arial, sans-serif;
      font-size: 7pt;
      color: #858585;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }}

    .code-caption {{
      background: #2D2D30;
      color: #9CDCFE;
      font-size: 7.8pt;
      padding: 4px 10px;
      border-bottom: 1px solid #333333;
      page-break-after: avoid;
    }}

    .vscode-body {{
      background: #1E1E1E;
      color: #D4D4D4;
      font-family: "Cascadia Code", "Consolas", "Courier New", monospace;
      font-variant-ligatures: none;
      font-size: 7.5pt;
      line-height: 1.42;
      padding: 7px 8px;
    }}

    .code-line {{
      display: flex;
      align-items: flex-start;
      page-break-inside: avoid;
    }}

    .line-no {{
      width: 30px;
      min-width: 30px;
      text-align: right;
      padding-right: 9px;
      color: #858585;
      user-select: none;
      flex-shrink: 0;
    }}

    .line-code {{
      flex: 1;
      white-space: pre-wrap;
      word-break: break-word;
      overflow-wrap: anywhere;
    }}

    /* Clases Pygments + overrides exactos VS Code Dark+ */
    {pygments_css}
    .vscode-body .vsc-ctrl {{ color: #C586C0; }}
    .vscode-body .vsc-type {{ color: #4EC9B0; }}
    .vscode-body .vsc-fn {{ color: #DCDCAA; }}
    .vscode-body .k, .vscode-body .kd, .vscode-body .kr, .vscode-body .kc {{ color: #569CD6; }}
    .vscode-body .kn {{ color: #C586C0; }}
    .vscode-body .kt {{ color: #4EC9B0; }}
    .vscode-body .s, .vscode-body .s1, .vscode-body .s2, .vscode-body .sb {{ color: #CE9178; }}
    .vscode-body .c, .vscode-body .c1, .vscode-body .cm {{ color: #6A9955; }}
    .vscode-body .nf {{ color: #DCDCAA; }}
    .vscode-body .m, .vscode-body .mi, .vscode-body .mf, .vscode-body .mh {{ color: #B5CEA8; }}

    /* =====================================================================
       Tarjetas de Preguntas Trampa
       ===================================================================== */
    .qa-card {{
      border: 1px solid #CBD5E1;
      border-left: 4px solid #0F172A;
      border-radius: 6px;
      padding: 8px 10px;
      margin: 7px 0;
      background: #FFFFFF;
      page-break-inside: avoid;
    }}

    .qa-q {{
      font-weight: 700;
      font-size: 9.2pt;
      color: #0F172A;
      margin-bottom: 4px;
    }}

    .qa-a {{
      font-size: 8.7pt;
      color: #334155;
      line-height: 1.46;
    }}

    .tree-box {{
      background: #1E1E1E;
      color: #D4D4D4;
      border: 1px solid #333333;
      border-radius: 6px;
      padding: 9px 12px;
      font-family: "Cascadia Code", "Consolas", monospace;
      font-size: 7.7pt;
      line-height: 1.42;
      white-space: pre-wrap;
      margin: 8px 0 12px 0;
      page-break-inside: avoid;
    }}
  </style>
</head>
<body>

  <!-- ===================================================================
       PORTADA
       =================================================================== -->
  <section class="cover">
    <div class="cover-accent-bar"></div>
    <div class="cover-kicker">Arquitectura Frontend · Defensa Técnica Senior</div>
    <h1>CuadreEnv Frontend — <span>Guía Técnica de Arquitectura y Entrevista</span></h1>
    <p class="cover-subtitle">
      Análisis exhaustivo basado en el código fuente real de <strong>CuadreEnv-web</strong>:
      consumo de API multi-tenant, rotación segura de tokens con mutex reactivo,
      idempotencia POS online/offline con IndexedDB, manejo centralizado de errores y
      concurrencia optimista, además de 4 Vertical Slices completos y 15 preguntas trampa de entrevista.
    </p>

    <div class="stack-badges">
      {badges_html}
    </div>

    <div class="cover-grid">
      <div class="cover-grid-row">
        <div class="cover-card">
          <h3>Aislamiento Multi-Tenant</h3>
          <p>Inyección estricta de <code>X-Company-Id</code> sin fallbacks, validación de <code>companyId</code> en body, <code>currentSessionEpoch</code> anti-stale y caché particionada por empresa.</p>
        </div>
        <div class="cover-card blue">
          <h3>Rotating Refresh Mutex</h3>
          <p><code>TokenRefreshService</code> con <code>HttpBackend</code> (sin interceptores) y <code>shareReplay(1)</code> para evitar múltiples refreshes simultáneos y prevenir <code>TOKEN_REUSE</code>.</p>
        </div>
      </div>
      <div class="cover-grid-row">
        <div class="cover-card blue">
          <h3>POS Idempotente &amp; Offline</h3>
          <p>Bloqueo síncrono de doble clic con Signals, <code>X-Idempotency-Key</code> UUID v4 en ventas y cola resiliente IndexedDB + checksum con aislamiento de conflictos.</p>
        </div>
        <div class="cover-card">
          <h3>Caja &amp; Arqueo Ciego</h3>
          <p>Conteo por denominaciones DOP/USD, clasificación <code>EXACT</code>/<code>SHORTAGE</code>/<code>SURPLUS</code>, justificación obligatoria y análisis real de concurrencia <code>409</code>/<code>ETag</code>.</p>
        </div>
      </div>
    </div>

    <div class="cover-footer">
      <span>Repositorio: cuadreenv-web (v5.6.24)</span>
      <span>Código extraído directamente del repositorio · Estilo VS Code Dark+</span>
    </div>
  </section>

  <!-- ===================================================================
       TABLA DE CONTENIDO
       =================================================================== -->
  <section class="toc-page">
    <h1 class="toc-title">Tabla de Contenido</h1>

    <div class="toc-group">Parte I · Fundamentos y Arquitectura Real</div>
    <ul class="toc-list">
      <li><a href="#sec-1">1. Arquitectura y Estructura de Carpetas</a></li>
      <li><a href="#sec-2">2. Multi-Tenancy en el Frontend (X-Company-Id y switch-company)</a></li>
      <li><a href="#sec-3">3. Autenticación y Rotating Refresh Tokens</a></li>
      <li><a href="#sec-4">4. Manejo de Errores, CorrelationId y Concurrencia Optimista (409 / ETag / If-Match)</a></li>
      <li><a href="#sec-5">5. Idempotencia desde el Cliente (X-Idempotency-Key y Cola Offline)</a></li>
      <li><a href="#sec-6">6. Formularios, Validación y Estado Reactivo (Signals + Reactive Forms)</a></li>
    </ul>

    <div class="toc-group">Parte II · Vertical Slices Frontend Completos</div>
    <ul class="toc-list">
      <li><a href="#vs-1">Vertical Slice 1 · Login, Registro y Cambio de Empresa (switch-company)</a></li>
      <li><a href="#vs-2">Vertical Slice 2 · Catálogo de Productos y Búsqueda por Código de Barras</a></li>
      <li><a href="#vs-3">Vertical Slice 3 · POS / Registro de Venta (Carrito, ITBIS e Idempotencia)</a></li>
      <li><a href="#vs-4">Vertical Slice 4 · Apertura, Pausa y Cierre de Caja (Cuadre)</a></li>
    </ul>

    <div class="toc-group">Parte III · Cierre de Entrevista Técnica</div>
    <ul class="toc-list">
      <li><a href="#sec-diff">Diferenciadores Técnicos y Límites Reales / Mejoras Prioritarias</a></li>
      <li><a href="#sec-qa">15 Preguntas Trampa de Entrevista Frontend</a></li>
    </ul>
  </section>

  <!-- ===================================================================
       PARTE I: FUNDAMENTOS Y ARQUITECTURA REAL
       =================================================================== -->
  <div class="part-banner">
    <div class="part-label">Parte I</div>
    <div class="part-name">Fundamentos y Arquitectura Real de CuadreEnv-web</div>
  </div>

  <!-- SECCIÓN 1 -->
  <h2 id="sec-1"><span class="sec-num">1.</span> Arquitectura y Estructura de Carpetas</h2>
  <p>
    <strong>CuadreEnv-web</strong> está construido sobre <strong>Angular 21.2.14</strong> y <strong>TypeScript 5.9.3</strong>,
    adoptando una arquitectura <em>feature-first</em> con <em>Standalone Components</em>, lazy loading por ruta,
    <strong>Angular Signals</strong> para estado reactivo síncrono e <strong>interceptores y guards funcionales</strong>
    (<code>HttpInterceptorFn</code>, <code>CanActivateFn</code>).
  </p>

  <div class="tree-box">src/
├── app/
│   ├── app.config.ts           # Router (hash + blocking), HttpClient, GlobalErrorHandler
│   ├── app.routes.ts           # Lazy loading por módulo + authGuard / moduleGuard
│   ├── guards/                 # auth.guard.ts (tenant + RBAC), cash-session.guard.ts
│   ├── interceptor/            # authInterceptor.ts (JWT/Tenant), AppHttpInterceptor.ts
│   ├── helpers/validation/     # CustomValidationHelper (RNC/Cédula, positiveNumber)
│   └── shared/                 # camera-barcode-modal, cash-opening-modal, directivas
├── features/
│   ├── cuadreEnv/              # Núcleo SaaS: apiClient, auth, token-refresh, tenant-cache,
│   │                           # session-invalidation, api-error-mapper, SignalR, types/api
│   ├── pages/                  # Flujos públicos: login, register, reset-password, invites
│   ├── companies/              # Selector, creación y configuración de empresa/plan
│   ├── products/               # Catálogo paginado, modal y BarcodeLookupService (ZXing)
│   ├── sales/                  # POS rápido (quick-sale-page), mobile-pos, offline-sync
│   ├── cash-register/          # Apertura, pausa, arqueo ciego y fraud-guardian
│   └── inventory/, purchases/, customers/, dashboard/, users/, roles/, billing/...
└── layout/default-layout/      # Shell CoreUI, navbar con selector de empresa y palette</div>

  <p>
    En <code>app.config.ts</code> se encadenan los dos interceptores HTTP en orden estricto: primero
    <code>authInterceptor</code> (enriquece cada request con credenciales y contexto multi-tenant) y luego
    <code>appHttpInterceptor</code> (captura respuestas de error, coordina el refresh ante <code>401</code> y
    centraliza notificaciones y trazabilidad). Además, <code>GlobalErrorHandler</code> detecta fallos de carga de chunks
    tras nuevos despliegues y fuerza una recarga segura con cooldown de 10 segundos.
  </p>

  {snip_app_config}

  <p>
    La protección de rutas combina tres niveles de guards funcionales:
    <code>authGuard</code> (espera a que <code>isInitializing()</code> termine mediante <code>toObservable</code> y
    verifica que exista un <code>companyId &gt; 0</code> válido), <code>moduleGuard('moduleCode')</code> (control
    granular de módulos licenciados y asignados al usuario) y <code>cashSessionGuard</code> (exige turno de caja
    abierto antes de operar vistas POS).
  </p>

  {snip_auth_guard}
  {snip_cash_guard}

  {render_callout(
      "interview",
      "Cómo resumir la arquitectura en 30 segundos",
      "“CuadreEnv-web es una SPA empresarial en Angular 21 con arquitectura feature-first y lazy loading por dominio. "
      "Usamos un pipeline HTTP funcional de dos etapas (auth + manejo global/refresh), Signals para estado reactivo de "
      "alta frecuencia como el carrito POS y el arqueo de caja, IndexedDB particionada por tenant para resiliencia offline "
      "y SignalR para alertas de control interno en tiempo real.”"
  )}

  {render_callout(
      "limit",
      "Convivencia de módulos legacy en src/app/features/*",
      "El repositorio conserva carpetas heredadas (<code>src/app/features/pos</code>, <code>src/app/features/erp</code>, "
      "<code>src/app/layouts</code>) junto al árbol principal moderno en <code>src/features/*</code> y "
      "<code>src/layout/default-layout</code>. Asimismo, los interceptores exportan tanto la función moderna "
      "(<code>HttpInterceptorFn</code>) como la clase <code>HttpInterceptor</code> legacy. Consolidar y eliminar código "
      "muerto reduciría carga cognitiva y tamaño de mantenimiento."
  )}

  <!-- SECCIÓN 2 -->
  <h2 id="sec-2" class="page-break"><span class="sec-num">2.</span> Multi-Tenancy en el Frontend (<code>X-Company-Id</code> y <code>switch-company</code>)</h2>
  <p>
    En un SaaS multi-tenant donde un mismo usuario puede administrar varias empresas o sucursales, el mayor riesgo
    del frontend es la <strong>fuga de contexto entre tenants</strong> (enviar un <code>X-Company-Id</code> obsoleto,
    mezclar cachés en memoria o procesar una respuesta lenta de la empresa anterior). CuadreEnv ataca este problema
    en cuatro capas coordinadas:
  </p>
  <ol>
    <li><strong>Inyección estricta en <code>authInterceptorFn</code></strong>: agrega <code>X-Company-Id</code> solo cuando <code>isValidCompanyId(companyId)</code> es un entero positivo. Nunca usa fallbacks como <code>1</code> o <code>'default'</code>, y omite el header en endpoints públicos y en <code>switch-company</code>. Si el body JSON trae <code>companyId</code>, lo sobrescribe con el tenant activo para impedir inconsistencias.</li>
    <li><strong>Cambio atómico en <code>AuthService.switchCompany()</code></strong>: primero solicita autorización al backend (<code>POST /auth/switch-company</code>). Solo cuando el servidor confirma y entrega el nuevo par de tokens, purga todo el almacenamiento local/sesión del tenant anterior, actualiza el <code>companyId</code>, refresca permisos de módulos y recarga la aplicación.</li>
    <li><strong>Época de sesión (<code>currentSessionEpoch</code>)</strong>: cada llamada a <code>purgeTenantStorage()</code> incrementa un contador monolítico. Si una petición anterior resuelve después del cambio de empresa, <code>ApiClientService</code> detecta <code>requestEpoch !== currentSessionEpoch</code> y descarta el resultado.</li>
    <li><strong>Caché particionada por empresa</strong>: <code>TenantCacheService</code> exige clave canónica <code>{{resource}}:{{activeCompanyId}}:{{filters}}:{{page}}:{{pageSize}}</code> y lanza <code>TENANT_CONTEXT_REQUIRED</code> si falta empresa; en paralelo, <code>PosCatalogCacheService</code> abre una base IndexedDB distinta por compañía (<code>cuadre_pos_offline_db_{{companyId}}</code>).</li>
  </ol>

  {snip_auth_interceptor}
  {snip_switch_company}
  {snip_session_epoch}
  {snip_tenant_cache}

  {render_callout(
      "interview",
      "Por qué purgeTenantStorage() protege las colas offline",
      "Al cambiar de empresa o cerrar sesión, <code>purgeTenantStorage()</code> borra <code>sessionStorage</code> y "
      "todas las claves de negocio de <code>localStorage</code>, pero excluye deliberadamente "
      "<code>cuadre_offline_queue_*</code>, <code>cuadre_offline_conflicts_*</code> y <code>cuadre_pos_held_sales_*</code> "
      "porque están particionadas por <code>companyId</code> y contienen ventas offline no sincronizadas que nunca deben perderse."
  )}

  {render_callout(
      "limit",
      "Recarga completa con window.location.reload() y duplicación de headers",
      "<code>switchCompany()</code> usa <code>window.location.reload()</code> como garantía absoluta contra fugas en "
      "singletons en RAM, pero sacrifica una transición instantánea SPA. Además, <code>ApiClientService.request()</code> "
      "y <code>authInterceptorFn</code> duplican parcialmente la lógica de adjuntar <code>Authorization</code> y "
      "<code>X-Company-Id</code>; centralizarla exclusivamente en el interceptor simplificaría la superficie de errores."
  )}

  <!-- SECCIÓN 3 -->
  <h2 id="sec-3" class="page-break"><span class="sec-num">3.</span> Autenticación y Rotating Refresh Tokens</h2>
  <p>
    Cuando el backend rota el <em>Refresh Token</em> en cada renovación, el cliente debe resolver dos problemas críticos:
    <strong>concurrencia</strong> (varios requests recibiendo <code>401</code> simultáneamente al expirar el Access Token)
    y <strong>recursión</strong> (que la llamada a <code>/auth/refresh</code> vuelva a disparar el interceptor).
  </p>
  <p>
    En CuadreEnv, <code>appHttpInterceptorFn</code> intercepta cualquier <code>401</code> en rutas protegidas que aún
    no tenga el header <code>X-Retry-After-Refresh</code>, delega en <code>TokenRefreshService.refreshToken()</code>,
    clona la petición original con el nuevo <code>Bearer</code> token y marca <code>X-Retry-After-Refresh: true</code>.
  </p>

  {snip_http_401}

  <p>
    Dentro de <code>TokenRefreshService</code> se implementa un <strong>mutex reactivo</strong> mediante
    <code>refreshInFlight$</code> + <code>shareReplay(1)</code> + <code>finalize()</code>, ejecutado sobre un
    <code>HttpClient</code> aislado construido con <code>HttpBackend</code> (sin interceptores). Una vez obtenido el
    nuevo par de tokens, <code>verifyCompanyClaim()</code> decodifica el payload JWT para confirmar que el claim
    <code>companyId</code> siga coincidiendo con la empresa activa; si cambió, invalida el contexto de compañía y
    emite <code>cuadre_company_context_invalidated</code>.
  </p>

  {snip_token_refresh}
  {snip_verify_claim}

  {render_callout(
      "interview",
      "Cómo se comporta el frontend ante TOKEN_REUSE o revocación de sesión",
      "Si un atacante o una segunda pestaña reutilizó un refresh token ya rotado, el backend revoca la familia de tokens "
      "y responde <code>401</code> en <code>/auth/refresh</code>. El operador <code>catchError</code> de "
      "<code>TokenRefreshService</code> ejecuta <code>handleRefreshFailure()</code>: borra ambos tokens de memoria y "
      "storage, emite <code>sessionInvalidation.invalidate()</code> y <code>appHttpInterceptorFn</code> limpia claves "
      "residuales, muestra 'La sesión expiró o no es válida' y redirige a <code>/login?returnUrl=...</code>."
  )}

  {render_callout(
      "limit",
      "Almacenamiento de tokens en Web Storage y mensaje específico de TOKEN_REUSE",
      "Actualmente <code>apiClient.ts</code> guarda <code>accessToken</code> y <code>refreshToken</code> en "
      "<code>sessionStorage</code> (y en <code>localStorage</code> si el usuario marca 'Recordarme'), lo que expone "
      "los tokens ante un eventual XSS. Asimismo, el cliente no diferencia explícitamente el código "
      "<code>TOKEN_REUSE</code> en una alerta de seguridad dedicada al usuario, sino que aplica el cierre de sesión estándar."
  )}

  <!-- SECCIÓN 4 -->
  <h2 id="sec-4" class="page-break"><span class="sec-num">4.</span> Manejo de Errores, <code>CorrelationId</code> y Concurrencia Optimista (<code>409</code> / <code>ETag</code> / <code>If-Match</code>)</h2>
  <p>
    Para que el cajero reciba mensajes accionables en lugar de errores técnicos opacos —y soporte pueda correlacionar
    incidentes con los logs de .NET—, CuadreEnv combina tres mecanismos:
  </p>
  <ul>
    <li><strong>Trazabilidad por petición (<code>X-Correlation-ID</code>)</strong>: <code>ApiClientService</code> genera un UUID con <code>generateCorrelationId()</code> (<code>crypto.randomUUID()</code>) en cada request. Ante errores <code>500+</code>, <code>AppHttpInterceptor</code> extrae <code>x-request-id</code> / <code>X-Correlation-ID</code> de la respuesta y lo entrega a <code>NotificationService</code> y al logger (con throttling de 6 s para evitar congelar la UI).</li>
    <li><strong>Mapeo semántico (<code>mapApiErrorToUserMessage</code>)</strong>: interpreta el payload estándar de <code>ApiExceptionMiddleware</code> (<code>statusCode</code>, <code>errorCode</code>, <code>message</code>, <code>requestId</code>, <code>errors</code>), clasificando códigos como <code>OPEN_CASH_OPERATIONS</code>, <code>DUPLICATE_BARCODE</code>, <code>FK_VIOLATION</code>, <code>COMPANY_ACCESS_DENIED</code> o <code>TENANT_RESOLUTION_UNAVAILABLE</code>.</li>
    <li><strong>Errores por campo en formularios</strong>: <code>applyFieldErrorsToForm()</code> toma el diccionario <code>fieldErrors</code> normalizado y lo inyecta como <code>serverError</code> directamente sobre los <code>AbstractControl</code> del <code>FormGroup</code>.</li>
  </ul>

  {snip_error_mapper}
  {snip_error_mapper_fields}
  {snip_error_409_500}

  {render_callout(
      "limit",
      "Estado real de Concurrencia Optimista (ETag / If-Match / xmin) en CuadreEnv-web",
      "<strong>Hallazgo honesto tras inspeccionar el repositorio completo:</strong> aunque <code>AppHttpInterceptor</code> "
      "maneja respuestas <code>409 Conflict</code>, <code>api-error-mapper.ts</code> tipifica duplicados/integridad y "
      "<code>CashRegisterService</code> / <code>SaleService</code> propagan <code>409</code> sin ocultar errores de negocio, "
      "<strong>el frontend todavía NO captura el header <code>ETag</code> (ni <code>rowVersion</code>/<code>xmin</code>) "
      "ni adjunta <code>If-Match</code> en el cierre de caja o mutaciones concurrentes</strong>, ni posee un handler "
      "específico para <code>CONCURRENCY_CONFLICT</code> o <code>CASH_REGISTER_CHANGED</code> (hoy usa el evento local "
      "<code>cuadre_cash_register_changed</code> y captura <code>ALREADY_CLOSED</code> / <code>OPEN_CASH_OPERATIONS</code>)."
  )}

  {render_callout(
      "interview",
      "Cómo defender esta brecha y explicar el patrón objetivo ETag / If-Match",
      "En entrevista, ser transparente genera credibilidad senior: <em>“Hoy el interceptor ya interpreta 409 y propaga el "
      "mensaje del middleware sin hacer fallback silencioso. El siguiente paso prioritario en nuestro backlog es activar "
      "<code>observe: 'response'</code> al leer la sesión de caja para guardar el <code>ETag</code> (derivado de "
      "<code>xmin</code> en PostgreSQL), enviarlo en <code>If-Match</code> al cerrar caja o editar inventario, y ante "
      "<code>409 CONCURRENCY_CONFLICT</code> mostrar un diálogo de reconciliación que recargue el estado fresco.”</em>"
  )}

  <!-- SECCIÓN 5 -->
  <h2 id="sec-5" class="page-break"><span class="sec-num">5.</span> Idempotencia desde el Cliente (<code>X-Idempotency-Key</code> y Cola Offline)</h2>
  <p>
    En un punto de venta real con lectores de códigos de barras, pantallas táctiles y redes inestables, el doble cobro
    es uno de los fallos más costosos. CuadreEnv implementa <strong>idempotencia de extremo a extremo</strong> tanto en
    operación online como en modo offline:
  </p>
  <ol>
    <li><strong>Bloqueo síncrono en UI</strong>: <code>QuickSalePageComponent.processQuickSale()</code> verifica <code>if (this.isSubmitting() || this.isLoading()) return;</code> antes de cualquier operación asíncrona.</li>
    <li><strong>Generación de clave por intención de venta</strong>: <code>generateIdempotencyKey()</code> produce un UUID v4 único que se envía en el header <code>X-Idempotency-Key</code> y en el body a <code>POST /caja/sales</code>.</li>
    <li><strong>Red de seguridad en <code>ApiClientService</code></strong>: incluso si otro componente invoca <code>POST /sale</code> sin pasar el header, el cliente HTTP valida el formato UUID y genera uno automáticamente.</li>
    <li><strong>Persistencia offline con IndexedDB + checksum</strong>: si no hay red, <code>PosOfflineSyncService</code> guarda la venta en IndexedDB y <code>localStorage</code> con el mismo <code>idempotencyKey</code>. Al regresar la conexión, sincroniza uno a uno preservando la clave exacta y aísla conflictos (<code>INSUFFICIENT_STOCK</code>, <code>CUSTOMER_BLOCKED</code>, <code>RULE_REJECT</code>) en una bandeja separada para no bloquear ventas válidas.</li>
  </ol>

  {snip_idempotency_apiclient}
  {snip_pos_offline_sync}

  {render_callout(
      "interview",
      "Diferencia clave entre reintentar un timeout y hacer un nuevo cobro",
      "“Si el POS envía una venta y ocurre un timeout de red, el servidor pudo haberla confirmado en base de datos. "
      "Al conservar el mismo <code>X-Idempotency-Key</code> en la cola de <code>PosOfflineSyncService</code>, el reintento "
      "recibe la respuesta idempotente original en lugar de descontar inventario y cobrar dos veces.”"
  )}

  <!-- SECCIÓN 6 -->
  <h2 id="sec-6" class="page-break"><span class="sec-num">6.</span> Formularios, Validación y Estado Reactivo</h2>
  <p>
    CuadreEnv separa con claridad dos responsabilidades de estado en el frontend:
  </p>
  <ul>
    <li><strong>Reactive Forms (<code>FormGroup</code> + <code>Validators</code> + <code>CustomValidationHelper</code>)</strong>: usados en formularios con reglas de entrada y mapeo de errores del servidor (login, registro multi-paso con <code>passwordMatchValidator</code>, creación de producto con <code>Validators.min(0.01)</code> en costo y empaques, apertura/cierre de caja).</li>
    <li><strong>Angular Signals (<code>signal</code> + <code>computed</code>)</strong>: usados para estado derivado de alta frecuencia donde cualquier mutación debe recalcular totales de forma síncrona, determinista y sin errores de redondeo flotante (<code>Math.round(x * 100) / 100</code>).</li>
  </ul>

  {snip_custom_validators}
  {snip_pos_computed}

  {render_callout(
      "interview",
      "Cómo se evita estado inconsistente en el POS y en el arqueo de caja",
      "Todos los importes derivados (<code>subtotal</code>, <code>discountAmount</code>, <code>itbis</code>, "
      "<code>netSubtotal</code>, <code>isSaleBelowCost</code>, <code>legalTipAmount</code>, retenciones y "
      "<code>netPayable</code>) son <code>computed()</code> puros sobre la única fuente de verdad (<code>cartItems</code>). "
      "Nunca se mutan totales manualmente en múltiples handlers, evitando desincronización al cambiar descuentos o cantidades."
  )}

  <!-- ===================================================================
       PARTE II: VERTICAL SLICES FRONTEND COMPLETOS
       =================================================================== -->
  <div class="part-banner page-break">
    <div class="part-label">Parte II</div>
    <div class="part-name">Vertical Slices Frontend Completos (Código Real)</div>
  </div>

  <!-- VERTICAL SLICE 1 -->
  <h2 id="vs-1"><span class="sec-num">Slice 1.</span> Login, Registro y Cambio de Empresa (<code>switch-company</code>)</h2>
  {render_flow_diagram([
      ("UI (Login/Header)", "LoginComponent / DefaultHeader"),
      ("Estado / Service", "AuthService (Signals)"),
      ("Interceptor", "authInterceptor (omite X-Company-Id)"),
      ("Endpoint API", "POST /auth/login · /switch-company"),
      ("Respuesta / Error", "Tokens + allowedModules + purge"),
      ("Actualización UI", "Navigate /dashboard o reload()"),
  ])}

  <p>
    El flujo de acceso soporta <strong>tenant explícito</strong>, <code>deviceId</code> persistente por terminal,
    modo <em>Remember Me</em> y detección automática de dispositivo móvil/PWA para redirigir a <code>/mobile</code>
    o <code>/dashboard</code>. En el registro multi-paso, si el usuario crea su empresa en el paso 2, el componente
    ejecuta un auto-login inmediato contra el nuevo tenant. Una vez autenticado, el selector de empresa en
    <code>DefaultHeaderComponent</code> delega en <code>AuthService.switchCompany()</code>.
  </p>

  {snip_vs1_login}
  {snip_vs1_register}
  {snip_vs1_header}

  <!-- VERTICAL SLICE 2 -->
  <h2 id="vs-2" class="page-break"><span class="sec-num">Slice 2.</span> Catálogo de Productos y Búsqueda por Código de Barras</h2>
  {render_flow_diagram([
      ("UI Catálogo / Cámara", "ProductsComponent / ProductModal"),
      ("Servicios", "ProductService + BarcodeLookup"),
      ("Interceptor", "authInterceptor + X-Company-Id"),
      ("Endpoint API", "GET /product/paged · /lookup/{code}"),
      ("Fallback Externo", "OpenFoodFacts (CORS omit)"),
      ("Actualización UI", "Signals + caché 10s / IndexedDB"),
  ])}

  <p>
    <code>ProductService.getPagedProducts$()</code> acota siempre <code>pageSize &lt;= 100</code> (regla del backend),
    envía el término de búsqueda tanto en <code>description</code> como en <code>barcode</code> y normaliza múltiples
    formatos de respuesta paginada. Para el escaneo de códigos de barras, <code>BarcodeLookupService</code> ejecuta un
    pipeline resiliente de decodificación en 3 niveles (<code>BarcodeDetector</code> nativo por hardware →
    <code>ZXing</code> directo → escalado en Canvas HTML5) y luego enriquece los metadatos consultando primero el
    backend (<code>/product/lookup/{{code}}</code>) y, si no existe, bases abiertas como Open Food Facts con
    <code>credentials: 'omit'</code> para evitar preflights CORS innecesarios.
  </p>

  {snip_vs2_paged}
  {snip_vs2_barcode_decode}
  {snip_vs2_barcode_lookup}

  <!-- VERTICAL SLICE 3 -->
  <h2 id="vs-3" class="page-break"><span class="sec-num">Slice 3.</span> POS / Registro de Venta</h2>
  {render_flow_diagram([
      ("UI POS Rápido", "QuickSalePageComponent"),
      ("Signals & Lock", "cartItems + isSubmitting + UUID"),
      ("Service / Offline", "CashRegisterService / OfflineSync"),
      ("Interceptor", "Bearer + X-Company-Id + Idempotency"),
      ("Endpoint API", "POST /caja/sales (o /Sale)"),
      ("Feedback UI", "Recibo térmico / WhatsApp / Error"),
  ])}

  <p>
    Al confirmar una venta en <code>QuickSalePageComponent</code>, el componente valida la apertura de caja, el método
    de pago (Efectivo DOP/USD con tasa de cambio, Tarjeta con últimos 4 dígitos y voucher, o Transferencia con banco,
    cuenta y referencia), bloquea reenvíos con <code>isSubmitting.set(true)</code>, genera un
    <code>idempotencyKey</code> UUID v4 y despacha a <code>CashRegisterService.registerQuickSale()</code> (o a
    <code>PosOfflineSyncService</code> si no hay red). El servicio prioriza <code>POST /caja/sales</code> y respeta
    estrictamente los errores de negocio <code>400/409/422</code> sin intentar fallbacks peligrosos.
  </p>

  {snip_vs3_process_sale}
  {snip_vs3_register_sale}

  <!-- VERTICAL SLICE 4 -->
  <h2 id="vs-4" class="page-break"><span class="sec-num">Slice 4.</span> Apertura, Pausa y Cierre de Caja (Cuadre)</h2>
  {render_flow_diagram([
      ("UI Arqueo Ciego", "CloseRegisterModalComponent"),
      ("Validaciones", "Denominaciones + Notas >= 10 chars"),
      ("Service", "CashRegisterService (Promise.race)"),
      ("Interceptor", "Bearer + X-Company-Id + 409/400"),
      ("Endpoint API", "POST /CashRegister/{id}/close"),
      ("Resultado UI", "EXACT / SHORTAGE / SURPLUS + WA"),
  ])}

  <p>
    El ciclo de caja cubre <strong>apertura</strong> (<code>POST /CashRegister/open</code> con recuperación automática
    si el turno ya fue abierto desde PC o móvil), <strong>pausa/reanudación</strong> (estado <code>PAUSED</code> con
    motivo y hora RD) y <strong>cierre con conteo ciego</strong>. En <code>CloseRegisterModalComponent</code>, el cajero
    cuenta billetes y monedas en DOP más efectivo USD convertido a tasa configurable; el sistema exige confirmación
    explícita ante cierre en cero o descuadre abrupto (&gt; 50%), <strong>justificación obligatoria de al menos 10
    caracteres</strong> si <code>|difference| &gt; 0.01</code>, bloquea el cierre si hay ventas pendientes
    (<code>OPEN_CASH_OPERATIONS</code>) y clasifica el resultado en <code>EXACT</code>, <code>SHORTAGE</code> o
    <code>SURPLUS</code>.
  </p>

  {snip_vs4_open_pause}
  {snip_vs4_pause_resume}
  {snip_vs4_close_modal}
  {snip_vs4_close_submit}
  {snip_vs4_close_service}

  {render_callout(
      "limit",
      "Timeout local en cierre de caja y pendiente de If-Match / ETag",
      "Dos puntos finos a comentar en entrevista: (1) <code>closeSession()</code> usa <code>Promise.race</code> con "
      "<code>timeoutMs = 8000</code> y, si vence, marca la caja cerrada localmente asumiendo <code>diff: 0</code> para "
      "no congelar la UI —en producción estricta conviene marcar un estado <code>CLOSE_PENDING_SYNC</code> en vez de "
      "asumir cuadre exacto—; (2) <code>pauseSession()</code> persiste hoy solo en almacenamiento local y el cierre aún "
      "no envía <code>If-Match</code> con el <code>ETag</code> de la sesión para detectar movimientos concurrentes con <code>409</code>."
  )}

  <!-- ===================================================================
       PARTE III: CIERRE DE ENTREVISTA
       =================================================================== -->
  <div class="part-banner page-break">
    <div class="part-label">Parte III</div>
    <div class="part-name">Diferenciadores Técnicos, Límites Reales y 15 Preguntas Trampa</div>
  </div>

  <h2 id="sec-diff"><span class="sec-num">A.</span> Diferenciadores Técnicos vs. Límites Reales / Mejoras Prioritarias</h2>

  <table class="info-table">
    <thead>
      <tr>
        <th style="width: 48%;">Diferenciadores Técnicos Reales (Fortalezas)</th>
        <th style="width: 52%;">Límites Reales y Mejoras Prioritarias (Roadmap)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Mutex de Rotating Refresh con <code>HttpBackend</code></strong>: evita tormentas de <code>/auth/refresh</code>, bucles infinitos y valida el claim <code>companyId</code> tras renovar.</td>
        <td><strong>P0 · Tokens en Web Storage</strong>: migrar Refresh Token a cookie <code>HttpOnly; SameSite=Strict</code>, mantener Access Token solo en RAM y mostrar alerta explícita ante <code>TOKEN_REUSE</code>.</td>
      </tr>
      <tr>
        <td><strong>Aislamiento multi-tenant por capas</strong>: <code>X-Company-Id</code> sin fallbacks, <code>currentSessionEpoch</code> anti-stale, <code>TenantCacheService</code> e IndexedDB particionada por empresa.</td>
        <td><strong>P0 · Concurrencia optimista real (<code>ETag</code> / <code>If-Match</code>)</strong>: capturar <code>ETag</code>/<code>rowVersion</code> en <code>CashRegisterSessionDto</code>, enviar <code>If-Match</code> en cierre y manejar <code>409 CONCURRENCY_CONFLICT</code> con recarga guiada.</td>
      </tr>
      <tr>
        <td><strong>POS Offline-First idempotente</strong>: guard síncrono anti-doble-clic, <code>X-Idempotency-Key</code> UUID v4, IndexedDB + checksum de integridad y aislamiento de conflictos de stock/crédito.</td>
        <td><strong>P1 · Cierre de caja resiliente sin falso <code>EXACT</code></strong>: sustituir el cierre local tras timeout de 8 s por estado <code>PENDING_RECONCILIATION</code> sincronizable y persistir <code>pauseSession</code> en backend.</td>
      </tr>
      <tr>
        <td><strong>Cálculo fiscal y de arqueo con Signals</strong>: <code>computed()</code> deterministas para ITBIS, propina legal, retenciones, alerta de venta bajo costo y conteo ciego DOP/USD.</td>
        <td><strong>P1 · Descomposición de componentes grandes</strong>: <code>quick-sale-page.component.ts</code> (~4,500 líneas) y <code>cash-register.service.ts</code> (~2,250 líneas) deben dividirse en facades/subcomponentes enfocados.</td>
      </tr>
      <tr>
        <td><strong>Hardware, tiempo real y pruebas E2E</strong>: pipeline ZXing + <code>BarcodeDetector</code>, impresión térmica, alertas SignalR de prevención de fraude y tests Vitest + Playwright.</td>
        <td><strong>P2 · Limpieza de legacy y duplicación HTTP</strong>: retirar <code>src/app/features/*</code> obsoleto, eliminar duplicación de headers entre <code>apiClient.ts</code> y <code>authInterceptor.ts</code> y evitar <code>location.reload()</code> al cambiar de empresa.</td>
      </tr>
    </tbody>
  </table>

  <h2 id="sec-qa" class="page-break"><span class="sec-num">B.</span> 15 Preguntas Trampa de Entrevista Frontend</h2>
  <p>
    Respuestas cortas, técnicas y directas diseñadas para demostrar dominio real del código de <strong>CuadreEnv-web</strong>
    y criterio de arquitecto frontend senior:
  </p>

  {qa_html}

</body>
</html>
"""


def main() -> None:
    print(f"[CuadreEnv PDF] Leyendo repositorio en: {REPO_ROOT}")
    html_content = build_html()

    print(f"[CuadreEnv PDF] Renderizando PDF con WeasyPrint -> {OUTPUT_PDF}")
    weasyprint.HTML(string=html_content, base_url=str(REPO_ROOT)).write_pdf(str(OUTPUT_PDF))

    size_kb = OUTPUT_PDF.stat().st_size / 1024
    print(f"[CuadreEnv PDF] Generado correctamente: {OUTPUT_PDF} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
