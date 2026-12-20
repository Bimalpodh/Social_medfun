
import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

import {
  Settings,
  LogOut,
  ChevronDown,
  UserCircle,
  CreditCard,
  Moon,
} from "lucide-react";

import { NavLink, useNavigate } from "react-router-dom";
import ReliableImage from "../Utils/ReliableImage";

import { useAuth } from "../../hooks/useAuth";

const MotionDiv = motion.div;

export default function ProfileDropdown() {
  const { currentUser, logout } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const [isOpen, setIsOpen] = useState(false);

  const dropdownRef = useRef(null);

  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () =>
      document.removeEventListener(
        "mousedown",
        handleClickOutside
      );
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login");
    } catch (err) {
      console.error(err);
    }
  };

  const getInitials = (name) => {
    if (!name) return "U";

    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2);
  };

  if (!currentUser) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={`Account menu for ${currentUser.name || currentUser.username || "your profile"}`}
        className="group flex min-h-11 items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background-secondary)] px-2 py-1.5 transition-colors hover:border-[var(--color-accent-primary)]/40 hover:bg-[var(--surface-raised)] sm:gap-3"
      >
        <div className="relative">
          {currentUser.profileImage ? (
            <ReliableImage
              src={currentUser.profileImage}
              alt={currentUser.name}
              fallbackSrc="/c.jpg"
              fallbackKind="avatar"
              className="h-9 w-9 rounded-full border-2 border-[var(--color-border)] object-cover sm:h-10 sm:w-10"
            />
          ) : (
            <div className="grid h-9 w-9 place-items-center rounded-full border border-[var(--color-accent-primary)]/40 bg-[var(--surface-raised)] text-sm font-semibold text-[var(--champagne-light)] sm:h-10 sm:w-10">
              {getInitials(
                currentUser.name || currentUser.username
              )}
            </div>
          )}

          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--color-background-secondary)] bg-[var(--color-success)]"></span>
        </div>

        <div className="hidden xl:flex flex-col items-start min-w-[120px]">
          <span className="text-sm font-semibold leading-none text-[var(--color-text-primary)]">
            {currentUser.name}
          </span>

          <span className="text-xs text-slate-400 mt-1">
            @{currentUser.username}
          </span>
        </div>

        <ChevronDown
          size={16}
          className={`hidden sm:block text-slate-400 transition-transform duration-300 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown */}
      <AnimatePresence>
        {isOpen && (
          <MotionDiv
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
            className="app-card absolute right-0 z-50 mt-3 w-[min(18rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl"
          >
            {/* Top */}
            <div className="border-b border-[var(--color-border)] p-5">
              <div className="flex items-center gap-4">
                {currentUser.profileImage ? (
                  <ReliableImage
                    src={currentUser.profileImage}
                    alt=""
                    fallbackSrc="/c.jpg"
                    fallbackKind="avatar"
                    className="h-12 w-12 rounded-full border border-[var(--color-border)] object-cover sm:h-14 sm:w-14"
                  />
                ) : (
                  <div className="grid h-12 w-12 place-items-center rounded-full border border-[var(--color-accent-primary)]/40 bg-[var(--surface-raised)] text-lg font-semibold text-[var(--champagne-light)] sm:h-14 sm:w-14">
                    {getInitials(currentUser.name)}
                  </div>
                )}

                <div className="overflow-hidden">
                  <p className="text-white font-bold truncate">
                    {currentUser.name}
                  </p>

                  <p className="text-sm text-slate-400 truncate">
                    @{currentUser.username}
                  </p>
                </div>
              </div>
            </div>

            {/* Links */}
            <div className="space-y-1 p-2">
              <MenuLink
                to="/profile"
                icon={<UserCircle size={18} />}
                label="My Profile"
                onClick={() => setIsOpen(false)}
              />

              <MenuLink
                to="/settings"
                icon={<Settings size={18} />}
                label="Settings"
                onClick={() => setIsOpen(false)}
              />

              <MenuLink
                to="/wallet"
                icon={<CreditCard size={18} />}
                label="Wallet"
                onClick={() => setIsOpen(false)}
              />

              <button type="button" className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-background-secondary)] hover:text-[var(--color-text-primary)]">
                <Moon size={18} />
                <span className="text-sm">Dark Mode</span>
              </button>

              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-[var(--color-error)] transition-colors hover:bg-[rgba(223,130,123,0.1)]"
              >
                <LogOut size={18} />
                <span className="text-sm">Logout</span>
              </button>
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuLink({ to, icon, label, onClick }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-4 py-3 transition-colors ${
          isActive
            ? "bg-[rgba(214,183,122,0.1)] text-[var(--champagne-light)]"
            : "text-[var(--color-text-secondary)] hover:bg-[var(--color-background-secondary)] hover:text-[var(--color-text-primary)]"
        }`
      }
    >
      {icon}

      <span className="text-sm font-medium">{label}</span>
    </NavLink>
  );
}
