// SPDX-License-Identifier: GPL-3.0-only
// CI renders the current lesson. Reproduce Build 12 with CF_LESSON=midnight-city.
const lesson=process.env.CF_LESSON || 'after-dark-score';
if(lesson==='midnight-city') await import('./midnight-city.mjs');
else if(lesson==='after-dark') await import('./after-dark.mjs');
else if(lesson==='after-dark-score') await import('./after-dark-score.mjs');
else throw Error('Unknown lesson '+lesson);
