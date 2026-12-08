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
    ) : id === 'tao-de-kiem-tra' ? (
      <>
        <path d="M50 10h95l30 30v100H50z" />
        <path d="M145 10v30h30" />
        <path d="M68 62h70M68 80h90M68 98h60" strokeLinecap="round" />
        <circle cx="72" cy="120" r="5" />
        <path d="M88 120h64" strokeLinecap="round" />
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
