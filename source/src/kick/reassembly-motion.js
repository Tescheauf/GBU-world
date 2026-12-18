// Fixed eight-second five-limb recovery curve.
// Adapted from the GBU campus "kick / reassembly" prototype (night/src/reassembly-motion.js),
// which is itself an authored timing table, not a physics simulation. No external assets.
//
// stages: impact (0–0.62) -> settling (0.62–start) -> crawling (start–dock)
//         -> docking (dock–7.78) -> joined (>=7.78)
const clamp = (n) => Math.max(0, Math.min(1, n));
const smooth = (n) => { n = clamp(n); return n * n * (3 - 2 * n); };

const starts = [1.34, 1.12, 1.47, 1.68, 1.29];
const docks = [6.44, 6.05, 6.56, 6.27, 6.78];
const cycles = [4, 5, 5, 4, 4];

export const REASSEMBLY_SECONDS = 8;
export const REASSEMBLY_RISING_SECONDS = 1.4;
export const REASSEMBLY_LIMBS = 5;

export function reassemblyMotion(time, index) {
  const i = Math.max(0, Math.min(REASSEMBLY_LIMBS - 1, index | 0));
  const t = Math.max(0, Math.min(REASSEMBLY_SECONDS, time));
  const start = starts[i];
  const dock = docks[i];
  const travel = clamp((t - start) / (dock - start));
  const steps = travel * cycles[i];
  const step = Math.min(cycles[i] - 1, Math.floor(steps));
  const phase = travel === 1 ? 1 : steps - step;

  // Most translation happens AFTER a hand/toe has planted; recovery holds position.
  const pull = smooth((phase - 0.22) / 0.46);
  const progress = travel === 1 ? 1 : (step + pull) / cycles[i];
  const docking = smooth((t - dock) / (7.78 - dock));
  const launch = smooth(t / 0.61);
  const ground = smooth((t - 0.62) / 0.48) * (1 - docking);
  const working = smooth((t - start) / 0.23) * (1 - docking);
  const plant = smooth(phase / 0.20) * (1 - smooth((phase - 0.69) / 0.25));
  const recoil = Math.sin(phase * Math.PI * 2) * 0.020 * working;
  const separation = launch * (1 - progress * 0.91) * (1 - docking);
  const twitch = (Math.sin(t * 21.3 + i * 2.7) + Math.sin(t * 33.1 - i)) * 0.5;

  return {
    time: t,
    phase,
    step,
    progress,
    docking,
    launch,
    ground,
    working,
    plant,
    pull,
    recoil,
    separation,
    lift: Math.sin(smooth((phase - 0.70) / 0.30) * Math.PI) * 0.04 * working,
    twitch: twitch * (0.25 + 0.75 * plant) * working,
    dockPulse: Math.sin(docking * Math.PI * 3) * (1 - docking) * docking,
    stage: t < 0.62 ? 'impact' : t < start ? 'settling' : t < dock ? 'crawling' : t < 7.78 ? 'docking' : 'joined',
  };
}

export default reassemblyMotion;
