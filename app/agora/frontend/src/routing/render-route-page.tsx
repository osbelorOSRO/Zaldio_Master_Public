import React from "react";
import type { RouteDefinition } from "./types";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import ProtectedRoute from "@/components/ProtectedRoute";
import { routeComponents } from "./route-components";

export function renderRoutePage(
  route: RouteDefinition,
  applyInnerGuard: boolean,
): React.ReactElement {
  const Component = routeComponents[route.path];
  const element = (
    <ErrorBoundary variant="section">
      <Component />
    </ErrorBoundary>
  );

  if (applyInnerGuard && (route.access.feature || route.access.permission)) {
    return (
      <ProtectedRoute
        requiredFeature={route.access.feature ?? undefined}
        requiredPermission={route.access.permission ?? undefined}
        redirectTo={route.access.redirectTo ?? undefined}
      >
        {element}
      </ProtectedRoute>
    );
  }

  return element;
}
