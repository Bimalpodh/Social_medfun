import React, { useState } from "react";
import { Home, Compass, MessageCircle, Bookmark, User, LogOut, Search } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { useAuth } from "../../hooks/useAuth";
import SuggestedUsers from "./SuggestedUsers";
import SearchModal from "./SearchModal";
import { getAvatarFallback } from "../../services/userService";
import ReliableImage from "../Utils/ReliableImage";

const MotionSpan = motion.span;

const SidebarItem = ({ icon, label, to, action }) => {
  const ItemIcon = icon;
  const shouldReduceMotion = useReducedMotion();
  const content = (isActive) => (
    <>
      {isActive && (
        <MotionSpan
          layoutId="sidebar-active-indicator"
          initial={false}
          transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
          className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-[var(--color-accent-primary)]"
          aria-hidden="true"
        />
      )}
      <ItemIcon className={`h-5 w-5 shrink-0 transition-transform duration-200 ${isActive ? 'text-[var(--color-accent-primary)]' : 'group-hover:scale-105'}`} />
      <span className="text-sm font-medium tracking-wide">{label}</span>
    </>
  );

  const baseClasses = "side-link relative flex w-full items-center gap-3 overflow-hidden rounded-xl px-4 py-3 transition-colors duration-200 group";

  if (action) {
    return (
      <button 
        type="button"
        onClick={action}
        className={`${baseClasses} cursor-pointer border-none text-left text-[var(--color-text-secondary)] hover:bg-[rgba(214,183,122,0.07)] hover:text-[var(--color-text-primary)]`}
      >
        {content(false)}
      </button>
    );
  }

  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `${baseClasses} ${
          isActive
            ? "bg-[rgba(214,183,122,0.1)] font-semibold text-[var(--champagne-light)]"
            : "text-[var(--color-text-secondary)] hover:bg-[rgba(214,183,122,0.07)] hover:text-[var(--color-text-primary)]"
        }`
      }
    >
      {({ isActive }) => content(isActive)}
    </NavLink>
  );
};

export default function Sidebar() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const menuItems = [
    { icon: Home, label: "Feed", to: "/feed" },
    { icon: Search, label: "Search", action: () => setIsSearchOpen(true) },
    { icon: Compass, label: "Explore", to: "/explore" },
    { icon: MessageCircle, label: "Messages", to: "/message" },
    { icon: Bookmark, label: "Saved", to: "/saved" },
    { icon: User, label: "Profile", to: "/profile" },
  ];

  return (
    <aside className="app-sidebar sticky top-[68px] z-30 hidden h-[calc(100vh-68px)] w-64 flex-col border-r border-[var(--color-border)] bg-[var(--color-background-primary)] md:flex">

      <div className="custom-scrollbar flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <div className="space-y-1.5 px-3 py-5">
          {menuItems.map(item => (
            <SidebarItem key={item.label} {...item} />
          ))}
        </div>
        
        <div className="mt-auto pb-4 md:mt-2">
          <SuggestedUsers />
        </div>
      </div>

      {/* User Shortcut */}
      <div className="border-t border-[var(--color-border)] p-3 font-sans">
        <div className="group flex cursor-pointer items-center gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-[var(--color-border)] hover:bg-[var(--color-background-secondary)]">
          <div className="relative">
             <ReliableImage
               src={currentUser?.profileImage || currentUser?.avatar || getAvatarFallback(currentUser?.username || currentUser?.id || currentUser?.uid)} 
               alt="User avatar" 
               fallbackSrc="/c.jpg"
               fallbackKind="avatar"
               className="relative h-10 w-10 rounded-full border border-[var(--color-accent-primary)]/40 bg-[var(--color-background-secondary)] object-cover sm:h-11 sm:w-11"
             />
          </div>
          <div className="overflow-hidden flex-1">
            <p className="truncate text-sm font-semibold text-[var(--color-text-primary)] transition-colors group-hover:text-[var(--champagne-light)]">
              {currentUser?.name || "Player"}
            </p>
            <p className="truncate font-mono text-xs tracking-wider text-[var(--color-text-muted)]">
              @{currentUser?.username || "player"}
            </p>
          </div>
          <button 
            type="button"
            onClick={handleLogout} 
            aria-label="Log out"
            className="rounded-lg p-2 text-[var(--color-text-muted)] transition-colors hover:bg-[rgba(223,130,123,0.1)] hover:text-[var(--color-error)]"
            title="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>

      <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </aside>
  );
}
