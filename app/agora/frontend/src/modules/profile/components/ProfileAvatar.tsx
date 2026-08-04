import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";

export function ProfileAvatar({
  nombre,
  username,
  photoUrl,
  onPhotoSelect,
  onRemove,
  uploading,
}: {
  nombre: string | null;
  username: string;
  photoUrl: string | null;
  onPhotoSelect: (file: File) => void;
  onRemove: () => void;
  uploading: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState("");

  const initials = ((nombre ?? username ?? "?")[0] ?? "U").toUpperCase();

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError("");
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (Math.abs(img.naturalWidth - img.naturalHeight) > 10) {
        setPhotoError("La imagen debe ser cuadrada (1:1). Recórtala antes de subir.");
        return;
      }
      onPhotoSelect(file);
    };
    img.src = url;
    e.target.value = "";
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-primary bg-primary/10">
          {uploading ? (
            <span className="text-xs text-muted-foreground">...</span>
          ) : photoUrl ? (
            <img src={photoUrl} alt="Foto de perfil" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <span className="text-2xl font-black text-primary">{initials}</span>
          )}
        </div>
        <button aria-label="Cambiar foto de perfil"
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          title="Cambiar foto"
          className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-primary bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-40 transition-colors"
        >
          <Camera size={13} />
        </button>
        {photoUrl && !uploading && (
          <button aria-label="Quitar foto"
            type="button"
            onClick={onRemove}
            title="Quitar foto"
            className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={10} />
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFile} />
      {photoError && <p className="max-w-[200px] text-center text-xs text-destructive">{photoError}</p>}
    </div>
  );
}
