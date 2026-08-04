import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "react-qr-code";
import { Eye, EyeOff } from "lucide-react";
import { storage } from "@/lib/storage";
import { paths } from "@/routing";

const EscaneoQR: React.FC = () => {
  const navigate = useNavigate();
  const [secretUrl, setSecretUrl] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");

  useEffect(() => {
    const otpauthUrl = storage.getOtpUrl();
    if (!otpauthUrl) {
      navigate(paths.login);
    } else {
      setSecretUrl(otpauthUrl);
    }
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-lg">
        <h1 className="mb-4 text-xl font-bold">Escanea el código QR</h1>
        <p className="mb-6 text-muted-foreground">
          Escanea este código QR con tu app de autenticación (Google Authenticator, Authy, etc)
        </p>
        {secretUrl ? (
          <div className="mb-6 inline-block rounded-xl bg-white p-4">
            <QRCode value={secretUrl} />
          </div>
        ) : (
          <p className="text-destructive mb-6">No se encontró el código QR. Intenta registrarte nuevamente.</p>
        )}

        <div className="relative mb-4">
          <input
            type={showPassword ? "text" : "password"}
            placeholder="Contraseña (ejemplo de uso ojo)"
            aria-label="Contraseña"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            className="w-full rounded-xl border border-border bg-input p-3 text-foreground placeholder:text-muted-foreground"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 transform text-muted-foreground hover:text-foreground"
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate(paths.login)}
          className="rounded-xl bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90"
        >
          Volver al Login
        </button>
      </div>
    </div>
  );
};

export default EscaneoQR;
