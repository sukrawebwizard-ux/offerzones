import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index.tsx";
import SearchPage from "./pages/SearchPage.tsx";
import OfferDetails from "./pages/OfferDetails.tsx";
import ClaimOffer from "./pages/ClaimOffer.tsx";
import ScanShop from "./pages/ScanShop.tsx";
import ShopProfile from "./pages/ShopProfile.tsx";
import Lottery from "./pages/Lottery.tsx";
import LotteryList from "./pages/LotteryList.tsx";
import ListYourShop from "./pages/ListYourShop.tsx";
import Profile from "./pages/Profile.tsx";
import Saved from "./pages/Saved.tsx";
import Notifications from "./pages/Notifications.tsx";
import ResetPassword from "./pages/ResetPassword.tsx";
import Forbidden from "./pages/Forbidden.tsx";
import NotFound from "./pages/NotFound.tsx";

import { RequireRole } from "./components/dashboard/RequireRole";

import AdminDashboard from "./pages/admin/Dashboard.tsx";
import AdminLogin from "./pages/admin/Login.tsx";
import AdminShops from "./pages/admin/Shops.tsx";
import AdminOffers from "./pages/admin/Offers.tsx";
import AdminLottery from "./pages/admin/Lottery.tsx";
import AdminUsers from "./pages/admin/Users.tsx";
import AdminAnalytics from "./pages/admin/Analytics.tsx";
import AdminReviews from "./pages/admin/Reviews.tsx";
import AdminReports from "./pages/admin/Reports.tsx";
import AdminShopApplications from "./pages/admin/ShopApplications.tsx";
import AdminNotifications from "./pages/admin/Notifications.tsx";
import AdminSettings from "./pages/admin/Settings.tsx";

import ShopDashboard from "./pages/shop/Dashboard.tsx";
import ShopOffers from "./pages/shop/Offers.tsx";
import ShopCreateOffer from "./pages/shop/CreateOffer.tsx";
import ShopReviews from "./pages/shop/Reviews.tsx";
import ShopAnalytics from "./pages/shop/Analytics.tsx";
import ShopLottery from "./pages/shop/Lottery.tsx";
import ShopProfileSettings from "./pages/shop/Profile.tsx";

const queryClient = new QueryClient();

const A = ({ children }: { children: JSX.Element }) => <RequireRole role="admin">{children}</RequireRole>;
const S = ({ children }: { children: JSX.Element }) => <RequireRole role="shop_owner">{children}</RequireRole>;
const U = ({ children }: { children: JSX.Element }) => <RequireRole role="user">{children}</RequireRole>;

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              {/* Public marketplace */}
              <Route path="/" element={<Index />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/offers/:offerId" element={<OfferDetails />} />
              <Route path="/claim-offer/:offerId/scan" element={<U><ClaimOffer /></U>} />
              <Route path="/scan-shop/:qrToken" element={<ScanShop />} />
              <Route path="/shops/:shopId" element={<ShopProfile />} />
              <Route path="/lottery" element={<LotteryList />} />
              <Route path="/lottery/:lotteryId" element={<Lottery />} />
              <Route path="/list-your-shop" element={<ListYourShop />} />
              <Route path="/saved" element={<Saved />} />
              <Route path="/notifications" element={<U><Notifications /></U>} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/signup" element={<Profile />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/403" element={<Forbidden />} />
              <Route path="/404" element={<NotFound />} />

              {/* Dashboard auth */}
              <Route path="/dash/login" element={<Navigate to="/profile?auth=signin" replace />} />
              <Route path="/oz-admin-access" element={<AdminLogin />} />

              {/* Admin console */}
              <Route path="/admin" element={<A><AdminDashboard /></A>} />
              <Route path="/admin/shops" element={<A><AdminShops /></A>} />
              <Route path="/admin/offers" element={<A><AdminOffers /></A>} />
              <Route path="/admin/lottery" element={<A><AdminLottery /></A>} />
              <Route path="/admin/users" element={<A><AdminUsers /></A>} />
              <Route path="/admin/analytics" element={<A><AdminAnalytics /></A>} />
              <Route path="/admin/reviews" element={<A><AdminReviews /></A>} />
              <Route path="/admin/reports" element={<A><AdminReports /></A>} />
              <Route path="/admin/shop-applications" element={<A><AdminShopApplications /></A>} />
              <Route path="/admin/notifications" element={<A><AdminNotifications /></A>} />
              <Route path="/admin/settings" element={<A><AdminSettings /></A>} />
              <Route path="/admin/*" element={<A><NotFound /></A>} />

              {/* Shop owner console */}
              <Route path="/shop" element={<S><ShopDashboard /></S>} />
              <Route path="/shop/offers" element={<S><ShopOffers /></S>} />
              <Route path="/shop/offers/new" element={<S><ShopCreateOffer /></S>} />
              <Route path="/shop/offers/:offerId/edit" element={<S><ShopCreateOffer /></S>} />
              <Route path="/shop/reviews" element={<S><ShopReviews /></S>} />
              <Route path="/shop/analytics" element={<S><ShopAnalytics /></S>} />
              <Route path="/shop/lottery" element={<S><ShopLottery /></S>} />
              <Route path="/shop/profile" element={<S><ShopProfileSettings /></S>} />
              <Route path="/shop/*" element={<S><NotFound /></S>} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
