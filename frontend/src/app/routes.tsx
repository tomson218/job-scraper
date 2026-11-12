// Trasy aplikacji (React Router). Te same trasy używa main.tsx (przeglądarka) i testy (createMemoryRouter).
import { Navigate, type RouteObject } from "react-router";
import { AppLayout } from "@/app/AppLayout";
import { NotFoundPage } from "@/app/NotFoundPage";
import { CvPage } from "@/features/cv/pages/CvPage";
import { OffersPage } from "@/features/offers/pages/OffersPage";
import { SettingsPage } from "@/features/settings/pages/SettingsPage";

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/offers/active" replace /> },
      { path: "offers", element: <Navigate to="/offers/active" replace /> },
      /** :tab = fresh | active | starred | interesting | applied | rejected | hidden | all; filtry i strona w ?query */
      { path: "offers/:tab", element: <OffersPage /> },
      { path: "cv", element: <CvPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
