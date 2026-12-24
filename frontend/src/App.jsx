import React, { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/lib/AuthContext'
import ProtectedRoute from '@/lib/ProtectedRoute'
import { GoogleOAuthProvider } from '@react-oauth/google'

// Lazy loaded components
const Home = lazy(() => import('@/pages/Home'))
const Rooms = lazy(() => import('@/pages/Rooms'))
const RoomDetail = lazy(() => import('@/pages/RoomDetail'))
const AdminDashboard = lazy(() => import('@/pages/AdminDashboard'))
const Contact = lazy(() => import('@/pages/Contact'))
const Offers = lazy(() => import('@/pages/Offers'))
const FAQ = lazy(() => import('@/pages/FAQ'))
const Booking = lazy(() => import('@/pages/Booking'))
const BookingConfirmed = lazy(() => import('@/pages/BookingConfirmed'))
const MyBookings = lazy(() => import('@/pages/MyBookings'))
const Banquet = lazy(() => import('@/pages/Banquet'))
const Gallery = lazy(() => import('@/pages/Gallery'))
const About = lazy(() => import('@/pages/About'))
const AdminLogin = lazy(() => import('@/pages/AdminLogin'))
const SuperAdminLogin = lazy(() => import('@/pages/SuperAdminLogin'))
const FoodMenu = lazy(() => import('@/pages/FoodMenu'))
const PrivacyPolicy = lazy(() => import('@/pages/PrivacyPolicy'))
const TermsAndConditions = lazy(() => import('@/pages/TermsAndConditions'))
const RefundPolicy = lazy(() => import('@/pages/RefundPolicy'))
const DemoStart = lazy(() => import('@/pages/DemoStart'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const Blog = lazy(() => import('@/pages/Blog'))
const BlogPost = lazy(() => import('@/pages/BlogPost'))
const TeamStaff = lazy(() => import('@/pages/TeamStaff'))
const TeamPrint = lazy(() => import('@/pages/TeamPrint'))
import { IS_DEMO } from '@/lib/demo'
import { countView, countContactClicks } from '@/lib/visitCount'
import WhatsAppFloat from '@/components/layout/WhatsAppFloat'

// Shown while a page's code loads: the page colour and a thin spinner, so nothing flashes.
const PageLoader = () => (
  <div className="fixed inset-0 z-[500] flex items-center justify-center bg-[#FFFDF9]" role="status" aria-label="Loading">
    <div className="h-9 w-9 rounded-full border-2 border-[#1B232B]/15 border-t-[#1B232B] animate-spin" />
  </div>
);

// Scroll restoration helper
const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    countView(pathname);
  }, [pathname]);

  useEffect(() => countContactClicks(), []);

  return null;
};

function App() {
  return (
    <GoogleOAuthProvider clientId="473199157851-81idd74itd3v99n3oqdhhd42vgpot4s4.apps.googleusercontent.com">
      <AuthProvider>
        <Router>
          {IS_DEMO && (
            <div className="fixed bottom-0 inset-x-0 z-[9999] bg-amber-400 text-slate-900 text-[11px] sm:text-xs font-black text-center py-1 px-2 pointer-events-none">
              DEMO VERSION · sample data only · resets every night at 4 AM
            </div>
          )}
          <ScrollToTop />
          <Suspense fallback={<PageLoader />}>
            <Routes>
            <Route path="/" element={IS_DEMO ? <DemoStart /> : <Home />} />
            {IS_DEMO && <Route path="/home" element={<Home />} />}
            <Route path="/rooms" element={<Rooms />} />
            <Route path="/rooms/:category" element={<RoomDetail />} />
            
            <Route path="/banquet" element={<Banquet />} />
            <Route path="/offers" element={<Offers />} />
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/booking" element={<Booking />} />
            <Route path="/booking/confirmed" element={<BookingConfirmed />} />
            <Route path="/my-bookings" element={<MyBookings />} />
            <Route path="/menu" element={<FoodMenu />} />
            <Route 
              path="/admin" 
              element={
                <ProtectedRoute adminOnly={true}>
                  <AdminDashboard portalMode="admin" />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/super-admin" 
              element={
                <ProtectedRoute superAdminOnly={true}>
                  <AdminDashboard portalMode="superadmin" />
                </ProtectedRoute>
              } 
            />
            <Route path="/admin-login" element={<AdminLogin />} />
            <Route path="/super-admin-login" element={<SuperAdminLogin />} />
            <Route path="/superadmin" element={<Navigate to="/super-admin" replace />} />
            <Route path="/superadmin-login" element={<Navigate to="/super-admin-login" replace />} />
            
            <Route path="/faq" element={<FAQ />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsAndConditions />} />
            <Route path="/refund" element={<RefundPolicy />} />
            <Route path="/refund-policy" element={<RefundPolicy />} />
            
            <Route path="/team" element={<TeamStaff />} />
            <Route path="/team/print" element={<TeamPrint />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <WhatsAppFloat />
        </Suspense>
      </Router>
    </AuthProvider>
  </GoogleOAuthProvider>
  )
}

export default App
