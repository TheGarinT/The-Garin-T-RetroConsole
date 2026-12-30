/* Mini frontal libretro partagé par les deux coeurs (GPL-3.0-or-later). */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include <emscripten.h>
#include <libretro.h>
#define API EMSCRIPTEN_KEEPALIVE
#define MAXPIX (1024*640)
static uint32_t rgba[MAXPIX];
static unsigned vw, vh, fmt = RETRO_PIXEL_FORMAT_0RGB1555;
static int16_t audio[2*16384]; static int an;
static unsigned joy[4]; static uint8_t keys[512];
static struct { char k[40], v[40]; } opts[32]; static int nopt; static bool dirty;
static bool ff; static float ffratio = 1; static bool verbose;
static double rate = 44100, fps = 50;
static struct retro_disk_control_ext_callback dce; static struct retro_disk_control_callback dc; static int hasdc;
static uint8_t *state; static size_t state_n, state_cap;

static void lg(enum retro_log_level l, const char *f, ...) {
  if (!verbose && l < RETRO_LOG_ERROR) return;
  va_list a; va_start(a, f); vprintf(f, a); va_end(a);
}
static bool env(unsigned c, void *d) {
  switch (c) {
  case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT: fmt = *(enum retro_pixel_format*)d; return true;
  case RETRO_ENVIRONMENT_GET_VARIABLE: { struct retro_variable *v = d;
    v->value = NULL;
    for (int i=0;i<nopt;i++) if (!strcmp(opts[i].k, v->key)) { v->value = opts[i].v; return true; }
    return false; }
  case RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE: *(bool*)d = dirty; dirty = false; return true;
  case RETRO_ENVIRONMENT_GET_LOG_INTERFACE: ((struct retro_log_callback*)d)->log = lg; return true;
  case RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY:
  case RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY: *(const char**)d = "/sys"; return true;
  case RETRO_ENVIRONMENT_GET_FASTFORWARDING: *(bool*)d = ff; return true;
  case RETRO_ENVIRONMENT_SET_FASTFORWARDING_OVERRIDE:
    if (d) { struct retro_fastforwarding_override *o = d; ff = o->fastforward; }
    return true;
  case RETRO_ENVIRONMENT_SET_SYSTEM_AV_INFO: { struct retro_system_av_info *a = d;
    rate = a->timing.sample_rate; fps = a->timing.fps; return true; }
  case RETRO_ENVIRONMENT_SET_GEOMETRY: return true;
  case RETRO_ENVIRONMENT_GET_DISK_CONTROL_INTERFACE_VERSION: *(unsigned*)d = 1; return true;
  case RETRO_ENVIRONMENT_SET_DISK_CONTROL_EXT_INTERFACE: dce = *(struct retro_disk_control_ext_callback*)d; hasdc = 2; return true;
  case RETRO_ENVIRONMENT_SET_DISK_CONTROL_INTERFACE: dc = *(struct retro_disk_control_callback*)d; hasdc = 1; return true;
  }
  return false;
}
static void video(const void *p, unsigned w, unsigned h, size_t pitch) {
  if (!p || (size_t)w*h > MAXPIX) return;
  vw = w; vh = h; uint32_t *o = rgba;
  for (unsigned y=0;y<h;y++) {
    if (fmt == RETRO_PIXEL_FORMAT_XRGB8888) {
      const uint32_t *s = (const uint32_t*)((const uint8_t*)p + y*pitch);
      for (unsigned x=0;x<w;x++) { uint32_t c=s[x]; *o++ = 0xff000000u|(c&0xff00)|((c>>16)&255)|((c&255)<<16); }
    } else {
      const uint16_t *s = (const uint16_t*)((const uint8_t*)p + y*pitch);
      for (unsigned x=0;x<w;x++) { uint32_t c=s[x],r,g,b;
        if (fmt == RETRO_PIXEL_FORMAT_RGB565) { r=(c>>11)&31; g=(c>>5)&63; b=c&31; g=(g<<2)|(g>>4); }
        else { r=(c>>10)&31; g=(c>>5)&31; b=c&31; g=(g<<3)|(g>>2); }
        r=(r<<3)|(r>>2); b=(b<<3)|(b>>2);
        *o++ = 0xff000000u|(b<<16)|(g<<8)|r; }
    }
  }
}
static size_t batch(const int16_t *d, size_t n) {
  size_t r = n; if (an + n > 16384) n = 16384 - an;
  memcpy(audio + 2*an, d, n*4); an += n; return r;
}
static void sample(int16_t l, int16_t r) { int16_t s[2]={l,r}; batch(s,1); }
static void poll(void) {}
static int16_t input(unsigned port, unsigned dev, unsigned idx, unsigned id) {
  dev &= RETRO_DEVICE_MASK;
  if (dev == RETRO_DEVICE_JOYPAD && port < 4 && id < 16) return (joy[port] >> id) & 1;
  if (dev == RETRO_DEVICE_KEYBOARD && id < 512) return keys[id];
  return 0;
}
API void fe_opt(const char *k, const char *v) {
  int i; for (i=0;i<nopt;i++) if (!strcmp(opts[i].k,k)) break;
  if (i==32) return; if (i==nopt) nopt++;
  snprintf(opts[i].k,40,"%s",k); snprintf(opts[i].v,40,"%s",v); dirty = true;
}
API void fe_verbose(int v) { verbose = v; }
API void fe_init(void) {
  retro_set_environment(env); retro_set_video_refresh(video);
  retro_set_audio_sample(sample); retro_set_audio_sample_batch(batch);
  retro_set_input_poll(poll); retro_set_input_state(input);
  retro_init();
}
API void fe_device(int port, unsigned dev) { retro_set_controller_port_device(port, dev); }
API int fe_load(const char *path) {
  struct retro_game_info gi = {0}; uint8_t *buf = NULL;
  if (path && *path) {
    FILE *f = fopen(path, "rb"); if (!f) return 0;
    fseek(f,0,SEEK_END); long n = ftell(f); rewind(f);
    buf = malloc(n ? n : 1); if (fread(buf,1,n,f) != (size_t)n) { fclose(f); free(buf); return 0; }
    fclose(f); gi.path = path; gi.data = buf; gi.size = n;
  }
  int ok = retro_load_game(path && *path ? &gi : NULL);
  free(buf);
  if (ok) { struct retro_system_av_info a; memset(&a,0,sizeof a); retro_get_system_av_info(&a);
    rate = a.timing.sample_rate; fps = a.timing.fps; }
  dirty = false; return ok;
}
API void fe_frame(void) { an = 0; retro_run(); }
API uint32_t *fe_pix(void) { return rgba; }
API int fe_w(void) { return vw; } 
API int fe_h(void) { return vh; }
API int16_t *fe_aud(void) { return audio; }
API int fe_audn(void) { return an; }
API double fe_rate(void) { return rate; }
API double fe_fps(void) { return fps; }
API int fe_fast(void) { return ff; }
API void fe_joy(int p, unsigned m) { if (p>=0&&p<4) joy[p] = m; }
#ifdef CORE_CAP32
extern void ev_press_key(uint8_t); extern void ev_release_key(uint8_t); extern uint8_t get_cpckey(unsigned);
#endif
API void fe_key(unsigned k, int down) {
  if (k >= 512) return; keys[k] = down;
#ifdef CORE_CAP32
  uint8_t c = get_cpckey(k); if (c != 0xff) { if (down) ev_press_key(c); else ev_release_key(c); }
#endif
}
API void fe_reset(void) { retro_reset(); }
API int fe_save(void) {
  size_t n = retro_serialize_size(); if (!n) return 0;
  if (n > state_cap) { state = realloc(state, n); state_cap = n; }
  memset(state,0,n); state_n = n; return retro_serialize(state, n) ? (int)n : 0;
}
API uint8_t *fe_state(int n) {
  if ((size_t)n > state_cap) { state = realloc(state, n); state_cap = n; }
  return state;
}
API int fe_restore(int n) { retro_serialize_size(); return retro_unserialize(state, n); }
API int fe_disks(void) { return hasdc==2 ? dce.get_num_images() : hasdc==1 ? dc.get_num_images() : 0; }
API int fe_disk(int i) {
  if (hasdc==2) { dce.set_eject_state(true); int r = dce.set_image_index(i); dce.set_eject_state(false); return r; }
  if (hasdc==1) { dc.set_eject_state(true); int r = dc.set_image_index(i); dc.set_eject_state(false); return r; }
  return 0;
}
