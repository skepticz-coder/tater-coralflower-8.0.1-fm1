// SPDX-License-Identifier: GPL-3.0-only
// Browser-only TATER target. No physical MIDI upload or firmware installer.
#define TATER_C4_EXPERIMENTAL 1
#include "../../firmware/tools/emu/web/emu_web.c"
static uint8_t lesson_data[49152];
WEB_EXPORT uint8_t *lesson_ptr(void){return lesson_data;}
WEB_EXPORT int lesson_mount(unsigned len){
    if(len<12 || len>sizeof lesson_data) return 0;
    web_step(2000);
    if(!tcf_mount_c4(lesson_data,len)) return 0;
    web_step(150);
    while(web_avail()) web_render(web_avail()>1024?1024:web_avail());
    return 1;
}
WEB_EXPORT int lesson_step(void){
    if(tcf.view==TCF_DONE) return -2;
    if(tcf.view==TCF_LIST) return -1;
    return tcf.view==TCF_STEP ? tcf.engine.step+1 : 0;
}

// Follow the same exit path as the native Just play option.
WEB_EXPORT void free_play(void){
    web_step(2000);
    tcf_exit();
    web_step(160);
    while(web_avail()) web_render(web_avail()>1024?1024:web_avail());
}
