/**
 * InterferenceModule
 * Predictable, deterministic 1D/2D wave-interference simulation for molten-slag channels.
 * Models two ripple sources (A & B) with amplitude, phase, direction, and propagation,
 * computes wave meetings, resulting envelope/instantaneous amplitudes, cancellation points,
 * and channel stabilization thresholds.
 */
(function (namespace) {
  'use strict';

  const DEFAULT_SAMPLES = 17;
  const WAVE_NUMBER = 1.05; // Gentle spatial phase gradient across a narrow channel
  const ANGULAR_SPEED = 5.2; // Rad/s propagation speed
  const CANCELLATION_THRESHOLD = 0.45;
  const STABILIZE_MEAN_THRESHOLD = 0.62;
  const MIN_CANCELLATION_POINTS = 4;

  function normalizeAngle(rad) {
    let a = rad % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a;
  }

  /**
   * Evaluates wave interference across `sampleCount` points in u in [0, 1]
   * for two ripple sources at simulation time `timeSec`.
   */
  function evaluateChannelInterference(sourceA, sourceB, timeSec, options) {
    const opts = options || {};
    const sampleCount = Math.max(5, opts.sampleCount || DEFAULT_SAMPLES);
    const k = typeof opts.waveNumber === 'number' ? opts.waveNumber : WAVE_NUMBER;
    const omega = typeof opts.angularSpeed === 'number' ? opts.angularSpeed : ANGULAR_SPEED;
    const cancelThresh =
      typeof opts.cancellationThreshold === 'number'
        ? opts.cancellationThreshold
        : CANCELLATION_THRESHOLD;

    const ampA = typeof sourceA.amplitude === 'number' ? sourceA.amplitude : 1;
    const dirA = sourceA.direction === -1 ? -1 : 1;
    const phaseA = typeof sourceA.phase === 'number' ? sourceA.phase : 0;
    const propA = typeof sourceA.propagation === 'number' ? Math.max(0, Math.min(1, sourceA.propagation)) : 1;

    const ampB = typeof sourceB.amplitude === 'number' ? sourceB.amplitude : 1;
    const dirB = sourceB.direction === -1 ? -1 : 1;
    const phaseB = typeof sourceB.phase === 'number' ? sourceB.phase : 0;
    const propB = typeof sourceB.propagation === 'number' ? Math.max(0, Math.min(1, sourceB.propagation)) : 1;

    const samples = [];
    const cancellationPoints = [];
    let amplitudeSum = 0;
    let peakAmplitude = 0;
    let minAmplitude = Infinity;

    for (let i = 0; i < sampleCount; i += 1) {
      const u = i / (sampleCount - 1);

      // Propagation front envelope: wave A enters from left (dirA=1) or right (dirA=-1)
      const distA = dirA === 1 ? u : 1 - u;
      const distB = dirB === 1 ? u : 1 - u;
      const effAmpA = distA <= propA ? ampA : 0;
      const effAmpB = distB <= propB ? ampB : 0;

      const thetaA = k * dirA * (u - 0.5) + phaseA;
      const thetaB = k * dirB * (u - 0.5) + phaseB;

      const waveA = effAmpA * Math.sin(thetaA - omega * timeSec);
      const waveB = effAmpB * Math.sin(thetaB - omega * timeSec);
      const netWave = waveA + waveB;

      // Exact analytical peak envelope of two harmonic waves at position u
      const deltaTheta = thetaA - thetaB;
      const resultingAmplitude = Math.sqrt(
        Math.max(0, effAmpA * effAmpA + effAmpB * effAmpB + 2 * effAmpA * effAmpB * Math.cos(deltaTheta))
      );

      amplitudeSum += resultingAmplitude;
      if (resultingAmplitude > peakAmplitude) peakAmplitude = resultingAmplitude;
      if (resultingAmplitude < minAmplitude) minAmplitude = resultingAmplitude;

      const isCancelled =
        effAmpA > 0 && effAmpB > 0 && resultingAmplitude <= cancelThresh;

      if (isCancelled) {
        cancellationPoints.push({
          index: i,
          u,
          amplitude: resultingAmplitude
        });
      }

      samples.push({
        index: i,
        u,
        waveA,
        waveB,
        netWave,
        resultingAmplitude,
        isCancelled
      });
    }

    const meanAmplitude = amplitudeSum / sampleCount;
    const maxPossible = Math.max(0.001, ampA + ampB);
    const opposing = dirA === -dirB;
    const fullyPropagated = propA >= 0.99 && propB >= 0.99;
    const cancellationRatio = cancellationPoints.length / sampleCount;
    const stabilizationScore = Math.max(0, Math.min(1, 1 - meanAmplitude / maxPossible));

    const stabilized =
      opposing &&
      fullyPropagated &&
      cancellationPoints.length >= MIN_CANCELLATION_POINTS &&
      meanAmplitude <= STABILIZE_MEAN_THRESHOLD;

    return {
      sourceA: { amplitude: ampA, direction: dirA, phase: normalizeAngle(phaseA), propagation: propA },
      sourceB: { amplitude: ampB, direction: dirB, phase: normalizeAngle(phaseB), propagation: propB },
      opposing,
      fullyPropagated,
      samples,
      cancellationPoints,
      cancellationRatio,
      meanAmplitude,
      peakAmplitude,
      minAmplitude,
      stabilizationScore,
      stabilized
    };
  }

  function createInterferenceModule() {
    return {
      evaluateChannelInterference,
      CONSTANTS: Object.freeze({
        DEFAULT_SAMPLES,
        WAVE_NUMBER,
        ANGULAR_SPEED,
        CANCELLATION_THRESHOLD,
        STABILIZE_MEAN_THRESHOLD,
        MIN_CANCELLATION_POINTS
      })
    };
  }

  namespace.modules.InterferenceModule = {
    createInterferenceModule,
    evaluateChannelInterference
  };
})(window.CrucibleGame);
