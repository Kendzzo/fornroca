import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { LanguageProvider } from "@/contexts/LanguageContext";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { lazy, Suspense } from "react";
const Treballadors = lazy(() => import("./pages/Treballadors"));
const Pedidos = lazy(() => import("./pages/Pedidos"));
const OrdersRecovery = lazy(() => import("./orders/AuthScreens").then(module => ({ default: module.OrdersRecovery })));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <LanguageProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/treballadors" element={<Suspense fallback={<p role="status">Cargando…</p>}><Treballadors /></Suspense>} />
            <Route path="/pedidos/recuperar" element={<Suspense fallback={<p role="status">Cargando…</p>}><OrdersRecovery /></Suspense>} />
            <Route path="/pedidos/*" element={<Suspense fallback={<p role="status">Cargando…</p>}><Pedidos /></Suspense>} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </LanguageProvider>
  </QueryClientProvider>
);

export default App;
