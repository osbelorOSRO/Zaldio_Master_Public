import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { getPhotoUrl } from "@/services/profileService";

interface ProfilePhotoCtx {
  photoUrl: string | null;
  setPhotoUrl: (url: string | null) => void;
}

const ProfilePhotoContext = createContext<ProfilePhotoCtx>({
  photoUrl: null,
  setPhotoUrl: () => {},
});

export function ProfilePhotoProvider({ children }: { children: ReactNode }) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    getPhotoUrl().then(setPhotoUrl).catch(() => {});
  }, []);

  const value = useMemo(() => ({ photoUrl, setPhotoUrl }), [photoUrl]);

  return (
    <ProfilePhotoContext.Provider value={value}>
      {children}
    </ProfilePhotoContext.Provider>
  );
}

export function useProfilePhoto() {
  return use(ProfilePhotoContext);
}
