import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { AppShell } from "@/components/layout/AppShell";
import { FullPageLoader, AdminRoute, ProtectedRoute } from "@/components/layout/guards";
import { PublicLayout } from "@/components/layout/PublicLayout";

const Landing = lazy(() => import("@/pages/public/Landing"));
const Login = lazy(() => import("@/pages/public/Login"));
const Register = lazy(() => import("@/pages/public/Register"));
const ForgotPassword = lazy(() => import("@/pages/public/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/public/ResetPassword"));
const NotFound = lazy(() => import("@/pages/public/NotFound"));

const Dashboard = lazy(() => import("@/pages/app/Dashboard"));
const Chat = lazy(() => import("@/pages/app/Chat"));
const Symptoms = lazy(() => import("@/pages/app/Symptoms"));
const Diseases = lazy(() => import("@/pages/app/Diseases"));
const DiseaseDetailPage = lazy(() => import("@/pages/app/DiseaseDetail"));
const Documents = lazy(() => import("@/pages/app/Documents"));
const DocumentDetailPage = lazy(() => import("@/pages/app/DocumentDetail"));
const HealthRecords = lazy(() => import("@/pages/app/HealthRecords"));
const SettingsPage = lazy(() => import("@/pages/app/Settings"));

const AdminOverview = lazy(() => import("@/pages/admin/AdminOverview"));
const AdminUsers = lazy(() => import("@/pages/admin/AdminUsers"));
const AdminDiseases = lazy(() => import("@/pages/admin/AdminDiseases"));
const AdminKnowledge = lazy(() => import("@/pages/admin/AdminKnowledge"));
const AdminFeedback = lazy(() => import("@/pages/admin/AdminFeedback"));
const AdminMonitoring = lazy(() => import("@/pages/admin/AdminMonitoring"));

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Landing />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="app" element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="chat" element={<Chat />} />
          <Route path="chat/:conversationId" element={<Chat />} />
          <Route path="symptoms" element={<Symptoms />} />
          <Route path="diseases" element={<Diseases />} />
          <Route path="diseases/:slug" element={<DiseaseDetailPage />} />
          <Route path="documents" element={<Documents />} />
          <Route path="documents/:documentId" element={<DocumentDetailPage />} />
          <Route path="health-records" element={<HealthRecords />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="notifications" element={<Navigate to="/app" replace />} />
          <Route element={<AdminRoute />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<AdminOverview />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="diseases" element={<AdminDiseases />} />
              <Route path="knowledge" element={<AdminKnowledge />} />
              <Route path="feedback" element={<AdminFeedback />} />
              <Route path="monitoring" element={<AdminMonitoring />} />
            </Route>
          </Route>
        </Route>
      </Route>

      <Route
        path="*"
        element={
          <Suspense fallback={<FullPageLoader />}>
            <NotFound />
          </Suspense>
        }
      />
    </Routes>
  );
}
