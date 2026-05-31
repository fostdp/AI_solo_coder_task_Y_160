import { ref, watch, onMounted, onUnmounted, mergeProps, useSSRContext, computed, createSSRApp } from "vue";
import { ssrRenderAttrs, ssrRenderStyle, ssrInterpolate, ssrRenderAttr, ssrRenderClass, ssrRenderList, ssrRenderComponent } from "vue/server-renderer";
class Matrix {
  constructor(rows, cols) {
    this.rows = rows;
    this.cols = cols;
    this.data = new Array(rows).fill(null).map(() => new Array(cols).fill(0));
  }
  static identity(size) {
    const mat = new Matrix(size, size);
    for (let i = 0; i < size; i++) {
      mat.data[i][i] = 1;
    }
    return mat;
  }
  set(row, col, value) {
    this.data[row][col] = value;
  }
  get(row, col) {
    return this.data[row][col];
  }
  add(other) {
    const result = new Matrix(this.rows, this.cols);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) {
        result.data[i][j] = this.data[i][j] + other.data[i][j];
      }
    }
    return result;
  }
  subtract(other) {
    const result = new Matrix(this.rows, this.cols);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) {
        result.data[i][j] = this.data[i][j] - other.data[i][j];
      }
    }
    return result;
  }
  multiply(other) {
    const result = new Matrix(this.rows, other.cols);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < other.cols; j++) {
        let sum = 0;
        for (let k = 0; k < this.cols; k++) {
          sum += this.data[i][k] * other.data[k][j];
        }
        result.data[i][j] = sum;
      }
    }
    return result;
  }
  scale(scalar) {
    const result = new Matrix(this.rows, this.cols);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) {
        result.data[i][j] = this.data[i][j] * scalar;
      }
    }
    return result;
  }
  transpose() {
    const result = new Matrix(this.cols, this.rows);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) {
        result.data[j][i] = this.data[i][j];
      }
    }
    return result;
  }
  inverse() {
    if (this.rows !== this.cols) throw new Error("Matrix must be square");
    const n = this.rows;
    const aug = new Matrix(n, 2 * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        aug.data[i][j] = this.data[i][j];
      }
      aug.data[i][i + n] = 1;
    }
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(aug.data[k][i]) > Math.abs(aug.data[maxRow][i])) {
          maxRow = k;
        }
      }
      [aug.data[i], aug.data[maxRow]] = [aug.data[maxRow], aug.data[i]];
      const pivot = aug.data[i][i];
      if (Math.abs(pivot) < 1e-10) throw new Error("Matrix is singular");
      for (let j = i; j < 2 * n; j++) {
        aug.data[i][j] /= pivot;
      }
      for (let k = 0; k < n; k++) {
        if (k !== i) {
          const factor = aug.data[k][i];
          for (let j = i; j < 2 * n; j++) {
            aug.data[k][j] -= factor * aug.data[i][j];
          }
        }
      }
    }
    const inv = new Matrix(n, n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        inv.data[i][j] = aug.data[i][j + n];
      }
    }
    return inv;
  }
  copy() {
    const result = new Matrix(this.rows, this.cols);
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) {
        result.data[i][j] = this.data[i][j];
      }
    }
    return result;
  }
}
class DynamicStallModel {
  constructor() {
    this.alphaPrime = 0;
    this.alphaDoublePrime = 0;
    this.CnPrime = 0;
    this.Cv = 0;
    this.f = 1;
    this.tau1 = 0.05;
    this.tau2 = 0.02;
    this.stallAngle = 15 * Math.PI / 180;
    this.clAlpha = 2 * Math.PI;
    this.clMax = 1.4;
    this.cdMin = 0.01;
    this.cm0 = -0.02;
    this.time = 0;
  }
  reset() {
    this.alphaPrime = 0;
    this.alphaDoublePrime = 0;
    this.CnPrime = 0;
    this.Cv = 0;
    this.f = 1;
    this.time = 0;
  }
  calculateStaticCoefficients(alpha) {
    const alphaDeg = alpha * 180 / Math.PI;
    const stallDeg = this.stallAngle * 180 / Math.PI;
    let cl, cd, cm;
    if (Math.abs(alphaDeg) < stallDeg) {
      cl = this.clAlpha * alpha;
      cd = this.cdMin + 0.05 * alpha * alpha;
      cm = this.cm0 * alpha / this.stallAngle;
    } else {
      const sign = Math.sign(alpha);
      const excess = Math.abs(alphaDeg) - stallDeg;
      const decay = Math.exp(-excess / 8);
      cl = sign * this.clMax * (0.8 + 0.2 * decay);
      cd = 0.1 + 0.8 * (1 - Math.cos(2 * alpha));
      cm = sign * 0.15 * (1 - decay);
    }
    return { cl, cd, cm };
  }
  update(alpha, alphaDot, pitchRate, dt2, Mach = 0.1) {
    this.time += dt2;
    const c = 1;
    const V = 20;
    const alphaEq = alpha + pitchRate * c / (2 * V);
    const staticCoeff = this.calculateStaticCoefficients(alphaEq);
    const tau = this.tau1 * (1 + 10 * Math.pow(Math.abs(alphaDot * c / V), 0.5));
    this.alphaPrime += (alphaEq - this.alphaPrime) * (dt2 / tau);
    const staticPrime = this.calculateStaticCoefficients(this.alphaPrime);
    const tau2 = this.tau2 * (1 + 5 * Math.abs(alphaDot * c / V));
    this.alphaDoublePrime += (this.alphaPrime - this.alphaDoublePrime) * (dt2 / tau2);
    const staticDoublePrime = this.calculateStaticCoefficients(this.alphaDoublePrime);
    const deltaAlpha = alpha - this.alphaPrime;
    const vortexStrength = Math.abs(deltaAlpha) > 0.1 ? Math.min(Math.abs(deltaAlpha) * 2, 1) * Math.sign(deltaAlpha) : 0;
    this.Cv += (vortexStrength - this.Cv) * (dt2 / (tau * 2));
    const fVortex = 1 - Math.abs(this.Cv) * 0.3;
    const cl = staticPrime.cl * fVortex + 0.5 * (staticPrime.cl - staticDoublePrime.cl) + 0.2 * alphaDot * c / V;
    const cd = staticPrime.cd * (1 + 0.5 * Math.abs(this.Cv)) + 0.02 * Math.abs(alphaDot * c / V);
    const cm = staticPrime.cm * fVortex + 0.1 * this.Cv + 0.05 * pitchRate * c / V;
    const stalled = Math.abs(alpha * 180 / Math.PI) > this.stallAngle * 180 / Math.PI || Math.abs(this.Cv) > 0.3;
    return {
      cl,
      cd,
      cm,
      clStatic: staticCoeff.cl,
      cdStatic: staticCoeff.cd,
      cmStatic: staticCoeff.cm,
      alphaPrime: this.alphaPrime,
      vortexStrength: this.Cv,
      stalled
    };
  }
}
class AeroelasticStability {
  constructor(params) {
    this.params = {
      mass: params.mass || 100,
      chord: params.chord || 1,
      span: params.span || 1,
      naturalFreq: params.naturalFreq || 2,
      structuralDamping: params.structuralDamping || 0.02,
      rho: params.rho || 1.225,
      numModes: params.numModes || 2,
      ...params
    };
    this.dynamicStall = new DynamicStallModel();
    this.M = null;
    this.K = null;
    this.C_struct = null;
    this.C_aero = null;
    this.K_aero = null;
    this.displacements = [];
    this.velocities = [];
    this.eigenResults = [];
    this.flutterSpeed = null;
    this.criticalDamping = null;
    this.buildMatrices();
  }
  buildMatrices() {
    const n = this.params.numModes;
    this.M = new Matrix(n, n);
    this.K = new Matrix(n, n);
    this.C_struct = new Matrix(n, n);
    for (let i = 0; i < n; i++) {
      const omega_i = 2 * Math.PI * this.params.naturalFreq * (1 + i * 0.3);
      this.M.set(i, i, this.params.mass * (1 + i * 0.5));
      this.K.set(i, i, this.M.get(i, i) * omega_i * omega_i);
      this.C_struct.set(i, i, 2 * this.M.get(i, i) * omega_i * this.params.structuralDamping);
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j) {
          this.K.set(i, j, this.K.get(i, i) * 0.1);
          this.C_struct.set(i, j, this.C_struct.get(i, i) * 0.05);
        }
      }
    }
  }
  buildAerodynamicMatrices(windSpeed, angleOfAttack, reducedFreq) {
    const n = this.params.numModes;
    this.C_aero = new Matrix(n, n);
    this.K_aero = new Matrix(n, n);
    const q = 0.5 * this.params.rho * windSpeed * windSpeed;
    const c = this.params.chord;
    const s = this.params.span;
    const Theodorsen_C = this.calculateTheodorsenFunction(reducedFreq);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const modeInfluence = 1 / (1 + Math.abs(i - j) * 0.5);
        const liftSlope = 2 * Math.PI * Theodorsen_C * modeInfluence;
        const aeroDamping = -q * c * s * liftSlope * (c / (2 * (windSpeed || 1))) * 1e-3;
        const aeroStiffness = -q * c * s * liftSlope * (1 - Theodorsen_C) * 1e-3;
        this.C_aero.set(i, j, aeroDamping);
        this.K_aero.set(i, j, aeroStiffness);
      }
    }
    return { C_aero: this.C_aero, K_aero: this.K_aero };
  }
  calculateTheodorsenFunction(k) {
    if (k < 1e-3) return 1;
    const Ck = 1 - 0.165 / (1 + 0.0455 / k) - 0.335 / (1 + 0.3 / k);
    return Math.max(Ck, 0.1);
  }
  calculateSearsFunction(k) {
    if (k < 1e-3) return 1;
    const Sk = 1 - 0.5 / (1 + 0.5 / k) - 0.5 / (1 + 2 / k);
    return Math.max(Sk, 0);
  }
  solveEigenValues(windSpeed, angleOfAttack) {
    const n = this.params.numModes;
    const omega = 2 * Math.PI * this.params.naturalFreq;
    const reducedFreq = omega * this.params.chord / (windSpeed || 1);
    this.buildAerodynamicMatrices(windSpeed, angleOfAttack, reducedFreq);
    const C_total = this.C_struct.add(this.C_aero);
    const K_total = this.K.add(this.K_aero);
    this.eigenResults = [];
    for (let i = 0; i < n; i++) {
      const m_ii = this.M.data[i][i];
      const c_ii = C_total.data[i][i];
      const k_ii = K_total.data[i][i];
      const omega_n = Math.sqrt(Math.max(k_ii / m_ii, 0));
      const freq = omega_n / (2 * Math.PI);
      const criticalDamping = 2 * m_ii * omega_n;
      const dampingRatio = criticalDamping > 0 ? c_ii / criticalDamping : this.params.structuralDamping;
      const aeroDamping = this.C_aero.data[i][i] / (2 * m_ii * omega_n + 1e-10);
      const totalDamping = dampingRatio + aeroDamping;
      this.eigenResults.push({
        eigenvalue: totalDamping,
        frequency: freq,
        damping: totalDamping,
        modeIndex: i,
        isUnstable: totalDamping > 1e-3
      });
    }
    const unstableModes = this.eigenResults.filter((r) => r.isUnstable);
    this.flutterDetected = unstableModes.length > 0;
    if (this.flutterDetected) {
      this.flutterSpeed = windSpeed;
      this.criticalMode = unstableModes.reduce(
        (a, b) => a.damping > b.damping ? a : b
      );
    }
    return this.eigenResults;
  }
  calculateFlutterBoundary(windSpeedRange, angleOfAttackRange) {
    const boundary = [];
    for (const alpha of angleOfAttackRange) {
      let flutterSpeed = null;
      for (const V of windSpeedRange) {
        const results = this.solveEigenValues(V, alpha);
        const hasUnstable = results.some((r) => r.isUnstable);
        if (hasUnstable && flutterSpeed === null) {
          flutterSpeed = V;
          break;
        }
      }
      boundary.push({
        angleOfAttack: alpha,
        flutterSpeed: flutterSpeed || Math.max(...windSpeedRange)
      });
    }
    return boundary;
  }
  timeStepSimulation(windSpeed, angleOfAttack, dt2, externalForces = null) {
    const n = this.params.numModes;
    if (this.displacements.length === 0) {
      this.displacements = new Array(n).fill(0);
      this.velocities = new Array(n).fill(0);
    }
    const alpha = angleOfAttack * Math.PI / 180;
    const pitchRate = this.velocities[0] * 0.1;
    const alphaDot = this.velocities[0] * 0.05;
    const aeroCoeff = this.dynamicStall.update(alpha, alphaDot, pitchRate, dt2);
    const q = 0.5 * this.params.rho * windSpeed * windSpeed;
    const c = this.params.chord;
    const s = this.params.span;
    const forces = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const lift = q * c * s * aeroCoeff.cl * (1 - 0.1 * i);
      const moment = q * c * c * s * aeroCoeff.cm * (1 - 0.1 * i);
      forces[i] = lift * 0.1 + moment * 0.01;
      if (externalForces && externalForces[i]) {
        forces[i] += externalForces[i];
      }
    }
    const omega = 2 * Math.PI * this.params.naturalFreq;
    const reducedFreq = omega * c / (windSpeed || 1);
    this.buildAerodynamicMatrices(windSpeed, angleOfAttack, reducedFreq);
    const C_total = this.C_struct.add(this.C_aero);
    const K_total = this.K.add(this.K_aero);
    const accelerations = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let force = forces[i];
      for (let j = 0; j < n; j++) {
        force -= C_total.data[i][j] * this.velocities[j];
        force -= K_total.data[i][j] * this.displacements[j];
      }
      accelerations[i] = force / this.M.data[i][i];
      const nonlinearSpring = 0.1 * this.displacements[i] * this.displacements[i] * this.displacements[i];
      accelerations[i] -= nonlinearSpring / this.M.data[i][i];
    }
    for (let i = 0; i < n; i++) {
      this.velocities[i] += accelerations[i] * dt2;
      this.displacements[i] += this.velocities[i] * dt2;
      const maxDisp = 0.5;
      if (Math.abs(this.displacements[i]) > maxDisp) {
        this.displacements[i] = Math.sign(this.displacements[i]) * maxDisp;
        this.velocities[i] *= -0.5;
      }
    }
    const eigenResults = this.solveEigenValues(windSpeed, angleOfAttack);
    const criticalMode = eigenResults.reduce((a, b) => a.damping > b.damping ? a : b);
    return {
      displacements: [...this.displacements],
      velocities: [...this.velocities],
      accelerations,
      aerodynamicCoefficients: aeroCoeff,
      criticalMode,
      flutterDetected: this.flutterDetected,
      totalDamping: criticalMode.damping,
      modalFrequencies: eigenResults.map((r) => r.frequency)
    };
  }
  analyzeStability(windSpeed, angleOfAttack) {
    const results = this.solveEigenValues(windSpeed, angleOfAttack);
    const dampingRatios = results.map((r) => r.damping);
    const frequencies = results.map((r) => r.frequency);
    const minDamping = Math.min(...dampingRatios);
    const maxDamping = Math.max(...dampingRatios);
    const criticalMode = results.reduce((a, b) => a.damping > b.damping ? a : b);
    const flutterMargin = Math.max(0, -criticalMode.damping * 100);
    return {
      windSpeed,
      angleOfAttack,
      isStable: maxDamping <= 0,
      criticalMode,
      minDamping,
      maxDamping,
      flutterMargin,
      dampingRatios,
      frequencies,
      allModes: results
    };
  }
  reset() {
    this.displacements = [];
    this.velocities = [];
    this.dynamicStall.reset();
    this.flutterDetected = false;
    this.flutterSpeed = null;
  }
  getVortexDistribution() {
    const vortices = [];
    const Cv = this.dynamicStall.Cv;
    for (let i = 0; i < Math.abs(Cv) * 5; i++) {
      vortices.push({
        strength: Cv * 0.2 * (1 - i * 0.2),
        age: i * 0.1,
        position: { x: 1 + i * 0.3, y: Math.sin(i) * Cv * 0.5 }
      });
    }
    return vortices;
  }
}
const dt = 0.01;
const _sfc_main$2 = {
  __name: "FlutterSimulation",
  __ssrInlineRender: true,
  props: {
    windSpeed: { type: Number, default: 10 },
    angleOfAttack: { type: Number, default: 5 },
    damping: { type: Number, default: 0.05 },
    naturalFreq: { type: Number, default: 2 }
  },
  emits: ["update-status", "save-snapshot"],
  setup(__props, { expose: __expose, emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const containerRef = ref(null);
    const backgroundRef = ref(null);
    const vortexRef = ref(null);
    const bladeRef = ref(null);
    const aeroRef = ref(null);
    const uiRef = ref(null);
    let animationId = null;
    let aeroelasticSystem = null;
    const vortices = ref([]);
    const displacementHistory = ref([]);
    const forceHistory = ref([]);
    function initCanvases() {
      const container = containerRef.value;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const canvases = [backgroundRef, vortexRef, bladeRef, aeroRef, uiRef];
      canvases.forEach((ref2) => {
        if (ref2.value) {
          ref2.value.width = rect.width * dpr;
          ref2.value.height = rect.height * dpr;
          const ctx = ref2.value.getContext("2d");
          ctx.scale(dpr, dpr);
        }
      });
      drawBackground();
    }
    function drawBackground() {
      const canvas = backgroundRef.value;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);
      ctx.clearRect(0, 0, width, height);
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, "#0a0a1a");
      gradient.addColorStop(1, "#1a1a3a");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = "rgba(0, 212, 255, 0.1)";
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, height * 0.5);
      ctx.lineTo(width, height * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    function drawBlade(ctx, width, height, displacement, angle) {
      const centerX = width * 0.3;
      const centerY = height * 0.5 + displacement * height * 0.3;
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(angle * Math.PI / 180);
      const chord = width * 0.25;
      const thickness = chord * 0.15;
      ctx.beginPath();
      ctx.moveTo(-chord * 0.5, 0);
      ctx.quadraticCurveTo(-chord * 0.2, -thickness, chord * 0.3, -thickness * 0.3);
      ctx.quadraticCurveTo(chord * 0.5, 0, chord * 0.3, thickness * 0.3);
      ctx.quadraticCurveTo(-chord * 0.2, thickness, -chord * 0.5, 0);
      const gradient = ctx.createLinearGradient(-chord * 0.5, -thickness, chord * 0.5, thickness);
      gradient.addColorStop(0, "#00d4ff");
      gradient.addColorStop(0.5, "#0099cc");
      gradient.addColorStop(1, "#006699");
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-chord * 0.45, 0, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.restore();
    }
    function drawVortices(ctx, width, height) {
      const centerX = width * 0.55;
      vortices.value.forEach((vortex) => {
        const x = centerX + vortex.position.x * width * 0.1;
        const y = height * 0.5 + vortex.position.y * height * 0.3;
        const alpha = Math.max(0, 1 - vortex.age * 0.5);
        const radius = Math.abs(vortex.strength) * 20 + 5;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(107, 203, 119, ${alpha * 0.3})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(107, 203, 119, ${alpha})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        const rotation = vortex.strength > 0 ? 1 : -1;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.5, 0, Math.PI * 1.5 * rotation);
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }
    function drawAeroForces(ctx, width, height, aeroCoeff, displacement) {
      const centerX = width * 0.3;
      const centerY = height * 0.5 + displacement * height * 0.3;
      const liftMagnitude = Math.abs(aeroCoeff.cl) * 50;
      const dragMagnitude = Math.abs(aeroCoeff.cd) * 50;
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(centerX, centerY - liftMagnitude);
      ctx.strokeStyle = "#ff6b6b";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - liftMagnitude);
      ctx.lineTo(centerX - 5, centerY - liftMagnitude + 10);
      ctx.lineTo(centerX + 5, centerY - liftMagnitude + 10);
      ctx.closePath();
      ctx.fillStyle = "#ff6b6b";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(centerX + dragMagnitude, centerY);
      ctx.strokeStyle = "#ffd93d";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(centerX + dragMagnitude, centerY);
      ctx.lineTo(centerX + dragMagnitude - 10, centerY - 5);
      ctx.lineTo(centerX + dragMagnitude - 10, centerY + 5);
      ctx.closePath();
      ctx.fillStyle = "#ffd93d";
      ctx.fill();
    }
    function drawForceChart(ctx, width, height) {
      const chartWidth = width * 0.3;
      const chartHeight = height * 0.25;
      const chartX = width - chartWidth - 20;
      const chartY = 20;
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.fillRect(chartX, chartY, chartWidth, chartHeight);
      ctx.strokeStyle = "rgba(0, 212, 255, 0.3)";
      ctx.lineWidth = 1;
      ctx.strokeRect(chartX, chartY, chartWidth, chartHeight);
      if (forceHistory.value.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = "#00d4ff";
        ctx.lineWidth = 2;
        forceHistory.value.forEach((force, i) => {
          const x = chartX + i / (forceHistory.value.length - 1) * chartWidth;
          const y = chartY + chartHeight * 0.5 - force * chartHeight * 0.4;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      ctx.fillStyle = "#fff";
      ctx.font = "10px Arial";
      ctx.fillText("气动力系数", chartX + 5, chartY + 15);
    }
    function animate() {
      var _a, _b;
      const bladeCanvas = bladeRef.value;
      const vortexCanvas = vortexRef.value;
      const aeroCanvas = aeroRef.value;
      const uiCanvas = uiRef.value;
      if (!bladeCanvas || !vortexCanvas || !aeroCanvas || !uiCanvas) return;
      const width = bladeCanvas.width / (window.devicePixelRatio || 1);
      const height = bladeCanvas.height / (window.devicePixelRatio || 1);
      const bladeCtx = bladeCanvas.getContext("2d");
      const vortexCtx = vortexCanvas.getContext("2d");
      const aeroCtx = aeroCanvas.getContext("2d");
      const uiCtx = uiCanvas.getContext("2d");
      bladeCtx.clearRect(0, 0, width, height);
      vortexCtx.clearRect(0, 0, width, height);
      aeroCtx.clearRect(0, 0, width, height);
      uiCtx.clearRect(0, 0, width, height);
      if (aeroelasticSystem) {
        const result = aeroelasticSystem.timeStepSimulation(
          props.windSpeed,
          props.angleOfAttack,
          dt
        );
        const displacement = result.displacements[0] * 10;
        const aeroCoeff = result.aerodynamicCoefficients;
        drawBlade(bladeCtx, width, height, displacement, props.angleOfAttack);
        const newVortices = aeroelasticSystem.getVortexDistribution();
        vortices.value = vortices.value.map((v) => ({ ...v, age: v.age + dt, position: { x: v.position.x + props.windSpeed * dt * 0.1, y: v.position.y } })).filter((v) => v.age < 3).concat(newVortices);
        drawVortices(vortexCtx, width, height);
        drawAeroForces(aeroCtx, width, height, aeroCoeff, displacement);
        forceHistory.value.push(aeroCoeff.cl);
        if (forceHistory.value.length > 100) forceHistory.value.shift();
        drawForceChart(uiCtx, width, height);
        emit("update-status", {
          displacement: result.displacements[0],
          velocity: result.velocities[0],
          flutterFrequency: (_a = result.criticalMode) == null ? void 0 : _a.frequency,
          dampingRatio: (_b = result.criticalMode) == null ? void 0 : _b.damping,
          isFlutter: result.flutterDetected,
          modalFrequencies: result.modalFrequencies
        });
      }
      animationId = requestAnimationFrame(animate);
    }
    function initSystem() {
      aeroelasticSystem = new AeroelasticStability({
        mass: 100,
        chord: 1,
        span: 1,
        naturalFreq: props.naturalFreq,
        structuralDamping: props.damping,
        numModes: 2
      });
      vortices.value = [];
      displacementHistory.value = [];
      forceHistory.value = [];
    }
    watch([() => props.damping, () => props.naturalFreq], () => {
      initSystem();
    });
    onMounted(() => {
      initCanvases();
      initSystem();
      animate();
      window.addEventListener("resize", initCanvases);
    });
    onUnmounted(() => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
      window.removeEventListener("resize", initCanvases);
    });
    __expose({
      saveSnapshot: () => {
        var _a;
        return {
          displacement: currentStatus.value.displacement,
          velocity: currentStatus.value.velocity,
          is_flutter: currentStatus.value.isFlutter,
          flutter_frequency: currentStatus.value.flutterFrequency,
          damping_ratio: currentStatus.value.dampingRatio,
          dominant_frequency: (_a = currentStatus.value.modalFrequencies) == null ? void 0 : _a[0],
          spectrum_magnitude: 0,
          modal_frequencies: currentStatus.value.modalFrequencies,
          spectrum_data: [],
          mode_shapes: [],
          aerodynamic_data: forceHistory.value
        };
      },
      reset: () => {
        initSystem();
      }
    });
    return (_ctx, _push, _parent, _attrs) => {
      _push(`<div${ssrRenderAttrs(mergeProps({ class: "canvas-wrapper" }, _attrs))}><div class="canvas-container"><canvas id="backgroundLayer" class="canvas-layer"></canvas><canvas id="vortexLayer" class="canvas-layer"></canvas><canvas id="bladeLayer" class="canvas-layer"></canvas><canvas id="aeroLayer" class="canvas-layer"></canvas><canvas id="uiLayer" class="canvas-layer"></canvas></div><div class="legend"><div class="legend-item"><div class="legend-color" style="${ssrRenderStyle({ "background": "#00d4ff" })}"></div><span>叶片截面</span></div><div class="legend-item"><div class="legend-color" style="${ssrRenderStyle({ "background": "#ff6b6b" })}"></div><span>升力矢量</span></div><div class="legend-item"><div class="legend-color" style="${ssrRenderStyle({ "background": "#ffd93d" })}"></div><span>阻力矢量</span></div><div class="legend-item"><div class="legend-color" style="${ssrRenderStyle({ "background": "#6bcb77" })}"></div><span>尾流涡街</span></div></div></div>`);
    };
  }
};
const _sfc_setup$2 = _sfc_main$2.setup;
_sfc_main$2.setup = (props, ctx) => {
  const ssrContext = useSSRContext();
  (ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("src/components/FlutterSimulation.vue");
  return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
const _sfc_main$1 = {
  __name: "ControlPanel",
  __ssrInlineRender: true,
  props: {
    windSpeed: { type: Number, default: 10 },
    angleOfAttack: { type: Number, default: 5 },
    damping: { type: Number, default: 0.05 },
    naturalFreq: { type: Number, default: 2 },
    status: { type: Object, default: () => ({}) },
    snapshots: { type: Array, default: () => [] }
  },
  emits: ["update:windSpeed", "update:angleOfAttack", "update:damping", "update:naturalFreq", "save-snapshot", "reset", "load-snapshot"],
  setup(__props) {
    const props = __props;
    const flutterStatusClass = computed(() => {
      if (props.status.isFlutter) return "danger";
      const damping = props.status.dampingRatio;
      if (damping != null && damping > 0) return "warning";
      return "stable";
    });
    const flutterStatusText = computed(() => {
      if (props.status.isFlutter) return "⚠️ 颤振发生！";
      const damping = props.status.dampingRatio;
      if (damping != null && damping > 0) return "⚡ 接近颤振边界";
      return "✓ 系统稳定";
    });
    return (_ctx, _push, _parent, _attrs) => {
      var _a, _b, _c, _d, _e;
      _push(`<div${ssrRenderAttrs(mergeProps({ class: "panel" }, _attrs))}><h2>控制参数</h2><div class="control-group"><label> 风速 <span class="value-display">${ssrInterpolate(__props.windSpeed.toFixed(1))} m/s</span></label><input type="range"${ssrRenderAttr("value", __props.windSpeed)} min="0" max="50" step="0.5"></div><div class="control-group"><label> 攻角 <span class="value-display">${ssrInterpolate(__props.angleOfAttack.toFixed(1))}°</span></label><input type="range"${ssrRenderAttr("value", __props.angleOfAttack)} min="-15" max="30" step="0.5"></div><div class="control-group"><label> 结构阻尼 <span class="value-display">${ssrInterpolate(__props.damping.toFixed(3))}</span></label><input type="range"${ssrRenderAttr("value", __props.damping)} min="0.01" max="0.2" step="0.005"></div><div class="control-group"><label> 自然频率 <span class="value-display">${ssrInterpolate(__props.naturalFreq.toFixed(1))} Hz</span></label><input type="range"${ssrRenderAttr("value", __props.naturalFreq)} min="0.5" max="5" step="0.1"></div><h2 style="${ssrRenderStyle({ "margin-top": "20px" })}">实时状态</h2><div class="status-display"><div class="status-item"><div class="label">位移</div><div class="value">${ssrInterpolate(((_a = __props.status.displacement) == null ? void 0 : _a.toFixed(4)) || "0.00")}</div></div><div class="status-item"><div class="label">速度</div><div class="value">${ssrInterpolate(((_b = __props.status.velocity) == null ? void 0 : _b.toFixed(4)) || "0.00")}</div></div><div class="status-item"><div class="label">颤振频率</div><div class="value">${ssrInterpolate(((_c = __props.status.flutterFrequency) == null ? void 0 : _c.toFixed(2)) || "--")}</div></div><div class="status-item"><div class="label">阻尼比</div><div class="value">${ssrInterpolate(((_d = __props.status.dampingRatio) == null ? void 0 : _d.toFixed(4)) || "--")}</div></div></div><div class="${ssrRenderClass(["flutter-status", flutterStatusClass.value])}">${ssrInterpolate(flutterStatusText.value)}</div>`);
      if ((_e = __props.status.modalFrequencies) == null ? void 0 : _e.length) {
        _push(`<div class="modal-info"><!--[-->`);
        ssrRenderList(__props.status.modalFrequencies, (freq, idx) => {
          _push(`<div> 第${ssrInterpolate(idx + 1)}阶: ${ssrInterpolate(freq.toFixed(2))}Hz </div>`);
        });
        _push(`<!--]--></div>`);
      } else {
        _push(`<!---->`);
      }
      _push(`<div class="btn-group"><button class="btn-primary">保存快照</button><button class="btn-secondary">重置</button></div><h2 style="${ssrRenderStyle({ "margin-top": "20px" })}">历史快照</h2><div class="snapshot-list">`);
      if (__props.snapshots.length === 0) {
        _push(`<div style="${ssrRenderStyle({ "text-align": "center", "color": "#666", "padding": "20px", "font-size": "0.8rem" })}"> 暂无快照 </div>`);
      } else {
        _push(`<!---->`);
      }
      _push(`<!--[-->`);
      ssrRenderList(__props.snapshots, (snapshot) => {
        _push(`<div class="snapshot-item"><span>V=${ssrInterpolate(snapshot.wind_speed)}m/s, α=${ssrInterpolate(snapshot.angle_of_attack)}°</span><span class="${ssrRenderClass(["flutter-indicator", snapshot.is_flutter ? "danger" : "stable"])}"></span></div>`);
      });
      _push(`<!--]--></div><div class="info-panel"><p><strong>说明：</strong></p><p>调节风速和攻角观察颤振边界。Canvas采用5层分离渲染：背景、涡街、叶片、气动力、UI图表。</p></div></div>`);
    };
  }
};
const _sfc_setup$1 = _sfc_main$1.setup;
_sfc_main$1.setup = (props, ctx) => {
  const ssrContext = useSSRContext();
  (ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("src/components/ControlPanel.vue");
  return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
const _sfc_main = {
  __name: "App",
  __ssrInlineRender: true,
  setup(__props) {
    const windSpeed = ref(10);
    const angleOfAttack = ref(5);
    const damping = ref(0.05);
    const naturalFreq = ref(2);
    const currentStatus2 = ref({
      displacement: 0,
      velocity: 0,
      flutterFrequency: null,
      dampingRatio: null,
      isFlutter: false,
      modalFrequencies: []
    });
    const snapshots = ref([]);
    function handleStatusUpdate(status) {
      currentStatus2.value = status;
    }
    async function handleSaveSnapshot(snapshotData) {
      try {
        const response = await fetch("/api/snapshots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            wind_speed: windSpeed.value,
            angle_of_attack: angleOfAttack.value,
            structural_damping: damping.value,
            natural_frequency: naturalFreq.value,
            ...snapshotData
          })
        });
        const result = await response.json();
        if (result.success) {
          loadSnapshots();
        }
      } catch (e) {
        console.error("保存快照失败:", e);
      }
    }
    async function loadSnapshots() {
      try {
        const response = await fetch("/api/snapshots?limit=20");
        snapshots.value = await response.json();
      } catch (e) {
        console.error("加载快照失败:", e);
      }
    }
    function handleLoadSnapshot(snapshot) {
      windSpeed.value = snapshot.wind_speed;
      angleOfAttack.value = snapshot.angle_of_attack;
      damping.value = snapshot.structural_damping || 0.05;
      naturalFreq.value = snapshot.natural_frequency || 2;
    }
    function handleReset() {
      windSpeed.value = 10;
      angleOfAttack.value = 5;
      damping.value = 0.05;
      naturalFreq.value = 2;
    }
    onMounted(() => {
      loadSnapshots();
    });
    return (_ctx, _push, _parent, _attrs) => {
      _push(`<div${ssrRenderAttrs(mergeProps({ class: "container" }, _attrs))}><header><h1>风力发电机叶片颤振模拟 - 气弹稳定性分析平台</h1><p style="${ssrRenderStyle({ "color": "#888", "margin-top": "5px", "font-size": "0.9rem" })}"> 基于Vite SSR | Canvas分层渲染 | 动态失速模型 | 复特征值分析 </p></header><div class="main-content">`);
      _push(ssrRenderComponent(_sfc_main$2, {
        "wind-speed": windSpeed.value,
        "angle-of-attack": angleOfAttack.value,
        damping: damping.value,
        "natural-freq": naturalFreq.value,
        onUpdateStatus: handleStatusUpdate,
        onSaveSnapshot: handleSaveSnapshot
      }, null, _parent));
      _push(ssrRenderComponent(_sfc_main$1, {
        windSpeed: windSpeed.value,
        "onUpdate:windSpeed": ($event) => windSpeed.value = $event,
        angleOfAttack: angleOfAttack.value,
        "onUpdate:angleOfAttack": ($event) => angleOfAttack.value = $event,
        damping: damping.value,
        "onUpdate:damping": ($event) => damping.value = $event,
        naturalFreq: naturalFreq.value,
        "onUpdate:naturalFreq": ($event) => naturalFreq.value = $event,
        status: currentStatus2.value,
        snapshots: snapshots.value,
        onReset: handleReset,
        onSaveSnapshot: handleSaveSnapshot,
        onLoadSnapshot: handleLoadSnapshot
      }, null, _parent));
      _push(`</div></div>`);
    };
  }
};
const _sfc_setup = _sfc_main.setup;
_sfc_main.setup = (props, ctx) => {
  const ssrContext = useSSRContext();
  (ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("src/App.vue");
  return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
async function render(url) {
  const app = createSSRApp(_sfc_main);
  const initialState = {
    appName: "叶片颤振模拟平台",
    version: "2.0.0",
    features: [
      "气弹稳定性分析",
      "动态失速模拟",
      "复特征值求解",
      "频谱可视化"
    ]
  };
  const appHtml = await new Promise((resolve) => {
    import("vue/server-renderer").then(({ renderToString }) => {
      renderToString(app).then((html) => {
        resolve(html);
      });
    });
  });
  const headTags = `
    <meta name="description" content="风力发电机叶片颤振模拟 - 专业气弹稳定性分析平台">
    <meta property="og:title" content="叶片颤振模拟平台">
    <meta property="og:description" content="专业的气弹稳定性分析工具，支持动态失速模拟、复特征值求解、频谱可视化">
  `;
  return {
    appHtml,
    headTags,
    initialState
  };
}
export {
  render
};
//# sourceMappingURL=entry-server.js.map
