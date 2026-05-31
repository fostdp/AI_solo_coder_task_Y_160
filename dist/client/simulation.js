class FlutterSimulation {
    constructor() {
        this.canvas = document.getElementById('simulationCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.windSpeed = 10;
        this.angleOfAttack = 5;
        this.damping = 0.05;
        this.naturalFreq = 2.0;
        
        this.time = 0;
        this.dt = 0.016;
        
        this.vortices = [];
        this.timeHistory = [];
        this.frequencySpectrum = [];
        
        this.flutterDetected = false;
        this.flutterFrequency = 0;
        this.dampingRatio = this.damping;
        this.amplitudeHistory = [];
        
        this.spectrumData = {
            frequencies: [],
            magnitudes: [],
            dominantFreq: 0,
            dampingRatioFFT: 0
        };
        
        this.aeroelasticSystem = new AeroelasticStability({
            mass: 100,
            chord: 1.0,
            span: 1.0,
            naturalFreq: this.naturalFreq,
            structuralDamping: this.damping,
            numModes: 2
        });
        
        this.lastSimulationResult = null;
        
        this.initControls();
        this.loadSnapshots();
        this.animate();
    }
    
    initControls() {
        const windSpeedSlider = document.getElementById('windSpeed');
        const angleSlider = document.getElementById('angleOfAttack');
        const dampingSlider = document.getElementById('damping');
        const freqSlider = document.getElementById('naturalFreq');
        
        windSpeedSlider.addEventListener('input', (e) => {
            this.windSpeed = parseFloat(e.target.value);
            document.getElementById('windSpeedValue').textContent = this.windSpeed + ' m/s';
        });
        
        angleSlider.addEventListener('input', (e) => {
            this.angleOfAttack = parseFloat(e.target.value);
            document.getElementById('angleOfAttackValue').textContent = this.angleOfAttack + '°';
        });
        
        dampingSlider.addEventListener('input', (e) => {
            this.damping = parseFloat(e.target.value);
            document.getElementById('dampingValue').textContent = this.damping.toFixed(2);
            this.aeroelasticSystem.params.structuralDamping = this.damping;
            this.aeroelasticSystem.buildMatrices();
        });
        
        freqSlider.addEventListener('input', (e) => {
            this.naturalFreq = parseFloat(e.target.value);
            document.getElementById('naturalFreqValue').textContent = this.naturalFreq.toFixed(1) + ' Hz';
            this.aeroelasticSystem.params.naturalFreq = this.naturalFreq;
            this.aeroelasticSystem.buildMatrices();
        });
        
        document.getElementById('saveSnapshot').addEventListener('click', () => this.saveSnapshot());
        document.getElementById('resetSim').addEventListener('click', () => this.reset());
    }
    
    simulateTimestep() {
        const result = this.aeroelasticSystem.timeStepSimulation(
            this.windSpeed,
            this.angleOfAttack,
            this.dt
        );
        
        this.lastSimulationResult = result;
        return result;
    }
    
    detectFlutter() {
        const stability = this.aeroelasticSystem.analyzeStability(this.windSpeed, this.angleOfAttack);
        
        this.flutterDetected = !stability.isStable;
        this.dampingRatio = stability.criticalMode.damping;
        this.flutterFrequency = stability.criticalMode.frequency;
        
        const disp = this.aeroelasticSystem.displacements[0] || 0;
        this.amplitudeHistory.push(Math.abs(disp));
        
        if (this.amplitudeHistory.length > 300) {
            this.amplitudeHistory.shift();
        }
        
        return stability;
    }
    
    calculateFrequencySpectrum() {
        if (this.timeHistory.length < 64) return;
        
        const data = this.timeHistory.slice(-64).map(t => t.disp);
        
        const n = data.length;
        const magnitudes = [];
        const frequencies = [];
        
        for (let k = 0; k < n / 2; k++) {
            let real = 0, imag = 0;
            for (let t = 0; t < n; t++) {
                const angle = 2 * Math.PI * k * t / n;
                real += data[t] * Math.cos(angle);
                imag -= data[t] * Math.sin(angle);
            }
            const magnitude = Math.sqrt(real * real + imag * imag) / n;
            const freq = k / (n * this.dt);
            
            magnitudes.push(magnitude);
            frequencies.push(freq);
        }
        
        let maxMag = 0;
        let maxIdx = 0;
        for (let i = 1; i < magnitudes.length; i++) {
            if (magnitudes[i] > maxMag) {
                maxMag = magnitudes[i];
                maxIdx = i;
            }
        }
        
        this.spectrumData = {
            frequencies,
            magnitudes,
            dominantFreq: frequencies[maxIdx] || 0,
            maxMagnitude: maxMag
        };
        
        if (maxMag > 0.001) {
            this.flutterFrequency = frequencies[maxIdx] || this.flutterFrequency;
        }
    }
    
    updateVortices() {
        const vortexInterval = 3;
        if (Math.floor(this.time / this.dt) % vortexInterval === 0 && this.windSpeed > 2) {
            const vortexStrength = (Math.random() - 0.5) * this.windSpeed * 0.5;
            const disp = this.aeroelasticSystem.displacements[0] || 0;
            this.vortices.push({
                x: 400,
                y: 300 + disp * 100 + (Math.random() - 0.5) * 30,
                strength: vortexStrength,
                age: 0,
                maxAge: 200
            });
        }
        
        this.vortices = this.vortices.filter(v => {
            v.x += this.windSpeed * 2 + Math.sin(v.age * 0.1) * v.strength * 5;
            v.y += Math.cos(v.age * 0.05) * v.strength * 2;
            v.age++;
            return v.age < v.maxAge;
        });
    }
    
    drawAirfoil(x, y, angle, scale = 1, stalled = false) {
        const ctx = this.ctx;
        const chord = 100 * scale;
        
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle * Math.PI / 180);
        
        const airfoilPoints = [];
        const numPoints = 30;
        
        for (let i = 0; i <= numPoints; i++) {
            const t = i / numPoints;
            const xCoord = t * chord - chord * 0.3;
            
            const thickness = 0.12 * chord * (
                1.4845 * Math.sqrt(t) -
                0.63 * t -
                1.758 * t * t +
                1.4215 * t * t * t -
                0.5075 * t * t * t * t
            );
            
            airfoilPoints.push({ x: xCoord, y: -thickness / 2 });
        }
        
        for (let i = numPoints - 1; i >= 0; i--) {
            const t = i / numPoints;
            const xCoord = t * chord - chord * 0.3;
            
            const thickness = 0.12 * chord * (
                1.4845 * Math.sqrt(t) -
                0.63 * t -
                1.758 * t * t +
                1.4215 * t * t * t -
                0.5075 * t * t * t * t
            );
            
            airfoilPoints.push({ x: xCoord, y: thickness / 2 });
        }
        
        ctx.beginPath();
        ctx.moveTo(airfoilPoints[0].x, airfoilPoints[0].y);
        for (let i = 1; i < airfoilPoints.length; i++) {
            ctx.lineTo(airfoilPoints[i].x, airfoilPoints[i].y);
        }
        ctx.closePath();
        
        const gradient = ctx.createLinearGradient(-chord * 0.3, -30, -chord * 0.3, 30);
        if (stalled) {
            gradient.addColorStop(0, '#ff6b6b');
            gradient.addColorStop(0.5, '#cc4444');
            gradient.addColorStop(1, '#ff6b6b');
        } else {
            gradient.addColorStop(0, '#00d4ff');
            gradient.addColorStop(0.5, '#0088cc');
            gradient.addColorStop(1, '#00d4ff');
        }
        ctx.fillStyle = gradient;
        ctx.fill();
        
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.restore();
    }
    
    drawForceVectors(x, y, angle, lift, drag) {
        const ctx = this.ctx;
        const scale = 0.5;
        
        const angleRad = angle * Math.PI / 180;
        
        ctx.save();
        ctx.translate(x, y);
        
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const liftX = -lift * scale * Math.sin(angleRad);
        const liftY = -lift * scale * Math.cos(angleRad);
        ctx.lineTo(liftX, liftY);
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(liftX, liftY);
        ctx.lineTo(liftX - 8 * Math.cos(angleRad + 0.3), liftY - 8 * Math.sin(angleRad + 0.3));
        ctx.moveTo(liftX, liftY);
        ctx.lineTo(liftX - 8 * Math.cos(angleRad - 0.3), liftY - 8 * Math.sin(angleRad - 0.3));
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const dragX = -drag * scale * Math.cos(angleRad);
        const dragY = drag * scale * Math.sin(angleRad);
        ctx.lineTo(dragX, dragY);
        ctx.strokeStyle = '#ffd93d';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(dragX, dragY);
        ctx.lineTo(dragX - 8 * Math.cos(-angleRad + 0.3), dragY - 8 * Math.sin(-angleRad + 0.3));
        ctx.moveTo(dragX, dragY);
        ctx.lineTo(dragX - 8 * Math.cos(-angleRad - 0.3), dragY - 8 * Math.sin(-angleRad - 0.3));
        ctx.stroke();
        
        ctx.restore();
    }
    
    drawVortices() {
        const ctx = this.ctx;
        
        this.vortices.forEach(v => {
            const alpha = 1 - v.age / v.maxAge;
            const size = 5 + Math.abs(v.strength) * 2;
            
            ctx.beginPath();
            ctx.arc(v.x, v.y, size, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(107, 203, 119, ${alpha * 0.6})`;
            ctx.fill();
            
            ctx.beginPath();
            ctx.arc(v.x, v.y, size * 1.5, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(107, 203, 119, ${alpha * 0.3})`;
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    }
    
    drawTimeHistory() {
        const ctx = this.ctx;
        const chartX = 650;
        const chartY = 50;
        const chartW = 220;
        const chartH = 120;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(chartX, chartY, chartW, chartH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(chartX, chartY, chartW, chartH);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        for (let i = 0; i <= 4; i++) {
            const y = chartY + chartH / 4 * i;
            ctx.beginPath();
            ctx.moveTo(chartX, y);
            ctx.lineTo(chartX + chartW, y);
            ctx.stroke();
        }
        
        if (this.timeHistory.length > 1) {
            ctx.beginPath();
            ctx.strokeStyle = '#00d4ff';
            ctx.lineWidth = 2;
            
            for (let i = 0; i < this.timeHistory.length; i++) {
                const x = chartX + (i / (this.timeHistory.length - 1)) * chartW;
                const y = chartY + chartH / 2 - this.timeHistory[i].disp * chartH * 0.8;
                
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Arial';
        ctx.fillText('位移时程', chartX + 5, chartY + 15);
    }
    
    drawFlutterBoundary() {
        const ctx = this.ctx;
        const chartX = 650;
        const chartY = 200;
        const chartW = 220;
        const chartH = 150;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(chartX, chartY, chartW, chartH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(chartX, chartY, chartW, chartH);
        
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255, 100, 100, 0.5)';
        ctx.lineWidth = 2;
        ctx.moveTo(chartX, chartY + chartH);
        
        for (let ws = 0; ws <= 50; ws += 2) {
            const flutterAngle = this.calculateFlutterAngle(ws);
            const x = chartX + (ws / 50) * chartW;
            const y = chartY + chartH - ((flutterAngle + 15) / 45) * chartH;
            ctx.lineTo(x, y);
        }
        ctx.stroke();
        
        const currentX = chartX + (this.windSpeed / 50) * chartW;
        const currentY = chartY + chartH - ((this.angleOfAttack + 15) / 45) * chartH;
        
        ctx.beginPath();
        ctx.arc(currentX, currentY, 6, 0, Math.PI * 2);
        ctx.fillStyle = this.flutterDetected ? '#ff3232' : '#00ff64';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Arial';
        ctx.fillText('颤振边界', chartX + 5, chartY + 15);
        ctx.font = '10px Arial';
        ctx.fillStyle = '#888';
        ctx.fillText('风速 →', chartX + chartW - 40, chartY + chartH - 5);
        ctx.fillText('攻角 ↑', chartX + 5, chartY + 30);
        
        ctx.fillStyle = 'rgba(255, 100, 100, 0.8)';
        ctx.fillText('ζ=' + this.damping.toFixed(2), chartX + 120, chartY + 15);
        
        if (this.lastSimulationResult && this.lastSimulationResult.modalFrequencies) {
            ctx.font = '10px Arial';
            ctx.fillStyle = '#00d4ff';
            const freqs = this.lastSimulationResult.modalFrequencies.map(f => f.toFixed(1)).join(', ');
            ctx.fillText('模态: ' + freqs + ' Hz', chartX + 5, chartY + chartH - 25);
        }
    }
    
    calculateFlutterAngle(windSpeed) {
        const criticalSpeed = 25 * (1 + this.damping * 15);
        
        const baseAngle = 15;
        const dampingCorrection = this.damping * 60;
        
        if (windSpeed < criticalSpeed) {
            return baseAngle + dampingCorrection;
        } else {
            const speedRatio = (windSpeed - criticalSpeed) / 10;
            return (baseAngle + dampingCorrection) * Math.exp(-speedRatio);
        }
    }
    
    drawSpectrum() {
        const ctx = this.ctx;
        const chartX = 20;
        const chartY = 450;
        const chartW = 200;
        const chartH = 130;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(chartX, chartY, chartW, chartH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(chartX, chartY, chartW, chartH);
        
        if (this.spectrumData.magnitudes && this.spectrumData.magnitudes.length > 0) {
            const maxMag = Math.max(...this.spectrumData.magnitudes, 0.001);
            
            ctx.beginPath();
            ctx.fillStyle = 'rgba(123, 47, 247, 0.6)';
            
            for (let i = 0; i < this.spectrumData.magnitudes.length; i++) {
                const freq = this.spectrumData.frequencies[i];
                const mag = this.spectrumData.magnitudes[i];
                
                if (freq > 10) continue;
                
                const x = chartX + (freq / 10) * chartW;
                const barHeight = (mag / maxMag) * (chartH - 20);
                const barWidth = Math.max(chartW / this.spectrumData.magnitudes.length * 2, 2);
                
                ctx.fillRect(x - barWidth / 2, chartY + chartH - barHeight - 10, barWidth, barHeight);
            }
            
            if (this.spectrumData.dominantFreq > 0 && this.spectrumData.dominantFreq < 10) {
                const peakX = chartX + (this.spectrumData.dominantFreq / 10) * chartW;
                ctx.beginPath();
                ctx.moveTo(peakX, chartY + 10);
                ctx.lineTo(peakX, chartY + chartH - 10);
                ctx.strokeStyle = '#ff6b6b';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        }
        
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Arial';
        ctx.fillText('频谱分析', chartX + 5, chartY + 15);
        ctx.font = '10px Arial';
        ctx.fillStyle = '#888';
        const displayFreq = this.spectrumData.dominantFreq || 
                           (this.lastSimulationResult && this.lastSimulationResult.modalFrequencies 
                            ? this.lastSimulationResult.modalFrequencies[0] : 0);
        ctx.fillText('f=' + displayFreq.toFixed(2) + 'Hz', chartX + 120, chartY + 15);
    }
    
    drawModeShapes() {
        const ctx = this.ctx;
        const chartX = 20;
        const chartY = 160;
        const chartW = 200;
        const chartH = 100;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(chartX, chartY, chartW, chartH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(chartX, chartY, chartW, chartH);
        
        if (this.aeroelasticSystem.displacements.length > 0) {
            const disp = this.aeroelasticSystem.displacements;
            
            ctx.beginPath();
            ctx.strokeStyle = '#00ff88';
            ctx.lineWidth = 2;
            ctx.moveTo(chartX + 10, chartY + chartH / 2);
            for (let i = 0; i < disp.length; i++) {
                const x = chartX + 10 + (i / (disp.length - 1)) * (chartW - 20);
                const y = chartY + chartH / 2 - disp[i] * 30;
                ctx.lineTo(x, y);
            }
            ctx.stroke();
            
            for (let i = 0; i < disp.length; i++) {
                const x = chartX + 10 + (i / (disp.length - 1)) * (chartW - 20);
                const y = chartY + chartH / 2 - disp[i] * 30;
                ctx.beginPath();
                ctx.arc(x, y, 4, 0, Math.PI * 2);
                ctx.fillStyle = '#00ff88';
                ctx.fill();
            }
        }
        
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Arial';
        ctx.fillText('模态振型', chartX + 5, chartY + 15);
    }
    
    updateUI() {
        const disp = this.aeroelasticSystem.displacements[0] || 0;
        const vel = this.aeroelasticSystem.velocities[0] || 0;
        
        document.getElementById('displacementValue').textContent = disp.toFixed(3);
        document.getElementById('velocityValue').textContent = vel.toFixed(3);
        document.getElementById('flutterFreqValue').textContent = this.flutterFrequency > 0 ? this.flutterFrequency.toFixed(2) + ' Hz' : '--';
        document.getElementById('dampingRatioValue').textContent = this.dampingRatio.toFixed(3);
        
        const statusEl = document.getElementById('flutterStatus');
        if (this.flutterDetected) {
            statusEl.className = 'flutter-status danger';
            statusEl.textContent = '颤振发生！危险';
        } else if (this.dampingRatio < 0.02) {
            statusEl.className = 'flutter-status warning';
            statusEl.textContent = '接近颤振边界';
        } else {
            statusEl.className = 'flutter-status stable';
            statusEl.textContent = '系统稳定';
        }
    }
    
    draw() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawGrid();
        
        const disp = this.aeroelasticSystem.displacements[0] || 0;
        const airfoilX = 300;
        const airfoilY = 300 + disp * 100;
        const totalAngle = this.angleOfAttack + disp * 10;
        
        const aeroCoeff = this.lastSimulationResult ? 
            this.lastSimulationResult.aerodynamicCoefficients : 
            { cl: 0, cd: 0, stalled: false };
        
        this.drawVortices();
        
        this.drawWindStreamlines();
        
        this.drawAirfoil(airfoilX, airfoilY, totalAngle, 1.5, aeroCoeff.stalled);
        
        const lift = Math.abs(aeroCoeff.cl) * 1000;
        const drag = Math.abs(aeroCoeff.cd) * 1000;
        this.drawForceVectors(airfoilX, airfoilY, totalAngle, lift, drag);
        
        this.drawTimeHistory();
        this.drawFlutterBoundary();
        this.drawSpectrum();
        this.drawModeShapes();
        this.drawInfoPanel();
    }
    
    drawGrid() {
        const ctx = this.ctx;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        
        for (let x = 0; x < this.canvas.width; x += 50) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.canvas.height);
            ctx.stroke();
        }
        
        for (let y = 0; y < this.canvas.height; y += 50) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(this.canvas.width, y);
            ctx.stroke();
        }
    }
    
    drawWindStreamlines() {
        const ctx = this.ctx;
        const arrowSpacing = 80;
        
        ctx.strokeStyle = 'rgba(100, 200, 255, 0.3)';
        ctx.lineWidth = 1;
        
        for (let y = 50; y < 550; y += arrowSpacing) {
            const offsetY = y + Math.sin(this.time * 2 + y * 0.01) * 10;
            
            ctx.beginPath();
            ctx.moveTo(50, offsetY);
            const arrowLength = 30 + this.windSpeed * 2;
            ctx.lineTo(50 + arrowLength, offsetY);
            ctx.stroke();
            
            ctx.beginPath();
            ctx.moveTo(50 + arrowLength, offsetY);
            ctx.lineTo(50 + arrowLength - 8, offsetY - 5);
            ctx.moveTo(50 + arrowLength, offsetY);
            ctx.lineTo(50 + arrowLength - 8, offsetY + 5);
            ctx.stroke();
        }
    }
    
    drawInfoPanel() {
        const ctx = this.ctx;
        const panelX = 20;
        const panelY = 20;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(panelX, panelY, 200, 120);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(panelX, panelY, 200, 120);
        
        ctx.fillStyle = '#00d4ff';
        ctx.font = 'bold 14px Arial';
        ctx.fillText('气弹耦合状态', panelX + 10, panelY + 25);
        
        ctx.font = '12px Arial';
        ctx.fillStyle = '#aaa';
        
        const aeroCoeff = this.lastSimulationResult ? 
            this.lastSimulationResult.aerodynamicCoefficients : 
            { cl: 0, cd: 0, cm: 0, stalled: false };
        
        ctx.fillText(`升力系数: ${(aeroCoeff.cl || 0).toFixed(3)}`, panelX + 10, panelY + 50);
        ctx.fillText(`阻力系数: ${(aeroCoeff.cd || 0).toFixed(3)}`, panelX + 10, panelY + 70);
        ctx.fillText(`力矩系数: ${(aeroCoeff.cm || 0).toFixed(3)}`, panelX + 10, panelY + 90);
        ctx.fillText(`失速: ${aeroCoeff.stalled ? '是' : '否'}`, panelX + 120, panelY + 90);
        ctx.fillText(`时间: ${this.time.toFixed(1)} s`, panelX + 10, panelY + 110);
    }
    
    animate() {
        const result = this.simulateTimestep();
        const stability = this.detectFlutter();
        this.calculateFrequencySpectrum();
        this.updateVortices();
        
        const disp = this.aeroelasticSystem.displacements[0] || 0;
        this.timeHistory.push({ disp, time: this.time });
        
        if (this.timeHistory.length > 128) {
            this.timeHistory.shift();
        }
        
        this.draw();
        this.updateUI();
        
        this.time += this.dt;
        
        requestAnimationFrame(() => this.animate());
    }
    
    async saveSnapshot() {
        const disp = this.aeroelasticSystem.displacements[0] || 0;
        const vel = this.aeroelasticSystem.velocities[0] || 0;
        
        const snapshot = {
            wind_speed: this.windSpeed,
            angle_of_attack: this.angleOfAttack,
            structural_damping: this.damping,
            natural_frequency: this.naturalFreq,
            displacement: disp,
            velocity: vel,
            is_flutter: this.flutterDetected,
            flutter_frequency: this.flutterFrequency,
            damping_ratio: this.dampingRatio,
            dominant_frequency: this.spectrumData.dominantFreq,
            spectrum_magnitude: this.spectrumData.maxMagnitude || 0,
            modal_frequencies: JSON.stringify(this.lastSimulationResult?.modalFrequencies || []),
            spectrum_data: JSON.stringify({
                frequencies: this.spectrumData.frequencies,
                magnitudes: this.spectrumData.magnitudes
            })
        };
        
        try {
            const response = await fetch('/api/snapshots', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(snapshot)
            });
            
            if (response.ok) {
                this.loadSnapshots();
            }
        } catch (error) {
            console.error('保存快照失败:', error);
        }
    }
    
    async loadSnapshots() {
        try {
            const response = await fetch('/api/snapshots');
            const snapshots = await response.json();
            
            const listEl = document.getElementById('snapshotList');
            if (snapshots.length === 0) {
                listEl.innerHTML = '<div style="text-align: center; color: #666; padding: 20px;">暂无快照</div>';
                return;
            }
            
            listEl.innerHTML = snapshots.map(s => {
                let modalFreqs = [];
                try {
                    if (s.modal_frequencies) {
                        modalFreqs = JSON.parse(s.modal_frequencies);
                    }
                } catch (e) {}
                
                const freqDisplay = modalFreqs.length > 0 ? 
                    modalFreqs.map(f => f.toFixed(1)).join(', ') : 
                    (s.dominant_frequency || s.flutter_frequency || 0).toFixed(2);
                
                return `
                <div class="snapshot-item" title="频率: ${freqDisplay}Hz, 阻尼比: ${(s.damping_ratio || 0).toFixed(3)}">
                    <div>
                        <span style="font-weight: bold;">风速: ${s.wind_speed}m/s</span>
                        <span style="margin-left: 10px;">攻角: ${s.angle_of_attack}°</span>
                        <div style="font-size: 0.7rem; color: #888; margin-top: 2px;">
                            f: ${freqDisplay}Hz | ζ: ${(s.damping_ratio || 0).toFixed(3)}
                        </div>
                    </div>
                    <div class="flutter-indicator ${s.is_flutter ? 'danger' : 'stable'}"></div>
                </div>
            `}).join('');
        } catch (error) {
            console.error('加载快照失败:', error);
        }
    }
    
    reset() {
        this.aeroelasticSystem.reset();
        this.time = 0;
        this.vortices = [];
        this.timeHistory = [];
        this.amplitudeHistory = [];
        this.flutterDetected = false;
        this.flutterFrequency = 0;
        this.spectrumData = {
            frequencies: [],
            magnitudes: [],
            dominantFreq: 0,
            dampingRatioFFT: 0
        };
        this.lastSimulationResult = null;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new FlutterSimulation();
});
