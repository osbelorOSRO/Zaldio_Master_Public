import React from "react";
import { Navigate } from "react-router-dom";
import { useSession } from "@/context/SessionContext";
import type { UserFeatures } from "@/services/profileService";
import { hasFeature, hasPermission } from "@/auth/access";
import { env } from "@/lib/env";
import { paths } from "@/routing";

interface ProtectedRouteProps {
  children: React.ReactElement;
  requiredFeature?: keyof UserFeatures;
  /** Permisos del JWT: basta con tener al menos uno (semántica OR). */
  requiredPermission?: string | string[];
  redirectTo?: string;
  requiredAppScope?: "tenant" | "master";
}

const ProtectedRoute = ({
  children,
  requiredFeature,
  requiredPermission,
  redirectTo = paths.home,
  requiredAppScope,
}: ProtectedRouteProps) => {
  const { user, loading } = useSession();

  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to={paths.login} replace />;
  }

  if (requiredFeature && !hasFeature(user, requiredFeature)) {
    return <Navigate to={redirectTo} replace />;
  }

  if (requiredPermission && !hasPermission(user, requiredPermission)) {
    return <Navigate to={redirectTo} replace />;
  }

  if (requiredAppScope && env.appScope !== requiredAppScope) {
    return <Navigate to={redirectTo} replace />;
  }

  return children;
};

export default ProtectedRoute;
