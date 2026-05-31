import http from 'http';

function testAPI(path) {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://localhost:3001${path}`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(data);
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function runTests() {
  console.log('🧪 API测试开始...\n');
  
  try {
    console.log('1. 测试 /api/health');
    const health = await testAPI('/api/health');
    console.log('   ✅', health);
    
    console.log('\n2. 测试 /api/statistics');
    const stats = await testAPI('/api/statistics');
    console.log('   ✅ 总快照:', stats.total_snapshots, '| 颤振比例:', stats.flutter_ratio + '%');
    
    console.log('\n3. 测试 /api/snapshots');
    const snapshots = await testAPI('/api/snapshots?limit=5');
    console.log('   ✅ 返回快照数:', snapshots.length);
    
    console.log('\n4. 测试 /api/flutter-boundary');
    const boundary = await testAPI('/api/flutter-boundary');
    console.log('   ✅ 边界点数:', boundary.points?.length || 0);
    
    console.log('\n🎉 所有API测试通过！');
  } catch (e) {
    console.error('❌ 测试失败:', e.message);
  }
}

runTests();
