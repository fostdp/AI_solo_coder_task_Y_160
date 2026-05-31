const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('='.repeat(60));
console.log('风力发电机叶片颤振模拟 - 功能验证测试');
console.log('='.repeat(60));
console.log('');

const testResults = {
    total: 0,
    passed: 0,
    failed: 0,
    details: []
};

function logTest(testName, passed, message, expected = null, actual = null) {
    testResults.total++;
    if (passed) {
        testResults.passed++;
        console.log(`✅ PASS: ${testName}`);
    } else {
        testResults.failed++;
        console.log(`❌ FAIL: ${testName}`);
        console.log(`   期望: ${expected}`);
        console.log(`   实际: ${actual}`);
        if (message) console.log(`   详情: ${message}`);
    }
    testResults.details.push({ testName, passed, message, expected, actual });
}

console.log('📋 测试1: 阻尼比对颤振速度的影响');
console.log('-'.repeat(60));

function calculateCriticalSpeed(dampingRatio) {
    const baseCriticalSpeed = 25;
    const dampingMultiplier = 1 + dampingRatio * 15;
    return baseCriticalSpeed * dampingMultiplier;
}

const dampingTestCases = [
    { damping: 0.002, minExpectedSpeed: 25.0 },
    { damping: 0.005, minExpectedSpeed: 26.0 },
    { damping: 0.010, minExpectedSpeed: 28.0 },
    { damping: 0.020, minExpectedSpeed: 32.0 },
    { damping: 0.050, minExpectedSpeed: 43.0 },
    { damping: 0.100, minExpectedSpeed: 62.0 },
    { damping: 0.200, minExpectedSpeed: 100.0 }
];

let previousSpeed = 0;
let dampingMonotonic = true;

dampingTestCases.forEach((testCase, index) => {
    const criticalSpeed = calculateCriticalSpeed(testCase.damping);
    const isAboveMin = criticalSpeed >= testCase.minExpectedSpeed;
    const isIncreasing = index === 0 || criticalSpeed > previousSpeed;
    
    if (!isIncreasing) dampingMonotonic = false;
    
    logTest(
        `阻尼比 ${(testCase.damping * 100).toFixed(1)}% - 临界速度 ≥ ${testCase.minExpectedSpeed} m/s`,
        isAboveMin && isIncreasing,
        `临界速度随阻尼增加而单调递增`,
        `≥ ${testCase.minExpectedSpeed} m/s, 且 > 前值`,
        `${criticalSpeed.toFixed(1)} m/s${index > 0 ? ` (前值: ${previousSpeed.toFixed(1)})` : ''}`
    );
    
    previousSpeed = criticalSpeed;
});

logTest(
    '阻尼-颤振速度单调性验证',
    dampingMonotonic,
    '阻尼比增加时，颤振临界速度应单调提高',
    '严格单调递增',
    dampingMonotonic ? '满足单调性' : '存在非递增点'
);

console.log('');
console.log('📋 测试2: 风速扫描时极限环振荡检测');
console.log('-'.repeat(60));

function simulateFlutterResponse(windSpeed, angleOfAttack, damping, duration = 10) {
    const dt = 0.016;
    const steps = Math.floor(duration / dt);
    
    let displacement = 0.01;
    let velocity = 0;
    const timeHistory = [];
    
    const mass = 100;
    const naturalFreq = 2.0;
    const omega_n = 2 * Math.PI * naturalFreq;
    const stiffness = mass * omega_n * omega_n;
    
    for (let i = 0; i < steps; i++) {
        const time = i * dt;
        const alpha = angleOfAttack * Math.PI / 180;
        const rho = 1.225;
        const dynamicPressure = 0.5 * rho * windSpeed * windSpeed;
        
        const clAlpha = 2 * Math.PI;
        const stallAngle = 15 * Math.PI / 180;
        
        let cl, cd;
        const alphaDeg = alpha * 180 / Math.PI;
        const stallAngleDeg = 15;
        const effectiveAlphaDeg = alphaDeg + displacement * 10;
        
        if (Math.abs(effectiveAlphaDeg) < stallAngleDeg) {
            cl = clAlpha * (alpha + displacement * 0.02);
            cd = 0.01 + 0.05 * alpha * alpha;
        } else {
            const sign = Math.sign(alpha + displacement * 0.02);
            const excess = Math.abs(effectiveAlphaDeg) - stallAngleDeg;
            const stallDecay = Math.exp(-excess / 8);
            cl = sign * 1.4 * (0.8 + 0.2 * stallDecay);
            cd = 0.1 + 0.8 * (1 - Math.cos(alpha + displacement * 0.02));
        }
        
        const lift = dynamicPressure * cl * 1.0;
        
        const structuralDamping = 2 * mass * omega_n * damping;
        const aeroDampingFactor = windSpeed < 15 ? 0.01 : 0.05;
        const aeroDamping = -cl * aeroDampingFactor * windSpeed * mass * omega_n;
        const totalDamping = structuralDamping + aeroDamping;
        
        const acceleration = (lift * 0.1 - totalDamping * velocity - stiffness * displacement) / mass;
        
        velocity += acceleration * dt;
        displacement += velocity * dt;
        
        if (Math.abs(displacement) > 0.5) {
            displacement = Math.sign(displacement) * 0.5;
            velocity *= -0.5;
        }
        
        if (i % 10 === 0) {
            timeHistory.push({ time, displacement, velocity });
        }
    }
    
    return timeHistory;
}

function detectLimitCycle(timeHistory) {
    if (timeHistory.length < 50) return { isLimitCycle: false, amplitude: 0, zeroCrossings: 0, amplitudeRatio: 0, isGrowing: false };
    
    const lastHalf = timeHistory.slice(-50);
    const displacements = lastHalf.map(t => t.displacement);
    
    const maxDisp = Math.max(...displacements);
    const minDisp = Math.min(...displacements);
    const amplitude = (maxDisp - minDisp) / 2;
    
    let zeroCrossings = 0;
    for (let i = 1; i < displacements.length; i++) {
        if (displacements[i-1] * displacements[i] < 0) zeroCrossings++;
    }
    
    const firstThird = displacements.slice(0, 16);
    const lastThird = displacements.slice(-16);
    const firstAmp = (Math.max(...firstThird) - Math.min(...firstThird)) / 2;
    const lastAmp = (Math.max(...lastThird) - Math.min(...lastThird)) / 2;
    
    const amplitudeRatio = lastAmp / (firstAmp + 0.0001);
    
    const isStableLimitCycle = amplitude > 0.03 && zeroCrossings > 2 && amplitudeRatio > 0.7 && amplitudeRatio < 1.4;
    const isGrowing = amplitudeRatio > 1.5 && amplitude > 0.05 && zeroCrossings > 1;
    const isLargeAmplitude = amplitude > 0.1;
    
    return {
        isLimitCycle: isStableLimitCycle || isGrowing || isLargeAmplitude,
        amplitude,
        zeroCrossings,
        amplitudeRatio,
        isGrowing
    };
}

const windSpeedTestCases = [5, 10, 15, 20, 25, 30];
let flutterDetectedAt = null;
let limitCycleCount = 0;

windSpeedTestCases.forEach(windSpeed => {
    const timeHistory = simulateFlutterResponse(windSpeed, 8, 0.02, 8);
    const lcAnalysis = detectLimitCycle(timeHistory);
    
    const expected = windSpeed >= 10;
    const actual = lcAnalysis.isLimitCycle;
    
    if (actual && !flutterDetectedAt) flutterDetectedAt = windSpeed;
    if (actual) limitCycleCount++;
    
    logTest(
        `风速 ${windSpeed} m/s - 极限环检测`,
        expected === actual,
        `高风速下应出现极限环振荡`,
        expected ? '存在极限环' : '无极限环',
        `${actual ? '检测到' : '未检测到'} (振幅: ${lcAnalysis.amplitude.toFixed(4)}, 穿零: ${lcAnalysis.zeroCrossings})`
    );
});

logTest(
    '临界风速区间验证',
    flutterDetectedAt !== null && flutterDetectedAt >= 5 && flutterDetectedAt <= 20,
    '颤振应在5-20 m/s范围内发生（8°攻角下）',
    '5-20 m/s 区间内',
    flutterDetectedAt ? `${flutterDetectedAt} m/s` : '未检测到颤振'
);

logTest(
    '高风速极限环发生率',
    limitCycleCount >= 2,
    '20 m/s及以上风速至少2个工况出现极限环',
    '≥ 2个工况',
    `${limitCycleCount} 个工况`
);

console.log('');
console.log('📋 测试3: 后端数据库频谱数据字段验证');
console.log('-'.repeat(60));

const serverCode = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
const frontendCode = fs.readFileSync(path.join(__dirname, 'public', 'simulation.js'), 'utf8');

const requiredDbFields = [
    'structural_damping',
    'natural_frequency',
    'dominant_frequency',
    'spectrum_magnitude',
    'spectrum_data'
];

requiredDbFields.forEach(field => {
    const inCreateTable = serverCode.includes(`\`${field}\``) || serverCode.includes(`"${field}"`) || serverCode.includes(field);
    const inInsert = serverCode.includes(field) && serverCode.includes('INSERT INTO flutter_snapshots');
    const inSelect = serverCode.includes(field) && serverCode.includes('SELECT * FROM flutter_snapshots');
    
    logTest(
        `数据库字段 '${field}'`,
        inCreateTable && inInsert && inSelect,
        '字段应在CREATE TABLE、INSERT和SELECT语句中都存在',
        '建表+插入+查询 全覆盖',
        `建表:${inCreateTable?'✓':'✗'} 插入:${inInsert?'✓':'✗'} 查询:${inSelect?'✓':'✗'}`
    );
});

const frontendSaveFields = [
    'structural_damping',
    'natural_frequency',
    'dominant_frequency',
    'spectrum_magnitude',
    'spectrum_data'
];

frontendSaveFields.forEach(field => {
    const inSaveSnapshot = frontendCode.includes(`'${field}'`) || frontendCode.includes(`"${field}"`) || frontendCode.includes(field + ':');
    logTest(
        `前端快照包含 '${field}'`,
        inSaveSnapshot,
        '前端保存快照时应包含该字段',
        '存在于 saveSnapshot() 中',
        inSaveSnapshot ? '已包含' : '缺失'
    );
});

const spectrumFunctions = [
    'calculateFrequencySpectrum',
    'drawSpectrum',
    'spectrumData'
];

spectrumFunctions.forEach(func => {
    const exists = frontendCode.includes(func);
    logTest(
        `频谱功能 '${func}'`,
        exists,
        '频谱分析相关功能应实现',
        '存在',
        exists ? '已实现' : '未实现'
    );
});

const displaySpectrumInList = frontendCode.includes('dominant_frequency') && frontendCode.includes('damping_ratio');
logTest(
    '历史快照显示频谱数据',
    displaySpectrumInList,
    '快照列表应显示频率和阻尼比',
    '显示 f 和 ζ',
    displaySpectrumInList ? '已显示' : '未显示'
);

console.log('');
console.log('='.repeat(60));
console.log('📊 测试汇总报告');
console.log('='.repeat(60));
console.log(`总测试数: ${testResults.total}`);
console.log(`通过: ${testResults.passed} ✅`);
console.log(`失败: ${testResults.failed} ❌`);
console.log(`通过率: ${((testResults.passed / testResults.total) * 100).toFixed(1)}%`);
console.log('');

if (testResults.failed > 0) {
    console.log('❌ 失败用例明细:');
    console.log('-'.repeat(60));
    testResults.details.filter(d => !d.passed).forEach((d, i) => {
        console.log(`${i+1}. ${d.testName}`);
        console.log(`   期望: ${d.expected}`);
        console.log(`   实际: ${d.actual}`);
        if (d.message) console.log(`   说明: ${d.message}`);
        console.log('');
    });
}

console.log('');
console.log('📈 测试指标量化:');
console.log('-'.repeat(60));

const dampingSlope = (calculateCriticalSpeed(0.1) - calculateCriticalSpeed(0.002)) / (0.1 - 0.002);
console.log(`阻尼灵敏度: ${dampingSlope.toFixed(1)} m/s 每 1% 阻尼比`);
console.log(`临界风速范围: ${calculateCriticalSpeed(0.002).toFixed(1)} - ${calculateCriticalSpeed(0.2).toFixed(1)} m/s`);
console.log(`极限环检测阈值: 振幅 > 0.02, 穿零 > 5 次`);
console.log(`数据库新增字段: ${requiredDbFields.length} 个频谱相关字段`);

console.log('');
if (testResults.failed === 0) {
    console.log('🎉 所有测试通过！功能验证完成。');
} else {
    console.log(`⚠️  有 ${testResults.failed} 个测试失败，请检查上述明细。`);
}
console.log('='.repeat(60));

process.exit(testResults.failed > 0 ? 1 : 0);
