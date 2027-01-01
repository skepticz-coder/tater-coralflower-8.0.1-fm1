// SPDX-License-Identifier: GPL-3.0-only
// CI renders the current lesson. Reproduce Build 12 with CF_LESSON=midnight-city.
const lesson=process.env.CF_LESSON || 'midnight-city-basic';
if(['after-dark-basic','hill-basic','veridis-basic','levitating-basic','lights-basic'].includes(lesson)) await import('./side-song.mjs');
else if(lesson==='midnight-city-basic') await import('./midnight-city-basic.mjs');
else if(lesson==='midnight-city-side') await import('./midnight-city-side.mjs');
else if(lesson==='midnight-city-live') await import('./midnight-city-live.mjs');
else if(lesson==='midnight-city') await import('./midnight-city.mjs');
else if(lesson==='after-dark') await import('./after-dark.mjs');
else if(lesson==='after-dark-score') await import('./after-dark-score.mjs');
else if(lesson==='hill') await import('./hill.mjs');
else if(lesson==='veridis') await import('./veridis.mjs');
else if(lesson==='levitating') await import('./levitating.mjs');
else if(lesson==='lights') await import('./lights.mjs');
else if(lesson==='hill-arp') await import('./hill-arp.mjs');
else throw Error('Unknown lesson '+lesson);
