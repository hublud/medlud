'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Menu, X, ChevronDown, Search, Stethoscope, HeartHandshake, User } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { getRedirectPath } from '@/utils/redirects';

export function PublicNavbar() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'doctor' | 'nurse'>('doctor');

  const dashboardHref = profile ? getRedirectPath(profile) : '/dashboard/patient';

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = searchType === 'nurse' ? '/find-nurse' : '/find-doctor';
    const url = searchQuery.trim() ? `${target}?q=${encodeURIComponent(searchQuery.trim())}` : target;
    setIsSearchOpen(false);
    router.push(url);
  };

  return (
    <>
      <nav className="fixed top-0 w-full z-50 bg-white/85 backdrop-blur-md border-b border-border/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <div className="relative w-8 h-8 sm:w-9 sm:h-9">
                <Image
                  src="/medlud-logo.png"
                  alt="Medlud Logo"
                  fill
                  className="object-contain"
                />
              </div>
              <span className="text-lg sm:text-xl font-bold text-primary tracking-tight">Medlud</span>
            </Link>

            <div className="hidden lg:flex items-center space-x-6">
              <Link href="/" className="text-sm font-medium text-text-secondary hover:text-primary transition-colors whitespace-nowrap">
                Home
              </Link>
              <Link href="/find-doctor" className="text-sm font-medium text-text-secondary hover:text-primary transition-colors whitespace-nowrap">
                Find a Doctor
              </Link>
              <Link href="/find-nurse" className="text-sm font-medium text-text-secondary hover:text-primary transition-colors whitespace-nowrap">
                Find a Nurse
              </Link>
              <Link href="/#how-it-works" className="text-sm font-medium text-text-secondary hover:text-primary transition-colors whitespace-nowrap">
                How It Works
              </Link>
              <Link href="/#about" className="text-sm font-medium text-text-secondary hover:text-primary transition-colors whitespace-nowrap">
                About Medlud
              </Link>

              <div className="relative group">
                <button className="flex items-center gap-1 text-sm font-medium text-text-secondary hover:text-primary transition-colors py-2 whitespace-nowrap">
                  More <ChevronDown size={14} className="group-hover:rotate-180 transition-transform duration-200" />
                </button>
                <div className="absolute right-0 top-full mt-0 pt-2 w-48 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                  <div className="bg-white rounded-xl shadow-xl border border-border flex flex-col py-2">
                    <Link href="/faqs" className="px-4 py-2 text-sm text-text-secondary hover:text-primary hover:bg-primary/5 transition-colors">FAQs</Link>
                    <Link href="/terms" className="px-4 py-2 text-sm text-text-secondary hover:text-primary hover:bg-primary/5 transition-colors">Terms & Conditions</Link>
                    <Link href="/privacy-policy" className="px-4 py-2 text-sm text-text-secondary hover:text-primary hover:bg-primary/5 transition-colors">Privacy Policy</Link>
                    <Link href="/refund-policy" className="px-4 py-2 text-sm text-text-secondary hover:text-primary hover:bg-primary/5 transition-colors">Refund Policy</Link>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2 sm:space-x-3">
              <button
                onClick={() => setIsSearchOpen(true)}
                className="p-2 rounded-xl text-text-secondary hover:text-primary hover:bg-primary/5 transition-colors"
                aria-label="Search Doctors, Nurses, Midwives"
                title="Search Doctors, Nurses, Midwives"
              >
                <Search size={20} />
              </button>

              {user ? (
                <Link href={dashboardHref}>
                  <Button variant="primary" size="sm" className="px-3 py-1.5 text-xs sm:text-sm whitespace-nowrap shadow-md shadow-primary/10 flex items-center gap-1.5">
                    <User size={15} /> Account
                  </Button>
                </Link>
              ) : (
                <>
                  <Link href="/login">
                    <Button variant="outline" size="sm" className="px-3 py-1.5 text-xs sm:text-sm whitespace-nowrap border-primary/20">
                      Login
                    </Button>
                  </Link>
                  <Link href="/join">
                    <Button variant="primary" size="sm" className="px-3 py-1.5 text-xs sm:text-sm whitespace-nowrap shadow-md shadow-primary/10">
                      Join Medlud
                    </Button>
                  </Link>
                </>
              )}

              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="lg:hidden p-1.5 text-text-secondary hover:text-primary transition-colors focus:outline-none"
                aria-label="Toggle Menu"
              >
                {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>

        {isMenuOpen && (
          <div className="lg:hidden absolute top-16 left-0 w-full bg-white border-b border-border shadow-xl max-h-[calc(100vh-64px)] overflow-y-auto">
            <div className="px-4 pt-2 pb-6 space-y-1">
              <Link href="/" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2.5 text-base font-medium text-text-primary hover:bg-gray-50 rounded-lg">Home</Link>
              <Link href="/find-doctor" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2.5 text-base font-medium text-text-primary hover:bg-gray-50 rounded-lg">Find a Doctor</Link>
              <Link href="/find-nurse" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2.5 text-base font-medium text-text-primary hover:bg-gray-50 rounded-lg">Find a Nurse</Link>
              <Link href="/#how-it-works" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2.5 text-base font-medium text-text-primary hover:bg-gray-50 rounded-lg">How It Works</Link>
              <Link href="/#about" onClick={() => setIsMenuOpen(false)} className="block px-3 py-2.5 text-base font-medium text-text-primary hover:bg-gray-50 rounded-lg">About Medlud</Link>
              <div className="pt-2 border-t border-border mt-2 flex gap-2">
                {user ? (
                  <Link href={dashboardHref} onClick={() => setIsMenuOpen(false)} className="flex-1">
                    <Button variant="primary" className="w-full flex items-center justify-center gap-1.5">
                      <User size={15} /> Account
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link href="/login" onClick={() => setIsMenuOpen(false)} className="flex-1">
                      <Button variant="outline" className="w-full">Login</Button>
                    </Link>
                    <Link href="/join" onClick={() => setIsMenuOpen(false)} className="flex-1">
                      <Button variant="primary" className="w-full">Join Medlud</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </nav>

      {/* Search Modal */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
          onClick={() => setIsSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-border p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Find a Healthcare Professional</h3>
              <button
                onClick={() => setIsSearchOpen(false)}
                className="p-1.5 rounded-lg text-text-secondary hover:bg-gray-100"
                aria-label="Close Search"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSearchType('doctor')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  searchType === 'doctor'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-text-secondary border-border hover:border-primary/40'
                }`}
              >
                <Stethoscope size={14} /> Doctors
              </button>
              <button
                type="button"
                onClick={() => setSearchType('nurse')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  searchType === 'nurse'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-text-secondary border-border hover:border-primary/40'
                }`}
              >
                <HeartHandshake size={14} /> Nurses &amp; Midwives
              </button>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search size={18} className="absolute left-3.5 top-3 text-text-secondary" />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search for a doctor, nurse, midwife, speciality..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <Button type="submit" variant="primary">
                Search
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs text-text-secondary">
              <span>Quick links:</span>
              <div className="flex gap-4">
                <Link href="/find-doctor" onClick={() => setIsSearchOpen(false)} className="text-primary font-semibold hover:underline">
                  Browse All Doctors
                </Link>
                <Link href="/find-nurse" onClick={() => setIsSearchOpen(false)} className="text-primary font-semibold hover:underline">
                  Browse All Nurses &amp; Midwives
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
