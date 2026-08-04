import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useSession } from "@/context/SessionContext";
import { getMe, logoutSession, removePhoto, uploadPhoto } from "@/services/profileService";
import { useProfilePhoto } from "@/context/ProfilePhotoContext";
import { paths } from "@/routing";
import { ProfileAvatar } from "./components/ProfileAvatar";
import { DatosTab } from "./components/DatosTab";
import { PermisosTab } from "./components/PermisosTab";
import { SeguridadTab } from "./components/SeguridadTab";
import { AparienciaTab } from "./components/AparienciaTab";
import { getErrorMessage, PROFILE_TABS, type Tab } from "./shared";
import { LoadingState } from "@/components/LoadingState";

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user: tokenData, clear } = useSession();
  const { data: profile = null, isLoading: loading } = useQuery({
    queryKey: ["profile", "me"],
    queryFn: getMe,
  });
  const [activeTab, setActiveTab] = useState<Tab>("datos");
  const { photoUrl, setPhotoUrl } = useProfilePhoto();
  const [uploading, setUploading] = useState(false);
  const [photoActionError, setPhotoActionError] = useState("");

  const handleLogout = async () => {
    await logoutSession();
    clear();
    navigate(paths.login, { replace: true });
  };

  const handlePhotoSelect = async (file: File) => {
    setUploading(true);
    setPhotoActionError("");
    try {
      const url = await uploadPhoto(file);
      setPhotoUrl(url);
    } catch (err: unknown) {
      const message = getErrorMessage(err, "No se pudo subir la foto de perfil");
      console.error("Error subiendo foto:", message);
      setPhotoActionError(message);
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = async () => {
    setUploading(true);
    setPhotoActionError("");
    try {
      await removePhoto();
      setPhotoUrl(null);
    } catch (err: unknown) {
      setPhotoActionError(getErrorMessage(err, "No se pudo quitar la foto de perfil"));
    } finally {
      setUploading(false);
    }
  };

  const displayName = profile
    ? [profile.nombre, profile.apellido].filter(Boolean).join(" ") || profile.username
    : tokenData?.nombre || tokenData?.username || "Usuario";

  return (
    <div className="mx-auto max-w-lg space-y-4">
      {/* Cabecera */}
      <div className="rounded-2xl border border-border bg-card p-6 flex flex-col items-center gap-3 text-center">
        <ProfileAvatar
          nombre={profile?.nombre ?? tokenData?.nombre ?? null}
          username={profile?.username ?? tokenData?.username ?? "?"}
          photoUrl={photoUrl}
          onPhotoSelect={handlePhotoSelect}
          onRemove={handleRemovePhoto}
          uploading={uploading}
        />
        {photoActionError && (
          <p className="max-w-[260px] text-center text-xs text-destructive">{photoActionError}</p>
        )}
        <div>
          <h1 className="text-xl font-black text-foreground">{displayName}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{profile?.email ?? tokenData?.email ?? ""}</p>
          <p className="text-xs text-primary font-bold uppercase tracking-[0.18em] mt-1 capitalize">{profile?.rol ?? tokenData?.rol ?? ""}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="flex border-b border-border">
          {PROFILE_TABS.map(({ key, label, Icon }) => (
            <button
              type="button"
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-3 text-xs font-bold uppercase tracking-[0.16em] border-b-2 -mb-px transition-all ${
                activeTab === key
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {loading ? (
            <LoadingState className="py-6 text-center text-sm text-muted-foreground" />
          ) : activeTab === "datos" && profile ? (
            <DatosTab profile={profile} />
          ) : activeTab === "permisos" ? (
            <PermisosTab rol={tokenData?.rol ?? "—"} />
          ) : activeTab === "seguridad" ? (
            <SeguridadTab />
          ) : activeTab === "apariencia" ? (
            <AparienciaTab />
          ) : null}
        </div>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={handleLogout}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 py-3.5 text-sm font-bold text-muted-foreground hover:text-foreground transition-all"
      >
        <LogOut size={16} />
        Cerrar sesión
      </button>
    </div>
  );
}
