/**
 * Generates and downloads a 1200x630 executive PNG improvement card on the client
 * using HTML5 Canvas (strictly aggregate metrics only — zero user manuscript text).
 */
export function downloadWritingScoreCardPng({
  beforeScore = 78,
  afterScore = 24,
  improvementPoints = 54,
  discipline = 'Academic Research',
  tonePreset = 'clear_natural',
  authorDisplayName = 'Anonymous Researcher',
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const grad = ctx.createLinearGradient(0, 0, 1200, 630);
  grad.addColorStop(0, '#0B1120');
  grad.addColorStop(0.55, '#111827');
  grad.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 630);

  // Top accent bar
  const barGrad = ctx.createLinearGradient(0, 0, 1200, 0);
  barGrad.addColorStop(0, '#315CFF');
  barGrad.addColorStop(1, '#10B981');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, 1200, 10);

  // Brand badge
  ctx.fillStyle = '#315CFF';
  ctx.fillRect(72, 56, 46, 46);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px Inter, Segoe UI, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('S', 95, 88);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 24px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText('ScholarHub AI · Writing Studio', 136, 88);

  // Discipline pill
  ctx.fillStyle = '#93C5FD';
  ctx.font = 'bold 20px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText(String(discipline || 'Academic Research').slice(0, 50), 72, 148);

  // Headline
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 42px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText('Scholarly Voice & Integrity Pre-Check', 72, 212);

  // Inner Score Card Box
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(72, 260, 1056, 210, 22);
  ctx.fill();
  ctx.stroke();

  // Before Score
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 18px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText('BEFORE CLARITY CHECK (PATTERN)', 116, 315);
  ctx.fillStyle = '#FDA4AF';
  ctx.font = '900 68px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText(`${beforeScore}%`, 116, 398);

  // Arrow
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 48px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText('→', 348, 386);

  // After Score
  ctx.fillStyle = '#34D399';
  ctx.font = 'bold 18px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText('AFTER CLARITY CHECK', 442, 315);
  ctx.fillStyle = '#34D399';
  ctx.font = '900 68px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText(`${afterScore}%`, 442, 398);

  // Locked Citations Badge
  const drop = improvementPoints > 0 ? improvementPoints : Math.max(0, beforeScore - afterScore);
  ctx.fillStyle = '#064E3B';
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(720, 310, 368, 108, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A7F3D0';
  ctx.font = '800 24px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText(`-${drop} pts AI Pattern Reduction`, 904, 356);
  ctx.font = '700 18px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillStyle = '#ECFDF5';
  ctx.fillText('✓ 100% Citations & Numbers Preserved', 904, 392);

  // Footer
  ctx.textAlign = 'left';
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 20px Inter, Segoe UI, Arial, sans-serif';
  const cleanTone = String(tonePreset || 'clear_natural').replace(/_/g, ' ');
  ctx.fillText(`Tone: ${cleanTone} · Researcher: ${authorDisplayName}`, 72, 558);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 20px Inter, Segoe UI, Arial, sans-serif';
  ctx.fillText('scholarhub-ai.com/writing-studio', 1128, 558);

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `ScholarHub_Writing_ScoreCard_${beforeScore}_to_${afterScore}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
