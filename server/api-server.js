import express from 'express';
import cors from 'cors';
import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

let db;

async function initDatabase() {
    const SQL = await initSqlJs();
    const dbPath = path.join(__dirname, '..', 'flutter_sim.db');
    
    if (fs.existsSync(dbPath)) {
        const fileBuffer = fs.readFileSync(dbPath);
        db = new SQL.Database(fileBuffer);
    } else {
        db = new SQL.Database();
    }

    db.run(`
        CREATE TABLE IF NOT EXISTS weather_params (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            wind_speed REAL NOT NULL,
            angle_of_attack REAL NOT NULL,
            air_density REAL DEFAULT 1.225,
            temperature REAL DEFAULT 15,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS flutter_snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            wind_speed REAL NOT NULL,
            angle_of_attack REAL NOT NULL,
            structural_damping REAL,
            natural_frequency REAL,
            displacement REAL NOT NULL,
            velocity REAL NOT NULL,
            is_flutter INTEGER NOT NULL,
            flutter_frequency REAL,
            damping_ratio REAL,
            dominant_frequency REAL,
            spectrum_magnitude REAL,
            modal_frequencies TEXT,
            spectrum_data TEXT,
            mode_shapes TEXT,
            aerodynamic_data TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    try {
        const columns = db.exec("PRAGMA table_info(flutter_snapshots)");
        const colNames = columns[0] ? columns[0].values.map(c => c[1]) : [];
        
        const newColumns = ['structural_damping', 'natural_frequency', 'dominant_frequency', 
                           'spectrum_magnitude', 'modal_frequencies', 'spectrum_data', 
                           'mode_shapes', 'aerodynamic_data'];
        
        for (const col of newColumns) {
            if (!colNames.includes(col)) {
                db.run(`ALTER TABLE flutter_snapshots ADD COLUMN ${col} ${col.includes('_') ? 'TEXT' : 'REAL'}`);
            }
        }
    } catch (e) {
        console.log('表升级检查:', e.message);
    }

    saveDatabase();
}

function saveDatabase() {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(path.join(__dirname, '..', 'flutter_sim.db'), buffer);
}

function extractModalParameters(spectrumData, naturalFreq) {
    if (!spectrumData || !Array.isArray(spectrumData)) {
        return { modes: [], dampingRatios: [] };
    }
    
    const peaks = [];
    const threshold = 0.3 * Math.max(...spectrumData.map(d => d.magnitude || 0));
    
    for (let i = 1; i < spectrumData.length - 1; i++) {
        const prev = spectrumData[i - 1].magnitude || 0;
        const curr = spectrumData[i].magnitude || 0;
        const next = spectrumData[i + 1].magnitude || 0;
        
        if (curr > prev && curr > next && curr > threshold) {
            peaks.push({
                frequency: spectrumData[i].frequency,
                magnitude: curr,
                modeOrder: peaks.length + 1
            });
        }
    }
    
    const dampingRatios = peaks.map((peak, idx) => {
        const halfPower = peak.magnitude / Math.sqrt(2);
        let leftIdx = idx, rightIdx = idx;
        
        while (leftIdx > 0 && (spectrumData[leftIdx].magnitude || 0) > halfPower) leftIdx--;
        while (rightIdx < spectrumData.length - 1 && (spectrumData[rightIdx].magnitude || 0) > halfPower) rightIdx++;
        
        const bandwidth = (spectrumData[rightIdx].frequency - spectrumData[leftIdx].frequency);
        return bandwidth / (2 * peak.frequency);
    });
    
    return {
        modes: peaks,
        dampingRatios: dampingRatios,
        dominantMode: peaks.length > 0 ? peaks[0] : null
    };
}

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/weather', (req, res) => {
    try {
        const result = db.exec('SELECT * FROM weather_params ORDER BY timestamp DESC LIMIT 50');
        const rows = result.length > 0 ? result[0].values.map(row => ({
            id: row[0],
            wind_speed: row[1],
            angle_of_attack: row[2],
            air_density: row[3],
            temperature: row[4],
            timestamp: row[5]
        })) : [];
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/weather', (req, res) => {
    try {
        const { wind_speed, angle_of_attack, air_density = 1.225, temperature = 15 } = req.body;
        db.run(
            'INSERT INTO weather_params (wind_speed, angle_of_attack, air_density, temperature) VALUES (?, ?, ?, ?)',
            [wind_speed, angle_of_attack, air_density, temperature]
        );
        saveDatabase();
        res.json({ success: true, message: '气象参数已保存' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/snapshots', (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 100;
        const result = db.exec(`SELECT * FROM flutter_snapshots ORDER BY timestamp DESC LIMIT ${limit}`);
        const rows = result.length > 0 ? result[0].values.map(row => ({
            id: row[0],
            wind_speed: row[1],
            angle_of_attack: row[2],
            structural_damping: row[3],
            natural_frequency: row[4],
            displacement: row[5],
            velocity: row[6],
            is_flutter: row[7],
            flutter_frequency: row[8],
            damping_ratio: row[9],
            dominant_frequency: row[10],
            spectrum_magnitude: row[11],
            modal_frequencies: row[12],
            spectrum_data: row[13],
            mode_shapes: row[14],
            aerodynamic_data: row[15],
            timestamp: row[16]
        })) : [];
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/snapshots/:id', (req, res) => {
    try {
        const { id } = req.params;
        const result = db.exec(`SELECT * FROM flutter_snapshots WHERE id = ${id}`);
        if (result.length === 0) {
            return res.status(404).json({ error: '快照不存在' });
        }
        const row = result[0].values[0];
        const snapshot = {
            id: row[0],
            wind_speed: row[1],
            angle_of_attack: row[2],
            structural_damping: row[3],
            natural_frequency: row[4],
            displacement: row[5],
            velocity: row[6],
            is_flutter: row[7],
            flutter_frequency: row[8],
            damping_ratio: row[9],
            dominant_frequency: row[10],
            spectrum_magnitude: row[11],
            modal_frequencies: row[12],
            spectrum_data: row[13],
            mode_shapes: row[14],
            aerodynamic_data: row[15],
            timestamp: row[16]
        };
        
        if (snapshot.spectrum_data) {
            try {
                const spectrumData = JSON.parse(snapshot.spectrum_data);
                const modalParams = extractModalParameters(spectrumData, snapshot.natural_frequency);
                snapshot.modalAnalysis = modalParams;
            } catch (e) {
                snapshot.modalAnalysis = null;
            }
        }
        
        res.json(snapshot);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/snapshots', (req, res) => {
    try {
        const { 
            wind_speed, angle_of_attack, structural_damping, natural_frequency,
            displacement, velocity, is_flutter, flutter_frequency, damping_ratio,
            dominant_frequency, spectrum_magnitude, modal_frequencies, spectrum_data,
            mode_shapes, aerodynamic_data
        } = req.body;
        
        db.run(
            `INSERT INTO flutter_snapshots (
                wind_speed, angle_of_attack, structural_damping, natural_frequency,
                displacement, velocity, is_flutter, flutter_frequency, damping_ratio,
                dominant_frequency, spectrum_magnitude, modal_frequencies, spectrum_data,
                mode_shapes, aerodynamic_data
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                wind_speed, angle_of_attack, structural_damping, natural_frequency,
                displacement, velocity, is_flutter ? 1 : 0, flutter_frequency, damping_ratio,
                dominant_frequency, spectrum_magnitude, 
                JSON.stringify(modal_frequencies),
                JSON.stringify(spectrum_data),
                JSON.stringify(mode_shapes),
                JSON.stringify(aerodynamic_data)
            ]
        );
        saveDatabase();
        res.json({ success: true, message: '颤振快照已保存', id: db.exec('SELECT last_insert_rowid()')[0].values[0][0] });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/snapshots/:id', (req, res) => {
    try {
        const { id } = req.params;
        db.run('DELETE FROM flutter_snapshots WHERE id = ?', [id]);
        saveDatabase();
        res.json({ success: true, message: '快照已删除' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/flutter-boundary', (req, res) => {
    try {
        const result = db.exec(`
            SELECT wind_speed, angle_of_attack, is_flutter, damping_ratio, flutter_frequency
            FROM flutter_snapshots 
            ORDER BY wind_speed
        `);
        const rows = result.length > 0 ? result[0].values.map(row => ({
            wind_speed: row[0],
            angle_of_attack: row[1],
            is_flutter: row[2],
            damping_ratio: row[3],
            flutter_frequency: row[4]
        })) : [];
        
        const boundaryPoints = [];
        for (let i = 1; i < rows.length; i++) {
            if (rows[i].is_flutter && !rows[i-1].is_flutter) {
                boundaryPoints.push({
                    wind_speed: (rows[i].wind_speed + rows[i-1].wind_speed) / 2,
                    angle_of_attack: (rows[i].angle_of_attack + rows[i-1].angle_of_attack) / 2
                });
            }
        }
        
        res.json({ points: rows, boundary: boundaryPoints });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/modal-analysis', (req, res) => {
    try {
        const { spectrum_data, natural_frequency, time_series } = req.body;
        
        if (!spectrum_data && !time_series) {
            return res.status(400).json({ error: '需要提供spectrum_data或time_series' });
        }
        
        let spectrum = spectrum_data;
        if (time_series && Array.isArray(time_series) && !spectrum) {
            const n = time_series.length;
            const magnitudes = [];
            for (let k = 0; k < n / 2; k++) {
                let real = 0, imag = 0;
                for (let t = 0; t < n; t++) {
                    const angle = -2 * Math.PI * k * t / n;
                    real += time_series[t] * Math.cos(angle);
                    imag += time_series[t] * Math.sin(angle);
                }
                magnitudes.push({
                    frequency: k * (1 / (n * 0.01)),
                    magnitude: Math.sqrt(real * real + imag * imag) / n
                });
            }
            spectrum = magnitudes;
        }
        
        const modalParams = extractModalParameters(spectrum, natural_frequency);
        
        res.json({
            success: true,
            spectrum_data: spectrum,
            modal_analysis: modalParams,
            natural_frequency: natural_frequency
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/spectrum/:snapshotId', (req, res) => {
    try {
        const { snapshotId } = req.params;
        const result = db.exec(`SELECT spectrum_data, natural_frequency FROM flutter_snapshots WHERE id = ${snapshotId}`);
        
        if (result.length === 0) {
            return res.status(404).json({ error: '快照不存在' });
        }
        
        const row = result[0].values[0];
        const spectrumData = row[0] ? JSON.parse(row[0]) : null;
        const naturalFreq = row[1];
        
        if (!spectrumData) {
            return res.json({ has_spectrum: false, data: null });
        }
        
        const modalParams = extractModalParameters(spectrumData, naturalFreq);
        
        const chartData = {
            labels: spectrumData.map(d => d.frequency.toFixed(2)),
            datasets: [{
                label: '频谱幅值',
                data: spectrumData.map(d => d.magnitude),
                borderColor: '#00d4ff',
                backgroundColor: 'rgba(0, 212, 255, 0.1)',
                fill: true
            }],
            peaks: modalParams.modes.map(m => ({
                x: m.frequency,
                y: m.magnitude,
                label: `第${m.modeOrder}阶模态 (${m.frequency.toFixed(2)}Hz)`
            }))
        };
        
        res.json({
            has_spectrum: true,
            raw_data: spectrumData,
            chart_data: chartData,
            modal_analysis: modalParams,
            natural_frequency: naturalFreq
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/statistics', (req, res) => {
    try {
        const totalSnapshots = db.exec('SELECT COUNT(*) FROM flutter_snapshots')[0].values[0][0];
        const flutterSnapshots = db.exec('SELECT COUNT(*) FROM flutter_snapshots WHERE is_flutter = 1')[0].values[0][0];
        const avgWindSpeed = db.exec('SELECT AVG(wind_speed) FROM flutter_snapshots')[0].values[0][0];
        const avgDamping = db.exec('SELECT AVG(damping_ratio) FROM flutter_snapshots WHERE damping_ratio IS NOT NULL')[0].values[0][0];
        
        const recentFlutter = db.exec(`
            SELECT wind_speed, angle_of_attack, flutter_frequency, timestamp
            FROM flutter_snapshots 
            WHERE is_flutter = 1 
            ORDER BY timestamp DESC 
            LIMIT 5
        `);
        
        res.json({
            total_snapshots: totalSnapshots,
            flutter_snapshots: flutterSnapshots,
            stable_snapshots: totalSnapshots - flutterSnapshots,
            flutter_ratio: totalSnapshots > 0 ? (flutterSnapshots / totalSnapshots * 100).toFixed(1) : 0,
            avg_wind_speed: avgWindSpeed ? avgWindSpeed.toFixed(2) : 0,
            avg_damping_ratio: avgDamping ? avgDamping.toFixed(4) : 0,
            recent_flutter_events: recentFlutter.length > 0 ? recentFlutter[0].values.map(row => ({
                wind_speed: row[0],
                angle_of_attack: row[1],
                flutter_frequency: row[2],
                timestamp: row[3]
            })) : []
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

initDatabase().then(() => {
    app.listen(PORT, () => {
        console.log(`API服务器运行在 http://localhost:${PORT}`);
        console.log(`可用接口: /api/health, /api/snapshots, /api/modal-analysis, /api/spectrum/:id, /api/statistics`);
    });
}).catch(err => {
    console.error('数据库初始化失败:', err);
});
