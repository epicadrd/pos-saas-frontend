import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Success from "./pages/Success";
import Cancel from "./pages/Cancel";
import ProtectedRoute from "./components/ProtectedRoute";
import SaaSLayout from "./components/SaaSLayout";
import Inventory from "./pages/modules/Inventory";
import Invoices from "./pages/modules/Invoices";
import Quotes from "./pages/modules/Quotes";
import Customers from "./pages/modules/Customers";
import CustomerProfile from "./pages/modules/CustomerProfile";
import Receipts from "./pages/modules/Receipts";
import PurchaseOrders from "./pages/modules/PurchaseOrders";
import PaymentHistory from "./pages/modules/PaymentHistory";
import FiscalNotes from "./pages/modules/FiscalNotes";
import InvoiceCustomization from "./pages/modules/InvoiceCustomization";
import InvoicePreferences from "./pages/modules/InvoicePreferences";
import InvoiceNumbering from "./pages/modules/InvoiceNumbering";
import Suppliers from "./pages/modules/Suppliers";
import DeliveryNotes from "./pages/modules/DeliveryNotes";
import UsersManagement from "./pages/modules/UsersManagement";
import RoleRoute from "./components/RoleRoute";
import ActivityLog from "./pages/modules/ActivityLog";
import VerifyEmail from "./pages/VerifyEmail";
import SelectPlan from "./pages/SelectPlan";
import SubscriptionRoute from "./components/SubscriptionRoute";
import Billing from "./pages/modules/Billing";
import SubscriptionRequired from "./pages/SubscriptionRequired";
import AccountingSummary from "./pages/modules/AccountingSummary";
import Expenses from "./pages/modules/Expenses";
import PurchaseVouchers from "./pages/modules/PurchaseVouchers";
import Reports from "./pages/modules/Reports";
import SalesReports from "./pages/modules/SalesReports";
import Legal from "./pages/Legal";
import AccountsReceivable from "./pages/modules/AccountsReceivable";
import AccountsPayable from "./pages/modules/AccountsPayable";
import AccountSettings from "./pages/modules/AccountSettings";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import InventoryCount from "./pages/modules/InventoryCount";
import ProductCatalog from "./pages/modules/ProductCatalog";
import CatalogPublic from "./pages/CatalogPublic";
import POS from "./pages/modules/POS";
import CashRegisters from "./pages/modules/CashRegisters";
import PosSales from "./pages/modules/PosSales";
import CashSessionReports from "./pages/modules/CashSessionReports";


function App() {
  

  return (
    <>
      

      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" />} />

        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Register />} />
        <Route path="/registro-prueba" element={<Register trial />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/verificar-correo/:token" element={<VerifyEmail />} />
        <Route
          path="/seleccionar-plan"
          element={
            <ProtectedRoute>
              <SelectPlan />
            </ProtectedRoute>
          }
        />
        <Route
          path="/suscripcion-requerida"
          element={
            <ProtectedRoute>
              <SubscriptionRequired />
            </ProtectedRoute>
          }
        />
        <Route path="/catalogo/:token" element={<CatalogPublic />} />
        <Route path="/legal" element={<Legal />} />
        <Route path="/legal/:slug" element={<Legal />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <SubscriptionRoute>
                <SaaSLayout />
              </SubscriptionRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="facturacion" element={<Invoices />} />
          <Route path="facturacion/historial-pagos" element={<PaymentHistory />} />
          <Route path="facturacion/notas" element={<FiscalNotes />} />
          <Route path="cotizaciones" element={<Quotes />} />
          <Route path="clientes" element={<Customers />} />
          <Route path="clientes/:id" element={<CustomerProfile />} />
          <Route path="facturacion/personalizacion" element={<InvoiceCustomization />} />
          <Route path="facturacion/preferencias" element={<InvoicePreferences />} />
          <Route path="facturacion/numeracion" element={<InvoiceNumbering />} />
          <Route path="activity-log" element={<ActivityLog />} />

          <Route
            path="usuarios"
            element={
              <RoleRoute allowedRoles={["master"]}>
                <UsersManagement />
              </RoleRoute>
            }
          />

          <Route
            path="facturacion/billing"
            element={
              <RoleRoute allowedRoles={["master"]}>
                <Billing />
              </RoleRoute>
            }
          />

          <Route
            path="inventario"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <Inventory />
              </RoleRoute>
            }
          />

          <Route
            path="conduces"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <DeliveryNotes />
              </RoleRoute>
            }
          />

          <Route
            path="recibos"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <Receipts />
              </RoleRoute>
            }
          />

          <Route
            path="ordenes-compra"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <PurchaseOrders />
              </RoleRoute>
            }
          />

          <Route
            path="proveedores"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <Suppliers />
              </RoleRoute>
            }
          />

          <Route
            path="contabilidad"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <AccountingSummary />
              </RoleRoute>
            }
          />

          <Route
            path="contabilidad/gastos"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <Expenses />
              </RoleRoute>
            }
          />

          <Route
            path="contabilidad/gastos/compras"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <PurchaseVouchers />
              </RoleRoute>
            }
          />

          <Route
            path="contabilidad/reportes"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <Reports />
              </RoleRoute>
            }
          />

          <Route
            path="contabilidad/reportes/ventas"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <SalesReports />
              </RoleRoute>
            }
          />

          <Route
            path="contabilidad/cuentas-por-cobrar"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <AccountsReceivable />
              </RoleRoute>
            }
          />

          <Route
            path="contabilidad/cuentas-por-pagar"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <AccountsPayable />
              </RoleRoute>
            }
          />

          <Route
            path="configuracion/cuenta"
            element={
              <RoleRoute allowedRoles={["master"]}>
                <AccountSettings />
              </RoleRoute>
            }
          />

          <Route
            path="conteo-inventario"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <InventoryCount />
              </RoleRoute>
            }
          />

          <Route
            path="catalogo"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <ProductCatalog />
              </RoleRoute>
            }
          />

          <Route
            path="pos"
            element={
              <RoleRoute allowedRoles={["master", "admin", "employee"]}>
                <POS />
              </RoleRoute>
            }
          />

          <Route
            path="pos/cajas"
            element={
              <RoleRoute allowedRoles={["master"]}>
                <CashRegisters />
              </RoleRoute>
            }
          />

          <Route
            path="pos/ventas"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <PosSales />
              </RoleRoute>
            }
          />

          <Route
            path="pos/cierres"
            element={
              <RoleRoute allowedRoles={["master", "admin"]}>
                <CashSessionReports />
              </RoleRoute>
            }
          />
        </Route>

        <Route path="/success" element={<Success />} />
        <Route path="/cancel" element={<Cancel />} />
      </Routes>
    </>
  );
}

export default App;