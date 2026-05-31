<template>
  <div class="container">
    <header>
      <h1>风力发电机叶片颤振模拟 - 气弹稳定性分析平台</h1>
      <p style="color: #888; margin-top: 5px; font-size: 0.9rem;">
        基于Vite SSR | Canvas分层渲染 | 动态失速模型 | 复特征值分析
      </p>
    </header>

    <div class="main-content">
      <FlutterSimulation 
        :wind-speed="windSpeed"
        :angle-of-attack="angleOfAttack"
        :damping="damping"
        :natural-freq="naturalFreq"
        @update-status="handleStatusUpdate"
        @save-snapshot="handleSaveSnapshot"
      />
      
      <ControlPanel 
        v-model:windSpeed="windSpeed"
        v-model:angleOfAttack="angleOfAttack"
        v-model:damping="damping"
        v-model:naturalFreq="naturalFreq"
        :status="currentStatus"
        :snapshots="snapshots"
        @reset="handleReset"
        @save-snapshot="handleSaveSnapshot"
        @load-snapshot="handleLoadSnapshot"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import FlutterSimulation from './components/FlutterSimulation.vue'
import ControlPanel from './components/ControlPanel.vue'

const windSpeed = ref(10)
const angleOfAttack = ref(5)
const damping = ref(0.05)
const naturalFreq = ref(2.0)

const currentStatus = ref({
  displacement: 0,
  velocity: 0,
  flutterFrequency: null,
  dampingRatio: null,
  isFlutter: false,
  modalFrequencies: []
})

const snapshots = ref([])

function handleStatusUpdate(status) {
  currentStatus.value = status
}

async function handleSaveSnapshot(snapshotData) {
  try {
    const response = await fetch('/api/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        wind_speed: windSpeed.value,
        angle_of_attack: angleOfAttack.value,
        structural_damping: damping.value,
        natural_frequency: naturalFreq.value,
        ...snapshotData
      })
    })
    const result = await response.json()
    if (result.success) {
      loadSnapshots()
    }
  } catch (e) {
    console.error('保存快照失败:', e)
  }
}

async function loadSnapshots() {
  try {
    const response = await fetch('/api/snapshots?limit=20')
    snapshots.value = await response.json()
  } catch (e) {
    console.error('加载快照失败:', e)
  }
}

function handleLoadSnapshot(snapshot) {
  windSpeed.value = snapshot.wind_speed
  angleOfAttack.value = snapshot.angle_of_attack
  damping.value = snapshot.structural_damping || 0.05
  naturalFreq.value = snapshot.natural_frequency || 2.0
}

function handleReset() {
  windSpeed.value = 10
  angleOfAttack.value = 5
  damping.value = 0.05
  naturalFreq.value = 2.0
}

onMounted(() => {
  loadSnapshots()
})
</script>
