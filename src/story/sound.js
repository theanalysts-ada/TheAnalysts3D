// A few sounds of the office, made with the Web Audio API (no sound files). Off by default:
// the reader turns them on with the "Sound" button, and the choice is remembered.
let context = null;
let on = localStorage.getItem("night-shift-sound") === "on";

export function soundOn() { return on; }
export function setSound(value) {
  on = value;
  localStorage.setItem("night-shift-sound", on ? "on" : "off");
  if (on && !context) context = new AudioContext();
}

function noise(seconds) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = context.createBufferSource();
  source.buffer = buffer;
  return source;
}

function tone(frequency, start, length, volume, type = "sine") {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + .01);
  gain.gain.exponentialRampToValueAtTime(.0001, start + length);
  osc.connect(gain).connect(context.destination);
  osc.start(start);
  osc.stop(start + length + .05);
}

const sounds = {
  // A rubber stamp hitting paper: a low thump and a short slap.
  stamp(t) {
    tone(70, t, .18, .5);
    const slap = noise(.08);
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1400;
    const gain = context.createGain();
    gain.gain.value = .35;
    slap.connect(filter).connect(gain).connect(context.destination);
    slap.start(t);
  },
  // An old telephone bell: two rings.
  ring(t) {
    for (const start of [0, .45]) {
      for (let k = 0; k < 12; k++) tone(k % 2 ? 1180 : 1320, t + start + k * .025, .05, .05, "square");
    }
  },
  // A page or a card: a soft brush of paper.
  paper(t) {
    const brush = noise(.18);
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2600;
    const gain = context.createGain();
    gain.gain.value = .12;
    brush.connect(filter).connect(gain).connect(context.destination);
    brush.start(t);
  },
  // The dial of the safe: a click.
  click(t) { tone(1900, t, .03, .08, "triangle"); },
};

export function playSound(name) {
  if (!on || !sounds[name]) return;
  if (!context) context = new AudioContext();
  if (context.state === "suspended") context.resume();
  sounds[name](context.currentTime + .01);
}
