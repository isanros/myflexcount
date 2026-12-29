let audio: AudioContext | null = null;

// iOS solo permite sonido si el AudioContext arranca dentro de un toque.
export function desbloquearAudio() {
  try {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
    const silencio = audio.createBufferSource();
    silencio.buffer = audio.createBuffer(1, 1, audio.sampleRate);
    silencio.connect(audio.destination);
    silencio.start();
  } catch (error) {
    console.warn('Sin sonido:', error);
  }
}

/** iOS lo detiene al pasar la app a segundo plano. */
export function reanudarAudio() {
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
}

export function pitar() {
  if (!audio) return;
  reanudarAudio();
  const t = audio.currentTime;
  const oscilador = audio.createOscillator();
  const volumen = audio.createGain();
  oscilador.type = 'square';
  oscilador.frequency.value = 988;
  volumen.gain.setValueAtTime(0.0001, t);
  volumen.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
  volumen.gain.setValueAtTime(0.4, t + 0.1);
  volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  oscilador.connect(volumen).connect(audio.destination);
  oscilador.start(t);
  oscilador.stop(t + 0.16);
}
