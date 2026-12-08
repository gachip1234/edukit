/** Cảnh vẽ sẵn (SVG 1200×800) làm ảnh nền khi chưa có ảnh thật. Toạ độ khớp với các mẫu bài trong templates.ts. */
import type { SceneId } from './model';

const sky = (sun = true) => `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fc1f0"/><stop offset="1" stop-color="#dff0fb"/></linearGradient>
  <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc15a"/><stop offset="1" stop-color="#4f9a3f"/></linearGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb4dd"/><stop offset="1" stop-color="#2f86b8"/></linearGradient>
</defs>
<rect width="1200" height="800" fill="url(#sky)"/>
${sun ? '<circle cx="1050" cy="120" r="54" fill="#ffe27a"/><circle cx="1050" cy="120" r="78" fill="#ffe27a" opacity=".3"/>' : ''}
<g fill="#fff" opacity=".92"><ellipse cx="200" cy="110" rx="90" ry="26"/><ellipse cx="260" cy="95" rx="60" ry="26"/><ellipse cx="760" cy="150" rx="100" ry="24"/><ellipse cx="820" cy="132" rx="64" ry="24"/></g>`;

const person = (x: number, feet: number, h: number) => {
  const s = h / 140;
  const head = 20 * s, neck = feet - h + head * 2, hip = feet - 62 * s;
  return `<g stroke="#1f2937" stroke-width="${7 * s}" stroke-linecap="round" fill="none">
  <circle cx="${x}" cy="${feet - h + head}" r="${head}" fill="#f2c9a0" stroke="none"/>
  <path d="M${x} ${neck}L${x} ${hip}"/>
  <path d="M${x} ${neck + 8 * s}L${x - 26 * s} ${hip - 8 * s}M${x} ${neck + 8 * s}L${x + 26 * s} ${hip - 8 * s}"/>
  <path d="M${x} ${hip}L${x - 16 * s} ${feet}M${x} ${hip}L${x + 16 * s} ${feet}"/>
  <path d="M${x} ${neck}L${x} ${hip}" stroke="#2563eb" stroke-width="${16 * s}"/>
</g>`;
};

const tree = (x: number, base: number, top: number, spread: number) => `
<path d="M${x - 24} ${base}L${x - 11} ${top + spread * 1.2}L${x + 11} ${top + spread * 1.2}L${x + 24} ${base}Z" fill="#7a5230"/>
<g fill="#3f8f3a"><circle cx="${x}" cy="${top + spread * 0.75}" r="${spread}"/><circle cx="${x - spread * 0.7}" cy="${top + spread * 1.2}" r="${spread * 0.75}"/><circle cx="${x + spread * 0.7}" cy="${top + spread * 1.2}" r="${spread * 0.75}"/></g>
<g fill="#58a94c" opacity=".7"><circle cx="${x - spread * 0.25}" cy="${top + spread * 0.5}" r="${spread * 0.55}"/></g>`;

const SCENES: Record<SceneId, string> = {
  'cay-bong': `${sky()}
<rect y="640" width="1200" height="160" fill="url(#grass)"/>
<rect y="640" width="1200" height="6" fill="#3d7d31" opacity=".6"/>
<path d="M310 636L830 636L838 654L310 654Z" fill="#0f172a" opacity=".28"/>
<path d="M636 636L786 636L792 654L636 654Z" fill="#0f172a" opacity=".28"/>
${tree(330, 640, 105, 125)}
<rect x="636" y="500" width="8" height="140" fill="#e5e7eb"/><g fill="#dc2626"><rect x="636" y="520" width="8" height="18"/><rect x="636" y="560" width="8" height="18"/><rect x="636" y="600" width="8" height="18"/></g>`,

  'toa-nha': `${sky()}
<rect y="660" width="1200" height="140" fill="#9aa3ad"/><rect y="650" width="1200" height="14" fill="#7cc15a"/>
<rect x="830" y="140" width="160" height="520" fill="#cdd5dd"/><rect x="822" y="128" width="176" height="18" fill="#8b95a1"/>
<g fill="#5b8db8">${Array.from({ length: 9 }, (_, r) => [0, 1, 2, 3].map((c) => `<rect x="${846 + c * 36}" y="${164 + r * 54}" width="24" height="34"/>`).join('')).join('')}</g>
<rect x="890" y="600" width="40" height="60" fill="#475569"/>
<path d="M200 660H760" stroke="#6b7280" stroke-width="2" stroke-dasharray="14 10" opacity=".5"/>
${person(300, 640, 140)}`,

  song: `${sky()}
<rect y="250" width="1200" height="60" fill="#5fa84a"/>
<g fill="#3f8f3a">${Array.from({ length: 12 }, (_, i) => `<circle cx="${60 + i * 100}" cy="${262 + (i % 3) * 8}" r="${34 + (i % 4) * 5}"/>`).join('')}</g>
<rect y="300" width="1200" height="290" fill="url(#water)"/>
<g stroke="#fff" stroke-width="3" opacity=".45" stroke-linecap="round"><path d="M120 360q30-8 60 0M520 420q30-8 60 0M900 380q30-8 60 0M300 500q30-8 60 0M760 520q30-8 60 0M1040 460q30-8 60 0"/></g>
${tree(400, 300, 90, 70)}
<rect y="590" width="1200" height="210" fill="url(#grass)"/>
<rect y="586" width="1200" height="8" fill="#6b4f2d" opacity=".5"/>
<circle cx="400" cy="620" r="9" fill="#dc2626"/><circle cx="860" cy="620" r="9" fill="#dc2626"/>`,

  thang: `${sky(false)}
<rect y="680" width="1200" height="120" fill="#a8b0b8"/><rect y="672" width="1200" height="12" fill="#7cc15a"/>
<rect x="700" width="500" height="680" fill="#c9856b"/>
<g stroke="#a86a52" stroke-width="3">${Array.from({ length: 17 }, (_, i) => `<path d="M700 ${40 * i}H1200"/>`).join('')}${Array.from({ length: 13 }, (_, r) => Array.from({ length: 8 }, (_, c) => `<path d="M${700 + c * 70 + (r % 2) * 35} ${r * 40}v40"/>`).join('')).join('')}</g>
<rect x="900" y="150" width="150" height="190" fill="#8ec5e8" stroke="#f3f4f6" stroke-width="10"/><path d="M975 150V340M900 245H1050" stroke="#f3f4f6" stroke-width="6"/>
<g stroke="#b7791f" stroke-width="9" stroke-linecap="round"><path d="M542 680L692 260M558 680L708 260"/></g>
<g stroke="#b7791f" stroke-width="6" stroke-linecap="round">${Array.from({ length: 9 }, (_, i) => { const t = (i + 1) / 10; const y = 680 - 420 * t; const xl = 542 + 150 * t; return `<path d="M${xl} ${y}L${xl + 16} ${y}"/>`; }).join('')}</g>`,

  trong: `<rect width="1200" height="800" fill="#f8fafc"/><g stroke="#e2e8f0" stroke-width="2">${Array.from({ length: 24 }, (_, i) => `<path d="M${i * 50} 0V800"/>`).join('')}${Array.from({ length: 16 }, (_, i) => `<path d="M0 ${i * 50}H1200"/>`).join('')}</g>`,
};

export const SCENE_LIST: { id: SceneId; name: string }[] = [
  { id: 'cay-bong', name: 'Cái cây và bóng nắng' },
  { id: 'toa-nha', name: 'Tòa nhà, người đứng nhìn' },
  { id: 'song', name: 'Khúc sông, cây bờ bên kia' },
  { id: 'thang', name: 'Thang dựa tường' },
  { id: 'trong', name: 'Nền trắng kẻ ô' },
];

export const sceneSvg = (id: SceneId) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">${SCENES[id]}</svg>`;

/** data URL dùng làm href ảnh nền */
export const sceneHref = (id: SceneId) => `data:image/svg+xml;base64,${btoa(sceneSvg(id))}`;
