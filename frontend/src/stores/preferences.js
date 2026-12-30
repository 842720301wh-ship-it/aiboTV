import { stored } from '@/shared/storage';
export const autoNext = stored('continuous', true),
  remember = stored('keepSpeed', true),
  speed = stored('speed', 1),
  intro = stored('skipIntro', 0),
  outro = stored('skipOutro', 0),
  quality = stored('quality', 0),
  sleepUntil = stored('sleepUntil', 0);
