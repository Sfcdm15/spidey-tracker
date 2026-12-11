import type { SfxName } from '../game/engine';

/**
 * Sintetizador retrô — apenas Web Audio API (nenhum arquivo MP3).
 * Cada efeito também dispara navigator.vibrate(20) quando disponível.
 * O AudioContext só inicia após um gesto do usuário → `unlock()`.
 */
const MUTE_KEY = 'spidey:muted';

class RetroAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voiceAudio: HTMLAudioElement | null = null;
  private voiceFilter: BiquadFilterNode | null = null;
  private voiceGain: GainNode | null = null;
  muted: boolean;

  constructor() {
    let stored = false;
    try {
      stored = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      /* storage indisponível */
    }
    this.muted = stored;
  }

  unlock() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(value: boolean) {
    this.muted = value;
    if (value) this.stopSpideyVoice();
    try {
      localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  private haptic(pattern: number | number[] = 20) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch {
        /* alguns navegadores bloqueiam sem gesto */
      }
    }
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    this.unlock();
    return this.ctx && this.master ? this.ctx : null;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.08, slideTo?: number, delay = 0) {
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol = 0.08, freq = 2000, delay = 0) {
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  /** Clique curto de botão tático. */
  click() {
    this.tone(1400, 0.035, 'square', 0.05);
    this.haptic(20);
  }

  /** Ping de radar / sonar com eco. */
  radarPing() {
    this.tone(1500, 0.9, 'sine', 0.14, 750);
    this.tone(1500, 0.7, 'sine', 0.05, 750, 0.32);
    this.tone(1500, 0.5, 'sine', 0.02, 750, 0.6);
    this.haptic([20, 60, 20]);
  }

  /** Alerta de ocorrência (bipes triplos agudos). */
  alert() {
    for (let i = 0; i < 3; i++) this.tone(1046, 0.08, 'square', 0.08, undefined, i * 0.13);
    this.haptic([20, 40, 20, 40, 20]);
  }

  /** Confirmação positiva (arpejo ascendente). */
  confirm() {
    [660, 880, 1320].forEach((f, i) => this.tone(f, 0.09, 'square', 0.07, undefined, i * 0.07));
    this.haptic(20);
  }

  /** Erro / ação negada. */
  deny() {
    this.tone(220, 0.15, 'square', 0.07);
    this.tone(160, 0.2, 'square', 0.07, undefined, 0.12);
    this.haptic([20, 50, 20]);
  }

  /** Estática de rádio + bipe de transmissão. */
  radio(outgoing = false) {
    this.noise(0.08, 0.07, 2600, outgoing ? 0.08 : 0);
    this.tone(outgoing ? 1600 : 1200, 0.05, 'square', 0.05, undefined, outgoing ? 0 : 0.08);
    this.haptic(20);
  }

  /** Linha de texto da tela de boot (só toca se AudioContext já estiver ativo). */
  bootTick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.tone(880 + Math.random() * 400, 0.02, 'square', 0.03);
  }

  /** Bipe suave de voz retrô durante digitação no SpideyComms. */
  typeTick() {
    this.tone(620 + Math.random() * 240, 0.018, 'triangle', 0.025);
  }

  /** Interrompe qualquer fala do Spidey em andamento. */
  stopSpideyVoice() {
    if (this.voiceAudio) {
      this.voiceAudio.pause();
      this.voiceAudio.currentTime = 0;
      this.voiceAudio.onended = null;
      this.voiceAudio.onerror = null;
      this.voiceAudio = null;
    }
  }

  /**
   * Reproduz uma fala (.mp3) passando por um BiquadFilterNode (bandpass ~1600Hz)
   * para textura de comunicador interno da máscara.
   * Volume da voz em 1.0; bipes/efeitos permanecem em 0.45.
   * Fallback silencioso para bipes sintetizados caso o .mp3 não exista.
   */
  playSpideyVoice(audioUrl: string, onEnd?: () => void) {
    this.stopSpideyVoice();
    if (this.muted) {
      onEnd?.();
      return;
    }

    this.unlock();
    const audio = new Audio(audioUrl);
    audio.volume = 1.0;
    this.voiceAudio = audio;

    let fellBack = false;
    const fallbackToBeeps = () => {
      if (fellBack) return;
      fellBack = true;
      if (this.voiceAudio === audio) this.voiceAudio = null;
      this.radio(false);
      onEnd?.();
    };

    audio.onended = () => {
      if (this.voiceAudio === audio) this.voiceAudio = null;
      onEnd?.();
    };
    audio.onerror = fallbackToBeeps;

    if (this.ctx) {
      try {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
        if (!this.voiceFilter || !this.voiceGain) {
          this.voiceFilter = this.ctx.createBiquadFilter();
          this.voiceFilter.type = 'bandpass';
          this.voiceFilter.frequency.value = 1600;
          this.voiceFilter.Q.value = 0.55;

          this.voiceGain = this.ctx.createGain();
          this.voiceGain.gain.value = 1.4;
          this.voiceFilter.connect(this.voiceGain).connect(this.ctx.destination);
        }
        const source = this.ctx.createMediaElementSource(audio);
        source.connect(this.voiceFilter);
      } catch {
        /* se Web Audio media source falhar, toca direto pelo Audio element */
      }
    }

    void audio.play().catch(fallbackToBeeps);
  }

  /** Efeitos sonoros do mini-game de combate (Fase 2). */
  sfx(name: SfxName) {
    switch (name) {
      case 'swing':
        this.noise(0.05, 0.05, 2800);
        break;
      case 'hit':
        this.noise(0.08, 0.14, 650);
        this.tone(170, 0.08, 'square', 0.08, 65);
        this.haptic(20);
        break;
      case 'block':
        this.tone(310, 0.06, 'square', 0.06);
        this.tone(220, 0.08, 'square', 0.06, undefined, 0.05);
        break;
      case 'hurt':
        this.tone(210, 0.22, 'sawtooth', 0.1, 80);
        this.haptic([25, 30, 25]);
        break;
      case 'whoosh':
        this.noise(0.14, 0.07, 1900);
        this.tone(420, 0.12, 'triangle', 0.05, 1150);
        break;
      case 'web':
        this.noise(0.07, 0.06, 3200);
        this.tone(1100, 0.07, 'triangle', 0.05, 580);
        break;
      case 'webHit':
        this.tone(740, 0.07, 'square', 0.06, 420);
        this.haptic(20);
        break;
      case 'sense':
        this.tone(1760, 0.2, 'sine', 0.09, 900);
        this.tone(2200, 0.2, 'sine', 0.05, 1100, 0.04);
        break;
      case 'perfect':
        this.tone(880, 0.06, 'square', 0.08);
        this.tone(1320, 0.06, 'square', 0.08, undefined, 0.06);
        this.tone(1760, 0.12, 'square', 0.08, undefined, 0.12);
        this.haptic([20, 30, 20]);
        break;
      case 'shoot':
        this.noise(0.09, 0.11, 900);
        this.tone(880, 0.07, 'square', 0.05, 220);
        break;
      case 'finisher':
        this.tone(130, 0.45, 'sawtooth', 0.11, 460);
        this.noise(0.35, 0.11, 450, 0.08);
        this.haptic([30, 40, 40]);
        break;
      case 'wave':
        this.tone(523, 0.08);
        this.tone(659, 0.08, 'square', 0.08, undefined, 0.09);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) =>
          this.tone(f, 0.13, 'square', 0.08, undefined, i * 0.11),
        );
        this.haptic([20, 40, 20, 40, 30]);
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((f, i) =>
          this.tone(f, 0.18, 'triangle', 0.1, undefined, i * 0.16),
        );
        this.haptic([40, 60, 40]);
        break;
      case 'heartbeat':
        this.tone(105, 0.09, 'sine', 0.08, 70);
        this.tone(85, 0.12, 'sine', 0.06, 55, 0.14);
        break;
    }
  }
}

export const retroAudio = new RetroAudio();
