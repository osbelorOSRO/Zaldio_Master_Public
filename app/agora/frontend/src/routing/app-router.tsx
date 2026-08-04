import React from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import BaseLayout from "@/modules/tenant/layout/BaseLayout";
import MasterLayout from "@/modules/master/layouts/MasterLayout";
import { ROUTES } from "./registry";
import { getLegacyRedirects } from "./derived";
import { paths } from "./paths";
import { routeComponents } from "./route-components";
import { renderRoutePage } from "./render-route-page";

type RouterChild = { path: string; element: React.ReactElement };

function collectRoutesByScope(
  scope: "public" | "tenant" | "master",
  buildElement: (route: (typeof ROUTES)[number]) => React.ReactElement,
): RouterChild[] {
  const routes: RouterChild[] = [];
  for (const route of ROUTES) {
    if (route.scope !== scope || route.legacy) continue;
    routes.push({ path: route.path, element: buildElement(route) });
  }
  return routes;
}

const publicRoutes = collectRoutesByScope("public", (route) =>
  React.createElement(routeComponents[route.path]),
);

const tenantRoutes = collectRoutesByScope("tenant", (route) => renderRoutePage(route, true));

const masterRoutes = collectRoutesByScope("master", (route) => renderRoutePage(route, false));

const legacyRoutes = getLegacyRedirects().map(({ path, redirectTarget }) => ({
  path,
  element: <Navigate to={redirectTarget} replace />,
}));

export const router = createBrowserRouter([
  ...publicRoutes,
  {
    element: (
      <ProtectedRoute requiredAppScope="tenant" redirectTo={paths.masterHome}>
        <BaseLayout />
      </ProtectedRoute>
    ),
    children: tenantRoutes,
  },
  {
    element: (
      <ProtectedRoute
        requiredFeature="superadmin"
        requiredAppScope="master"
        redirectTo={paths.login}
      >
        <MasterLayout />
      </ProtectedRoute>
    ),
    children: masterRoutes,
  },
  ...legacyRoutes,
]);
