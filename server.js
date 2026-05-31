const express = require('express');
const cors = require('cors');
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

let db;

async function initDatabase() {
    const SQL = await initSqlJs();
    const dbPath = path.join(__dirname, 'flutter_sim.db');
    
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
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    try {
        const columns = db.exec("PRAGMA table_info(flutter_snapshots)");
        const colNames = columns[0] ? columns[0].values.map(c => c[1]) : [];
        
        if (!colNames.includes('structural_damping')) {
            db.run('ALTER TABLE flutter_snapshots ADD COLUMN structural_damping REAL');
        }
        if (!colNames.includes('natural_frequency')) {
            db.run('ALTER TABLE flutter_snapshots ADD COLUMN natural_frequency REAL');
        }
        if (!colNames.includes('dominant_frequency')) {
            db.run('ALTER TABLE flutter_snapshots ADD COLUMN dominant_frequency REAL');
        }
        if (!colNames.includes('spectrum_magnitude')) {
            db.run('ALTER TABLE flutter_snapshots ADD COLUMN spectrum_magnitude REAL');
        }
        if (!colNames.includes('modal_frequencies')) {
            db.run('ALTER TABLE flutter_snapshots ADD COLUMN modal_frequencies TEXT');
        }
        if (!colNames.includes('spectrum_data')) {
            db.run('ALTER TABLE flutter_snapshots ADD COLUMN spectrum_data TEXT');
        }
    } catch (e) {
        console.log('表升级检查:', e.message);
    }

    saveDatabase();
}

function saveDatabase() {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(path.join(__dirname, 'flutter_sim.db'), buffer);
}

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
        const result = db.exec('SELECT * FROM flutter_snapshots ORDER BY timestamp DESC LIMIT 100');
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
            timestamp: row[14]
        })) : [];
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/snapshots', (req, res) => {
    try {
        const { 
            wind_speed, 
            angle_of_attack, 
            structural_damping,
            natural_frequency,
            displacement, 
            velocity, 
            is_flutter, 
            flutter_frequency, 
            damping_ratio,
            dominant_frequency,
            spectrum_magnitude,
            modal_frequencies,
            spectrum_data
        } = req.body;
        db.run(
            'INSERT INTO flutter_snapshots (wind_speed, angle_of_attack, structural_damping, natural_frequency, displacement, velocity, is_flutter, flutter_frequency, damping_ratio, dominant_frequency, spectrum_magnitude, modal_frequencies, spectrum_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [wind_speed, angle_of_attack, structural_damping, natural_frequency, displacement, velocity, is_flutter ? 1 : 0, flutter_frequency, damping_ratio, dominant_frequency, spectrum_magnitude, modal_frequencies, spectrum_data]
        );
        saveDatabase();
        res.json({ success: true, message: '颤振快照已保存，包含完整频谱和模态数据' });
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
            SELECT wind_speed, angle_of_attack, is_flutter 
            FROM flutter_snapshots 
            WHERE is_flutter = 1
            ORDER BY wind_speed
        `);
        const rows = result.length > 0 ? result[0].values.map(row => ({
            wind_speed: row[0],
            angle_of_attack: row[1],
            is_flutter: row[2]
        })) : [];
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

initDatabase().then(() => {
    app.listen(PORT, () => {
        console.log(`服务器运行在 http://localhost:${PORT}`);
    });
}).catch(err => {
    console.error('数据库初始化失败:', err);
});
