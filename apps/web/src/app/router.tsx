import { createBrowserRouter, Navigate, useParams, type RouteObject } from 'react-router';
import { LoadingSkeleton, Skeleton } from '@/components/ui';
import { AppLayout } from '@/components/layout/AppLayout';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { RequireCapability } from '@/components/layout/RequireCapability';
import { AuditPage } from '@/features/audit/AuditPage';
import { CatalogsPage } from '@/features/catalogs/CatalogsPage';
import { EmployeeDetailPage } from '@/features/employees/EmployeeDetailPage';
import { EmployeesPage } from '@/features/employees/EmployeesPage';
import { NewEmployeePage } from '@/features/employees/NewEmployeePage';
import { FleetsPage } from '@/features/fleets/FleetsPage';
import { NewPartPage } from '@/features/parts/NewPartPage';
import { PartDetailPage } from '@/features/parts/PartDetailPage';
import { PartsPage } from '@/features/parts/PartsPage';
import { InventoryPage, InventoryPartPage } from '@/features/purchases/InventoryPages';
import { NewPurchasePage } from '@/features/purchases/NewPurchasePage';
import { PurchaseDetailPage } from '@/features/purchases/PurchaseDetailPage';
import { PurchasesPage } from '@/features/purchases/PurchasesPage';
import { DiagnosesPage, NewDiagnosisPage } from '@/features/workshop/DiagnosesPages';
import { DiagnosisDetailPage } from '@/features/workshop/DiagnosisDetailPage';
import { WorkOrderDetailPage } from '@/features/workshop/WorkOrderDetailPage';
import { NewWorkOrderPage, WorkOrdersPage } from '@/features/workshop/WorkOrdersPages';
import { NewSupplierPage } from '@/features/suppliers/NewSupplierPage';
import { SupplierDetailPage } from '@/features/suppliers/SupplierDetailPage';
import { SuppliersPage } from '@/features/suppliers/SuppliersPage';
import { VehicleDetailPage } from '@/features/vehicles/VehicleDetailPage';
import { UsersPage } from '@/features/users/UsersPage';
import { VehiclesPage } from '@/features/vehicles/VehiclesPage';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import {
  AUDIT_PATH,
  CATALOGS_PATH,
  DIAGNOSES_PATH,
  EMPLOYEES_PATH,
  NEW_DIAGNOSIS_PATH,
  NEW_WORK_ORDER_PATH,
  WORK_ORDERS_PATH,
  fleetVehiclesPath,
  NEW_EMPLOYEE_PATH,
  NEW_PART_PATH,
  NEW_SUPPLIER_PATH,
  PARTS_PATH,
  INVENTORY_PATH,
  NEW_PURCHASE_PATH,
  PURCHASES_PATH,
  SUPPLIERS_PATH,
  USERS_PATH,
} from './paths';

// Dev-only style guide. The import() lives inside the DEV branch so the bundler drops it
// (and the whole chunk) from production builds.
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: '/diseno',
        lazy: async () => ({ Component: (await import('@/pages/design/DesignPage')).default }),
        hydrateFallbackElement: (
          <LoadingSkeleton className="m-10">
            <Skeleton className="h-10 w-64" />
          </LoadingSkeleton>
        ),
      },
    ]
  : [];

/** Old link shape /flotas/:fleetId → /flotas/:fleetId/vehiculos. */
function FleetRedirect() {
  const { fleetId = '' } = useParams();
  return <Navigate to={fleetVehiclesPath(fleetId)} replace />;
}

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/flotas', element: <FleetsPage /> },
      { path: '/flotas/:fleetId', element: <FleetRedirect /> },
      { path: '/flotas/:fleetId/vehiculos', element: <VehiclesPage /> },
      { path: '/vehiculos/:vehicleId', element: <VehicleDetailPage /> },
      { path: EMPLOYEES_PATH, element: <EmployeesPage /> },
      {
        path: NEW_EMPLOYEE_PATH,
        element: (
          <RequireCapability capability="employees.manage">
            <NewEmployeePage />
          </RequireCapability>
        ),
      },
      { path: '/empleados/:employeeId', element: <EmployeeDetailPage /> },
      { path: CATALOGS_PATH, element: <CatalogsPage /> },
      { path: PARTS_PATH, element: <PartsPage /> },
      {
        path: NEW_PART_PATH,
        element: (
          <RequireCapability capability="parts.create">
            <NewPartPage />
          </RequireCapability>
        ),
      },
      { path: '/repuestos/:partId', element: <PartDetailPage /> },
      { path: SUPPLIERS_PATH, element: <SuppliersPage /> },
      {
        path: NEW_SUPPLIER_PATH,
        element: (
          <RequireCapability capability="suppliers.manage">
            <NewSupplierPage />
          </RequireCapability>
        ),
      },
      { path: '/proveedores/:supplierId', element: <SupplierDetailPage /> },
      { path: PURCHASES_PATH, element: <PurchasesPage /> },
      {
        path: NEW_PURCHASE_PATH,
        element: (
          <RequireCapability capability="purchases.create">
            <NewPurchasePage />
          </RequireCapability>
        ),
      },
      { path: '/compras/:purchaseId', element: <PurchaseDetailPage /> },
      { path: DIAGNOSES_PATH, element: <DiagnosesPage /> },
      {
        path: NEW_DIAGNOSIS_PATH,
        element: (
          <RequireCapability capability="diagnoses.create">
            <NewDiagnosisPage />
          </RequireCapability>
        ),
      },
      { path: '/diagnosticos/:diagnosisId', element: <DiagnosisDetailPage /> },
      { path: WORK_ORDERS_PATH, element: <WorkOrdersPage /> },
      {
        path: NEW_WORK_ORDER_PATH,
        element: (
          <RequireCapability capability="workorders.create">
            <NewWorkOrderPage />
          </RequireCapability>
        ),
      },
      { path: '/ordenes-de-trabajo/:workOrderId', element: <WorkOrderDetailPage /> },
      { path: INVENTORY_PATH, element: <InventoryPage /> },
      { path: '/inventario/:partId', element: <InventoryPartPage /> },
      {
        path: AUDIT_PATH,
        element: (
          <RequireCapability capability="audit.read">
            <AuditPage />
          </RequireCapability>
        ),
      },
      {
        path: USERS_PATH,
        element: (
          <RequireCapability capability="users.manage">
            <UsersPage />
          </RequireCapability>
        ),
      },
    ],
  },
  ...devRoutes,
  { path: '*', element: <NotFoundPage /> },
]);
