import React from 'react';
import type { ToolId } from '../tools/registry';

/** Hình thu nhỏ của từng công cụ */
export const ToolThumb: React.FC<{ id: ToolId; className?: string }> = ({ id, className }) => (
  <svg viewBox="0 0 220 150" fill="none" stroke="currentColor" strokeWidth={3} strokeLinejoin="round" aria-hidden="true" className={className}>
    {id === 'hinh-thuc-te' ? (
      <>
        <rect x="14" y="14" width="192" height="122" rx="10" />
        <path d="M14 112c40-14 70-10 110-4s58 2 82-6" />
        <circle cx="170" cy="42" r="12" />
        <path d="M60 112V48M44 62c0-22 32-22 32 0M48 82c0-18 24-18 24 0" strokeLinecap="round" />
        <path d="M60 48L130 112H60M60 48l70 64" strokeDasharray="7 6" />
        <path d="M60 104h8v8" />
      </>
    ) : id === 'co-mai-linh' ? (
      <>
        <circle cx="70" cy="58" r="26" />
        <path d="M44 56c0-30 52-30 52 0M46 60c-6 18-4 34 4 40M94 60c6 18 4 34-4 40" strokeLinecap="round" />
        <path d="M30 140c4-26 20-38 40-38s36 12 40 38" />
        <path d="M62 66c4 4 12 4 16 0" strokeLinecap="round" />
        <path d="M120 22h80a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10h-48l-18 16v-16h-14a10 10 0 0 1-10-10V32a10 10 0 0 1 10-10z" />
        <path d="M136 46h18M145 37v18M164 46h20M138 66h44" strokeLinecap="round" />
      </>
    ) : id === 'tao-de-kiem-tra' ? (
      <>
        <path d="M50 10h95l30 30v100H50z" />
        <path d="M145 10v30h30" />
        <path d="M68 62h70M68 80h90M68 98h60" strokeLinecap="round" />
        <circle cx="72" cy="120" r="5" />
        <path d="M88 120h64" strokeLinecap="round" />
      </>
    ) : id === 'dong-thoi-gian' ? (
      <>
        <path d="M16 75h188M192 65l12 10-12 10" strokeLinecap="round" />
        <circle cx="54" cy="75" r="5" />
        <circle cx="108" cy="75" r="5" />
        <circle cx="162" cy="75" r="5" />
        <path d="M54 70V54M108 80v16M162 70V54" strokeLinecap="round" />
        <rect x="22" y="22" width="64" height="32" rx="6" />
        <rect x="76" y="96" width="64" height="32" rx="6" />
        <rect x="130" y="22" width="64" height="32" rx="6" />
      </>
    ) : id === 'hinh-phang' ? (
      <>
        <path d="M20 130L80 20l120 110z" />
        <path d="M80 20v110M70 130v-10h10" />
        <circle cx="95" cy="92" r="38" />
      </>
    ) : (
      <>
        <path d="M110 10L30 120h120l45-40zM110 10l40 110M110 10l85 70" />
        <path d="M30 120l45-40h120M75 80l35-70" strokeDasharray="7 6" />
      </>
    )}
  </svg>
);
