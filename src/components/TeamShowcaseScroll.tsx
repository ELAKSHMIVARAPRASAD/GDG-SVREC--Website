import React, { useRef } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';
import type { ModuleId } from '../types';

interface TeamShowcaseScrollProps {
  onNavigate: (module: ModuleId) => void;
}

const ORGANIZERS = [
  {
    name: 'Bayatigeri Basavaraju',
    role: 'GDGoC Organizer',
    track: 'Media Manager',
    accent: 'bg-[#FBBC05]',
    textAccent: 'text-[#FBBC05]',
  },
  {
    name: 'Theetla Swathi',
    role: 'GDGoC Organizer',
    track: 'Event Manager',
    accent: 'bg-[#4285F4]',
    textAccent: 'text-[#4285F4]',
  },
  {
    name: 'Akarapu Vasanth',
    role: 'GDGoC Organizer',
    track: 'Technical Manager',
    accent: 'bg-[#34A853]',
    textAccent: 'text-[#34A853]',
  },
];

const CORE_TEAM = [
  { name: 'Spandhana', role: 'Core Team Member', accent: 'bg-[#EA4335]' },
  { name: 'E. LV Prasad', role: 'Core Team Member', accent: 'bg-[#34A853]' },
  { name: 'N. Haseena', role: 'Core Team Member', accent: 'bg-[#FBBC05]' },
  { name: 'M. Hidayathulla', role: 'Core Team Member', accent: 'bg-[#4285F4]' },
  { name: 'K. Sumathi', role: 'Core Team Member', accent: 'bg-[#34A853]' },
];

export function TeamShowcaseScroll({ onNavigate }: TeamShowcaseScrollProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const organisersRef = useRef<HTMLElement | null>(null);
  const coreTeamRef = useRef<HTMLElement | null>(null);

  // Overall scroll progress across both leadership stages
  const { scrollYProgress: sectionProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end center'],
  });
  const smoothProgress = useSpring(sectionProgress, {
    stiffness: 130,
    damping: 26,
    restDelta: 0.001,
  });

  // Continuous scroll-linked depth for Stage 1 (Organizers gently recedes as you scroll past)
  const { scrollYProgress: orgScroll } = useScroll({
    target: organisersRef,
    offset: ['start start', 'end start'],
  });
  const orgScale = useTransform(orgScroll, [0, 1], [1, 0.95]);
  const orgOpacity = useTransform(orgScroll, [0, 0.85, 1], [1, 0.92, 0.72]);
  const orgPosterY = useTransform(orgScroll, [0, 1], [0, -24]);

  // Continuous scroll-linked reveal for Stage 2 (Core Team glides up & scales into focus as you scroll down)
  const { scrollYProgress: coreScroll } = useScroll({
    target: coreTeamRef,
    offset: ['start end', 'center center'],
  });
  const coreSmooth = useSpring(coreScroll, {
    stiffness: 120,
    damping: 24,
    restDelta: 0.001,
  });
  const coreY = useTransform(coreSmooth, [0, 1], [72, 0]);
  const coreScale = useTransform(coreSmooth, [0, 1], [0.92, 1]);
  const coreOpacity = useTransform(coreSmooth, [0, 0.7, 1], [0.15, 0.9, 1]);
  const corePosterY = useTransform(coreSmooth, [0, 1], [36, 0]);

  function scrollToStage(el: HTMLElement | null) {
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <section
      ref={containerRef}
      aria-label="Meet GDG on Campus SVREC Organizers and Core Team"
      className="space-y-8"
    >
      {/* Scroll-Linked Chapter Leadership Header & Stage Jump Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4285F4]">
              GDG on Campus · SVR Engineering College, Nandyal
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Meet Our Chapter Leadership
            </h1>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => scrollToStage(organisersRef.current)}
              className="font-mono tabular-nums hover:text-[#4285F4] transition-colors"
            >
              01 Organizers
            </button>
            <span aria-hidden="true">→</span>
            <button
              type="button"
              onClick={() => scrollToStage(coreTeamRef.current)}
              className="font-mono tabular-nums hover:text-[#34A853] transition-colors"
            >
              02 Core Team
            </button>
          </div>
        </div>

        {/* Continuous Scroll Progress Track */}
        <div className="h-[3px] w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
          <motion.div
            style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
            className="h-full bg-gradient-to-r from-[#4285F4] via-[#FBBC05] to-[#34A853]"
          />
        </div>
      </div>

      {/* STAGE 1: ORGANIZERS (Appears first immediately, smoothly recedes with parallax as you scroll down) */}
      <motion.article
        ref={organisersRef}
        style={{ scale: orgScale, opacity: orgOpacity }}
        initial={{ opacity: 0, y: 28, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm will-change-transform"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Official Organizers Poster with Parallax Depth */}
          <div className="lg:col-span-6 bg-slate-50 dark:bg-slate-950/60 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
            <motion.div
              style={{ y: orgPosterY }}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.75, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[480px] aspect-square rounded-lg overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-lg bg-white will-change-transform"
            >
              <img
                src="/assets/aistudio/gdg_organisers_5ece8766.jpeg"
                alt="GDG On Campus SVREC Organizers — Theetla Swathi, Bayatigeri Basavaraju, and Akarapu Vasanth"
                className="w-full h-full object-contain"
              />
            </motion.div>
          </div>

          {/* Organizers Narrative & Roster */}
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums font-semibold text-[#4285F4]">
                  01 / CHAPTER ORGANIZERS
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Learn · Build · Innovate · Grow
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-tight">
                  GDG on Campus Organizers
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Guiding the vision, technical roadmap, campus events, and community media for
                  Google Developer Groups on Campus at SVR Engineering College, Nandyal.
                </p>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800/80">
                {ORGANIZERS.map((person, index) => (
                  <motion.div
                    key={person.name}
                    initial={{ opacity: 0, x: -18 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.45,
                      delay: 0.22 + index * 0.12,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-1 h-8 rounded-full shrink-0 ${person.accent}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {person.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {person.role}
                        </div>
                      </div>
                    </div>
                    <span className={`text-xs font-medium shrink-0 ${person.textAccent}`}>
                      {person.track}
                    </span>
                  </motion.div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollToStage(coreTeamRef.current)}
              className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-slate-400 hover:text-[#4285F4] transition-colors w-full text-left"
            >
              <span>Scroll down to reveal the Core Team</span>
              <motion.span
                animate={{ y: [0, 5, 0] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                className="inline-flex items-center text-[#4285F4]"
                aria-hidden="true"
              >
                <ChevronDown className="w-4 h-4" />
              </motion.span>
            </button>
          </div>
        </div>
      </motion.article>

      {/* STAGE 2: CORE TEAM (Scroll-linked continuous motion: glides up & scales in sync with scrolling) */}
      <motion.article
        ref={coreTeamRef}
        style={{ y: coreY, scale: coreScale, opacity: coreOpacity }}
        className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm will-change-transform"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Core Team Narrative & Staggered Scroll-Reveal Roster */}
          <div className="order-2 lg:order-1 lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums font-semibold text-[#34A853]">
                  02 / CORE TEAM MEMBERS
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  5 Core Contributors
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-tight">
                  GDG on Campus Core Team
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Together for a stronger developer community — driving hands-on study jams,
                  peer workshops, technical builds, and student mentorship across SVREC, Nandyal.
                </p>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-b border-slate-200/80 dark:border-slate-800/80">
                {CORE_TEAM.map((member, index) => (
                  <motion.div
                    key={member.name}
                    initial={{ opacity: 0, x: -24 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: false, amount: 0.25 }}
                    transition={{
                      duration: 0.45,
                      delay: 0.06 + index * 0.08,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-1 h-7 rounded-full shrink-0 ${member.accent}`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {member.name}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {member.role}
                    </span>
                  </motion.div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Build a Better Tomorrow Together with GDG
              </span>
              <button
                type="button"
                onClick={() => onNavigate('members')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4285F4] hover:underline whitespace-nowrap"
              >
                <span>Members Directory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Official Core Team Poster with Scroll-Linked Parallax Glide */}
          <div className="order-1 lg:order-2 lg:col-span-6 bg-slate-50 dark:bg-slate-950/60 border-b lg:border-b-0 lg:border-l border-slate-200 dark:border-slate-800 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
            <motion.div
              style={{ y: corePosterY }}
              className="w-full max-w-[480px] aspect-square rounded-lg overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-lg bg-white will-change-transform"
            >
              <img
                src="/assets/aistudio/gdg_core_team_f556dfaf.jpeg"
                alt="GDG On Campus SVREC Core Team — Spandhana, E. LV Prasad, N. Haseena, M. Hidayathulla, and K. Sumathi"
                className="w-full h-full object-contain"
              />
            </motion.div>
          </div>
        </div>
      </motion.article>
    </section>
  );
}
