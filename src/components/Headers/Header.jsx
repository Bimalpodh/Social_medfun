
import React, { lazy, Suspense, useState, useEffect } from "react";
import {
  Bell,
  PlusSquare,
  Menu,
  X,
  Search,
  Heart,
  MessageSquare,
  UserPlus,
} from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useAuth } from "../../hooks/useAuth";
import { useSearch } from "../../hooks/useSearch";
import { useNotifications } from "../../hooks/useNotifications";
import ProfileDropdown from "./ProfileDropdown";
import { getAvatarFallback } from "../../services/userService";
import ReliableImage from "../Utils/ReliableImage";

const MotionDiv = motion.div;
const MotionSpan = motion.span;
const CreatePostModal = lazy(() => import("../post/CreatePostModal"));

export default function Header() {
  const { logout } = useAuth();
  const { searchTerm, setSearchTerm, results, loading, clearSearch } =
    useSearch(300);

  const { notifications, unreadCount, markAsRead } = useNotifications();
  const shouldReduceMotion = useReducedMotion();

  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [shouldLoadCreatePostModal, setShouldLoadCreatePostModal] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);

    window.addEventListener("scroll", handleScroll);

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { name: "Feed", to: "/feed" },
    { name: "Explore", to: "/explore" },
    { name: "Messages", to: "/message" },
    { name: "Saved", to: "/saved" },
    { name: "Profile", to: "/profile" },
  ];

  return (
    <>
      <header
        className={`app-topbar fixed top-0 w-full z-50 transition-all duration-300 ${
          scrolled
            ? " bg-white/80 backdrop-blur-xl border-b border-gray-200 shadow-lg"
            : "bg-white/80 backdrop-blur-md border-b border-slate-800"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-[62px] items-center justify-between gap-3 sm:gap-4 md:h-[68px]">
            {/* Logo */}
            <div className="flex items-center flex-shrink-0">
              <NavLink to="/" className="brand-mark whitespace-nowrap text-[1.2rem] sm:text-[1.45rem]">
                Social<span>Medfun</span>
              </NavLink>
            </div>

            {/* Search */}
            <div className="hidden md:flex flex-1 max-w-xl relative z-50">
              <div className="flex w-full items-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-background-secondary)] px-4 py-2.5 transition-colors focus-within:border-[var(--color-accent-primary)]">
                <Search
                  size={18}
                  className="shrink-0 text-[var(--color-text-muted)]"
                />

                <input
                  placeholder="Search users..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Search users"
                  className="ml-3 w-full bg-transparent text-sm text-[var(--color-text-primary)] outline-none placeholder:text-[var(--color-text-muted)]"
                />

                {loading && (
                  <div className="w-4 h-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
                )}
              </div>

              {/* Search Dropdown */}
              <AnimatePresence>
                {searchTerm && (
                  <MotionDiv
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
                    className="app-card absolute top-16 w-full overflow-hidden rounded-2xl"
                  >
                    <div className="max-h-[350px] overflow-y-auto">
                      {results.length > 0 ? (
                        results.map((user) => (
                          <div
                            key={user.uid || user.id}
                            onClick={() => {
                              clearSearch();
                              navigate(`/profile/${user.uid || user.id}`);
                            }}
                            className="flex items-center gap-3 p-4 hover:bg-slate-800/60 transition cursor-pointer"
                          >
                            <ReliableImage
                              src={
                                user.profileImage ||
                                user.avatar ||
                                getAvatarFallback(
                                  user.username || user.uid
                                )
                              }
                              alt={user.username}
                              fallbackSrc="/c.jpg"
                              fallbackKind="avatar"
                              className="w-11 h-11  rounded-full object-cover border border-slate-700"
                            />

                            <div>
                              <p className="text-blue-900 font-semibold">
                                {user.username}
                              </p>

                              <p className="text-xs text-slate-400">
                                {user.name}
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="p-5 text-center text-slate-500 text-sm">
                          No users found
                        </div>
                      )}
                    </div>
                  </MotionDiv>
                )}
              </AnimatePresence>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-3 flex-shrink-0">
              {/* Create */}
              <button
                onClick={() => {
                  setShouldLoadCreatePostModal(true);
                  setIsCreateModalOpen(true);
                }}
                aria-label="Create a post"
                className="hidden min-h-11 items-center gap-2 rounded-xl border border-[var(--color-accent-primary)]/30 bg-[var(--color-accent-primary)] px-4 text-sm font-semibold text-[var(--color-background-primary)] transition-colors hover:bg-[var(--champagne-light)] focus-visible:outline-offset-2 sm:flex"
              >
                <PlusSquare size={18} />
                Create
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
                  aria-haspopup="true"
                  aria-expanded={isNotificationsOpen}
                  title="Notifications"
                  onClick={() =>
                    setIsNotificationsOpen(!isNotificationsOpen)
                  }
                  className="relative grid h-11 w-11 place-items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-background-secondary)] text-[var(--color-accent-primary)] transition-colors hover:border-[var(--color-accent-primary)]/50 hover:bg-[var(--surface-raised)]"
                >
                  <Bell size={20} />

                  {unreadCount > 0 && (
                    <MotionSpan
                      initial={shouldReduceMotion ? false : { scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
                      className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-[var(--espresso)] bg-[var(--champagne)] px-1 text-[10px] font-bold text-[var(--espresso)]"
                    >
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </MotionSpan>
                  )}
                </button>

                <AnimatePresence>
                  {isNotificationsOpen && (
                    <MotionDiv
                      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
                      className="app-card absolute right-0 mt-3 w-[min(22.5rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl"
                    >
                      <div className="p-4 border-b border-slate-800">
                        <h3 className="text-white font-bold">
                          Notifications
                        </h3>
                      </div>

                      <div className="max-h-[350px] overflow-y-auto">
                        {notifications.length > 0 ? (
                          notifications.map((notif) => (
                            <button
                              type="button"
                              key={notif.id}
                              onClick={() => {
                                if (!notif.read) {
                                  markAsRead(notif.id).catch((error) => {
                                    console.error("Failed to mark notification as read:", error);
                                  });
                                }
                              }}
                              className={`flex w-full gap-3 p-4 text-left transition-colors hover:bg-[rgba(214,183,122,0.07)] ${notif.read ? 'opacity-60' : ''}`}
                            >
                              <ReliableImage
                                src={
                                  notif.avatar ||
                                  "https://i.pravatar.cc/150"
                                }
                                alt={notif.user}
                                fallbackSrc="/c.jpg"
                                fallbackKind="avatar"
                                className="w-10 h-10 rounded-full object-cover"
                              />

                              <div className="flex-1">
                                <p className="text-sm text-slate-900">
                                  <span className="font-semibold text-white">
                                    {notif.user}
                                  </span>{" "}
                                  {notif.action}
                                </p>

                                <p className="text-xs text-slate-500 mt-1">
                                  Just now
                                </p>
                            </div>
                            </button>
                          ))
                        ) : (
                          <div className="p-6 text-center text-slate-500 text-sm">
                            No notifications
                          </div>
                        )}
                      </div>
                    </MotionDiv>
                  )}
                </AnimatePresence>
              </div>

              {/* Profile */}
              <ProfileDropdown />

              {/* Mobile */}
              <button
                className="grid h-11 w-11 place-items-center rounded-xl text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-background-secondary)] md:hidden"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
              >
                {menuOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Nav */}
        <AnimatePresence>
          {menuOpen && (
            <MotionDiv
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
              className="space-y-1 border-t border-[var(--color-border)] bg-[var(--color-background-primary)] p-3 md:hidden"
            >
              {navLinks.map((link) => (
                <NavLink
                  key={link.name}
                  to={link.to}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) => `block rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[rgba(214,183,122,0.1)] text-[var(--champagne-light)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-background-secondary)] hover:text-[var(--champagne-light)]"
                  }`}
                >
                  {link.name}
                </NavLink>
              ))}

              <button
                onClick={() => {
                  logout();
                  navigate("/login");
                }}
                className="w-full rounded-xl px-4 py-3 text-left text-sm font-medium text-[var(--color-error)] transition-colors hover:bg-[rgba(223,130,123,0.1)]"
              >
                Logout
              </button>
            </MotionDiv>
          )}
        </AnimatePresence>
      </header>

      {shouldLoadCreatePostModal && (
        <Suspense
          fallback={
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(36,26,23,0.55)] px-4 backdrop-blur-sm"
              role="status"
              aria-live="polite"
            >
              <div className="app-card flex items-center gap-3 rounded-2xl px-5 py-4 text-sm text-[var(--color-text-secondary)]">
                <span
                  className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent-primary)] motion-reduce:animate-none"
                  aria-hidden="true"
                />
                Loading post composer…
              </div>
            </div>
          }
        >
          <CreatePostModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
