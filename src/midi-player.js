/* Funkfiles MIDI preview: local Web Audio synthesis, no soundfont, CDN or plugin.
   It is a synthesized preview, not the original FNF instruments/voices. */
(() => {
  "use strict";
  class MidiPlayer {
    static parse(buffer) {
      if (
        !(buffer instanceof ArrayBuffer) ||
        buffer.byteLength > 16 * 1024 * 1024
      )
        throw new Error("MIDI demasiado grande o no válido");
      const bytes = new Uint8Array(buffer),
        view = new DataView(buffer);
      let p = 0,
        limit = bytes.length,
        count = 0;
      const need = (n) => {
        if (p + n > limit || n < 0) throw new Error("MIDI truncado");
      };
      const u8 = () => {
        need(1);
        return bytes[p++];
      };
      const u16 = () => {
        need(2);
        const v = view.getUint16(p);
        p += 2;
        return v;
      };
      const u32 = () => {
        need(4);
        const v = view.getUint32(p);
        p += 4;
        return v;
      };
      const text = (n) => {
        need(n);
        const v = new TextDecoder().decode(bytes.subarray(p, p + n));
        p += n;
        return v;
      };
      const vlq = () => {
        let v = 0;
        for (let i = 0; i < 4; i++) {
          const b = u8();
          v = v * 128 + (b & 127);
          if (!(b & 128)) return v;
        }
        throw new Error("Delta MIDI no válido");
      };
      if (text(4) !== "MThd") throw new Error("No es un archivo MIDI");
      const hlen = u32();
      if (hlen < 6) throw new Error("Cabecera MIDI no válida");
      const format = u16(),
        ntr = u16(),
        division = u16();
      if (format > 1) throw new Error("Solo se admiten MIDI de formato 0 y 1");
      if (!ntr || ntr > 1024 || !division)
        throw new Error("División o pistas MIDI no válidas");
      need(hlen - 6);
      p += hlen - 6;
      const tempos = [{ tick: 0, us: 500000 }],
        raw = [];
      let endTick = 0;
      for (let t = 0; t < ntr; t++) {
        limit = bytes.length;
        if (text(4) !== "MTrk") throw new Error("Pista MIDI no válida");
        const len = u32();
        need(len);
        const end = p + len;
        limit = end;
        let tick = 0,
          running = 0,
          name = "";
        const notes = [],
          open = new Map();
        const close = (key, all = false) => {
          const queue = open.get(key);
          if (!queue) return;
          do {
            const n = queue.shift();
            notes.push({ ...n, duration: Math.max(1, tick - n.tick) });
            if (++count > 500000) throw new Error("MIDI con demasiadas notas");
          } while (all && queue.length);
          if (!queue.length) open.delete(key);
        };
        while (p < end) {
          tick += vlq();
          need(1);
          let status = bytes[p];
          if (status < 128) {
            if (!running) throw new Error("Running status MIDI no válido");
            status = running;
          } else {
            p++;
            if (status < 240) running = status;
          }
          if (status === 255) {
            running = 0;
            const type = u8(),
              size = vlq();
            need(size);
            const start = p;
            if (type === 81 && size === 3) {
              const us = bytes[p] * 65536 + bytes[p + 1] * 256 + bytes[p + 2];
              if (!us) throw new Error("Tempo MIDI no válido");
              tempos.push({ tick, us });
            }
            if (type === 3 && !name)
              name = text(size)
                .replace(/[\u0000-\u001f\u007f]/g, "")
                .trim()
                .slice(0, 120);
            p = start + size;
            if (type === 47) break;
          } else if (status === 240 || status === 247) {
            running = 0;
            const size = vlq();
            need(size);
            p += size;
          } else if (status >= 128 && status < 240) {
            const hi = status >> 4,
              ch = status & 15,
              a = u8(),
              b = hi === 12 || hi === 13 ? 0 : u8();
            if (a > 127 || b > 127)
              throw new Error("Datos de canal MIDI no válidos");
            const key = ch * 128 + a;
            if (hi === 9 && b > 0) {
              if (!open.has(key)) open.set(key, []);
              open
                .get(key)
                .push({ tick, midi: a, vel: b / 127, drum: ch === 9 });
            } else if (hi === 8 || (hi === 9 && !b)) close(key);
            else if (hi === 11 && (a === 120 || a === 123))
              for (const k of [...open.keys()])
                if (Math.floor(k / 128) === ch) close(k, true);
          } else throw new Error("Evento MIDI no admitido");
        }
        endTick = Math.max(endTick, tick);
        for (const key of [...open.keys()]) close(key, true);
        raw.push({ name, notes });
        p = end;
      }
      tempos.sort((a, b) => a.tick - b.tick);
      let previous = 0,
        seconds = 0,
        us = 500000;
      const map = [];
      for (const tempo of tempos) {
        seconds += (((tempo.tick - previous) / division) * us) / 1e6;
        map.push({ ...tempo, seconds });
        previous = tempo.tick;
        us = tempo.us;
      }
      const smpte = !!(division & 32768),
        fps = 256 - (division >> 8),
        ticksPerFrame = division & 255;
      if (smpte && (![24, 25, 29, 30].includes(fps) || !ticksPerFrame))
        throw new Error("División SMPTE no válida");
      const toSec = (tick) => {
        if (smpte) return tick / ((fps === 29 ? 29.97 : fps) * ticksPerFrame);
        let low = 0,
          high = map.length - 1;
        while (low < high) {
          const mid = Math.ceil((low + high) / 2);
          if (map[mid].tick <= tick) low = mid;
          else high = mid - 1;
        }
        const tempo = map[low];
        return (
          tempo.seconds + (((tick - tempo.tick) / division) * tempo.us) / 1e6
        );
      };
      let duration = toSec(endTick);
      const tracks = raw
        .filter((t) => t.notes.length)
        .map((t, index) => ({
          index,
          name: t.name || `Pista ${index + 1}`,
          muted: false,
          count: t.notes.length,
          notes: t.notes
            .map((n) => {
              const start = toSec(n.tick),
                dur = Math.max(0.03, toSec(n.tick + n.duration) - start);
              duration = Math.max(duration, start + dur);
              return {
                midi: n.midi,
                vel: n.vel,
                drum: n.drum,
                start,
                dur,
                track: index,
              };
            })
            .sort((a, b) => a.start - b.start),
        }));
      if (duration > 7200)
        throw new Error("La vista previa admite hasta dos horas");
      const notes = tracks
        .flatMap((t) => t.notes)
        .sort((a, b) => a.start - b.start);
      if (!notes.length)
        throw new Error("El MIDI no contiene notas reproducibles");
      return {
        tracks,
        notes,
        duration,
        bpm: smpte ? null : Math.round((60000000 / map[0].us) * 10) / 10,
      };
    }
    constructor() {
      this.ctx = null;
      this.master = null;
      this.tracks = [];
      this.notes = [];
      this.duration = 0;
      this.offset = 0;
      this.playing = false;
      this.volume = 0.5;
      this.voices = new Set();
      this.gains = [];
      this.onTick = null;
      this.onEnd = null;
      this.generation = 0;
      this.playRequest = 0;
    }
    cancelLoad() {
      this.generation++;
      this.controller?.abort();
      this.controller = null;
    }
    async load(url) {
      this.cancelLoad();
      this.stop();
      this.notes = [];
      this.tracks = [];
      this.duration = 0;
      const generation = this.generation;
      this.controller = new AbortController();
      const res = await fetch(url, {
        signal: this.controller.signal,
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok)
        throw new Error(`Descarga no disponible (HTTP ${res.status})`);
      let buffer;
      if (url.startsWith("https://api.github.com/")) {
        const blob = await res.json();
        if (blob.encoding !== "base64" || typeof blob.content !== "string")
          throw new Error("GitHub no devolvió el MIDI");
        const binary = atob(blob.content.replace(/\s/g, ""));
        if (binary.length > 16 * 1024 * 1024)
          throw new Error("MIDI demasiado grande");
        buffer = Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer;
      } else buffer = await res.arrayBuffer();
      const data = MidiPlayer.parse(buffer);
      if (generation !== this.generation)
        throw new DOMException("Carga cancelada", "AbortError");
      Object.assign(this, data);
      if (this.ctx) this.buildGains();
      return data;
    }
    async activate() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error("Web Audio no está disponible");
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        this.buildGains();
      }
      if (this.ctx.state === "suspended") await this.ctx.resume();
    }
    buildGains() {
      this.gains.forEach((g) => g.disconnect());
      this.gains = this.tracks.map((t) => {
        const g = this.ctx.createGain();
        g.gain.value = t.muted ? 0 : 1;
        g.connect(this.master);
        return g;
      });
    }
    setVolume(v) {
      this.volume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
      if (this.master)
        this.master.gain.setTargetAtTime(
          this.volume,
          this.ctx.currentTime,
          0.02,
        );
    }
    toggleTrack(index) {
      const t = this.tracks[index];
      if (!t) return false;
      t.muted = !t.muted;
      if (this.gains[index])
        this.gains[index].gain.setTargetAtTime(
          t.muted ? 0 : 1,
          this.ctx.currentTime,
          0.01,
        );
      return t.muted;
    }
    get position() {
      return this.playing
        ? Math.max(0, Math.min(this.duration, this.ctx.currentTime - this.t0))
        : this.offset;
    }
    async play() {
      if (this.playing || !this.notes.length) return;
      const gen = this.generation,
        request = ++this.playRequest;
      await this.activate();
      if (
        gen !== this.generation ||
        request !== this.playRequest ||
        !this.notes.length ||
        this.playing
      )
        return;
      if (this.offset >= this.duration - 0.01) this.offset = 0;
      this.t0 = this.ctx.currentTime + 0.04 - this.offset;
      this.playing = true;
      this.i = this.notes.findIndex((n) => n.start >= this.offset);
      if (this.i < 0) this.i = this.notes.length;
      for (const n of this.notes) {
        if (n.start >= this.offset) break;
        if (n.start + n.dur > this.offset)
          this.note(
            { ...n, dur: n.start + n.dur - this.offset },
            this.ctx.currentTime + 0.04,
          );
      }
      this.tick();
      this.timer = setInterval(() => this.tick(), 60);
      const frame = () => {
        if (!this.playing) return;
        this.emit();
        this.raf = requestAnimationFrame(frame);
      };
      this.raf = requestAnimationFrame(frame);
    }
    tick() {
      if (!this.playing) return;
      const horizon = this.ctx.currentTime + 0.2 - this.t0;
      while (
        this.i < this.notes.length &&
        this.notes[this.i].start <= horizon
      ) {
        const n = this.notes[this.i++];
        this.note(n, this.t0 + n.start);
      }
      if (this.ctx.currentTime - this.t0 >= this.duration) {
        this.stop();
        this.onEnd?.();
      }
    }
    note(n, when) {
      if (this.voices.size >= 160) return;
      const ctx = this.ctx,
        start = Math.max(ctx.currentTime + 0.005, when),
        dur = n.drum ? 0.08 : Math.min(6, n.dur);
      const gain = ctx.createGain();
      gain.connect(this.gains[n.track] || this.master);
      let src, filter;
      if (n.drum) {
        const frames = Math.floor(ctx.sampleRate * 0.08),
          buf = ctx.createBuffer(1, frames, ctx.sampleRate),
          data = buf.getChannelData(0);
        for (let k = 0; k < frames; k++)
          data[k] = (Math.random() * 2 - 1) * (1 - k / frames) ** 2;
        src = ctx.createBufferSource();
        src.buffer = buf;
        filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 600 + n.midi * 20;
      } else {
        src = ctx.createOscillator();
        src.type = n.midi < 48 ? "sine" : "triangle";
        const hz = 440 * 2 ** ((n.midi - 69) / 12);
        src.frequency.value = hz;
        filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = Math.min(9000, hz * 6);
      }
      src.connect(filter);
      filter.connect(gain);
      const vol = Math.max(0.001, n.vel * 0.22);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.05);
      src.start(start);
      src.stop(start + dur + 0.08);
      this.voices.add(src);
      src.onended = () => {
        this.voices.delete(src);
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    kill() {
      for (const v of this.voices)
        try {
          v.stop();
        } catch {}
      this.voices.clear();
    }
    pause() {
      // Invalidate a pending resume too: it must not start after the user paused.
      this.playRequest++;
      if (!this.playing) return;
      this.offset = this.position;
      this.playing = false;
      clearInterval(this.timer);
      cancelAnimationFrame(this.raf);
      this.kill();
      this.emit();
    }
    stop() {
      this.playRequest++;
      this.playing = false;
      this.offset = 0;
      this.i = 0;
      clearInterval(this.timer);
      cancelAnimationFrame(this.raf);
      this.kill();
      this.emit();
    }
    seek(sec) {
      const was = this.playing;
      this.pause();
      this.offset = Math.max(0, Math.min(this.duration, Number(sec) || 0));
      this.emit();
      if (was) return this.play();
    }
    emit() {
      this.onTick?.(this.position, this.duration);
    }
    destroy() {
      this.cancelLoad();
      this.stop();
      this.notes = [];
      this.tracks = [];
      this.ctx?.close();
      this.ctx = null;
      this.master = null;
    }
  }
  window.MidiPlayer = MidiPlayer;
})();
