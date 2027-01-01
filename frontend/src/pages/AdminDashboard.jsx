import { useStaffAccess, dayText, timeText } from '@/lib/useStaffAccess';
import React, { useState, useEffect } from 'react';
import { useLocation, Link } from 'react-router-dom';
import axios from 'axios';
import config from '../config';
import { useAuth } from '@/lib/AuthContext';
import { Image as ImageIcon, Bed, LogOut, Home, Star, MessageSquare, ShieldCheck, FileEdit, Newspaper, BarChart3 } from 'lucide-react';
import RoomManagement from '@/components/admin/RoomManagement';
import BanquetManagement from '@/components/admin/BanquetManagement';

import OfferManagement from '@/components/admin/OfferManagement';
import InventoryManagement from '@/components/admin/InventoryManagement';
import RoomAvailability from '@/components/admin/RoomAvailability';
import FrontDeskManagement from '@/components/admin/FrontDeskManagement';
import FinanceManagement from '@/components/admin/FinanceManagement';
import StockInventory from '@/components/admin/StockInventory';
import BookingEmailLink from '@/components/admin/BookingEmailLink';
import GuestReviews from '@/components/admin/GuestReviews';
import ChangePassword from '@/components/admin/ChangePassword';
import ReelManagement from '@/components/admin/ReelManagement';
import FoodMenuManagement from '@/components/admin/FoodMenuManagement';
import PostManagement from '@/components/admin/PostManagement';
import BlogManagement from '@/components/admin/BlogManagement';
import SiteVisitors from '@/components/admin/SiteVisitors';
import FrontDeskAnalytics from '@/components/admin/FrontDeskAnalytics';
import AmendmentsManagement from '@/components/admin/AmendmentsManagement';
import PaytmCrossCheck from '@/components/admin/PaytmCrossCheck';
import StaffTeam from '@/components/admin/StaffTeam';
import SmartPricing from '@/components/admin/SmartPricing';
import { socket } from '@/lib/socket';
import { Tag, Calendar, Gauge, Users, IndianRupee, Film, Utensils, Camera, TrendingUp, Menu, X as CloseIcon, Package, Mail, MessageSquareWarning } from 'lucide-react';

const AdminDashboard = ({ portalMode }) => {
  const { user: authUser, logout, isSuperAdmin: authIsSuperAdmin } = useAuth();
  const location = useLocation();

  let localUser = null;
  try {
    const stored = localStorage.getItem('user');
    if (stored) localUser = JSON.parse(stored);
  } catch (e) {}

  const user = authUser || localUser;
  const isSuperUser = user?.role === 'superadmin' || user?.isSuperAdmin === true || authIsSuperAdmin;

  // Strict route differentiation:
  // When at /super-admin and user has superadmin credentials => isSuperAdminView is true.
  // When at /admin, isSuperAdminView is STRICTLY false, preserving the clean Staff Admin experience.
  const isSuperAdminRoute = portalMode === 'superadmin' || location.pathname.startsWith('/super-admin');
  const isSuperAdminView = isSuperAdminRoute && isSuperUser;
  const staffAccess = useStaffAccess(!isSuperAdminView);

  const [activeTab, setActiveTab] = useState('hero'); // 'hero', 'rooms', or 'banquet'
  // Mobile: the side menu slides in from the left
  const [navOpen, setNavOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const goTab = (tab) => { setActiveTab(tab); setNavOpen(false); };
  const TAB_LABELS = { hero: 'Hero Slider', rooms: 'Room Management', banquet: 'Banquet & Events', offers: 'Special Offers', bookings: 'Front Desk', analytics: 'Front Desk Analytics', inventory: 'Inventory Calendar', finance: 'Finance Audit', paytm: 'Paytm Cross-Check', team: 'Staff Team', stock: 'Stock Inventory', mail: 'Booking Email', greviews: 'Guest Reviews', amendments: 'Amendments', reels: 'Video Reels', menu: 'Food Menu', posts: 'Posts' };
  const [images, setImages] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const [activeAmendmentsCount, setActiveAmendmentsCount] = useState(0);

  const API_HERO = `${config.API_URL}/api/hero-images`;

  const fetchAmendmentsCount = async () => {
    try {
      const res = await axios.get(`${config.API_URL}/api/amendments?status=active`);
      setActiveAmendmentsCount(res.data.length);
    } catch (err) {
      console.error('Error fetching active amendments count:', err);
    }
  };

  useEffect(() => {
    fetchImages();
    fetchAmendmentsCount();

    socket.on('amendment_created', fetchAmendmentsCount);
    socket.on('amendment_updated', fetchAmendmentsCount);
    socket.on('finance_updated', fetchAmendmentsCount);

    return () => {
      socket.off('amendment_created', fetchAmendmentsCount);
      socket.off('amendment_updated', fetchAmendmentsCount);
      socket.off('finance_updated', fetchAmendmentsCount);
    };
  }, []);

  useEffect(() => {
    if (!isSuperAdminView && activeTab === 'analytics') {
      setActiveTab('bookings');
    }
  }, [isSuperAdminView, activeTab]);

  const fetchImages = async () => {
    try {
      const res = await axios.get(API_HERO);
      setImages(res.data);
    } catch (err) {
      console.error('Error fetching images:', err);
    }
  };

  const handleFileChange = (e) => {
    setSelectedFile(e.target.files[0]);
  };
  const onFileChange = handleFileChange;

  const onUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setMessage('Please select a file to upload');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('title', title);

    setLoading(true);
    setMessage('');

    try {
      await axios.post(API_HERO, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setMessage('Upload successful!');
      setSelectedFile(null);
      setTitle('');
      fetchImages();
    } catch (err) {
      setMessage('Upload failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this image?')) return;

    try {
      await axios.delete(`${API_HERO}/${id}`);
      fetchImages();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };
  const onDelete = handleDelete;

  return (
    <div className="admin-shell h-screen w-full bg-[#FDFBF7] flex overflow-hidden">
      {navOpen && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      {/* Sidebar */}
      <aside className={`w-72 bg-[#000000] text-white flex flex-col justify-between shrink-0 h-full overflow-y-auto fixed lg:static inset-y-0 left-0 z-50 transition-transform duration-200 ${navOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <button type="button" onClick={() => setNavOpen(false)} className="lg:hidden absolute top-3 right-3 text-white/70 hover:text-white z-10" aria-label="Close menu"><CloseIcon size={22} /></button>
        <div className="p-8 border-b border-white/10">
          <div className="h-16 w-full overflow-hidden flex items-center justify-center bg-white rounded-sm p-1">
            <img src="/logo.png" alt="Logo" className="h-full w-auto object-contain scale-[2.2]" />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-[10px] font-bold text-white/40 uppercase tracking-[0.3em]">
              {isSuperAdminView ? 'Super Admin Portal' : 'CMS Admin Panel'}
            </p>
          </div>
          {isSuperAdminView ? (
            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#BFA37E]/20 text-[#BFA37E] border border-[#BFA37E]/40 text-[9px] font-black uppercase tracking-wider rounded-sm shadow-xs">
              <ShieldCheck size={12} />
              <span>Super Admin Portal</span>
            </div>
          ) : (
            <div className="mt-2 inline-block px-2 py-0.5 bg-white/10 text-white/70 text-[9px] font-bold uppercase tracking-wider rounded-sm">
              Staff Admin Portal
            </div>
          )}

          {/* Quick Portal Switcher (Only visible to Super Admin to switch down to Staff Admin) */}
          {isSuperAdminView && (
            <div className="mt-3">
              <Link
                to="/admin"
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-white/5 hover:bg-white/10 border border-white/15 text-white/80 hover:text-white text-[9px] font-bold uppercase tracking-wider rounded-sm transition-all"
                title="Switch view to Staff Admin Portal"
              >
                <span>Switch to Staff Admin</span>
                <span>→</span>
              </Link>
            </div>
          )}
        </div>

        
        <nav className="flex-grow p-4 space-y-1.5 mt-4">
          <button 
            onClick={() => goTab('hero')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'hero' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <ImageIcon size={18} className="shrink-0" />
            <span className="truncate">Hero Slider</span>
          </button>
          <button 
            onClick={() => goTab('rooms')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'rooms' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Bed size={18} className="shrink-0" />
            <span className="truncate">Room Management</span>
          </button>
          <button 
            onClick={() => goTab('banquet')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'banquet' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Star size={18} className="shrink-0" />
            <span className="truncate">Banquet & Events</span>
          </button>

          <button 
            onClick={() => goTab('offers')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'offers' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Tag size={18} className="shrink-0" />
            <span className="truncate">Special Offers</span>
          </button>
          <button 
            onClick={() => goTab('bookings')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'bookings' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Users size={18} className="shrink-0" />
            <span className="truncate">Front Desk</span>
          </button>
          {isSuperAdminView && (
            <button 
              onClick={() => goTab('analytics')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'analytics' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
            >
              <TrendingUp size={18} className="shrink-0 text-amber-400" />
              <span className="truncate">Front Desk Analytics</span>
            </button>
          )}
          <button 
            onClick={() => goTab('availability')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'availability' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Bed size={18} className="shrink-0 text-emerald-400" />
            <span className="truncate">Room Availability</span>
          </button>
          <button 
            onClick={() => goTab('inventory')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'inventory' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Calendar size={18} className="shrink-0 text-cyan-400" />
            <span className="truncate">Inventory Calendar</span>
          </button>
          <button 
            onClick={() => goTab('pricing')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'pricing' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Gauge size={18} className="shrink-0 text-lime-300" />
            <span className="truncate">Smart Pricing</span>
          </button>

          <button 
            onClick={() => goTab('finance')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'finance' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <IndianRupee size={18} className="shrink-0 text-emerald-400" />
            <span className="truncate">Finance Audit</span>
          </button>
          {isSuperAdminView && (
            <button
              onClick={() => goTab('team')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'team' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
            >
              <Users size={18} className="shrink-0 text-emerald-300" />
              <span className="truncate">Staff Team</span>
            </button>
          )}
          {isSuperAdminView && (
            <button 
              onClick={() => goTab('paytm')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'paytm' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
            >
              <ShieldCheck size={18} className="shrink-0 text-sky-300" />
              <span className="truncate">Paytm Cross-Check</span>
            </button>
          )}
          <button 
            onClick={() => goTab('stock')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'stock' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Package size={18} className="shrink-0 text-sky-400" />
            <span className="truncate">Stock Inventory</span>
          </button>
          <button 
            onClick={() => goTab('greviews')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'greviews' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <MessageSquareWarning size={18} className="shrink-0 text-rose-400" />
            <span className="truncate">Guest Reviews</span>
          </button>
          {isSuperAdminView && (
            <button 
              onClick={() => goTab('mail')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'mail' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
            >
              <Mail size={18} className="shrink-0 text-rose-300" />
              <span className="truncate">Booking Email</span>
            </button>
          )}
          <button 
            onClick={() => goTab('amendments')}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'amendments' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <FileEdit size={18} className="shrink-0 text-amber-300" />
              <span className="truncate">Amendments</span>
            </div>
            {activeAmendmentsCount > 0 && (
              <span className="ml-1 px-2 py-0.5 bg-rose-600 text-white rounded-full text-[10px] font-black animate-pulse shrink-0">
                {activeAmendmentsCount}
              </span>
            )}
          </button>
          <button 
            onClick={() => goTab('reels')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'reels' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Film size={18} className="shrink-0" />
            <span className="truncate">Video Reels</span>
          </button>
          <button 
            onClick={() => goTab('menu')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'menu' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Utensils size={18} className="shrink-0" />
            <span className="truncate">Food Menu</span>
          </button>
          <button 
            onClick={() => goTab('posts')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'posts' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Camera size={18} className="shrink-0" />
            <span className="truncate">Instagram Posts</span>
          </button>
          <button 
            onClick={() => goTab('blog')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'blog' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <Newspaper size={18} className="shrink-0" />
            <span className="truncate">Blog</span>
          </button>
          <button 
            onClick={() => goTab('visitors')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'visitors' ? 'bg-[#BFA37E] text-white shadow-md' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
          >
            <BarChart3 size={18} className="shrink-0" />
            <span className="truncate">Website Visitors</span>
          </button>
        </nav>

        <div className="p-4 border-t border-white/10 space-y-1">
          {user && (
            <div className="px-4 py-2 text-[10px] text-white/50 truncate font-mono">
              {user.email}
            </div>
          )}
          <a href="/" className="flex items-center gap-3 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 hover:text-[#BFA37E] transition-all">
            <Home size={16} />
            Back to Site
          </a>
          <button 
            onClick={() => { setPwOpen(true); setNavOpen(false); }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/60 hover:text-[#BFA37E] transition-all text-left"
          >
            <ShieldCheck size={16} />
            Change Password
          </button>
          <button 
            onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-red-400 hover:bg-red-950/30 transition-all text-left"
          >
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </aside>

      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}

      {/* Main Content */}
      <main className="admin-main flex-1 min-w-0 h-full overflow-y-auto p-3 sm:p-6 md:p-10 overscroll-contain">
        <div className="lg:hidden sticky top-0 z-30 -mx-3 sm:-mx-6 -mt-3 sm:-mt-6 mb-4 px-3 py-2 bg-black text-white flex items-center gap-3 shadow">
          <button type="button" onClick={() => setNavOpen(true)} className="p-2 -ml-1 rounded hover:bg-white/10" aria-label="Open menu"><Menu size={22} /></button>
          <span className="font-bold text-sm uppercase tracking-wider truncate">{TAB_LABELS[activeTab] || 'Admin'}</span>
          <span className="ml-auto text-[10px] text-[#BFA37E] font-bold uppercase">{isSuperAdminView ? 'Super Admin' : 'Staff Admin'}</span>
        </div>
        <div className="max-w-7xl mx-auto">
          {staffAccess.active && ['bookings', 'finance'].includes(activeTab) && (
            <p role="status" className="mb-4 bg-amber-50 border border-amber-300 text-amber-900 rounded p-3 text-sm">
              <b>Extra access until {timeText(staffAccess.endsAt)}.</b> You can correct bookings, payments and expenses from {dayText(staffAccess.fromDay)} to {dayText(staffAccess.toDay)}. The owner can see every change.
            </p>
          )}
          {activeTab === 'hero' ? (
            <div className="space-y-10">
              <div className="flex items-center justify-between">
                <h2 className="text-3xl font-serif font-bold text-[#000000]">Hero Content Management</h2>
              </div>

              {/* Upload Section */}
              <div className="bg-white p-8 rounded-sm shadow-sm border border-slate-100">
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em] mb-6">Upload New Hero Content (Image or Video)</h3>
                <form onSubmit={onUpload} className="grid grid-cols-1 md:grid-cols-2 gap-8 items-end">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Media Title</label>
                      <input 
                        type="text" 
                        value={title} 
                        onChange={(e) => setTitle(e.target.value)} 
                        placeholder="e.g. Luxury Ambience Video / Suite View" 
                        className="w-full bg-[#FDFBF7] border border-slate-100 p-3 text-xs font-bold text-[#000000] focus:outline-none focus:border-[#BFA37E]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Select Media File (Image or Video)</label>
                      <input 
                        type="file" 
                        accept="image/*,video/*"
                        onChange={handleFileChange}
                        className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-sm file:border-0 file:text-[10px] file:font-bold file:uppercase file:tracking-widest file:bg-[#BFA37E] file:text-white hover:file:bg-[#000000] transition-all"
                      />
                    </div>
                  </div>
                  <div>
                    <button 
                      type="submit" 
                      disabled={loading}
                      className="w-full md:w-auto bg-[#000000] text-white px-10 py-4 text-xs font-bold uppercase tracking-[0.2em] transition-all disabled:opacity-50"
                    >
                      {loading ? 'Uploading...' : 'Upload to Slider'}
                    </button>
                    {message && <p className={`text-[10px] font-bold uppercase tracking-widest mt-4 ${message.includes('success') ? 'text-green-600' : 'text-red-600'}`}>{message}</p>}
                  </div>
                </form>
              </div>

              {/* List Section */}
              <div className="bg-white p-8 rounded-sm shadow-sm border border-slate-100">
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em] mb-8">Current Slides</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {images.length === 0 ? (
                    <p className="text-slate-400 italic text-sm">No content uploaded yet.</p>
                  ) : (
                    images.map((item) => (
                      <div key={item._id} className="relative group border border-slate-50 overflow-hidden">
                        {item.type === 'video' ? (
                          <video 
                            src={`${config.API_URL}${item.url}`} 
                            className="w-full h-48 object-cover"
                            muted
                            loop
                          />
                        ) : (
                          <img 
                            src={`${config.API_URL}${item.url}`} 
                            alt={item.title} 
                            className="w-full h-48 object-cover"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-6 text-center">
                          <span className="text-white text-[10px] font-bold uppercase tracking-widest mb-2">{item.title}</span>
                          <span className="text-white/60 text-[8px] font-bold uppercase tracking-widest mb-4">{item.type}</span>
                          <button 
                            onClick={() => onDelete(item._id)}
                            className="text-white bg-red-600 px-6 py-2 rounded-sm text-[9px] font-bold uppercase tracking-widest hover:bg-red-700 transition-all"
                          >
                            Delete Item
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

          ) : activeTab === 'rooms' ? (
            <RoomManagement />
          ) : activeTab === 'banquet' ? (
            <BanquetManagement />

          ) : activeTab === 'offers' ? (
            <OfferManagement />
          ) : activeTab === 'bookings' ? (
            <FrontDeskManagement isSuperAdmin={isSuperAdminView} role={isSuperAdminView ? 'Super Admin' : 'Admin'} />
          ) : activeTab === 'analytics' ? (
            <FrontDeskAnalytics isSuperAdmin={isSuperAdminView} />
          ) : activeTab === 'availability' ? (
            <RoomAvailability />
          ) : activeTab === 'inventory' ? (
            <InventoryManagement />
          ) : activeTab === 'pricing' ? (
            <SmartPricing isSuperAdmin={isSuperAdminView} />
          ) : activeTab === 'finance' ? (
            <FinanceManagement isSuperAdmin={isSuperAdminView} role={isSuperAdminView ? 'Super Admin' : 'Admin'} />
          ) : activeTab === 'paytm' && isSuperAdminView ? (
            <PaytmCrossCheck />
          ) : activeTab === 'team' && isSuperAdminView ? (
            <StaffTeam />
          ) : activeTab === 'stock' ? (
            <StockInventory isSuperAdmin={isSuperAdminView} />
          ) : activeTab === 'mail' && isSuperAdminView ? (
            <BookingEmailLink />
          ) : activeTab === 'greviews' ? (
            <GuestReviews isSuperAdmin={isSuperAdminView} />
          ) : activeTab === 'amendments' ? (
            <AmendmentsManagement isSuperAdmin={isSuperAdminView} />
          ) : activeTab === 'reels' ? (
            <ReelManagement />
          ) : activeTab === 'menu' ? (
            <FoodMenuManagement />
          ) : activeTab === 'posts' ? (
            <PostManagement />
          ) : activeTab === 'blog' ? (
            <BlogManagement />
          ) : activeTab === 'visitors' ? (
            <SiteVisitors />
          ) : null}
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
