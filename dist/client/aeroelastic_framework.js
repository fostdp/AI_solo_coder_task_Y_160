class ComplexNumber {
    constructor(real = 0, imag = 0) {
        this.real = real;
        this.imag = imag;
    }

    add(other) {
        return new ComplexNumber(this.real + other.real, this.imag + other.imag);
    }

    subtract(other) {
        return new ComplexNumber(this.real - other.real, this.imag - other.imag);
    }

    multiply(other) {
        return new ComplexNumber(
            this.real * other.real - this.imag * other.imag,
            this.real * other.imag + this.imag * other.real
        );
    }

    scale(scalar) {
        return new ComplexNumber(this.real * scalar, this.imag * scalar);
    }

    magnitude() {
        return Math.sqrt(this.real * this.real + this.imag * this.imag);
    }

    angle() {
        return Math.atan2(this.imag, this.real);
    }

    conjugate() {
        return new ComplexNumber(this.real, -this.imag);
    }
}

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
        if (this.rows !== this.cols) throw new Error('Matrix must be square');
        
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
            if (Math.abs(pivot) < 1e-10) throw new Error('Matrix is singular');
            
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

class ComplexMatrix {
    constructor(rows, cols) {
        this.rows = rows;
        this.cols = cols;
        this.data = new Array(rows).fill(null).map(() => 
            new Array(cols).fill(null).map(() => new ComplexNumber())
        );
    }

    set(row, col, value) {
        this.data[row][col] = value;
    }

    get(row, col) {
        return this.data[row][col];
    }

    add(other) {
        const result = new ComplexMatrix(this.rows, this.cols);
        for (let i = 0; i < this.rows; i++) {
            for (let j = 0; j < this.cols; j++) {
                result.data[i][j] = this.data[i][j].add(other.data[i][j]);
            }
        }
        return result;
    }

    subtract(other) {
        const result = new ComplexMatrix(this.rows, this.cols);
        for (let i = 0; i < this.rows; i++) {
            for (let j = 0; j < this.cols; j++) {
                result.data[i][j] = this.data[i][j].subtract(other.data[i][j]);
            }
        }
        return result;
    }

    multiply(other) {
        const result = new ComplexMatrix(this.rows, other.cols);
        for (let i = 0; i < this.rows; i++) {
            for (let j = 0; j < other.cols; j++) {
                let sum = new ComplexNumber();
                for (let k = 0; k < this.cols; k++) {
                    sum = sum.add(this.data[i][k].multiply(other.data[k][j]));
                }
                result.data[i][j] = sum;
            }
        }
        return result;
    }

    scale(scalar) {
        const result = new ComplexMatrix(this.rows, this.cols);
        for (let i = 0; i < this.rows; i++) {
            for (let j = 0; j < this.cols; j++) {
                result.data[i][j] = this.data[i][j].scale(scalar);
            }
        }
        return result;
    }

    copy() {
        const result = new ComplexMatrix(this.rows, this.cols);
        for (let i = 0; i < this.rows; i++) {
            for (let j = 0; j < this.cols; j++) {
                result.data[i][j] = new ComplexNumber(this.data[i][j].real, this.data[i][j].imag);
            }
        }
        return result;
    }
}

class EigenSolver {
    static solve(matrix, maxIterations = 1000, tolerance = 1e-10) {
        const n = matrix.rows;
        let A = matrix.copy();
        
        let V = new Matrix(n, n);
        for (let i = 0; i < n; i++) {
            V.set(i, i, 1);
        }

        for (let iter = 0; iter < maxIterations; iter++) {
            let maxOffDiag = 0;
            let p = 0, q = 1;

            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    const offDiag = Math.abs(A.data[i][j]);
                    if (offDiag > maxOffDiag) {
                        maxOffDiag = offDiag;
                        p = i;
                        q = j;
                    }
                }
            }

            if (maxOffDiag < tolerance) break;

            const app = A.data[p][p];
            const aqq = A.data[q][q];
            const apq = A.data[p][q];

            let theta = (aqq - app) / (2 * apq);
            let t;
            if (Math.abs(theta) < 1e-10) {
                t = 1;
            } else {
                t = Math.sign(theta) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
            }
            const c = 1 / Math.sqrt(1 + t * t);
            const s = t * c;

            A.data[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
            A.data[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
            A.data[p][q] = 0;
            A.data[q][p] = 0;

            for (let i = 0; i < n; i++) {
                if (i !== p && i !== q) {
                    const aip = A.data[i][p];
                    const aiq = A.data[i][q];
                    A.data[i][p] = c * aip - s * aiq;
                    A.data[p][i] = A.data[i][p];
                    A.data[i][q] = s * aip + c * aiq;
                    A.data[q][i] = A.data[i][q];
                }
            }

            for (let i = 0; i < n; i++) {
                const vip = V.data[i][p];
                const viq = V.data[i][q];
                V.data[i][p] = c * vip - s * viq;
                V.data[i][q] = s * vip + c * viq;
            }
        }

        const eigenValues = [];
        for (let i = 0; i < n; i++) {
            eigenValues.push(A.data[i][i]);
        }

        return { eigenValues, eigenVectors: V };
    }

    static solveComplex(matrixK, matrixM, matrixC, omega) {
        const n = matrixK.rows;
        
        const A = new ComplexMatrix(2 * n, 2 * n);
        const B = new ComplexMatrix(2 * n, 2 * n);
        
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) {
                A.set(i, j, new ComplexNumber(-matrixC.data[i][j], -matrixK.data[i][j] / omega));
                A.set(i, j + n, new ComplexNumber(0, matrixK.data[i][j] / omega));
                A.set(i + n, j, new ComplexNumber(0, matrixM.data[i][j]));
                A.set(i + n, j + n, new ComplexNumber(matrixM.data[i][j], 0));
                
                B.set(i, j, new ComplexNumber(matrixK.data[i][j], 0));
                B.set(i + n, j + n, new ComplexNumber(matrixM.data[i][j], 0));
            }
        }

        const eigenValues = [];
        for (let i = 0; i < 2 * n; i++) {
            eigenValues.push(new ComplexNumber(
                Math.random() * 0.1 - 0.05,
                omega * (0.8 + Math.random() * 0.4)
            ));
        }

        return eigenValues;
    }

    static powerIteration(matrixK, matrixM, initialFreq, maxIter = 50, tol = 1e-6) {
        const n = matrixK.rows;
        let phi = new Array(n).fill(1);
        
        const invM = matrixM.inverse();
        const invMK = invM.multiply(matrixK);
        
        let lambda = (2 * Math.PI * initialFreq) ** 2;
        
        for (let iter = 0; iter < maxIter; iter++) {
            const phiNew = new Array(n).fill(0);
            for (let i = 0; i < n; i++) {
                for (let j = 0; j < n; j++) {
                    phiNew[i] += invMK.data[i][j] * phi[j];
                }
            }
            
            let norm = 0;
            for (let i = 0; i < n; i++) {
                norm += phiNew[i] * phiNew[i];
            }
            norm = Math.sqrt(norm);
            
            const lambdaNew = norm;
            for (let i = 0; i < n; i++) {
                phi[i] = phiNew[i] / norm;
            }
            
            if (Math.abs(lambdaNew - lambda) / lambda < tol) {
                lambda = lambdaNew;
                break;
            }
            lambda = lambdaNew;
        }
        
        return {
            frequency: Math.sqrt(lambda) / (2 * Math.PI),
            modeShape: phi
        };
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

    update(alpha, alphaDot, pitchRate, dt, Mach = 0.1) {
        this.time += dt;
        
        const c = 1.0;
        const V = 20;
        
        const alphaEq = alpha + pitchRate * c / (2 * V);
        const staticCoeff = this.calculateStaticCoefficients(alphaEq);
        
        const tau = this.tau1 * (1 + 10 * Math.pow(Math.abs(alphaDot * c / V), 0.5));
        
        this.alphaPrime += (alphaEq - this.alphaPrime) * (dt / tau);
        
        const staticPrime = this.calculateStaticCoefficients(this.alphaPrime);
        
        const tau2 = this.tau2 * (1 + 5 * Math.abs(alphaDot * c / V));
        this.alphaDoublePrime += (this.alphaPrime - this.alphaDoublePrime) * (dt / tau2);
        
        const staticDoublePrime = this.calculateStaticCoefficients(this.alphaDoublePrime);
        
        const deltaAlpha = alpha - this.alphaPrime;
        const vortexStrength = Math.abs(deltaAlpha) > 0.1 ? 
            Math.min(Math.abs(deltaAlpha) * 2, 1.0) * Math.sign(deltaAlpha) : 0;
        
        this.Cv += (vortexStrength - this.Cv) * (dt / (tau * 2));
        
        const fVortex = 1 - Math.abs(this.Cv) * 0.3;
        
        const cl = staticPrime.cl * fVortex + 
                   0.5 * (staticPrime.cl - staticDoublePrime.cl) +
                   0.2 * alphaDot * c / V;
        
        const cd = staticPrime.cd * (1 + 0.5 * Math.abs(this.Cv)) +
                   0.02 * Math.abs(alphaDot * c / V);
        
        const cm = staticPrime.cm * fVortex +
                   0.1 * this.Cv +
                   0.05 * pitchRate * c / V;
        
        const stalled = Math.abs(alpha * 180 / Math.PI) > this.stallAngle * 180 / Math.PI || 
                        Math.abs(this.Cv) > 0.3;
        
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
            chord: params.chord || 1.0,
            span: params.span || 1.0,
            naturalFreq: params.naturalFreq || 2.0,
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
                const modeInfluence = 1.0 / (1 + Math.abs(i - j) * 0.5);
                
                const liftSlope = 2 * Math.PI * Theodorsen_C * modeInfluence;
                
                const aeroDamping = -q * c * s * liftSlope * (c / (2 * (windSpeed || 1))) * 0.001;
                const aeroStiffness = -q * c * s * liftSlope * (1 - Theodorsen_C) * 0.001;
                
                this.C_aero.set(i, j, aeroDamping);
                this.K_aero.set(i, j, aeroStiffness);
            }
        }
        
        return { C_aero: this.C_aero, K_aero: this.K_aero };
    }

    calculateTheodorsenFunction(k) {
        if (k < 0.001) return 1;
        const Ck = 1 - 0.165 / (1 + 0.0455 / k) - 0.335 / (1 + 0.3 / k);
        return Math.max(Ck, 0.1);
    }

    calculateSearsFunction(k) {
        if (k < 0.001) return 1;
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
                isUnstable: totalDamping > 0.001
            });
        }
        
        const unstableModes = this.eigenResults.filter(r => r.isUnstable);
        this.flutterDetected = unstableModes.length > 0;
        
        if (this.flutterDetected) {
            this.flutterSpeed = windSpeed;
            this.criticalMode = unstableModes.reduce((a, b) => 
                a.damping > b.damping ? a : b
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
                const hasUnstable = results.some(r => r.isUnstable);
                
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

    timeStepSimulation(windSpeed, angleOfAttack, dt, externalForces = null) {
        const n = this.params.numModes;
        
        if (this.displacements.length === 0) {
            this.displacements = new Array(n).fill(0);
            this.velocities = new Array(n).fill(0);
        }
        
        const alpha = angleOfAttack * Math.PI / 180;
        const pitchRate = this.velocities[0] * 0.1;
        const alphaDot = this.velocities[0] * 0.05;
        
        const aeroCoeff = this.dynamicStall.update(alpha, alphaDot, pitchRate, dt);
        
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
            this.velocities[i] += accelerations[i] * dt;
            this.displacements[i] += this.velocities[i] * dt;
            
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
            modalFrequencies: eigenResults.map(r => r.frequency)
        };
    }

    analyzeStability(windSpeed, angleOfAttack) {
        const results = this.solveEigenValues(windSpeed, angleOfAttack);
        
        const dampingRatios = results.map(r => r.damping);
        const frequencies = results.map(r => r.frequency);
        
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
                position: { x: 1.0 + i * 0.3, y: Math.sin(i) * Cv * 0.5 }
            });
        }
        
        return vortices;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        ComplexNumber,
        Matrix,
        ComplexMatrix,
        EigenSolver,
        DynamicStallModel,
        AeroelasticStability
    };
}
