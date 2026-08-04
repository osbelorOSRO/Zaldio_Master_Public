import { useReducer } from "react";
import { ChevronLeft, Eye, EyeOff } from "lucide-react";
import QRCode from "react-qr-code";
import { changeMyPassword, confirmMy2faReconfigure, initMy2faReconfigure } from "@/services/profileService";
import { inp, primaryAction } from "../shared";

type Setup2FAPaso = "form" | "qr" | "confirmar" | "exito";
type PwdPaso = "form" | "exito";

type SeguridadState = {
  activeForm: "none" | "password" | "2fa";
  pwdPaso: PwdPaso;
  pwdForm: { resetToken: string; newPassword: string; confirmarPassword: string };
  showPwd: boolean;
  showConfirm: boolean;
  pwdError: string;
  pwdLoading: boolean;
  mfaPaso: Setup2FAPaso;
  mfaForm: { password: string; bypassToken: string; totpCode: string };
  otpauthUrl: string;
  showMfaPwd: boolean;
  mfaError: string;
  mfaLoading: boolean;
};

type SeguridadAction =
  | { type: "patch"; patch: Partial<SeguridadState> }
  | { type: "patchPwdForm"; patch: Partial<SeguridadState["pwdForm"]> }
  | { type: "patchMfaForm"; patch: Partial<SeguridadState["mfaForm"]> }
  | { type: "resetPassword" }
  | { type: "resetMfa" };

const initialSeguridadState: SeguridadState = {
  activeForm: "none",
  pwdPaso: "form",
  pwdForm: { resetToken: "", newPassword: "", confirmarPassword: "" },
  showPwd: false,
  showConfirm: false,
  pwdError: "",
  pwdLoading: false,
  mfaPaso: "form",
  mfaForm: { password: "", bypassToken: "", totpCode: "" },
  otpauthUrl: "",
  showMfaPwd: false,
  mfaError: "",
  mfaLoading: false,
};

function seguridadReducer(state: SeguridadState, action: SeguridadAction): SeguridadState {
  switch (action.type) {
    case "patch":
      return { ...state, ...action.patch };
    case "patchPwdForm":
      return { ...state, pwdForm: { ...state.pwdForm, ...action.patch } };
    case "patchMfaForm":
      return { ...state, mfaForm: { ...state.mfaForm, ...action.patch } };
    case "resetPassword":
      return {
        ...state,
        activeForm: "none",
        pwdPaso: "form",
        pwdForm: { resetToken: "", newPassword: "", confirmarPassword: "" },
        pwdError: "",
      };
    case "resetMfa":
      return {
        ...state,
        activeForm: "none",
        mfaPaso: "form",
        mfaForm: { password: "", bypassToken: "", totpCode: "" },
        mfaError: "",
        otpauthUrl: "",
      };
  }
}

export function SeguridadTab() {
  const [seguridad, dispatchSeguridad] = useReducer(seguridadReducer, initialSeguridadState);
  const {
    activeForm,
    pwdPaso,
    pwdForm,
    showPwd,
    showConfirm,
    pwdError,
    pwdLoading,
    mfaPaso,
    mfaForm,
    otpauthUrl,
    showMfaPwd,
    mfaError,
    mfaLoading,
  } = seguridad;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmarPassword) {
      dispatchSeguridad({ type: "patch", patch: { pwdError: "Las contraseñas no coinciden" } });
      return;
    }
    dispatchSeguridad({ type: "patch", patch: { pwdLoading: true, pwdError: "" } });
    try {
      await changeMyPassword(pwdForm.resetToken, pwdForm.newPassword, pwdForm.confirmarPassword);
      dispatchSeguridad({ type: "patch", patch: { pwdPaso: "exito" } });
    } catch (err: unknown) {
      dispatchSeguridad({ type: "patch", patch: { pwdError: err instanceof Error ? err.message : "Error al cambiar la contraseña" } });
    } finally {
      dispatchSeguridad({ type: "patch", patch: { pwdLoading: false } });
    }
  };

  const handleMfaInit = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatchSeguridad({ type: "patch", patch: { mfaLoading: true, mfaError: "" } });
    try {
      const res = await initMy2faReconfigure(mfaForm.password);
      dispatchSeguridad({ type: "patch", patch: { otpauthUrl: res.otpauth_url, mfaPaso: "qr" } });
    } catch (err: unknown) {
      dispatchSeguridad({ type: "patch", patch: { mfaError: err instanceof Error ? err.message : "Error al verificar" } });
    } finally {
      dispatchSeguridad({ type: "patch", patch: { mfaLoading: false } });
    }
  };

  const handleMfaConfirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatchSeguridad({ type: "patch", patch: { mfaLoading: true, mfaError: "" } });
    try {
      await confirmMy2faReconfigure(mfaForm.totpCode);
      dispatchSeguridad({ type: "patch", patch: { mfaPaso: "exito" } });
    } catch (err: unknown) {
      dispatchSeguridad({ type: "patch", patch: { mfaError: err instanceof Error ? err.message : "Error al confirmar" } });
    } finally {
      dispatchSeguridad({ type: "patch", patch: { mfaLoading: false } });
    }
  };

  const resetPwd = () => dispatchSeguridad({ type: "resetPassword" });
  const resetMfa = () => dispatchSeguridad({ type: "resetMfa" });

  if (activeForm === "none") {
    return (
      <div>
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground mb-1">Opciones de seguridad</p>
        <div className="divide-y divide-border">
          <button
            type="button"
            onClick={() => dispatchSeguridad({ type: "patch", patch: { activeForm: "password" } })}
            className="flex w-full items-center justify-between py-3.5 text-left hover:text-foreground transition-colors"
          >
            <div>
              <p className="text-sm font-bold text-foreground">Cambiar contraseña</p>
              <p className="text-xs text-muted-foreground mt-0.5">Requiere tu contraseña actual</p>
            </div>
            <ChevronLeft size={16} className="rotate-180 text-muted-foreground" />
          </button>
          <button
            type="button"
            onClick={() => dispatchSeguridad({ type: "patch", patch: { activeForm: "2fa" } })}
            className="flex w-full items-center justify-between py-3.5 text-left hover:text-foreground transition-colors"
          >
            <div>
              <p className="text-sm font-bold text-foreground">Configurar autenticador</p>
              <p className="text-xs text-muted-foreground mt-0.5">Re-vincular app 2FA validando tu contraseña actual</p>
            </div>
            <ChevronLeft size={16} className="rotate-180 text-muted-foreground" />
          </button>
        </div>
      </div>
    );
  }

  if (activeForm === "password") {
    return (
      <div className="space-y-4">
        <button type="button" onClick={resetPwd} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft size={14} /> Volver
        </button>
        {pwdPaso === "exito" ? (
          <div className="py-4 text-center space-y-3">
            <p className="font-bold text-primary">Contraseña actualizada correctamente</p>
            <button type="button" onClick={resetPwd} className="text-xs text-primary underline">Volver a seguridad</button>
          </div>
        ) : (
          <form onSubmit={handleChangePassword} className="space-y-3">
            <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Cambiar contraseña</p>
            <div>
              <label className="block text-xs text-muted-foreground mb-1" htmlFor="profile-1">Contraseña actual</label>
              <input id="profile-1" className={inp} type="password" placeholder="Tu contraseña actual"
                value={pwdForm.resetToken} onChange={(e) => dispatchSeguridad({ type: "patchPwdForm", patch: { resetToken: e.target.value } })}
                required />
            </div>
            <div className="relative">
              <input className={inp + " pr-10"} type={showPwd ? "text" : "password"} placeholder="Nueva contraseña"
                aria-label="Nueva contraseña"
                value={pwdForm.newPassword} onChange={(e) => dispatchSeguridad({ type: "patchPwdForm", patch: { newPassword: e.target.value } })} required />
              <button aria-label="Mostrar u ocultar nueva contraseña" type="button" onClick={() => dispatchSeguridad({ type: "patch", patch: { showPwd: !showPwd } })}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <div className="relative">
              <input className={inp + " pr-10"} type={showConfirm ? "text" : "password"} placeholder="Confirmar nueva contraseña"
                aria-label="Confirmar nueva contraseña"
                value={pwdForm.confirmarPassword} onChange={(e) => dispatchSeguridad({ type: "patchPwdForm", patch: { confirmarPassword: e.target.value } })} required />
              <button aria-label="Mostrar u ocultar confirmación de contraseña" type="button" onClick={() => dispatchSeguridad({ type: "patch", patch: { showConfirm: !showConfirm } })}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            {pwdError && <p className="text-xs text-destructive">{pwdError}</p>}
            <button type="submit" disabled={pwdLoading}
              className={primaryAction}>
              {pwdLoading ? "Procesando..." : "Cambiar contraseña"}
            </button>
          </form>
        )}
      </div>
    );
  }

  // 2FA
  return (
    <div className="space-y-4">
      <button type="button" onClick={resetMfa} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
        <ChevronLeft size={14} /> Volver
      </button>
      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Configurar autenticador 2FA</p>

      {mfaPaso === "form" && (
        <form onSubmit={handleMfaInit} className="space-y-3">
          <div className="relative">
            <input className={inp + " pr-10"} type={showMfaPwd ? "text" : "password"} placeholder="Contraseña actual"
              aria-label="Contraseña actual"
              value={mfaForm.password} onChange={(e) => dispatchSeguridad({ type: "patchMfaForm", patch: { password: e.target.value } })} required />
            <button aria-label="Mostrar u ocultar contraseña actual" type="button" onClick={() => dispatchSeguridad({ type: "patch", patch: { showMfaPwd: !showMfaPwd } })}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {showMfaPwd ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {mfaError && <p className="text-xs text-destructive">{mfaError}</p>}
          <button type="submit" disabled={mfaLoading}
            className={primaryAction}>
            {mfaLoading ? "Verificando..." : "Continuar"}
          </button>
        </form>
      )}

      {mfaPaso === "qr" && (
        <div className="space-y-4 text-center">
          <p className="text-sm text-foreground">Escanea este código en tu app de autenticación (Google Authenticator, Authy, etc.)</p>
          <div className="flex justify-center">
            <div className="rounded-xl border border-border bg-card p-4">
              <QRCode value={otpauthUrl} size={160} />
            </div>
          </div>
          <button type="button" onClick={() => dispatchSeguridad({ type: "patch", patch: { mfaError: "", mfaPaso: "confirmar" } })}
            className={primaryAction}>
            Ya escaneé el código
          </button>
        </div>
      )}

      {mfaPaso === "confirmar" && (
        <form onSubmit={handleMfaConfirmar} className="space-y-3">
          <p className="text-sm text-foreground">Ingresa el código de 6 dígitos de tu nueva app de autenticación.</p>
          <input className={inp} type="text" placeholder="Código de 6 dígitos"
            aria-label="Código de 6 dígitos"
            value={mfaForm.totpCode}
            onChange={(e) => dispatchSeguridad({ type: "patchMfaForm", patch: { totpCode: e.target.value.replace(/\D/g, "").slice(0, 6) } })}
            required maxLength={6} />
          {mfaError && <p className="text-xs text-destructive">{mfaError}</p>}
          <button type="submit" disabled={mfaLoading}
            className={primaryAction}>
            {mfaLoading ? "Confirmando..." : "Confirmar"}
          </button>
          <button type="button" onClick={() => dispatchSeguridad({ type: "patch", patch: { mfaPaso: "qr" } })}
            className="w-full text-center text-xs text-muted-foreground hover:text-foreground underline transition-colors">
            Volver al código QR
          </button>
        </form>
      )}

      {mfaPaso === "exito" && (
        <div className="py-4 text-center space-y-3">
          <p className="font-bold text-primary">Autenticador configurado correctamente</p>
          <button type="button" onClick={resetMfa} className="text-xs text-primary underline">Volver a seguridad</button>
        </div>
      )}
    </div>
  );
}
